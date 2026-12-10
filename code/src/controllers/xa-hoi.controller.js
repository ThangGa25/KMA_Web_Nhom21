// Controller Xã hội & Tin nhắn kiểu Messenger (QD-16). Người làm: Phúc + Mây (10/12/2026)
// Nhận request HTTP từ trình duyệt -> kiểm tra đầu vào -> gọi xa-hoi.model.js -> trả JSON.
// (Ở Bước 2 sẽ gắn thêm bắn sự kiện Socket.IO realtime ngay khi gửi tin nhắn / lời mời.)
const xaHoiModel = require('../models/xa-hoi.model');

// GET /api/xa-hoi/ban-be -> danh sách bạn bè (kèm tin nhắn cuối, chưa đọc) + lời mời đến/đi
function danhSachBanBe(req, res) {
  const duLieu = xaHoiModel.layDanhSachBanBeVaLoiMoi(req.session.user.id);
  return res.json({ ok: true, ...duLieu });
}

// GET /api/xa-hoi/goi-y -> đề xuất bạn bè theo tựa game / thể loại hay chơi
function goiYBanBe(req, res) {
  const goiY = xaHoiModel.goiYBanBe(req.session.user.id);
  return res.json({ ok: true, goiY });
}

// GET /api/xa-hoi/tim-kiem?q=... -> tìm người chơi theo tên đăng nhập
function timKiem(req, res) {
  const ketQua = xaHoiModel.timNguoiChoi(req.session.user.id, req.query.q);
  return res.json({ ok: true, ketQua });
}

// POST /api/xa-hoi/loi-moi  { userId }
function guiLoiMoi(req, res) {
  const nguoiNhanId = Number(req.body?.userId);
  if (!Number.isInteger(nguoiNhanId) || nguoiNhanId <= 0) {
    return res.status(400).json({ ok: false, loi: 'userId không hợp lệ' });
  }
  const kq = xaHoiModel.guiLoiMoi(req.session.user.id, nguoiNhanId);
  if (!kq.ok) return res.status(kq.status).json({ ok: false, loi: kq.loi });
  return res.status(201).json(kq);
}

// POST /api/xa-hoi/phan-hoi  { userId, chapNhan: true/false }
function phanHoiLoiMoi(req, res) {
  const nguoiGuiId = Number(req.body?.userId);
  if (!Number.isInteger(nguoiGuiId) || nguoiGuiId <= 0 || typeof req.body?.chapNhan !== 'boolean') {
    return res.status(400).json({ ok: false, loi: 'Thiếu userId hoặc chapNhan (true/false)' });
  }
  const kq = xaHoiModel.phanHoiLoiMoi(req.session.user.id, nguoiGuiId, req.body.chapNhan);
  if (!kq.ok) return res.status(kq.status).json({ ok: false, loi: kq.loi });
  return res.json(kq);
}

// DELETE /api/xa-hoi/ban-be/:userId -> hủy kết bạn hoặc rút lại lời mời
function xoaBanBe(req, res) {
  const doiPhuongId = Number(req.params.userId);
  if (!Number.isInteger(doiPhuongId) || doiPhuongId <= 0) {
    return res.status(400).json({ ok: false, loi: 'userId không hợp lệ' });
  }
  return res.json(xaHoiModel.xoaQuanHe(req.session.user.id, doiPhuongId));
}

// GET /api/xa-hoi/tin-nhan/:friendId -> mở hội thoại Messenger với 1 người bạn
function layTinNhan(req, res) {
  const friendId = Number(req.params.friendId);
  if (!Number.isInteger(friendId) || friendId <= 0) {
    return res.status(400).json({ ok: false, loi: 'friendId không hợp lệ' });
  }
  const kq = xaHoiModel.layLichSuTinNhan(req.session.user.id, friendId, { gioiHan: req.query.limit });
  if (!kq.ok) return res.status(kq.status).json({ ok: false, loi: kq.loi });
  return res.json(kq);
}

// POST /api/xa-hoi/tin-nhan/:friendId  { noiDung, loai?, maPhong? }
function guiTinNhan(req, res) {
  const friendId = Number(req.params.friendId);
  if (!Number.isInteger(friendId) || friendId <= 0) {
    return res.status(400).json({ ok: false, loi: 'friendId không hợp lệ' });
  }
  const kq = xaHoiModel.guiTinNhan({
    nguoiGuiId: req.session.user.id,
    nguoiNhanId: friendId,
    noiDung: req.body?.noiDung,
    loai: req.body?.loai,
    maPhong: req.body?.maPhong,
  });
  if (!kq.ok) return res.status(kq.status).json({ ok: false, loi: kq.loi });
  return res.status(201).json(kq);
}

// POST /api/xa-hoi/ghi-choi-game  { gameId } -> ghi nhận người dùng chọn chơi 1 game
function ghiChoiGame(req, res) {
  const gameId = Number(req.body?.gameId);
  if (!Number.isInteger(gameId) || gameId <= 0) {
    return res.status(400).json({ ok: false, loi: 'gameId không hợp lệ' });
  }
  const ok = xaHoiModel.ghiNhanChoiGame(req.session.user.id, gameId);
  if (!ok) return res.status(404).json({ ok: false, loi: 'Không tìm thấy game này' });
  return res.json({ ok: true });
}

module.exports = {
  danhSachBanBe,
  goiYBanBe,
  timKiem,
  guiLoiMoi,
  phanHoiLoiMoi,
  xoaBanBe,
  layTinNhan,
  guiTinNhan,
  ghiChoiGame,
};
