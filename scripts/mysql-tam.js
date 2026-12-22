// MYSQL TẠM (chỉ để thử nhanh khi máy CHƯA cài MySQL): npm run db:local
// Thư viện mysql-memory-server tự tải MySQL bản chính thức về thư mục tạm rồi chạy ở cổng 3307.
// Dữ liệu MẤT khi tắt cửa sổ này. Dùng thật thì cài MySQL 8 (hoặc XAMPP) và sửa DB_* trong .env.
const { createDB } = require('mysql-memory-server');

async function main() {
  const port = Number(process.env.DB_PORT_TAM || 3307);
  console.log('Đang khởi động MySQL tạm (lần đầu phải tải MySQL về, có thể mất vài phút)...');
  const db = await createDB({ port, dbName: 'cloud_gaming', version: process.env.MYSQL_VERSION_TAM || '8.4.x' });
  console.log(`MySQL tạm đã chạy: host=127.0.0.1 port=${db.port} user=${db.username} (không mật khẩu) db=${db.dbName}`);
  console.log('Trong .env đặt: DB_HOST=127.0.0.1, DB_PORT=' + db.port + ', DB_USER=root, DB_PASSWORD=, DB_NAME=cloud_gaming');
  console.log('Nhấn Ctrl+C để tắt (dữ liệu sẽ mất).');
  const tat = async () => {
    await db.stop();
    process.exit(0);
  };
  process.on('SIGINT', tat);
  process.on('SIGTERM', tat);
}

main().catch((err) => {
  console.error('Không khởi động được MySQL tạm:', err.message);
  process.exit(1);
});
