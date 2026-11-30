// Dữ liệu mẫu (seed) cho bảng the_loai, games và game_the_loai. Người làm: Thắng
// Tác dụng: khi web mới chạy lần đầu (bảng games còn trống), tự nạp sẵn 16 thể loại và 10 game miễn phí
// tương ứng với 10 ảnh đã có trong public/img/.

const DANH_SACH_THE_LOAI = [
  { ma: 'action', ten: 'Hành động' },
  { ma: 'adventure', ten: 'Phiêu lưu' },
  { ma: 'anime', ten: 'Anime' },
  { ma: 'classic', ten: 'Cổ điển' },
  { ma: 'strategy', ten: 'Chiến thuật' },
  { ma: 'fighting', ten: 'Đối kháng' },
  { ma: 'fps', ten: 'Bắn súng FPS' },
  { ma: 'multiplayer', ten: 'Nhiều người chơi' },
  { ma: 'moba', ten: 'MOBA' },
  { ma: 'open-world', ten: 'Thế giới mở' },
  { ma: 'puzzle', ten: 'Giải đố' },
  { ma: 'racing', ten: 'Đua xe' },
  { ma: 'rpg', ten: 'Nhập vai RPG' },
  { ma: 'simulation', ten: 'Mô phỏng' },
  { ma: 'sports', ten: 'Thể thao' },
  { ma: 'survival', ten: 'Sinh tồn' },
];

const DANH_SACH_GAME = [
  {
    slug: 'genshin-impact',
    ten: 'Genshin Impact',
    mo_ta: 'Khám phá thế giới mở Teyvat rộng lớn, chiến đấu nguyên tố mượt mà cùng hàng chục nhân vật.',
    anh_bia: '/img/genshin.jpg',
    nha_phat_hanh: 'HoYoverse',
    nam_phat_hanh: 2020,
    cau_hinh_toi_thieu: 'Windows 10 64-bit · Core i5 · RAM 8 GB · GTX 1030',
    diem_danh_gia: 4.8,
    luot_choi_mau: 980,
    the_loai: ['action', 'adventure', 'anime', 'open-world', 'rpg'],
  },
  {
    slug: 'honkai-star-rail',
    ten: 'Honkai: Star Rail',
    mo_ta: 'Du hành ngân hà trên đội tàu Astral Express, chiến đấu theo lượt đậm chất chiến thuật.',
    anh_bia: '/img/hsr.jpg',
    nha_phat_hanh: 'HoYoverse',
    nam_phat_hanh: 2023,
    cau_hinh_toi_thieu: 'Windows 10 64-bit · Core i3 · RAM 6 GB · GTX 650',
    diem_danh_gia: 4.7,
    luot_choi_mau: 860,
    the_loai: ['anime', 'rpg', 'strategy'],
  },
  {
    slug: 'wuthering-waves',
    ten: 'Wuthering Waves',
    mo_ta: 'Nhập vai hành động tốc độ cao trong thế giới hậu tận thế với hệ thống phản đòn đã tay.',
    anh_bia: '/img/wuthering_waves.jpg',
    nha_phat_hanh: 'Kuro Games',
    nam_phat_hanh: 2024,
    cau_hinh_toi_thieu: 'Windows 10 64-bit · Core i5 Gen 9 · RAM 16 GB · GTX 1060',
    diem_danh_gia: 4.6,
    luot_choi_mau: 790,
    the_loai: ['action', 'anime', 'open-world', 'rpg'],
  },
  {
    slug: 'valorant',
    ten: 'VALORANT',
    mo_ta: 'Đấu súng chiến thuật 5v5 kết hợp kỹ năng đặc vụ kịch tính và đòi hỏi phản xạ chuẩn xác.',
    anh_bia: '/img/valorant.jpg',
    nha_phat_hanh: 'Riot Games',
    nam_phat_hanh: 2020,
    cau_hinh_toi_thieu: 'Windows 10 64-bit · Core 2 Duo · RAM 4 GB · Intel HD 4000',
    diem_danh_gia: 4.9,
    luot_choi_mau: 1240,
    the_loai: ['action', 'fps', 'multiplayer', 'strategy'],
  },
  {
    slug: 'counter-strike-2',
    ten: 'Counter-Strike 2',
    mo_ta: 'Tựa game bắn súng chiến thuật kinh điển trên nền đồ họa Source 2 với khói động chân thực.',
    anh_bia: '/img/cs2.jpg',
    nha_phat_hanh: 'Valve',
    nam_phat_hanh: 2023,
    cau_hinh_toi_thieu: 'Windows 10 64-bit · 4 nhân CPU · RAM 8 GB · GPU 1 GB',
    diem_danh_gia: 4.9,
    luot_choi_mau: 1350,
    the_loai: ['action', 'classic', 'fps', 'multiplayer'],
  },
  {
    slug: 'dota-2',
    ten: 'Dota 2',
    mo_ta: 'Đấu trường MOBA 5v5 kinh điển với hơn 120 tướng và chiều sâu chiến thuật gần như vô hạn.',
    anh_bia: '/img/dota2.jpg',
    nha_phat_hanh: 'Valve',
    nam_phat_hanh: 2013,
    cau_hinh_toi_thieu: 'Windows 10 · Dual Core 2.8 GHz · RAM 4 GB · GeForce 8600',
    diem_danh_gia: 4.8,
    luot_choi_mau: 920,
    the_loai: ['moba', 'multiplayer', 'strategy'],
  },
  {
    slug: 'sky-children-of-the-light',
    ten: 'Sky: Children of the Light',
    mo_ta: 'Phiêu lưu thư giãn giữa những vương quốc trên mây, bay lượn và kết bạn khắp thế giới.',
    anh_bia: '/img/sky.jpg',
    nha_phat_hanh: 'thatgamecompany',
    nam_phat_hanh: 2019,
    cau_hinh_toi_thieu: 'Windows 10 64-bit · Core i5 · RAM 8 GB · GTX 1030',
    diem_danh_gia: 4.7,
    luot_choi_mau: 540,
    the_loai: ['adventure', 'multiplayer', 'open-world', 'puzzle'],
  },
  {
    slug: 'dead-or-alive-6',
    ten: 'Dead or Alive 6: Core Fighters',
    mo_ta: 'Game đối kháng 3D tốc độ cao với chuỗi đòn phản công kịch tính và sàn đấu tương tác.',
    anh_bia: '/img/dead_or_alive.jpg',
    nha_phat_hanh: 'KOEI TECMO',
    nam_phat_hanh: 2019,
    cau_hinh_toi_thieu: 'Windows 10 64-bit · Core i5-4690 · RAM 8 GB · GTX 770',
    diem_danh_gia: 4.3,
    luot_choi_mau: 380,
    the_loai: ['action', 'fighting', 'multiplayer'],
  },
  {
    slug: 'umamusume-pretty-derby',
    ten: 'Umamusume: Pretty Derby',
    mo_ta: 'Huấn luyện các cô gái ngựa tài năng, lập chiến thuật tập luyện để chinh phục đường đua.',
    anh_bia: '/img/umamusume.jpg',
    nha_phat_hanh: 'Cygames',
    nam_phat_hanh: 2021,
    cau_hinh_toi_thieu: 'Windows 10 64-bit · Core i3 · RAM 8 GB · GTX 750',
    diem_danh_gia: 4.6,
    luot_choi_mau: 670,
    the_loai: ['anime', 'racing', 'simulation', 'sports'],
  },
  {
    slug: 'doki-doki-literature-club',
    ten: 'Doki Doki Literature Club!',
    mo_ta: 'Tiểu thuyết tương tác tưởng chừng nhẹ nhàng tại câu lạc bộ văn học với nhiều cú ngoặt bất ngờ.',
    anh_bia: '/img/Doki-Doki.jpg',
    nha_phat_hanh: 'Team Salvato',
    nam_phat_hanh: 2017,
    cau_hinh_toi_thieu: 'Windows 7 trở lên · CPU 1.8 GHz · RAM 4 GB · Card tích hợp',
    diem_danh_gia: 4.8,
    luot_choi_mau: 610,
    the_loai: ['anime', 'classic', 'puzzle', 'simulation'],
  },
];

