-- Migration 008: Mảng Xã hội (Kết bạn, Gợi ý theo game hay chơi) & Chat kiểu Messenger (QD-16).
-- Người làm: Phúc + Mây (10/12/2026)

-- 1. Bảng đếm người dùng hay chơi game nào (phục vụ đề xuất bạn bè cùng gu game)
CREATE TABLE lich_su_choi_game (
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  game_id INTEGER NOT NULL REFERENCES games(id) ON DELETE CASCADE,
  so_lan INTEGER NOT NULL DEFAULT 1 CHECK (so_lan >= 1),
  lan_cuoi DATETIME DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id, game_id)
);
-- PK bắt đầu bằng user_id -> tra "mình hay chơi game gì" đã nhanh;
-- chiều ngược "ai khác cũng chơi game_id này" cần index riêng:
CREATE INDEX idx_lich_su_choi_game_id ON lich_su_choi_game (game_id);

-- 2. Bảng quan hệ kết bạn giữa 2 tài khoản
-- nguoi_gui_id: người bấm "Kết bạn" (chỉ người nhận mới được bấm "Chấp nhận")
CREATE TABLE ket_ban (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  nguoi_gui_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  nguoi_nhan_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  trang_thai TEXT NOT NULL DEFAULT 'cho_duyet' CHECK (trang_thai IN ('cho_duyet', 'ban_be')),
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  CHECK (nguoi_gui_id <> nguoi_nhan_id) -- không thể tự kết bạn với chính mình
);
-- Chặn tạo 2 dòng ngược chiều cho cùng 1 cặp người (vd (1,2) rồi lại (2,1)):
CREATE UNIQUE INDEX idx_ket_ban_cap_duy_nhat ON ket_ban (
  MIN(nguoi_gui_id, nguoi_nhan_id),
  MAX(nguoi_gui_id, nguoi_nhan_id)
);
CREATE INDEX idx_ket_ban_nguoi_gui ON ket_ban (nguoi_gui_id, trang_thai);
CREATE INDEX idx_ket_ban_nguoi_nhan ON ket_ban (nguoi_nhan_id, trang_thai);

-- 3. Bảng tin nhắn 1-1 kiểu Messenger (lưu cả thẻ mời vào xem stream ở bước sau)
CREATE TABLE tin_nhan (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  nguoi_gui_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  nguoi_nhan_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  noi_dung TEXT NOT NULL,
  -- 'van_ban': tin nhắn chữ bình thường; 'moi_xem': thẻ mời bạn bấm vào xem stream
  loai TEXT NOT NULL DEFAULT 'van_ban' CHECK (loai IN ('van_ban', 'moi_xem')),
  ma_phong TEXT, -- mã phòng 6 ký tự khi loai = 'moi_xem'
  da_doc INTEGER NOT NULL DEFAULT 0 CHECK (da_doc IN (0, 1)),
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  CHECK (nguoi_gui_id <> nguoi_nhan_id)
);
-- Mở khung chat giữa A và B -> lấy 50 tin gần nhất theo cặp (nhỏ, lớn) + thứ tự id mà không quét cả bảng
CREATE INDEX idx_tin_nhan_hoi_thoai ON tin_nhan (
  MIN(nguoi_gui_id, nguoi_nhan_id),
  MAX(nguoi_gui_id, nguoi_nhan_id),
  id
);
-- Đếm nhanh số tin nhắn chưa đọc cho chấm đỏ thông báo
CREATE INDEX idx_tin_nhan_chua_doc ON tin_nhan (nguoi_nhan_id, da_doc);
