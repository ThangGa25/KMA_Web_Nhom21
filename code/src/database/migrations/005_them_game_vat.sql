-- Migration 005: nạp 4 game nhẹ máy chủ tự bật được (để demo điều khiển, QD-11). Người làm: Thăng + Mây (30/11)
-- Giống 004: đây là dữ liệu gốc code cần mới chạy được (ma_chay khớp với may-chu-game.json), nên đi theo migration.
-- Thắng: migration tiếp theo của bạn đánh số 006_...
-- Năm/nhà phát hành không chắc thì để NULL, không bịa.

INSERT INTO games (ten, mo_ta, nha_phat_hanh, nam_phat_hanh, cau_hinh_toi_thieu, ma_chay) VALUES
(
  'SuperTuxKart',
  'Game đua xe 3D mã nguồn mở (miễn phí, giấy phép GPL): lái xe kart, nhặt vật phẩm, đua với máy. Điều khiển bằng phím mũi tên, Space để dùng vật phẩm.',
  'SuperTuxKart Team',
  NULL,
  'Windows 64-bit, card đồ họa hỗ trợ OpenGL 3.1',
  'supertuxkart'
),
(
  'Pikachu Cổ Điển 2',
  'Game nối thú (onet) quen thuộc: bấm chọn 2 ô cùng hình, nối được bằng đường gấp khúc không quá 2 lần rẽ thì 2 ô biến mất. Chơi hoàn toàn bằng chuột.',
  NULL,
  NULL,
  'Windows bất kỳ, rất nhẹ (game Flash)',
  'pikachu-co-dien-2'
),
(
  'Flappy Bird',
  'Bản Flash làm lại của Flappy Bird: bấm chuột hoặc Space cho chim vỗ cánh, bay qua khe giữa các ống nước.',
  NULL,
  NULL,
  'Windows bất kỳ, rất nhẹ (game Flash)',
  'flappy-bird'
),
(
  'Plants vs. Zombies',
  'Game thủ thành: trồng cây trên bãi cỏ để chặn đoàn zombie tiến vào nhà. Chơi bằng chuột (chọn cây, bấm ô để trồng, nhặt mặt trời).',
  'PopCap Games',
  2009,
  'Windows XP trở lên, 1 GB RAM',
  'plants-vs-zombies'
);

-- Thể loại: đã có thì bỏ qua (UNIQUE)
INSERT OR IGNORE INTO the_loai (ten) VALUES ('Đua xe'), ('Giải đố'), ('Arcade'), ('Chiến thuật'), ('Thủ thành');

-- Nối game với thể loại bằng tên (không ghi cứng id)
INSERT INTO game_the_loai (game_id, the_loai_id)
SELECT g.id, t.id FROM games g JOIN the_loai t ON
     (g.ma_chay = 'supertuxkart'       AND t.ten IN ('Đua xe'))
  OR (g.ma_chay = 'pikachu-co-dien-2'  AND t.ten IN ('Giải đố'))
  OR (g.ma_chay = 'flappy-bird'        AND t.ten IN ('Arcade'))
  OR (g.ma_chay = 'plants-vs-zombies'  AND t.ten IN ('Chiến thuật', 'Thủ thành'));
