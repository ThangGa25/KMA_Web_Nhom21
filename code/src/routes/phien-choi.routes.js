// Địa chỉ API phiên chơi (máy chủ tự bật game). Người làm: Thăng + Mây (30/11)
const express = require('express');
const { yeuCauDangNhap } = require('../middlewares/auth.middleware');
const ctrl = require('../controllers/phien-choi.controller');

const router = express.Router();

// Người chơi: phải đăng nhập
router.get('/games', yeuCauDangNhap, ctrl.danhSachGame);
router.post('/', yeuCauDangNhap, ctrl.batDau);
router.get('/:id', yeuCauDangNhap, ctrl.trangThai);

// Trình duyệt máy chủ: KHÔNG có đăng nhập, chứng minh bằng "vé" (controller tự kiểm)
router.post('/:id/bao-cao', ctrl.baoCao);
// Kết thúc: người chơi (cookie đăng nhập) hoặc trình duyệt máy chủ (vé)
router.post('/:id/ket-thuc', ctrl.ketThuc);

module.exports = router;
