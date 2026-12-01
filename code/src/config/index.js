// Đọc cấu hình từ file .env (cổng, khóa session). Người làm: Thăng
// dotenv đọc file .env rồi đưa các dòng KEY=giá_trị vào process.env
require('dotenv').config();
const path = require('path');

module.exports = {
  // Không có PORT trong .env thì dùng 3000
  port: process.env.PORT || 3000,
  sessionSecret: process.env.SESSION_SECRET || 'chua-dat-khoa',
  // File SQLite. Bình thường để trống; khi chạy test thì đặt DB_PATH sang file tạm để không đụng dữ liệu thật
  dbPath: process.env.DB_PATH || path.join(__dirname, '..', 'database', 'cloudgaming.db'),

  // ===== NHIỀU MÁY CHỦ GAME (mức 2, QD-14) =====
  // Khóa bí mật CHUNG giữa máy trung tâm và các máy chủ game. Máy chủ game không có đúng khóa thì
  // trung tâm không nhận (để người lạ trong mạng không giả làm máy chủ game). Để trống = không nhận máy nào.
  mayChuKhoa: process.env.MAY_CHU_KHOA || '',
  // Địa chỉ máy trung tâm mà máy chủ game kết nối về, vd http://192.168.1.119:3000
  trungTam: (process.env.TRUNG_TAM || 'http://localhost:3000').replace(/\/+$/, ''),
  // Cổng của chương trình máy chủ game (chỉ mở cho chính máy đó, xem src/may-chu-game.js)
  mayChuPort: Number(process.env.MAY_CHU_PORT) || 3001,
};
