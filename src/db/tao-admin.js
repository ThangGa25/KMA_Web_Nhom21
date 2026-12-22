// ADMIN ĐẦU TIÊN CHO PRODUCTION: dữ liệu mẫu có tài khoản admin với mật khẩu công khai nên production KHÔNG nạp.
// Thay vào đó: khi CSDL chưa có người dùng nào và có ADMIN_EMAIL + ADMIN_MAT_KHAU (>= 12 ký tự) thì tạo đúng 1 admin.
// Dùng được trên cPanel không có Terminal. Xong việc nhớ XÓA ADMIN_MAT_KHAU khỏi biến môi trường.
const bcrypt = require('bcryptjs');
const db = require('./pool');

async function taoAdminDauTien(env = process.env) {
  const email = String(env.ADMIN_EMAIL || '').trim().toLowerCase();
  const matKhau = String(env.ADMIN_MAT_KHAU || '');
  if (!email && !matKhau) return { daTao: false, lyDo: 'Không đặt ADMIN_EMAIL / ADMIN_MAT_KHAU' };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 190) return { daTao: false, lyDo: 'ADMIN_EMAIL không phải địa chỉ email hợp lệ' };
  if (matKhau.length < 12) return { daTao: false, lyDo: 'ADMIN_MAT_KHAU phải dài ít nhất 12 ký tự' };
  if (/doi-ngay|change-me|Admin@2026/i.test(matKhau)) return { daTao: false, lyDo: 'ADMIN_MAT_KHAU đang là giá trị mẫu' };
  const [{ so }] = await db.query('SELECT COUNT(*) AS so FROM nguoi_dung');
  if (so) return { daTao: false, lyDo: 'CSDL đã có người dùng, không tạo thêm admin' };
  const maBam = await bcrypt.hash(matKhau, 10);
  await db.query("INSERT INTO nguoi_dung (email, ho_ten, mat_khau_bam, vai_tro) VALUES (?, 'Quản trị viên', ?, 'admin')", [email, maBam]);
  return { daTao: true, lyDo: `Đã tạo admin ${email}` };
}

module.exports = { taoAdminDauTien };
