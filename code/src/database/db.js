// Mở file SQLite, dùng chung cho mọi model. Người làm: Phúc + Thắng
const path = require('path');
const fs = require('fs');
const Database = require('better-sqlite3');

// Đặt file database ngay trong thư mục src/database/ (đuôi .db đã được .gitignore bỏ qua)
const duongDanDb = path.join(__dirname, 'cloudgaming.db');
const db = new Database(duongDanDb);

// Đọc file schema.sql và tự động tạo các bảng nếu chưa tồn tại
const duongDanSchema = path.join(__dirname, 'schema.sql');
const sqlTaoBang = fs.readFileSync(duongDanSchema, 'utf8');
db.exec(sqlTaoBang);

module.exports = db;