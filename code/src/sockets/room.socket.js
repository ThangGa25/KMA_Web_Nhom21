// Socket.IO signaling: tao-phong, vao-phong, offer/answer/ice, roi-phong (giao ước ở du-an/CHIA_VIEC.md mục 4). Người làm: Phúc

// "Cuốn sổ" lưu các phòng đang mở trong RAM: maPhong -> { hostId, playerId }
const cacPhong = new Map();

// Hàm sinh mã phòng ngẫu nhiên 6 ký tự (chữ hoa + số), đảm bảo không trùng phòng đang có
function taoMaPhong() {
  const kyTu = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // Bỏ O, 0, I, 1 để khỏi nhìn nhầm
  let ma = '';
  do {
    ma = '';
    for (let i = 0; i < 6; i++) {
      const viTri = Math.floor(Math.random() * kyTu.length);
      ma += kyTu[viTri];
    }
  } while (cacPhong.has(ma));
  return ma;
}

module.exports = function (io) {
  // Chạy mỗi khi có một trình duyệt kết nối Socket.IO tới server
  io.on('connection', (socket) => {
    console.log('Có máy vừa kết nối:', socket.id);

    // Sự kiện 1: Host yêu cầu tạo phòng
    // Giao ước: Host gửi {} -> server trả { maPhong: "AB12CD" }
    socket.on('tao-phong', (duLieu, traLoi) => {
      // Phòng trường hợp bên gọi không gửi {} mà truyền thẳng hàm nhận kết quả
      if (typeof duLieu === 'function') {
        traLoi = duLieu;
      }

      const maPhong = taoMaPhong();

      // Ghi phòng mới vào sổ: đã có Host, chưa có Player
      cacPhong.set(maPhong, {
        hostId: socket.id,
        playerId: null,
      });

      // Đưa kết nối của Host vào "phòng" của Socket.IO và lưu nhãn để dễ tìm khi rời phòng
      socket.join(maPhong);
      socket.data.maPhong = maPhong;
      socket.data.vaiTro = 'host';

      console.log(`Host ${socket.id} vừa tạo phòng ${maPhong}`);

      // Trả kết quả về đúng trình duyệt vừa gọi
      if (typeof traLoi === 'function') {
        traLoi({ maPhong });
      }
    });
    // Sự kiện 2: Player gửi mã phòng để xin vào phòng
    // Giao ước: Player gửi { maPhong } -> trả { ok: true } hoặc { ok: false, loi: "Sai mã phòng" }
    socket.on('vao-phong', (duLieu, traLoi) => {
      // Lấy mã phòng, xóa khoảng trắng thừa và đổi sang CHỮ HOA (lỡ người dùng gõ chữ thường)
      const maPhong = (duLieu?.maPhong || '').trim().toUpperCase();
      const phong = cacPhong.get(maPhong);

      // Trường hợp 1: Không tìm thấy phòng trong sổ
      if (!phong) {
        if (typeof traLoi === 'function') {
          traLoi({ ok: false, loi: 'Sai mã phòng' });
        }
        return;
      }

      // Trường hợp 2: Phòng đã có 1 Player vào rồi (mỗi phòng chỉ ghép 1 Host - 1 Player)
      if (phong.playerId) {
        if (typeof traLoi === 'function') {
          traLoi({ ok: false, loi: 'Phòng đã đủ người' });
        }
        return;
      }

      // Trường hợp 3: Mã đúng và phòng còn trống -> cho Player vào phòng
      phong.playerId = socket.id;
      socket.join(maPhong);
      socket.data.maPhong = maPhong;
      socket.data.vaiTro = 'player';

      console.log(`Player ${socket.id} đã vào phòng ${maPhong}`);

      // Báo lại cho chính Player biết đã vào thành công
      if (typeof traLoi === 'function') {
        traLoi({ ok: true });
      }

      // Báo riêng cho máy Host biết có Player vừa vào để Host bắt đầu gọi WebRTC
      io.to(phong.hostId).emit('co-nguoi-vao', { playerId: socket.id });
    });
    // Sự kiện 3: Host gửi "offer" (mô tả cấu hình video/mạng) -> server chuyển cho Player
    // Giao ước: { sdp }
    socket.on('offer', (duLieu) => {
      const maPhong = socket.data.maPhong;
      if (!maPhong) return; // Chưa vào phòng nào thì bỏ qua

      // socket.to(maPhong) gửi cho MỌI NGƯỜI KHÁC trong phòng, trừ chính người gửi
      socket.to(maPhong).emit('offer', duLieu);
    });

    // Sự kiện 4: Player gửi "answer" (đồng ý cấu hình) -> server chuyển lại cho Host
    // Giao ước: { sdp }
    socket.on('answer', (duLieu) => {
      const maPhong = socket.data.maPhong;
      if (!maPhong) return;

      socket.to(maPhong).emit('answer', duLieu);
    });

    // Sự kiện 5: Hai bên gửi qua lại "ice" (ứng viên địa chỉ IP/cổng) để tìm đường nối trực tiếp
    // Giao ước: { candidate }
    socket.on('ice', (duLieu) => {
      const maPhong = socket.data.maPhong;
      if (!maPhong) return;

      socket.to(maPhong).emit('ice', duLieu);
    });
    // Hàm dùng chung khi một bên chủ động thoát (roi-phong) hoặc tắt tab/rớt mạng (disconnect)
    function xuLyRoiPhong() {
      const maPhong = socket.data.maPhong;
      const vaiTro = socket.data.vaiTro;
      if (!maPhong) return;

      const phong = cacPhong.get(maPhong);
      if (!phong) return; // Phòng đã bị xóa trước đó rồi

      // Giao ước: server gửi roi-phong kèm {} cho bên còn lại trong phòng
      socket.to(maPhong).emit('roi-phong', {});

      if (vaiTro === 'host') {
        // Host rời đi -> đóng và xóa phòng khỏi sổ
        cacPhong.delete(maPhong);
        console.log(`Host rời phòng -> đã xóa phòng ${maPhong}`);
      } else if (vaiTro === 'player') {
        // Player rời đi -> trả ghế trống để người khác có thể vào lại
        phong.playerId = null;
        console.log(`Player rời phòng ${maPhong} (phòng vẫn mở chờ người mới)`);
      }

      // Xóa nhãn phòng của socket này để tránh gọi xử lý trùng 2 lần
      socket.leave(maPhong);
      socket.data.maPhong = null;
      socket.data.vaiTro = null;
    }

    // Sự kiện 6a: Người dùng chủ động bấm thoát phòng
    socket.on('roi-phong', xuLyRoiPhong);

    // Sự kiện 6b: Người dùng tắt tab, bấm F5 hoặc rớt mạng (sự kiện có sẵn của Socket.IO)
    socket.on('disconnect', xuLyRoiPhong);
  });
};