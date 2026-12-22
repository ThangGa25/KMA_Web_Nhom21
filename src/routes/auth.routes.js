// Đường dẫn /api/auth/...
const express = require('express');
const c = require('../controllers/auth.controller');
const { canDangNhap } = require('../middlewares/xac-thuc');
const { gioiHanDangNhap } = require('../middlewares/gioi-han');
const { LoiHttp } = require('../utils/loi-http');

const router = express.Router();

// Các đường dẫn dùng cookie (làm mới, đăng xuất): chỉ nhận yêu cầu từ chính trang web mình (kiểm tra Origin),
// thêm một lớp chống CSRF bên cạnh cookie SameSite=Strict.
function cungNguonGoc(req, res, next) {
  const nguonGoc = req.get('origin');
  if (nguonGoc && nguonGoc !== `${req.protocol}://${req.get('host')}`) {
    return next(new LoiHttp(403, 'Yêu cầu không hợp lệ'));
  }
  next();
}

router.post('/dang-ky', gioiHanDangNhap, c.dangKy);
router.post('/dang-nhap', gioiHanDangNhap, c.dangNhap);
router.post('/lam-moi', cungNguonGoc, c.lamMoi);
router.post('/dang-xuat', cungNguonGoc, c.dangXuat);
router.get('/toi', canDangNhap, c.toi);
router.put('/toi', canDangNhap, c.suaThongTin);
router.post('/doi-mat-khau', canDangNhap, c.doiMatKhau);

module.exports = router;
