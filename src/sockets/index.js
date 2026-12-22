// SOCKET.IO: kênh 2 chiều thời gian thực giữa server và trình duyệt / máy chủ game.
//
// Có 2 "namespace" (như 2 cửa riêng):
//   "/"        : người chơi + admin. Xác thực bằng access token JWT (giống API).
//   "/may-chu" : máy chủ chơi game. Xác thực bằng mã máy + khóa bí mật (xem may-chu.socket.js).
//
// SIGNALING WEBRTC: trước khi gửi hình trực tiếp cho nhau, máy chủ và trình duyệt phải trao đổi
// "offer/answer" (mô tả mã nén, cổng...) và "ICE candidate" (các đường mạng có thể nối). Server chỉ làm
// NGƯỜI ĐƯA THƯ: nhận từ bên này, chuyển cho bên kia. Nhưng chỉ chuyển khi:
//   - người gửi là CHỦ PHIÊN và là tab đang điều khiển (1 tab duy nhất), hoặc
//   - người gửi là ĐÚNG máy chủ được cấp cho phiên đó.
// Người lạ không chen vào được -> không chiếm được quyền điều khiển (REQ-13).
const { Server } = require('socket.io');
const { nguoiDungTuToken } = require('../middlewares/xac-thuc');
const dieuPhoi = require('../services/dieu-phoi');
const thongBao = require('../services/thong-bao');
const { ganMayChu } = require('./may-chu.socket');
const { LOAI_TIN_HIEU } = require('./hang-so');
const { anToan, layPhienId } = require('./an-toan');
const { LoiHttp } = require('../utils/loi-http');

function taoSocket(httpServer) {
  const io = new Server(httpServer, {
    maxHttpBufferSize: 64 * 1024, // tin nhắn tối đa 64 KB (SDP chỉ vài KB)
    cors: { origin: false },      // chỉ trang của chính mình được kết nối
  });
  thongBao.datIo(io);

  // ----- Xác thực người chơi/admin ngay lúc bắt tay -----
  io.use(async (socket, next) => {
    try {
      socket.data.nguoiDung = await nguoiDungTuToken(socket.handshake.auth && socket.handshake.auth.token);
      next();
    } catch (err) {
      // Lỗi đăng nhập -> nói rõ; lỗi hệ thống (CSDL...) -> không lộ chi tiết (rà soát vòng 2)
      next(new Error(err instanceof LoiHttp ? err.message : 'Lỗi hệ thống, vui lòng thử lại'));
    }
  });

  io.on('connection', (socket) => {
    const nd = socket.data.nguoiDung;
    socket.join(`nd:${nd.id}`);
    if (nd.vaiTro === 'admin') socket.join('admin');

    // Tab xin điều khiển phiên (vào trang chơi). Tab cũ (nếu có) bị ngắt điều khiển.
    // (mọi sự kiện đi qua anToan(): tin rác bị bỏ qua, lỗi không làm sập server – xem an-toan.js)
    socket.on('phien:vao', anToan('phien:vao', async (duLieu, traLoi) => {
      const id = layPhienId(duLieu);
      if (!id) return traLoi({ ok: false, loi: 'Mã phiên không hợp lệ' });
      const { mayChuId, socketCu } = await dieuPhoi.ganNguoiChoi(id, nd.id, socket.id);
      if (socketCu) thongBao.guiSocket(socketCu, 'phien:bi-thay-the', { phienId: id });
      // Bảo máy chủ: có người chơi (mới) vào -> tạo kết nối WebRTC mới, gửi offer
      thongBao.guiMayChu(mayChuId, 'tin-hieu:nguoi-choi-vao', { phienId: id });
      traLoi({ ok: true });
    }));

    // Trình duyệt gửi answer / ICE cho máy chủ
    socket.on('tin-hieu', anToan('tin-hieu', async (duLieu) => {
      const id = layPhienId(duLieu);
      if (!id || !LOAI_TIN_HIEU.includes(duLieu.loai) || !dieuPhoi.laNguoiDieuKhien(id, socket.id)) return;
      const p = await dieuPhoi.docPhien(id);
      if (!p || p.nguoi_dung_id !== nd.id || !p.may_chu_id) return;
      thongBao.guiMayChu(p.may_chu_id, 'tin-hieu', { phienId: id, loai: duLieu.loai, duLieu: duLieu.duLieu });
    }));

    socket.on('disconnect', anToan('disconnect', async () => {
      for (const phienId of dieuPhoi.nguoiChoiRot(socket.id)) {
        const p = await dieuPhoi.docPhien(phienId);
        if (p && p.may_chu_id) thongBao.guiMayChu(p.may_chu_id, 'tin-hieu:nguoi-choi-roi', { phienId });
      }
    }));
  });

  ganMayChu(io);
  return io;
}

module.exports = { taoSocket };