/**
 * Nạp dữ liệu mẫu nếu bảng games đang trống.
 * Dùng INSERT OR IGNORE + transaction để an toàn, không bao giờ chèn trùng.
 */
function napDuLieuMau(db) {
  const { soGame } = db.prepare('SELECT COUNT(*) AS soGame FROM games').get();
  if (soGame > 0) return;

  const themTheLoai = db.prepare('INSERT OR IGNORE INTO the_loai (ma, ten) VALUES (?, ?)');
  const timTheLoaiId = db.prepare('SELECT id FROM the_loai WHERE ma = ?');
  const themGame = db.prepare(`
    INSERT OR IGNORE INTO games
      (slug, ten, mo_ta, anh_bia, nha_phat_hanh, nam_phat_hanh, cau_hinh_toi_thieu, diem_danh_gia, luot_choi_mau)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const timGameId = db.prepare('SELECT id FROM games WHERE slug = ?');
  const noiTheLoai = db.prepare('INSERT OR IGNORE INTO game_the_loai (game_id, the_loai_id) VALUES (?, ?)');

  db.transaction(() => {
    for (const tl of DANH_SACH_THE_LOAI) {
      themTheLoai.run(tl.ma, tl.ten);
    }

    for (const g of DANH_SACH_GAME) {
      themGame.run(
        g.slug,
        g.ten,
        g.mo_ta,
        g.anh_bia,
        g.nha_phat_hanh,
        g.nam_phat_hanh,
        g.cau_hinh_toi_thieu,
        g.diem_danh_gia,
        g.luot_choi_mau
      );
      const dongGame = timGameId.get(g.slug);
      if (!dongGame) continue;

      for (const maTl of g.the_loai) {
        const dongTl = timTheLoaiId.get(maTl);
        if (dongTl) {
          noiTheLoai.run(dongGame.id, dongTl.id);
        }
      }
    }
  })();

  console.log(`[CSDL] Đã nạp dữ liệu mẫu: ${DANH_SACH_THE_LOAI.length} thể loại, ${DANH_SACH_GAME.length} game`);
}

module.exports = { napDuLieuMau };

// Cho phép chạy riêng bằng lệnh: node src/database/seed.js
if (require.main === module) {
  const db = require('./db');
  napDuLieuMau(db);
}
