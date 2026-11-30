// Mở file SQLite, bật khóa ngoại, chạy migration. Dùng chung cho mọi model. Người làm: Phúc + Thắng (migration: Thăng + Mây, 30/11)
const path = require('path');
const fs = require('fs');
const Database = require('better-sqlite3');
const config = require('../config');
const { napDuLieuMau } = require('./seed');

// Đường dẫn file database lấy từ config (mặc định src/database/cloudgaming.db; khi chạy test thì dùng file tạm riêng)
const db = new Database(config.dbPath);

// Khóa ngoại: SQLite GỐC mặc định TẮT kiểm tra khóa ngoại (vì tương thích ngược), phải bật mỗi lần mở kết nối.
// better-sqlite3 (thư viện nhóm dùng) đã tự bật sẵn lúc đóng gói, nhưng vẫn ghi rõ ra đây để:
//   1) người đọc code biết nhóm CỐ Ý dùng khóa ngoại, 2) vẫn đúng nếu sau này đổi thư viện.
// Lưu ý: mở file .db bằng công cụ khác (DB Browser for SQLite...) thì khóa ngoại có thể đang TẮT ở công cụ đó.
db.pragma('foreign_keys = ON');

// ===== MIGRATION =====
// Migration = các file .sql đánh số (001_, 002_...) trong thư mục migrations/, mỗi file là MỘT lần đổi cấu trúc CSDL.
// Bảng "migrations" ghi lại file nào đã chạy. Mỗi lần server khởi động: chạy những file chưa chạy, theo thứ tự tên.
// Nhờ vậy, ai pull code mới về thì máy họ tự có bảng/cột mới, không phải xóa file .db.
function chayMigration() {
  db.exec(`CREATE TABLE IF NOT EXISTS migrations (
    ten TEXT PRIMARY KEY,
    chay_luc DATETIME DEFAULT CURRENT_TIMESTAMP
  )`);

  const thuMuc = path.join(__dirname, 'migrations');
  const tatCaFile = fs.readdirSync(thuMuc).filter((ten) => ten.endsWith('.sql')).sort();
  const daChay = new Set(db.prepare('SELECT ten FROM migrations').all().map((dong) => dong.ten));

  for (const tenFile of tatCaFile) {
    if (daChay.has(tenFile)) continue;

    const sql = fs.readFileSync(path.join(thuMuc, tenFile), 'utf8');
    // transaction = "làm trọn gói": file chạy lỗi giữa chừng thì hủy hết, không để CSDL nửa cũ nửa mới
    db.transaction(() => {
      db.exec(sql);
      db.prepare('INSERT INTO migrations (ten) VALUES (?)').run(tenFile);
    })();
    console.log(`[CSDL] Đã chạy migration ${tenFile}`);
  }
}

chayMigration();
napDuLieuMau(db);

module.exports = db;
