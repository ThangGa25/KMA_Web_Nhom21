// Đọc bảng games, the_loai, game_the_loai trong SQLite. Người làm: Thắng
const db = require('../database/db');

// Quy ước cột cần lấy của bảng games (tránh lặp lại SELECT * ở nhiều hàm)
const COT_GAME = `
  g.id, g.slug, g.ten, g.mo_ta, g.anh_bia,
  g.nha_phat_hanh, g.nam_phat_hanh, g.cau_hinh_toi_thieu,
  g.diem_danh_gia, g.luot_choi_mau, g.created_at
`;

// Ghép mảng thể loại [{ ma, ten }] vào từng object game chỉ bằng 1 câu SQL bổ sung
function ganTheLoaiChoGames(danhSachGame) {
  if (danhSachGame.length === 0) return [];

  const danhSachId = danhSachGame.map((g) => g.id);
  const dauHoi = danhSachId.map(() => '?').join(', ');

  // JOIN bảng nối game_the_loai với bảng the_loai để lấy mã và tên thể loại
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

/**
 * Lấy danh sách game theo bộ lọc:
 * - q: từ khóa tìm theo tên game, mô tả hoặc thể loại
 * - genre: mã thể loại (vd 'fps', 'rpg')
 * - sort: 'top' | 'trending' | 'newest' | mặc định theo id
 */
function layDanhSachGame({ q = '', genre = '', sort = '' } = {}) {
  const dieuKien = [];
  const thamSo = [];

  const tuKhoa = q.trim();
  if (tuKhoa) {
    const mau = `%${tuKhoa}%`;
    // Tìm trong tên game, mô tả, hoặc tồn tại thể loại khớp từ khóa
    dieuKien.push(`(
      LOWER(g.ten) LIKE LOWER(?)
      OR LOWER(COALESCE(g.mo_ta, '')) LIKE LOWER(?)
      OR EXISTS (
        SELECT 1 FROM game_the_loai gt2
        JOIN the_loai tl2 ON tl2.id = gt2.the_loai_id
        WHERE gt2.game_id = g.id
          AND (LOWER(tl2.ten) LIKE LOWER(?) OR LOWER(tl2.ma) LIKE LOWER(?))
      )
    )`);
    thamSo.push(mau, mau, mau, mau);
  }

  const maTheLoai = genre.trim().toLowerCase();
  if (maTheLoai) {
    dieuKien.push(`EXISTS (
      SELECT 1 FROM game_the_loai gt
      JOIN the_loai tl ON tl.id = gt.the_loai_id
      WHERE gt.game_id = g.id AND LOWER(tl.ma) = ?
    )`);
    thamSo.push(maTheLoai);
  }

  const menhDeWhere = dieuKien.length > 0 ? `WHERE ${dieuKien.join(' AND ')}` : '';

  // Chỉ cho phép các kiểu sắp xếp định sẵn để tránh bị chèn SQL lạ qua query
  const bangSapXep = {
    top: 'g.diem_danh_gia DESC, g.luot_choi_mau DESC, g.id ASC',
    trending: 'g.luot_choi_mau DESC, g.diem_danh_gia DESC, g.id ASC',
    newest: 'g.nam_phat_hanh DESC, g.id DESC',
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

  // Nếu chỉ toàn chữ số thì tìm theo id, ngược lại tìm theo slug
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
