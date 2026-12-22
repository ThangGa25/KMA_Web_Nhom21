// CHẠY MIGRATION: tạo CSDL (nếu chưa có) rồi chạy lần lượt các file src/db/migrations/NNN_*.sql chưa chạy.
// Bảng schema_migrations ghi file nào đã chạy -> chạy lại nhiều lần cũng không sao.
// Gọi tự động khi `npm start`, hoặc chạy tay: npm run db:migrate
const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');
const config = require('../config');
const { kiemTraPhienBan } = require('./kiem-phien-ban');

const THU_MUC = path.join(__dirname, 'migrations');

async function chayMigration({ imLang = false } = {}) {
  // Kết nối riêng, cho phép nhiều câu SQL trong 1 lần gửi (file migration có nhiều CREATE TABLE)
  const ketNoi = await mysql.createConnection({
    host: config.db.host,
    port: config.db.port,
    user: config.db.user,
    password: config.db.password,
    multipleStatements: true,
    charset: 'utf8mb4',
  });
  try {
    // Phiên bản CSDL: in ra để chủ hosting đối chiếu; quá cũ thì dừng với thông báo rõ ràng (trước khi tạo bảng nào)
    const [[{ phienBan }]] = await ketNoi.query('SELECT VERSION() AS phienBan');
    const kq = kiemTraPhienBan(phienBan);
    if (!imLang) console.log(`[CSDL] Máy chủ CSDL: ${phienBan}`);
    if (kq.canhBao && !imLang) console.warn(`[CSDL] ${kq.canhBao}`);
    if (!kq.ok && process.env.BO_QUA_KIEM_PHIEN_BAN !== '1') throw new Error(kq.thongBao);
    // Tên CSDL chỉ cho chữ, số, gạch dưới (vì không truyền bằng ? được)
    if (!/^\w+$/.test(config.db.database)) throw new Error('DB_NAME chỉ được gồm chữ, số, gạch dưới');
    await ketNoi.query(`CREATE DATABASE IF NOT EXISTS \`${config.db.database}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
    await ketNoi.query(`USE \`${config.db.database}\``);
    await ketNoi.query("SET time_zone = '+00:00'");
    await ketNoi.query(`CREATE TABLE IF NOT EXISTS schema_migrations (
      ten VARCHAR(100) PRIMARY KEY, chay_luc DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP)`);

    const [daChay] = await ketNoi.query('SELECT ten FROM schema_migrations');
    const tapDaChay = new Set(daChay.map((d) => d.ten));
    const cacFile = fs.readdirSync(THU_MUC).filter((f) => /^\d{3}_.+\.sql$/.test(f)).sort();

    for (const file of cacFile) {
      if (tapDaChay.has(file)) continue;
      const sql = fs.readFileSync(path.join(THU_MUC, file), 'utf8');
      await ketNoi.query(sql);
      await ketNoi.query('INSERT INTO schema_migrations (ten) VALUES (?)', [file]);
      if (!imLang) console.log(`[CSDL] Đã chạy migration ${file}`);
    }
  } finally {
    await ketNoi.end();
  }
}

// Chạy trực tiếp: node src/db/migrate.js
if (require.main === module) {
  chayMigration()
    .then(() => console.log('[CSDL] Migration xong'))
    .catch((err) => {
      console.error('[CSDL] Lỗi migration:', err.message);
      process.exit(1);
    });
}

module.exports = { chayMigration };
