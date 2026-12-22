// PHIÊN CHƠI (phía người chơi): xin chơi, xem trạng thái, thoát, lấy cấu hình ICE
const kiemTra = require('../utils/kiem-tra');
const { LoiHttp } = require('../utils/loi-http');
const dieuPhoi = require('../services/dieu-phoi');
const turn = require('../services/turn');

// POST /api/phien  { gameId }
async function xinChoi(req, res) {
  const gameId = kiemTra.id(req.body.gameId);
  const phien = await dieuPhoi.xinChoi(req.nguoiDung, gameId);
  res.status(201).json({ phien });
}

// GET /api/phien/hien-tai – phiên chưa xong của tôi (hoặc null)
async function hienTai(req, res) {
  res.json({ phien: await dieuPhoi.phienHienTai(req.nguoiDung.id) });
}

// GET /api/phien/:id
async function xem(req, res) {
  const { moTa } = await dieuPhoi.layPhien(kiemTra.id(req.params.id), req.nguoiDung);
  res.json({ phien: moTa });
}

// POST /api/phien/:id/ket-thuc – thoát game / rời hàng chờ
async function ketThuc(req, res) {
  const phien = await dieuPhoi.roiPhien(kiemTra.id(req.params.id), req.nguoiDung);
  res.json({ phien });
}

// GET /api/phien/:id/ice – cấu hình STUN/TURN (TURN credential tạm thời) cho CHỦ PHIÊN đang được cấp máy
async function ice(req, res) {
  const { dong } = await dieuPhoi.layPhien(kiemTra.id(req.params.id), req.nguoiDung);
  if (dong.nguoi_dung_id !== req.nguoiDung.id) throw new LoiHttp(404, 'Không tìm thấy phiên chơi');
  if (!['dang_khoi_dong', 'dang_choi'].includes(dong.trang_thai)) throw new LoiHttp(409, 'Phiên chưa được cấp máy hoặc đã kết thúc');
  res.set('Cache-Control', 'no-store');
  res.json(turn.layCauHinhIce(`nd-${req.nguoiDung.id}`));
}

module.exports = { xinChoi, hienTai, xem, ketThuc, ice };
