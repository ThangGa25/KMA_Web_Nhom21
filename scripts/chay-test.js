// CHẠY KIỂM THỬ: npm test
// Bật 1 MySQL tạm dùng chung cho cả lượt test (nếu chưa có TEST_DB_HOST), rồi chạy node --test.
// Mỗi file test tự tạo 1 CSDL riêng tên ngẫu nhiên trong MySQL đó và xóa khi xong.
const { spawn } = require('child_process');

async function main() {
  let mysqlTam = null;
  const env = { ...process.env };
  if (!env.TEST_DB_HOST) {
    const { createDB } = require('mysql-memory-server');
    console.log('[Test] Đang bật MySQL tạm...');
    mysqlTam = await createDB({ version: env.MYSQL_VERSION_TAM || '8.4.x', logLevel: 'ERROR' });
    Object.assign(env, { TEST_DB_HOST: '127.0.0.1', TEST_DB_PORT: String(mysqlTam.port), TEST_DB_USER: mysqlTam.username, TEST_DB_PASSWORD: '' });
  }
  const cacFile = process.argv.slice(2);
  const thamSo = ['--test', '--test-reporter=spec', ...(cacFile.length ? cacFile : ['tests/**/*.test.js'])];
  const ma = await new Promise((xong) => {
    const tienTrinh = spawn(process.execPath, thamSo, { stdio: 'inherit', env });
    tienTrinh.on('exit', (code) => xong(code ?? 1));
  });
  if (mysqlTam) await mysqlTam.stop();
  process.exit(ma);
}

main().catch((err) => {
  console.error('[Test] Lỗi:', err);
  process.exit(1);
});
