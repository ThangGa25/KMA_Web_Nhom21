// Địa chỉ API tài khoản: /api/auth/dang-ky, /dang-nhap, /dang-xuat. Người làm: Phúc
const express = require('express');
const router = express.Router();
const authController = require('../controllers/auth.controller');

// Khi trình duyệt gửi yêu cầu POST tới /api/auth/dang-ky -> gọi hàm dangKy
router.post('/dang-ky', authController.dangKy);

module.exports = router;