// Xử lý đăng ký / đăng nhập / đăng xuất (kiểm tra dữ liệu, gọi model, trả kết quả). Người làm: Phúc
const bcrypt = require('bcrypt');
const User = require('../models/user.model');

// Số vòng băm của bcrypt (10 là mức chuẩn: đủ an toàn mà server chạy vẫn nhanh)
const SO_VONG_BAM = 10;

// Xử lý POST /api/auth/dang-ky
async function dangKy(req, res) {
  try {
    // Lấy dữ liệu JSON từ trình duyệt gửi lên (req.body đã được express.json() đọc sẵn)
    const username = (req.body?.username || '').trim();
    const password = req.body?.password || '';

    // 1. Kiểm tra dữ liệu đầu vào
    if (username.length < 3) {
      return res.status(400).json({ ok: false, loi: 'Tên đăng nhập cần ít nhất 3 ký tự' });
    }
    if (password.length < 6) {
      return res.status(400).json({ ok: false, loi: 'Mật khẩu cần ít nhất 6 ký tự' });
    }

    // 2. Kiểm tra tên đăng nhập đã có người dùng chưa
    const daTonTai = User.timTheoUsername(username);
    if (daTonTai) {
      return res.status(409).json({ ok: false, loi: 'Tên đăng nhập đã tồn tại' });
    }

    // 3. Băm mật khẩu bằng bcrypt (dùng await vì băm tốn vài chục mili-giây)
    const passwordHash = await bcrypt.hash(password, SO_VONG_BAM);

    // 4. Lưu vào SQLite qua Model và trả về thông tin an toàn (không trả password_hash)
    const userMoi = User.taoUser(username, passwordHash);
    return res.status(201).json({ ok: true, user: userMoi });
  } catch (err) {
    console.error('Lỗi đăng ký:', err);
    return res.status(500).json({ ok: false, loi: 'Lỗi server khi đăng ký' });
  }
}

module.exports = {
  dangKy,
};

// Xử lý POST /api/auth/dang-nhap
async function dangNhap(req, res) {
  try {
    const username = (req.body?.username || '').trim();
    const password = req.body?.password || '';

    if (!username || !password) {
      return res.status(400).json({ ok: false, loi: 'Vui lòng nhập đầy đủ tên đăng nhập và mật khẩu' });
    }

    // 1. Tìm tài khoản trong SQLite theo username
    const user = User.timTheoUsername(username);
    if (!user) {
      return res.status(401).json({ ok: false, loi: 'Tài khoản không tồn tại' });
    }

    // 2. So sánh mật khẩu người dùng gõ với chuỗi password_hash lưu trong database
    const dungMatKhau = await bcrypt.compare(password, user.password_hash);
    if (!dungMatKhau) {
      return res.status(401).json({ ok: false, loi: 'Sai mật khẩu' });
    }

    // 3. Lưu thông tin cơ bản (KHÔNG lưu password_hash) vào session trên server
    req.session.user = {
      id: user.id,
      username: user.username,
    };

    return res.json({ ok: true, user: req.session.user });
  } catch (err) {
    console.error('Lỗi đăng nhập:', err);
    return res.status(500).json({ ok: false, loi: 'Lỗi server khi đăng nhập' });
  }
}

// Xử lý GET /api/auth/me (trả về tài khoản đang đăng nhập)
function layThongTinToi(req, res) {
  // Dùng timTheoId trong model (hàm này cố tình bỏ cột password_hash cho an toàn)
  const user = User.timTheoId(req.session.user.id);
  if (!user) {
    return res.status(401).json({ ok: false, loi: 'Phiên đăng nhập không còn hợp lệ' });
  }
  return res.json({ ok: true, user });
}

// Xử lý POST /api/auth/dang-xuat
function dangXuat(req, res) {
  // Xóa phiên làm việc trong bộ nhớ server
  req.session.destroy((err) => {
    if (err) {
      console.error('Lỗi đăng xuất:', err);
      return res.status(500).json({ ok: false, loi: 'Lỗi server khi đăng xuất' });
    }

    // Xóa luôn cookie connect.sid trên trình duyệt
    res.clearCookie('connect.sid');
    return res.json({ ok: true, thongBao: 'Đã đăng xuất thành công' });
  });
}

module.exports = {
  dangKy,
  dangNhap,
  layThongTinToi,
  dangXuat,
};