-- Migration 003: tạo 3 bảng quản lý game và thể loại (games, the_loai, game_the_loai).
-- Người làm: Thắng (theo THIET_KE_CSDL.md mục 2b)

CREATE TABLE games (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  slug TEXT NOT NULL UNIQUE,             -- tên không dấu dùng trên URL, vd: genshin-impact
  ten TEXT NOT NULL,                     -- tên hiển thị, vd: Genshin Impact
  mo_ta TEXT,
  mo_ta_chi_tiet TEXT,                   -- đoạn giới thiệu đầy đủ nhiều đoạn
  anh_bia TEXT,                          -- đường dẫn ảnh trong public/img/, vd: /img/genshin.jpg
  nha_phat_hanh TEXT,
  nha_phat_trien TEXT,
  nam_phat_hanh INTEGER,
  cau_hinh_toi_thieu TEXT,
  do_tuoi TEXT DEFAULT '12+',
  dieu_khien TEXT DEFAULT 'Bàn phím & Chuột',
  che_do_choi TEXT DEFAULT 'Chơi đơn',
  cua_hang TEXT DEFAULT 'Chính thức',
  trang_chu_url TEXT,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Index tên game để tìm kiếm theo tên nhanh hơn
CREATE INDEX idx_games_ten ON games (ten);

CREATE TABLE the_loai (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ma TEXT NOT NULL UNIQUE,               -- mã cố định để code lọc (khớp ?genre=... trên menu), vd: fps
  ten TEXT NOT NULL UNIQUE               -- tên tiếng Việt hiển thị, vd: Bắn súng FPS
);

-- Bảng nối nhiều-nhiều giữa games và the_loai (một game có nhiều thể loại và ngược lại)
CREATE TABLE game_the_loai (
  game_id INTEGER NOT NULL REFERENCES games(id) ON DELETE CASCADE,
  the_loai_id INTEGER NOT NULL REFERENCES the_loai(id) ON DELETE CASCADE,
  PRIMARY KEY (game_id, the_loai_id)
);

-- PK ghép (game_id, the_loai_id) chỉ tối ưu chiều tìm theo game_id;
-- cần index riêng cho the_loai_id để lọc "tất cả game thuộc thể loại X" nhanh.
CREATE INDEX idx_game_the_loai_the_loai_id ON game_the_loai (the_loai_id);
