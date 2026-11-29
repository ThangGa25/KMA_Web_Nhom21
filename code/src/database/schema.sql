-- Lệnh tạo bảng users, games (lich_su_choi để sau 03/12). Người làm: Phúc (users) + Thắng (games)

-- Bảng lưu tài khoản người dùng (Người làm: Phúc)
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- TODO Thắng: thêm lệnh CREATE TABLE IF NOT EXISTS games (...) ở dưới đây