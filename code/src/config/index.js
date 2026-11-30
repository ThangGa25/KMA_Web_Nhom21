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
};
