-- Migration 003: 3 bảng của mảng Game (theo du-an/THIET_KE_CSDL.md mục 2b). Người làm: Thăng + Mây (30/11), Thắng làm tiếp seed + API + trang
-- Chỉ tạo CẤU TRÚC. Dữ liệu (game, thể loại) nạp ở migration khác hoặc seed.js.

CREATE TABLE games (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ten TEXT NOT NULL,
  mo_ta TEXT,
  anh_bia TEXT,                 -- đường dẫn /img/..., KHÔNG lưu ảnh vào CSDL
  nha_phat_hanh TEXT,
  nam_phat_hanh INTEGER,
  cau_hinh_toi_thieu TEXT,
  -- ma_chay: "biệt danh" để máy chủ biết bật game nào (vd 'it-takes-two').
  -- CSDL chỉ lưu biệt danh; đường dẫn file .exe khác nhau trên từng máy nên nằm ở code/may-chu-game.json (không lên Git).
  -- NULL = game chỉ để xem thông tin, máy chủ không tự bật được.
  ma_chay TEXT UNIQUE,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);
-- Tìm kiếm theo tên game
CREATE INDEX idx_games_ten ON games (ten);

CREATE TABLE the_loai (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ten TEXT NOT NULL UNIQUE
);

-- Bảng nối nhiều–nhiều: một game nhiều thể loại, một thể loại nhiều game
CREATE TABLE game_the_loai (
  game_id INTEGER NOT NULL REFERENCES games(id) ON DELETE CASCADE,
  the_loai_id INTEGER NOT NULL REFERENCES the_loai(id) ON DELETE CASCADE,
  PRIMARY KEY (game_id, the_loai_id)
);
-- PK bắt đầu bằng game_id nên chiều "thể loại này có game nào" (bộ lọc) cần index riêng
CREATE INDEX idx_game_the_loai_the_loai ON game_the_loai (the_loai_id);
