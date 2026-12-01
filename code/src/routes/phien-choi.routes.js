// Địa chỉ API phiên chơi ở MÁY TRUNG TÂM (người chơi gọi). Người làm: Thăng + Mây (30/11)
const express = require('express');
const { yeuCauDangNhap } = require('../middlewares/auth.middleware');
const ctrl = require('../controllers/phien-choi.controller');

const router = express.Router();

// Tất cả đều phải đăng nhập
router.get('/games', yeuCauDangNhap, ctrl.danhSachGame);
router.post('/', yeuCauDangNhap, ctrl.batDau);
router.get('/:id', yeuCauDangNhap, ctrl.trangThai);
router.post('/:id/ket-thuc', yeuCauDangNhap, ctrl.ketThuc);

module.exports = router;
