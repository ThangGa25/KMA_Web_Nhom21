// SAO LƯU CSDL ra 1 file JSON (npm run backup) – không cần cài mysqldump.
// File nằm ở sao-luu/cloud-gaming-<thời điểm>.json (thư mục này không lên Git: có email, mã băm mật khẩu).
// Khôi phục: npm run restore -- sao-luu/<file>.json
//
// Cách làm: đọc danh sách bảng trong CSDL, mỗi bảng SELECT * rồi ghi lại.
// Cột "sinh tự động" (GENERATED, ví dụ khoa_nguoi_dung) không cần lưu: MySQL tự tính lại khi khôi phục.
require('dotenv').config();
const fs = require('fs');
const path = require('path');
const db = require('../src/db/pool');
const config = require('../src/config');

const THU_MUC = path.join(__dirname, '..', 'sao-luu');

// Ngày giờ ghi thành { $ngay: "ISO" } để lúc khôi phục đổi lại đúng kiểu Date (UTC)
function chuyenGiaTri(gt) {
  if (gt instanceof Date) return { $ngay: gt.toISOString() };
  if (Buffer.isBuffer(gt)) return { $nhiPhan: gt.toString('base64') };
  return gt;
}

async function saoLuu() {
  const batDau = Date.now();
  const bang = await db.query(
    "SELECT TABLE_NAME AS ten FROM information_schema.TABLES WHERE TABLE_SCHEMA = ? AND TABLE_TYPE = 'BASE TABLE' ORDER BY TABLE_NAME",
    [config.db.database]
  );
  const ketQua = { phienBan: 1, csdl: config.db.database, luc: new Date().toISOString(), bang: {} };
  let tongDong = 0;
  for (const { ten } of bang) {
    const cot = await db.query(
      `SELECT COLUMN_NAME AS ten FROM information_schema.COLUMNS
       WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ? AND EXTRA NOT LIKE '%VIRTUAL GENERATED%' AND EXTRA NOT LIKE '%STORED GENERATED%'
       ORDER BY ORDINAL_POSITION`,
      // Lưu ý: cột "DEFAULT CURRENT_TIMESTAMP" có EXTRA = 'DEFAULT_GENERATED' -> VẪN phải lưu (diễn tập đã bắt lỗi này)
      [config.db.database, ten]
    );
    const tenCot = cot.map((c) => c.ten);
    const dong = await db.query(`SELECT ${tenCot.map((c) => `\`${c}\``).join(', ')} FROM \`${ten}\``);
    ketQua.bang[ten] = { cot: tenCot, dong: dong.map((d) => tenCot.map((c) => chuyenGiaTri(d[c]))) };
    tongDong += dong.length;
  }
  fs.mkdirSync(THU_MUC, { recursive: true });
  const tenFile = path.join(THU_MUC, `cloud-gaming-${ketQua.luc.replace(/[:.]/g, '-')}.json`);
  fs.writeFileSync(tenFile, JSON.stringify(ketQua), { mode: 0o600 });
  console.log(`Đã sao lưu ${bang.length} bảng, ${tongDong} dòng -> ${path.relative(process.cwd(), tenFile)} (${Date.now() - batDau} ms)`);
  return tenFile;
}

if (require.main === module) {
  saoLuu()
    .catch((err) => {
      console.error('Sao lưu thất bại:', err.message);
      process.exitCode = 1;
    })
    .finally(() => db.dong());
}

module.exports = { saoLuu };
