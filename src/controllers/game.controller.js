// THƯ VIỆN GAME (phía người chơi, công khai)
const db = require('../db/pool');
const kiemTra = require('../utils/kiem-tra');
const { LoiHttp } = require('../utils/loi-http');
const mayChuOnline = require('../services/may-chu-online');

// Đếm máy online / máy rảnh cho từng game. Trả Map gameId -> { soMayOnline, soMayRanh }
async function demMayTheoGame(cacGameId) {
  const ketQua = new Map(cacGameId.map((id) => [id, { soMayOnline: 0, soMayRanh: 0 }]));
  const idOnline = mayChuOnline.layIdOnline();
  if (!cacGameId.length || !idOnline.length) return ketQua;
  const dong = await db.query(
    `SELECT mcg.game_id,
            COUNT(*) AS so_online,
            SUM(NOT EXISTS (SELECT 1 FROM phien_choi p WHERE p.khoa_may_chu = mc.id)) AS so_ranh
     FROM may_chu_game mcg JOIN may_chu mc ON mc.id = mcg.may_chu_id
     WHERE mcg.game_id IN (?) AND mc.id IN (?) AND mc.trang_thai = 'hoat_dong'
     GROUP BY mcg.game_id`,
    [cacGameId, idOnline]
  );
  for (const d of dong) ketQua.set(d.game_id, { soMayOnline: Number(d.so_online), soMayRanh: Number(d.so_ranh) });
  return ketQua;
}

function moTaGame(g, may) {
  return {
    id: g.id,
    ten: g.ten,
    theLoai: g.the_loai,
    moTa: g.mo_ta,
    nhaPhatHanh: g.nha_phat_hanh,
    namPhatHanh: g.nam_phat_hanh,
    anhBia: g.anh_bia,
    cheDoChuot: g.che_do_chuot,
    cauHinhGoiY: g.cau_hinh_goi_y,
    soMayOnline: may ? may.soMayOnline : 0,
    soMayRanh: may ? may.soMayRanh : 0,
  };
}

// GET /api/games?q=&theLoai=&trang=&soDong=
async function danhSach(req, res) {
  const { trang, soDong, boQua } = kiemTra.phanTrang(req.query, 48);
  const dieuKien = ["trang_thai = 'hien'"];
  const thamSo = [];
  const q = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 100) : '';
  if (q) {
    dieuKien.push('ten LIKE ?');
    // Thoát ký tự % và _ để người dùng gõ "%" không thành "khớp mọi thứ"
    thamSo.push(`%${q.replace(/[\\%_]/g, (k) => `\\${k}`)}%`);
  }
  const theLoai = typeof req.query.theLoai === 'string' ? req.query.theLoai.trim().slice(0, 50) : '';
  if (theLoai) {
    dieuKien.push('the_loai = ?');
    thamSo.push(theLoai);
  }
  const where = dieuKien.join(' AND ');
  const [{ tong }] = await db.query(`SELECT COUNT(*) AS tong FROM game WHERE ${where}`, thamSo);
  const games = await db.query(`SELECT * FROM game WHERE ${where} ORDER BY ten LIMIT ? OFFSET ?`, [...thamSo, soDong, boQua]);
  const may = await demMayTheoGame(games.map((g) => g.id));
  res.json({
    games: games.map((g) => moTaGame(g, may.get(g.id))), tong, trang, soDong,
    soMayChuOnline: mayChuOnline.layIdOnline().length,
  });
}

// GET /api/games/the-loai – danh sách thể loại để làm bộ lọc
async function theLoai(req, res) {
  const dong = await db.query("SELECT the_loai, COUNT(*) AS so FROM game WHERE trang_thai = 'hien' GROUP BY the_loai ORDER BY the_loai");
  res.json({ theLoai: dong.map((d) => ({ ten: d.the_loai, so: d.so })) });
}

// GET /api/games/:id
async function chiTiet(req, res) {
  const id = kiemTra.id(req.params.id);
  const g = await db.mot("SELECT * FROM game WHERE id = ? AND trang_thai = 'hien'", [id]);
  if (!g) throw new LoiHttp(404, 'Không tìm thấy game');
  const may = await demMayTheoGame([g.id]);
  const [{ soMayCai }] = await db.query('SELECT COUNT(*) AS soMayCai FROM may_chu_game WHERE game_id = ?', [g.id]);
  const [{ dangCho }] = await db.query("SELECT COUNT(*) AS dangCho FROM phien_choi WHERE game_id = ? AND trang_thai = 'cho_may'", [g.id]);
  res.json({ game: { ...moTaGame(g, may.get(g.id)), soMayCai, dangCho } });
}

module.exports = { danhSach, theLoai, chiTiet, demMayTheoGame, moTaGame };
