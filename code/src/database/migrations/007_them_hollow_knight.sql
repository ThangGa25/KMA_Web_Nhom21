-- Migration 007: đăng ký Hollow Knight để máy chủ game có thể nhận diện và chạy game.
-- Mã này phải trùng với khóa "hollow-knight" trong may-chu-game.json trên máy cài game.

INSERT INTO games (
  ten, mo_ta, nha_phat_hanh, nam_phat_hanh, cau_hinh_toi_thieu, ma_chay, slug,
  nha_phat_trien, do_tuoi, dieu_khien, che_do_choi, cua_hang, trang_chu_url
) VALUES (
  'Hollow Knight',
  'Game hành động phiêu lưu 2D khám phá vương quốc Hallownest, chiến đấu với sinh vật và trùm.',
  'Team Cherry',
  2017,
  NULL,
  'hollow-knight',
  'hollow-knight',
  'Team Cherry',
  '7+',
  'Bàn phím & Chuột · Tay cầm',
  'Chơi đơn',
  'Steam',
  'https://www.hollowknight.com/'
);

-- Các thể loại thường đã được seed; INSERT OR IGNORE cũng hỗ trợ database chưa có chúng.
INSERT OR IGNORE INTO the_loai (ma, ten) VALUES
  ('action', 'Hành động'),
  ('adventure', 'Phiêu lưu');

INSERT OR IGNORE INTO game_the_loai (game_id, the_loai_id)
SELECT g.id, t.id
FROM games g
JOIN the_loai t ON t.ma IN ('action', 'adventure')
WHERE g.ma_chay = 'hollow-knight';
