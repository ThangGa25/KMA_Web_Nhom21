// Đọc bảng games, the_loai, game_the_loai trong SQLite. Người làm: Thắng
const db = require('../database/db');

// Quy ước cột cần lấy của bảng games (không dùng cột giả rating/lượt stream)
const COT_GAME = `
  g.id, g.slug, g.ten, g.mo_ta, g.mo_ta_chi_tiet, g.anh_bia,
  g.nha_phat_hanh, g.nha_phat_trien, g.nam_phat_hanh, g.cau_hinh_toi_thieu,
  g.do_tuoi, g.dieu_khien, g.che_do_choi, g.cua_hang, g.trang_chu_url,
  g.ma_chay, g.created_at
`;

// Ghép mảng thể loại [{ ma, ten }] vào từng object game chỉ bằng 1 câu SQL bổ sung
function ganTheLoaiChoGames(danhSachGame) {
  if (danhSachGame.length === 0) return [];

  const danhSachId = danhSachGame.map((g) => g.id);
  const dauHoi = danhSachId.map(() => '?').join(', ');

  const cacLienKet = db
    .prepare(
      `SELECT gt.game_id, tl.ma, tl.ten
       FROM game_the_loai gt
       JOIN the_loai tl ON tl.id = gt.the_loai_id
       WHERE gt.game_id IN (${dauHoi})
       ORDER BY tl.ten ASC`
    )
    .all(...danhSachId);

  const banDoTheLoai = new Map();
  for (const dong of cacLienKet) {
    if (!banDoTheLoai.has(dong.game_id)) {
      banDoTheLoai.set(dong.game_id, []);
    }
    banDoTheLoai.get(dong.game_id).push({ ma: dong.ma, ten: dong.ten });
  }

  return danhSachGame.map((g) => ({
    ...g,
    the_loai: banDoTheLoai.get(g.id) || [],
  }));
}

function tachDanhSachChuoi(chuoi, chuThuong = true) {
  return String(chuoi || '')
    .split(',')
    .map((s) => (chuThuong ? s.trim().toLowerCase() : s.trim()))
    .filter(Boolean);
}

/**
 * Lấy danh sách game theo bộ lọc:
 * - q: từ khóa tìm theo tên game, mô tả, nhà phát hành hoặc thể loại
 * - genre: 1 hoặc nhiều mã thể loại ngăn cách bởi dấu phẩy (vd 'fps,action')
 * - match: 'any' | 'all'
 * - year: năm phát hành
 * - publisher: nhà phát hành
 * - letter: chữ cái đầu ('A'-'Z' hoặc '0-9')
 * - sort: 'newest' | 'az' (mục 'top' và 'trending' tạm để trống khi chưa có dữ liệu thật)
 */
