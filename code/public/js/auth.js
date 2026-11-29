// Gửi form đăng ký / đăng nhập lên API. Người làm: Phúc

// Hàm dùng chung để hiện thông báo (màu xanh nếu thành công, màu đỏ nếu lỗi)
function hienThongBao(noiDung, laLoi = false) {
  const theThongBao = document.getElementById('thong-bao');
  if (!theThongBao) return;
  theThongBao.textContent = noiDung;
  theThongBao.style.color = laLoi ? 'crimson' : 'green';
}

// Chỉ gắn sự kiện nếu đang đứng ở trang có form đăng ký
// (vì bước sau login.html cũng dùng chung file auth.js này nhưng không có form-dang-ky)
const formDangKy = document.getElementById('form-dang-ky');

if (formDangKy) {
  formDangKy.addEventListener('submit', async (e) => {
    // Chặn hành vi tải lại trang mặc định của form HTML
    e.preventDefault();

    const username = document.getElementById('username').value.trim();
    const password = document.getElementById('password').value;
    const confirmPassword = document.getElementById('confirm-password').value;

    // Kiểm tra nhanh phía trình duyệt trước khi gửi lên server
    if (password !== confirmPassword) {
      hienThongBao('Mật khẩu nhập lại không khớp', true);
      return;
    }

    hienThongBao('Đang xử lý...');

    try {
      const res = await fetch('/api/auth/dang-ky', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password }),
      });

      const data = await res.json();

      if (!data.ok) {
        hienThongBao(data.loi || 'Đăng ký thất bại', true);
        return;
      }

      hienThongBao(`Đăng ký thành công tài khoản "${data.user.username}"! Bạn có thể bấm Đăng nhập.`);
      formDangKy.reset(); // Xóa trắng các ô nhập sau khi đăng ký xong
    } catch (err) {
      hienThongBao('Không kết nối được tới server', true);
    }
  });
}
// Chỉ gắn sự kiện nếu đang đứng ở trang có form đăng nhập
const formDangNhap = document.getElementById('form-dang-nhap');

if (formDangNhap) {
  formDangNhap.addEventListener('submit', async (e) => {
    e.preventDefault();

    const username = document.getElementById('username').value.trim();
    const password = document.getElementById('password').value;

    hienThongBao('Đang đăng nhập...');

    try {
      const res = await fetch('/api/auth/dang-nhap', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password }),
      });

      const data = await res.json();

      if (!data.ok) {
        hienThongBao(data.loi || 'Đăng nhập thất bại', true);
        return;
      }

      hienThongBao(`Xin chào ${data.user.username}! Đang chuyển trang...`);

      // Chờ 0.8 giây để người dùng kịp nhìn thông báo xanh rồi chuyển về trang chủ
      setTimeout(() => {
        window.location.href = '/';
      }, 800);
    } catch (err) {
      hienThongBao('Không kết nối được tới server', true);
    }
  });
}
// Tự kiểm tra xem người dùng có đang đăng nhập không để hiện tên + nút Đăng xuất
// (Dùng chung cho mọi trang có thẻ id="khu-tai-khoan", kể cả menu của Thắng sau này)
async function hienTrangThaiTaiKhoan() {
  const khuTaiKhoan = document.getElementById('khu-tai-khoan');
  if (!khuTaiKhoan) return;

  try {
    const res = await fetch('/api/auth/me');
    if (!res.ok) {
      // Chưa đăng nhập (server trả 401) -> giữ trống
      khuTaiKhoan.textContent = '';
      return;
    }

    const data = await res.json();
    if (!data.ok || !data.user) return;

    // Dựng phần hiển thị bằng createElement + textContent để an toàn (chống XSS)
    khuTaiKhoan.textContent = '';

    const chuTen = document.createElement('span');
    chuTen.textContent = `Đang đăng nhập: ${data.user.username} `;

    const nutDangXuat = document.createElement('button');
    nutDangXuat.type = 'button';
    nutDangXuat.textContent = 'Đăng xuất';

    // Khi bấm nút Đăng xuất -> gọi API xóa session trên server và cookie trên trình duyệt
    nutDangXuat.addEventListener('click', async () => {
      try {
        const resOut = await fetch('/api/auth/dang-xuat', { method: 'POST' });
        const dataOut = await resOut.json();

        if (!dataOut.ok) {
          hienThongBao(dataOut.loi || 'Đăng xuất thất bại', true);
          return;
        }

        khuTaiKhoan.textContent = '';
        hienThongBao('Đã đăng xuất thành công');
      } catch (err) {
        hienThongBao('Không kết nối được tới server', true);
      }
    });

    khuTaiKhoan.appendChild(chuTen);
    khuTaiKhoan.appendChild(nutDangXuat);
  } catch (err) {
    // Nếu server tạm mất kết nối thì bỏ qua, không làm hỏng form
  }
}

// Gọi ngay khi trang vừa tải xong
hienTrangThaiTaiKhoan();