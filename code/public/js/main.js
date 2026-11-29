// Menu dùng chung mọi trang. Người làm: Thắng (menu). Kiểm tra đăng nhập: Phúc, nằm trong auth.js

// Tô sáng mục menu ứng với trang đang mở.
// Ví dụ đang ở /pages/games.html thì link "Thư viện game" được thêm class "dang-mo" (CSS tô xanh).
const duongDanHienTai = window.location.pathname;   // phần sau tên miền, vd "/pages/games.html"

document.querySelectorAll('.menu a').forEach((link) => {
  // link.pathname: đường dẫn mà link này trỏ tới
  // Trang chủ có thể là "/" hoặc "/index.html", coi như nhau
  const laTrangChu = link.pathname === '/' &&
    (duongDanHienTai === '/' || duongDanHienTai === '/index.html');

  if (link.pathname === duongDanHienTai || laTrangChu) {
    link.classList.add('dang-mo');
  }
});
