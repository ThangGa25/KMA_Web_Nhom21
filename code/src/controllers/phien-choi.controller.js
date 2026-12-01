// Nhận yêu cầu HTTP về phiên chơi, gọi bộ điều phối trung tâm, trả JSON. Người làm: Thăng + Mây (30/11)
// Báo cáo mã phòng của trình duyệt máy chủ giờ gửi tới MÁY CHỦ GAME (src/may-chu-game.js), không qua đây (mức 2).
const dieuPhoi = require('../services/dieu-phoi');

// Bọc mọi hàm: lỗi có status (409 hết máy, 404 không có game...) thì trả đúng mã đó, lỗi khác thì 500
function boc(xuLy) {
  return (req, res) => {
    try {
      xuLy(req, res);
    } catch (err) {
      if (!err.status) console.error(err);
      res.status(err.status || 500).json({ ok: false, loi: err.loi || 'Lỗi máy chủ' });
    }
  };
}

// GET /api/phien-choi/games -> game có ít nhất 1 máy chủ game đang kết nối, kèm số máy rảnh
const danhSachGame = boc((req, res) => {
  res.json({ ok: true, games: dieuPhoi.layGameChoiDuoc() });
});

// POST /api/phien-choi  { gameId } -> { phienId }
const batDau = boc((req, res) => {
  const gameId = Number(req.body?.gameId);
  if (!Number.isInteger(gameId)) return res.status(400).json({ ok: false, loi: 'Thiếu gameId' });
  const phien = dieuPhoi.batDau(req.session.user, gameId);
  res.status(201).json({ ok: true, phienId: phien.id });
});

// GET /api/phien-choi/:id -> { trangThai, maPhong, loi, cheDoChuot, tenMayChu }
const trangThai = boc((req, res) => {
  res.json({ ok: true, ...dieuPhoi.layTrangThai(req.params.id, req.session.user.id) });
});

// POST /api/phien-choi/:id/ket-thuc — người chơi bấm Thoát
const ketThuc = boc((req, res) => {
  dieuPhoi.ketThuc(req.params.id, req.session.user.id);
  res.json({ ok: true });
});

module.exports = { danhSachGame, batDau, trangThai, ketThuc };
