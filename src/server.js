// ĐIỂM KHỞI ĐỘNG SERVER: npm start
//   1. Đọc cấu hình (.env) – sai thì dừng ngay
//   2. Chạy migration (tạo/cập nhật bảng) + dữ liệu mẫu nếu CSDL còn trống
//   3. Dọn các phiên dở dang của lần chạy trước
//   4. Mở server HTTP (hoặc HTTPS nếu có chứng chỉ) + Socket.IO
//   5. Bật bộ giám sát phiên chơi (mỗi 10 giây)
const fs = require('fs');
const http = require('http');
const https = require('https');
const config = require('./config');
const db = require('./db/pool');
const { chayMigration } = require('./db/migrate');
const { napDuLieuMau } = require('./db/seed');
const { taoAdminDauTien } = require('./db/tao-admin');
const { taoApp } = require('./app');
const { taoSocket } = require('./sockets');
const dieuPhoi = require('./services/dieu-phoi');

async function khoiDong() {
  await chayMigration();
  const admin = await taoAdminDauTien();
  if (admin.daTao) console.log(`[CSDL] ${admin.lyDo}` + ' (nhớ xóa ADMIN_MAT_KHAU khỏi biến môi trường)');
  else if (process.env.ADMIN_EMAIL || process.env.ADMIN_MAT_KHAU) console.warn(`[CSDL] Bỏ qua tạo admin: ${admin.lyDo}`);
  const [{ so }] = await db.query('SELECT COUNT(*) AS so FROM nguoi_dung');
  // Dữ liệu mẫu có tài khoản admin mật khẩu công khai -> production KHÔNG tự nạp (muốn nạp phải đặt SEED_AUTO=1)
  const tuNap = config.laProduction ? process.env.SEED_AUTO === '1' : process.env.SEED_AUTO !== '0';
  if (!so && tuNap) {
    console.log('[CSDL] CSDL trống -> nạp dữ liệu mẫu');
    await napDuLieuMau();
  }
  await dieuPhoi.khoiPhucSauKhoiDong();

  // Có chứng chỉ -> HTTPS (+ WSS cho Socket.IO). Không có -> HTTP (localhost vẫn được trình duyệt coi là an toàn)
  const dungHttps = Boolean(config.https.fileChungChi && config.https.fileKhoa);
  const app = taoApp({ dungHttps });
  const server = dungHttps
    ? https.createServer({ cert: fs.readFileSync(config.https.fileChungChi), key: fs.readFileSync(config.https.fileKhoa) }, app)
    : http.createServer(app);
  const io = taoSocket(server);

  const henGio = setInterval(() => {
    dieuPhoi.giamSat().catch((err) => console.error('[Giám sát] Lỗi:', err.message));
  }, config.phien.chuKyGiamSatMs);

  await new Promise((xong) => server.listen(config.port, xong));
  console.log(config.laSocket
    ? `Cloud Gaming đang chạy qua socket của Passenger (${config.moiTruong})`
    : `Cloud Gaming đang chạy: ${dungHttps ? 'https' : 'http'}://localhost:${config.port} (${config.moiTruong})`);

  // Tắt êm (Ctrl+C): ngừng nhận yêu cầu mới, đóng Socket.IO, đóng kết nối CSDL
  const tat = async () => {
    console.log('Đang tắt server...');
    clearInterval(henGio);
    io.close();
    server.close();
    await db.dong();
    process.exit(0);
  };
  process.on('SIGINT', tat);
  process.on('SIGTERM', tat);
}

// Lưới an toàn cuối cùng: lỗi bất đồng bộ không ai bắt -> ghi log, KHÔNG tắt server của mọi người
process.on('unhandledRejection', (err) => console.error('[Lỗi chưa bắt]', err));

khoiDong().catch((err) => {
  console.error('Không khởi động được server:', err.message);
  if (err.code === 'ECONNREFUSED') console.error('-> Chưa bật MySQL? Kiểm tra DB_HOST/DB_PORT trong .env (hoặc chạy: npm run db:local)');
  if (err.code === 'ER_ACCESS_DENIED_ERROR') console.error('-> Sai DB_USER/DB_PASSWORD trong .env');
  process.exit(1);
});
