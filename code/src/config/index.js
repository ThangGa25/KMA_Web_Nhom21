// Đọc cấu hình từ file .env (cổng, khóa session). Người làm: Thăng
// dotenv đọc file .env rồi đưa các dòng KEY=giá_trị vào process.env
require('dotenv').config();

module.exports = {
  // Không có PORT trong .env thì dùng 3000
  port: process.env.PORT || 3000,
  sessionSecret: process.env.SESSION_SECRET || 'chua-dat-khoa',
};
