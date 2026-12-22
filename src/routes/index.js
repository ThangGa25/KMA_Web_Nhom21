// BẢNG ĐƯỜNG DẪN API: địa chỉ nào -> middleware nào -> hàm nào xử lý.
// Đọc file này là thấy toàn bộ API của hệ thống (chi tiết: docs/kien-truc/API_CONTRACT.md).
const express = require('express');
const { canDangNhap, canVaiTro } = require('../middlewares/xac-thuc');
const authRoutes = require('./auth.routes');
const game = require('../controllers/game.controller');
const phien = require('../controllers/phien.controller');
const toi = require('../controllers/toi.controller');
const tt = require('../controllers/thanh-toan.controller');
const dm = require('../controllers/admin-danh-muc.controller');
const mcg = require('../controllers/admin-may-chu-game.controller');
const gs = require('../controllers/admin-giam-sat.controller');
const { nhanAnh } = require('../utils/tai-anh');
const { gioiHanGhep } = require('../middlewares/gioi-han-ghep');
const db = require('../db/pool');

const api = express.Router();

// ----- Tài khoản -----
api.use('/auth', authRoutes);

// ----- Công khai (không cần đăng nhập) -----
// Kiểm tra sống: dùng cho giám sát/uptime và để công cụ kiểm thử biết server đã sẵn sàng (có thử truy vấn DB)
api.get('/suc-khoe', async (req, res) => {
  await db.query('SELECT 1');
  res.json({ trangThai: 'ok', luc: new Date().toISOString() });
});
api.get('/games', game.danhSach);
api.get('/games/the-loai', game.theLoai);
api.get('/games/:id', game.chiTiet);
api.get('/goi-gio', tt.dsGoiGio);
// Agent đổi mã ghép (dùng 1 lần) lấy khóa máy; có giới hạn riêng theo yêu cầu thất bại
api.post('/may-chu/doi-ma-ghep', gioiHanGhep, mcg.doiMaGhep);

// ----- Thanh toán -----
api.post('/thanh-toan/tao-don', canDangNhap, tt.taoDon);
api.get('/thanh-toan/don/:maDon', canDangNhap, tt.xemDon);
api.get('/thanh-toan/ket-qua', tt.ketQuaTraVe); // cổng chuyển trình duyệt về (tin nhờ CHỮ KÝ, không cần đăng nhập)
api.get('/thanh-toan/ipn', tt.ipn);             // cổng gọi server-server (tin nhờ CHỮ KÝ)
api.get('/cong-mo-phong/kiem-tra', tt.congKiemTra);
api.post('/cong-mo-phong/xac-nhan', tt.congXacNhan);
// POST /thanh-toan/sepay-webhook: gắn trong app.js, TRƯỚC giới hạn tần suất /api (có bộ đếm riêng, xem gioi-han.js)

// ----- Phiên chơi (người chơi đã đăng nhập) -----
api.post('/phien', canDangNhap, phien.xinChoi);
api.get('/phien/hien-tai', canDangNhap, phien.hienTai);
api.get('/phien/:id', canDangNhap, phien.xem);
api.post('/phien/:id/ket-thuc', canDangNhap, phien.ketThuc);
api.get('/phien/:id/ice', canDangNhap, phien.ice);

// ----- Lịch sử của tôi -----
api.get('/toi/phien', canDangNhap, toi.lichSuPhien);
api.get('/toi/so-cai', canDangNhap, toi.soCai);
api.get('/toi/don-hang', canDangNhap, toi.donHang);
api.get('/toi/thong-ke', canDangNhap, toi.thongKe);

// ----- Quản trị: mọi đường dẫn /admin/... phải đăng nhập + vai admin -----
const admin = express.Router();
admin.use(canDangNhap, canVaiTro('admin'));
admin.get('/thong-ke', gs.thongKe);
admin.get('/games', dm.dsGame);
admin.post('/games', dm.themGame);
admin.put('/games/:id', dm.suaGame);
admin.post('/games/:id/anh-bia', nhanAnh, dm.taiAnhBia);
admin.get('/may-chu', dm.dsMayChu);
admin.post('/may-chu', dm.themMayChu);
admin.put('/may-chu/:id', dm.suaMayChu);
admin.post('/may-chu/:id/cap-lai-khoa', dm.capLaiKhoa);
admin.delete('/may-chu/:id', dm.xoaMayChu);
admin.get('/may-chu/:id', mcg.chiTietMayChu);
admin.put('/may-chu/:id/game/:gameId', mcg.ganGame);
admin.delete('/may-chu/:id/game/:gameId', mcg.goGan);
admin.post('/may-chu/:id/quet-lai', mcg.quetLai);
admin.put('/may-chu/:id/ma-hoa', mcg.datMaHoa);
admin.get('/goi-gio', dm.dsGoi);
admin.post('/goi-gio', dm.themGoi);
admin.put('/goi-gio/:id', dm.suaGoi);
admin.get('/nguoi-dung', gs.dsNguoiDung);
admin.put('/nguoi-dung/:id/trang-thai', gs.doiTrangThaiNguoiDung);
admin.get('/phien', gs.dsPhien);
admin.post('/phien/:id/ket-thuc', gs.ketThucCuongBuc);
admin.get('/nhat-ky', gs.dsNhatKy);
admin.get('/don-hang', gs.dsDonHang);
admin.post('/don-hang/:maDon/xac-nhan-da-nhan-tien', tt.adminXacNhanDon);
api.use('/admin', admin);

module.exports = api;
