// ĐĂNG NHẬP + ĐĂNG KÝ (2 trang dùng chung file này; trang nào có form nào thì xử lý form đó)
Khung.veMenu('');

// Sau khi đăng nhập: quay lại trang đang xem dở (?tiep=/choi.html...). Chỉ nhận đường dẫn nội bộ bắt đầu bằng "/"
// (chặn "open redirect" kiểu ?tiep=https://trang-lua-dao.com hoặc ?tiep=/\trang-lua-dao.com)
// Cách chắc nhất: để trình duyệt tự phân tích địa chỉ, rồi kiểm tra nó vẫn cùng tên miền với trang này.
function diTiep(nguoiDung) {
  const tiep = new URLSearchParams(location.search).get('tiep');
  let dich = null;
  if (tiep && tiep.startsWith('/')) {
    try {
      const url = new URL(tiep, location.origin);
      // Dùng nguyên url.href (đã kèm tên miền của mình). KHÔNG ghép lại từ pathname: "/.//trang-la/x"
      // chuẩn hóa thành pathname "//trang-la/x", gán vào location lại thành link sang trang khác (rà soát vòng 2).
      if (url.origin === location.origin) dich = url.href;
    } catch {
      dich = null;
    }
  }
  location.href = dich || (nguoiDung.vaiTro === 'admin' ? '/admin.html' : '/thu-vien.html');
}

const formDangNhap = document.getElementById('form-dang-nhap');
if (formDangNhap) {
  formDangNhap.addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = formDangNhap.email.value.trim();
    const matKhau = formDangNhap.matKhau.value;
    if (!email || !matKhau) return Khung.baoLoiForm(formDangNhap, 'Vui lòng nhập email và mật khẩu');
    const nut = formDangNhap.querySelector('button[type=submit]');
    try {
      const kq = await Khung.khiBam(nut, () => Api.goi('/api/auth/dang-nhap', { phuongThuc: 'POST', duLieu: { email, matKhau } }), 'Đang đăng nhập...');
      Api.luuDangNhap(kq);
      diTiep(kq.nguoiDung);
    } catch (err) {
      Khung.baoLoiForm(formDangNhap, err.message);
    }
  });
}

const formDangKy = document.getElementById('form-dang-ky');
if (formDangKy) {
  formDangKy.addEventListener('submit', async (e) => {
    e.preventDefault();
    const hoTen = formDangKy.hoTen.value.trim();
    const email = formDangKy.email.value.trim();
    const matKhau = formDangKy.matKhau.value;
    // Kiểm tra sơ bộ ở trình duyệt cho nhanh; server vẫn kiểm tra lại (không tin trình duyệt)
    if (hoTen.length < 2) return Khung.baoLoiForm(formDangKy, 'Họ tên phải có ít nhất 2 ký tự');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return Khung.baoLoiForm(formDangKy, 'Email không hợp lệ');
    if (matKhau.length < 8 || !/[A-Za-z]/.test(matKhau) || !/\d/.test(matKhau)) {
      return Khung.baoLoiForm(formDangKy, 'Mật khẩu phải dài ít nhất 8 ký tự, có cả chữ và số');
    }
    if (matKhau !== document.getElementById('nhap-lai').value) return Khung.baoLoiForm(formDangKy, 'Hai mật khẩu không khớp');
    const nut = formDangKy.querySelector('button[type=submit]');
    try {
      const kq = await Khung.khiBam(nut, () => Api.goi('/api/auth/dang-ky', { phuongThuc: 'POST', duLieu: { hoTen, email, matKhau } }), 'Đang tạo tài khoản...');
      Api.luuDangNhap(kq);
      location.href = '/goi-gio.html?moi=1';
    } catch (err) {
      Khung.baoLoiForm(formDangKy, err.message);
    }
  });
}
