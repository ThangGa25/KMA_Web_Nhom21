-- Migration 006: bổ sung cột chi tiết cho games (slug, mô tả đầy đủ, độ tuổi, điều khiển, trang chủ)
-- và cột ma cho the_loai. Người làm: Thắng (tiếp nối 003-005 trên main)

ALTER TABLE games ADD COLUMN slug TEXT;
ALTER TABLE games ADD COLUMN mo_ta_chi_tiet TEXT;
ALTER TABLE games ADD COLUMN nha_phat_trien TEXT;
ALTER TABLE games ADD COLUMN do_tuoi TEXT DEFAULT '12+';
ALTER TABLE games ADD COLUMN dieu_khien TEXT DEFAULT 'Bàn phím & Chuột';
ALTER TABLE games ADD COLUMN che_do_choi TEXT DEFAULT 'Chơi đơn';
ALTER TABLE games ADD COLUMN cua_hang TEXT DEFAULT 'Chính thức';
ALTER TABLE games ADD COLUMN trang_chu_url TEXT;

CREATE UNIQUE INDEX idx_games_slug ON games (slug);

ALTER TABLE the_loai ADD COLUMN ma TEXT;
CREATE UNIQUE INDEX idx_the_loai_ma ON the_loai (ma);

-- Gán slug cho 5 game có sẵn từ migration 004 & 005
UPDATE games SET slug = ma_chay WHERE slug IS NULL AND ma_chay IS NOT NULL;

-- Gán mã cố định cho các thể loại đã được 004 & 005 thêm trước
UPDATE the_loai SET ma = 'adventure'     WHERE ten = 'Phiêu lưu'  AND ma IS NULL;
UPDATE the_loai SET ma = 'puzzle'        WHERE ten = 'Giải đố'    AND ma IS NULL;
UPDATE the_loai SET ma = 'co-op'         WHERE ten = 'Co-op'      AND ma IS NULL;
UPDATE the_loai SET ma = 'racing'        WHERE ten = 'Đua xe'     AND ma IS NULL;
UPDATE the_loai SET ma = 'arcade'        WHERE ten = 'Arcade'     AND ma IS NULL;
UPDATE the_loai SET ma = 'strategy'      WHERE ten = 'Chiến thuật' AND ma IS NULL;
UPDATE the_loai SET ma = 'tower-defense' WHERE ten = 'Thủ thành'  AND ma IS NULL;
