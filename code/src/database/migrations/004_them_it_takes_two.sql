-- Migration 004: nạp game It Takes Two (game đầu tiên máy chủ tự bật được). Người làm: Thăng + Mây (30/11)
-- Ngoài kia gọi kiểu này là "data migration": dữ liệu gốc mà code cần mới chạy được, nên đi kèm migration
-- để máy ai pull về cũng có. Game mẫu để demo danh sách thì Thắng nạp trong seed.js.

INSERT INTO games (ten, mo_ta, nha_phat_hanh, nam_phat_hanh, cau_hinh_toi_thieu, ma_chay) VALUES (
  'It Takes Two',
  'Game phiêu lưu giải đố bắt buộc chơi 2 người (co-op): cặp vợ chồng Cody và May bị biến thành búp bê, phải hợp tác để tìm đường về.',
  'Hazelight Studios / Electronic Arts',
  2021,
  'Windows 10 64-bit, Intel Core i3-2100T, 8 GB RAM, GeForce GTX 660',
  'it-takes-two'
);

-- INSERT OR IGNORE: thể loại đã có (do Thắng nạp trước) thì bỏ qua, không báo lỗi trùng UNIQUE
INSERT OR IGNORE INTO the_loai (ten) VALUES ('Phiêu lưu'), ('Giải đố'), ('Co-op');

-- Nối game với thể loại bằng tên, không ghi cứng id (id trên máy mỗi người có thể khác nhau)
INSERT INTO game_the_loai (game_id, the_loai_id)
SELECT g.id, t.id FROM games g, the_loai t
WHERE g.ma_chay = 'it-takes-two' AND t.ten IN ('Phiêu lưu', 'Giải đố', 'Co-op');
