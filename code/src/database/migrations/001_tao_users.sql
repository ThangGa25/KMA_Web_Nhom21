-- Migration 001: bảng tài khoản. Người làm: Phúc (chuyển từ schema.sql cũ sang đây ngày 30/11)
-- Giữ "IF NOT EXISTS" vì máy các bạn đã có sẵn bảng users từ trước khi có migration.
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);
