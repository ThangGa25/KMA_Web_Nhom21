// Địa chỉ API tài khoản: /api/auth/dang-ky, /dang-nhap, /dang-xuat. Người làm: Phúc
const express = require('express');
const router = express.Router();
const authController = require('../controllers/auth.controller');
const { yeuCauDangNhap } = require('../middlewares/auth.middleware');

router.post('/dang-ky', authController.dangKy);
router.post('/dang-nhap', authController.dangNhap);
router.post('/dang-xuat', authController.dangXuat);

// Gắn yeuCauDangNhap đứng chắn trước layThongTinToi: chưa đăng nhập là bị chặn 401 ngay
router.get('/me', yeuCauDangNhap, authController.layThongTinToi);

module.exports = router;