function layDanhSachGame({
  q = '',
  genre = '',
  match = 'any',
  year = '',
  publisher = '',
  letter = '',
  sort = '',
} = {}) {
  // Tạm thời để trống Top & Thịnh hành vì chưa làm bảng danh_gia và luot_choi thật
  if (sort === 'top' || sort === 'trending') {
    return [];
  }

  const dieuKien = [];
  const thamSo = [];

  const tuKhoa = q.trim();
  if (tuKhoa) {
    const mau = `%${tuKhoa}%`;
    dieuKien.push(`(
      LOWER(g.ten) LIKE LOWER(?)
      OR LOWER(COALESCE(g.mo_ta, '')) LIKE LOWER(?)
      OR LOWER(COALESCE(g.nha_phat_hanh, '')) LIKE LOWER(?)
      OR EXISTS (
        SELECT 1 FROM game_the_loai gt2
        JOIN the_loai tl2 ON tl2.id = gt2.the_loai_id
        WHERE gt2.game_id = g.id
          AND (LOWER(tl2.ten) LIKE LOWER(?) OR LOWER(tl2.ma) LIKE LOWER(?))
      )
    )`);
    thamSo.push(mau, mau, mau, mau, mau);
  }

  const dsTheLoai = [...new Set(tachDanhSachChuoi(genre, true))];
  if (dsTheLoai.length > 0) {
    const dauHoi = dsTheLoai.map(() => '?').join(', ');
    if (match === 'all' && dsTheLoai.length > 1) {
      dieuKien.push(`(
        SELECT COUNT(DISTINCT LOWER(tl.ma))
        FROM game_the_loai gt
        JOIN the_loai tl ON tl.id = gt.the_loai_id
        WHERE gt.game_id = g.id AND LOWER(tl.ma) IN (${dauHoi})
      ) = ?`);
      thamSo.push(...dsTheLoai, dsTheLoai.length);
    } else {
      dieuKien.push(`EXISTS (
        SELECT 1 FROM game_the_loai gt
        JOIN the_loai tl ON tl.id = gt.the_loai_id
        WHERE gt.game_id = g.id AND LOWER(tl.ma) IN (${dauHoi})
      )`);
      thamSo.push(...dsTheLoai);
    }
  }

  const dsNam = tachDanhSachChuoi(year, false)
    .map((n) => Number(n))
    .filter((n) => Number.isInteger(n) && n > 1970);
  if (dsNam.length > 0) {
    const dauHoi = dsNam.map(() => '?').join(', ');
    dieuKien.push(`g.nam_phat_hanh IN (${dauHoi})`);
    thamSo.push(...dsNam);
  }

  const dsNhaPhatHanh = tachDanhSachChuoi(publisher, true);
  if (dsNhaPhatHanh.length > 0) {
    const dauHoi = dsNhaPhatHanh.map(() => '?').join(', ');
    dieuKien.push(`LOWER(COALESCE(g.nha_phat_hanh, '')) IN (${dauHoi})`);
    thamSo.push(...dsNhaPhatHanh);
  }

  const chuCai = letter.trim().toUpperCase();
  if (chuCai === '0-9') {
    dieuKien.push(`SUBSTR(g.ten, 1, 1) BETWEEN '0' AND '9'`);
  } else if (/^[A-Z]$/.test(chuCai)) {
    dieuKien.push(`UPPER(SUBSTR(g.ten, 1, 1)) = ?`);
    thamSo.push(chuCai);
  }

  const menhDeWhere = dieuKien.length > 0 ? `WHERE ${dieuKien.join(' AND ')}` : '';

  const bangSapXep = {
    newest: 'g.nam_phat_hanh DESC, g.id DESC',
    az: 'LOWER(g.ten) ASC, g.id ASC',
  };
  const orderBy = bangSapXep[sort] || 'g.id ASC';

  const sql = `SELECT ${COT_GAME} FROM games g ${menhDeWhere} ORDER BY ${orderBy}`;
  const danhSach = db.prepare(sql).all(...thamSo);
  return ganTheLoaiChoGames(danhSach);
}

/**
 * Tìm 1 game theo id số (vd 1) hoặc slug chữ (vd 'genshin-impact').
 */
function timGameTheoIdHoacSlug(idHoacSlug) {
  const giaTri = String(idHoacSlug || '').trim();
  if (!giaTri) return null;

  const laSo = /^\d+$/.test(giaTri);
  const cotTim = laSo ? 'g.id = ?' : 'g.slug = ?';
  const thamSo = laSo ? Number(giaTri) : giaTri.toLowerCase();

  const game = db.prepare(`SELECT ${COT_GAME} FROM games g WHERE ${cotTim}`).get(thamSo);
  if (!game) return null;

  return ganTheLoaiChoGames([game])[0];
}

/**
 * Lấy danh sách toàn bộ thể loại kèm số lượng game thuộc thể loại đó.
 */
function layDanhSachTheLoai() {
  return db
    .prepare(
      `SELECT tl.id, tl.ma, tl.ten, COUNT(gt.game_id) AS so_game
       FROM the_loai tl
       LEFT JOIN game_the_loai gt ON gt.the_loai_id = tl.id
       GROUP BY tl.id
       ORDER BY tl.ten ASC`
    )
    .all();
}

module.exports = {
  layDanhSachGame,
  timGameTheoIdHoacSlug,
  layDanhSachTheLoai,
};
