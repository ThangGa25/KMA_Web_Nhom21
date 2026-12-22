// KHÔI PHỤC CSDL từ file sao lưu (npm run restore -- sao-luu/<file>.json)
// ⚠ GHI ĐÈ toàn bộ dữ liệu hiện có trong CSDL đang cấu hình ở .env. Hãy dừng server trước khi khôi phục.
//
// Các bước: tạo bảng nếu chưa có (chạy migration) -> trong 1 transaction: xóa dữ liệu cũ, chép lại từng bảng
// -> lỗi giữa chừng thì ROLLBACK, CSDL giữ nguyên như trước khi chạy.
require('dotenv').config();
const fs = require('fs');
const db = require('../src/db/pool');
const { chayMigration } = require('../src/db/migrate');

const LO = 500; // mỗi câu INSERT chèn tối đa 500 dòng

function traGiaTri(gt) {
  if (gt && typeof gt === 'object' && '$ngay' in gt) return new Date(gt.$ngay);
  if (gt && typeof gt === 'object' && '$nhiPhan' in gt) return Buffer.from(gt.$nhiPhan, 'base64');
  // Cột JSON (ví dụ nhat_ky.chi_tiet) đọc ra là object -> ghi lại dạng chuỗi JSON
  if (gt && typeof gt === 'object') return JSON.stringify(gt);
  return gt;
}

async function khoiPhuc(tenFile) {
  const batDau = Date.now();
  const saoLuu = JSON.parse(fs.readFileSync(tenFile, 'utf8'));
  if (saoLuu.phienBan !== 1 || !saoLuu.bang) throw new Error('File không phải bản sao lưu Cloud Gaming');

  await chayMigration({ imLang: true });
  let tongDong = 0;
  await db.giaoDich(async (kn) => {
    await kn.query('SET FOREIGN_KEY_CHECKS = 0'); // chép theo thứ tự bất kỳ, khóa ngoại kiểm lại ở cuối bằng dữ liệu gốc
    for (const [ten, { cot, dong }] of Object.entries(saoLuu.bang)) {
      if (ten === 'schema_migrations') continue; // migration vừa chạy ở trên đã ghi bảng này
      await kn.query(`DELETE FROM \`${ten}\``);
      for (let i = 0; i < dong.length; i += LO) {
        const lo = dong.slice(i, i + LO).map((d) => d.map(traGiaTri));
        await kn.query(`INSERT INTO \`${ten}\` (${cot.map((c) => `\`${c}\``).join(', ')}) VALUES ?`, [lo]);
      }
      tongDong += dong.length;
    }
    await kn.query('SET FOREIGN_KEY_CHECKS = 1');
  });
  const giay = ((Date.now() - batDau) / 1000).toFixed(1);
  const tuoi = Math.round((Date.now() - new Date(saoLuu.luc)) / 60000);
  console.log(`Đã khôi phục ${tongDong} dòng trong ${giay} giây (RTO đo được). Bản sao lưu lúc ${saoLuu.luc}: mất tối đa ${tuoi} phút dữ liệu gần nhất (RPO).`);
  return { tongDong, giay: Number(giay) };
}

if (require.main === module) {
  const tenFile = process.argv[2];
  if (!tenFile) {
    console.error('Cách dùng: npm run restore -- sao-luu/<file>.json');
    process.exit(1);
  }
  khoiPhuc(tenFile)
    .catch((err) => {
      console.error('Khôi phục thất bại (CSDL giữ nguyên):', err.message);
      process.exitCode = 1;
    })
    .finally(() => db.dong());
}

module.exports = { khoiPhuc };
