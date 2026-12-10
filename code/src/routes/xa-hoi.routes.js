// Đường dẫn API Xã hội & Chat kiểu Messenger: /api/xa-hoi/*. Người làm: Phúc + Mây (10/12/2026)
// Tất cả đều yêu cầu đăng nhập (dùng lại middleware yeuCauDangNhap của Phúc).
const express = require('express');
const router = express.Router();
const { yeuCauDangNhap } = require('../middlewares/auth.middleware');
const xaHoiController = require('../controllers/xa-hoi.controller');

router.use(yeuCauDangNhap);

router.get('/ban-be', xaHoiController.danhSachBanBe);
router.get('/goi-y', xaHoiController.goiYBanBe);
router.get('/tim-kiem', xaHoiController.timKiem);

router.post('/loi-moi', xaHoiController.guiLoiMoi);
router.post('/phan-hoi', xaHoiController.phanHoiLoiMoi);
router.delete('/ban-be/:userId', xaHoiController.xoaBanBe);

router.get('/tin-nhan/:friendId', xaHoiController.layTinNhan);
router.post('/tin-nhan/:friendId', xaHoiController.guiTinNhan);

router.post('/ghi-choi-game', xaHoiController.ghiChoiGame);

module.exports = router;
