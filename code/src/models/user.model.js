// Đọc/ghi bảng users trong SQLite. Người làm: Phúc
const db = require('../database/db');

// Tìm 1 người dùng theo tên đăng nhập (lấy cả password_hash để controller so sánh lúc đăng nhập)
function timTheoUsername(username) {
  return db
    .prepare('SELECT id, username, password_hash, created_at FROM users WHERE username = ?')
    .get(username);
}

// Tìm 1 người dùng theo id (KHÔNG lấy password_hash để tránh vô tình gửi mật khẩu ra trình duyệt)
function timTheoId(id) {
  return db
    .prepare('SELECT id, username, created_at FROM users WHERE id = ?')
    .get(id);
}

// Thêm tài khoản mới vào bảng users và trả về id + username vừa tạo
function taoUser(username, passwordHash) {
  const ketQua = db
    .prepare('INSERT INTO users (username, password_hash) VALUES (?, ?)')
    .run(username, passwordHash);

  return {
    id: ketQua.lastInsertRowid,
    username,
  };
}

module.exports = {
  timTheoUsername,
  timTheoId,
  taoUser,
};