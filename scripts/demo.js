// CHẠY THỬ BẰNG 1 LỆNH (máy chưa cài MySQL cũng được): npm run demo
//   1. Chưa có .env -> chép từ .env.example và sinh khóa bí mật ngẫu nhiên
//   2. Bật MySQL tạm (mysql-memory-server, cổng 3307) – lần đầu tải MySQL về nên hơi lâu
//   3. Chạy server với CSDL đó: tự tạo bảng + nạp dữ liệu mẫu
// Dữ liệu MẤT khi tắt (Ctrl+C). Dùng lâu dài: cài MySQL 8/XAMPP, sửa DB_* trong .env rồi chạy npm start.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { spawn } = require('child_process');
const { createDB } = require('mysql-memory-server');

const GOC = path.join(__dirname, '..');
const FILE_ENV = path.join(GOC, '.env');

function taoEnvNeuChuaCo() {
  if (fs.existsSync(FILE_ENV)) return;
  const ngauNhien = () => crypto.randomBytes(36).toString('base64url');
  const noiDung = fs.readFileSync(path.join(GOC, '.env.example'), 'utf8')
    .replace(/^JWT_SECRET=.*$/m, `JWT_SECRET=${ngauNhien()}`)
    .replace(/^PAYMENT_SECRET=.*$/m, `PAYMENT_SECRET=${ngauNhien()}`);
  fs.writeFileSync(FILE_ENV, noiDung);
  console.log('Đã tạo file .env (khóa bí mật ngẫu nhiên).');
}

async function main() {
  taoEnvNeuChuaCo();
  const cong = Number(process.env.DB_PORT_TAM || 3307);
  console.log('Đang bật MySQL tạm (lần đầu phải tải MySQL, có thể mất vài phút)...');
  const mysql = await createDB({ port: cong, dbName: 'cloud_gaming', version: process.env.MYSQL_VERSION_TAM || '8.4.x', logLevel: 'ERROR' });
  console.log(`MySQL tạm chạy ở cổng ${mysql.port}.`);

  // Biến môi trường của tiến trình con ĐÈ lên .env (dotenv không ghi đè biến đã có)
  const server = spawn(process.execPath, [path.join(GOC, 'src', 'server.js')], {
    cwd: GOC,
    stdio: 'inherit',
    env: { ...process.env, DB_HOST: '127.0.0.1', DB_PORT: String(mysql.port), DB_USER: mysql.username, DB_PASSWORD: '', DB_NAME: 'cloud_gaming' },
  });

  const tat = async () => {
    server.kill();
    await mysql.stop();
    process.exit(0);
  };
  process.on('SIGINT', tat);
  process.on('SIGTERM', tat);
  server.on('exit', async (ma) => {
    await mysql.stop();
    process.exit(ma || 0);
  });
}

main().catch((err) => {
  console.error('Không chạy được bản demo:', err.message);
  process.exit(1);
});
