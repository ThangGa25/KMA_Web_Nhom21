// Xử lý yêu cầu danh sách, lọc/tìm kiếm và chi tiết game. Người làm: Thắng
const Game = require('../models/game.model');

// Xử lý GET /api/games?q=...&genre=...&match=any|all&year=...&publisher=...&letter=...&sort=...
function layDanhSach(req, res) {
  try {
    const layChuoi = (ten) => (typeof req.query[ten] === 'string' ? req.query[ten] : '');
    const games = Game.layDanhSachGame({
      q: layChuoi('q'),
      genre: layChuoi('genre'),
      match: layChuoi('match') === 'all' ? 'all' : 'any',
      year: layChuoi('year'),
      publisher: layChuoi('publisher'),
      letter: layChuoi('letter'),
      sort: layChuoi('sort'),
    });
    return res.json({ ok: true, tong: games.length, games });
  } catch (err) {
    console.error('Lỗi lấy danh sách game:', err);
    return res.status(500).json({ ok: false, loi: 'Lỗi server khi tải danh sách game' });
  }
}

// Xử lý GET /api/games/the-loai
function layTheLoai(req, res) {
  try {
    const theLoai = Game.layDanhSachTheLoai();
    return res.json({ ok: true, the_loai: theLoai });
  } catch (err) {
    console.error('Lỗi lấy danh sách thể loại:', err);
    return res.status(500).json({ ok: false, loi: 'Lỗi server khi tải thể loại' });
  }
}

// Xử lý GET /api/games/:idOrSlug (hỗ trợ cả id số lẫn slug chữ như genshin-impact)
function layChiTiet(req, res) {
  try {
    const game = Game.timGameTheoIdHoacSlug(req.params.idOrSlug);
    if (!game) {
      return res.status(404).json({ ok: false, loi: 'Không tìm thấy game' });
    }
    return res.json({ ok: true, game });
  } catch (err) {
    console.error('Lỗi lấy chi tiết game:', err);
    return res.status(500).json({ ok: false, loi: 'Lỗi server khi tải chi tiết game' });
  }
}

module.exports = {
  layDanhSach,
  layTheLoai,
  layChiTiet,
};
