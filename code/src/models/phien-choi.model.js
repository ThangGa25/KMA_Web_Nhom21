// Đọc bảng games cho bộ điều phối (chỉ những cột máy chủ cần). Người làm: Thăng + Mây (30/11)
// Danh sách/chi tiết/tìm kiếm game cho trang web là phần của Thắng ở game.model.js.
const db = require('../database/db');

// Game có ma_chay = game máy chủ có thể tự bật (còn phải có đường dẫn exe trong may-chu-game.json)
function layGameCoMaChay() {
  return db.prepare('SELECT id, ten, mo_ta, ma_chay FROM games WHERE ma_chay IS NOT NULL ORDER BY ten').all();
}

function layGameTheoId(id) {
  return db.prepare('SELECT id, ten, ma_chay FROM games WHERE id = ?').get(id);
}

module.exports = { layGameCoMaChay, layGameTheoId };
