// Nhận yêu cầu HTTP về phiên chơi, gọi bộ điều phối, trả JSON. Người làm: Thăng + Mây (30/11)
const dieuPhoi = require('../services/dieu-phoi');

// Bọc mọi hàm: lỗi có status (409 bận, 404 không có game...) thì trả đúng mã đó, lỗi khác thì 500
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

// GET /api/phien-choi/games -> game máy chủ này bật được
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

// GET /api/phien-choi/:id -> { trangThai, maPhong, loi }
const trangThai = boc((req, res) => {
  res.json({ ok: true, ...dieuPhoi.layTrangThai(req.params.id, req.session.user.id) });
});

// POST /api/phien-choi/:id/bao-cao  { ve, maPhong } hoặc { ve, loi } — chỉ trình duyệt máy chủ gọi
const baoCao = boc((req, res) => {
  const { ve, maPhong, loi } = req.body || {};
  dieuPhoi.nhanBaoCao(req.params.id, ve, { maPhong, loi });
  res.json({ ok: true });
});

// POST /api/phien-choi/:id/ket-thuc  — người chơi (có đăng nhập) hoặc trình duyệt máy chủ (có vé)
const ketThuc = boc((req, res) => {
  dieuPhoi.ketThuc(req.params.id, { userId: req.session?.user?.id, ve: req.body?.ve });
  res.json({ ok: true });
});

module.exports = { danhSachGame, batDau, trangThai, baoCao, ketThuc };
