// Điểm khởi động của server. Người làm: Thăng
// Mỗi bạn làm xong phần mình thì thêm 1–2 dòng "gắn" vào đây (chỗ có chữ TODO).
const path = require('path');
const http = require('http');
const express = require('express');
const session = require('express-session');
const { Server } = require('socket.io');
const config = require('./config');
const { yeuCauDangNhapTrang } = require('./middlewares/auth.middleware');
const db = require('./database/db'); // mở CSDL + chạy migration ngay khi server khởi động
const SQLiteSessionStore = require('./database/session-store');

const app = express();

// Cho phép server đọc dữ liệu JSON mà trình duyệt gửi lên (form đăng nhập, đăng ký...)
app.use(express.json());

// 1. Bật phiên đăng nhập TRƯỚC (để cả bước chặn trang lẫn API phía dưới đều đọc được req.session)
app.use(
  session({
    store: new SQLiteSessionStore(db), // Cất phiên vào bảng phien_dang_nhap (thay RAM) -> tắt server không bị đăng xuất
    secret: config.sessionSecret, // Đọc khóa bí mật từ .env, không ghi cứng vào code
    resave: false,                // Không lưu lại session nếu không có gì thay đổi
    saveUninitialized: false,     // Khách vãng lai chưa đăng nhập thì chưa tạo session rác
    cookie: {
      httpOnly: true,             // Chặn JavaScript trên trình duyệt đọc trộm cookie phiên
      maxAge: 24 * 60 * 60 * 1000, // Giữ đăng nhập trong 1 ngày (tính bằng mili-giây)
    },
  })
);

// 2. Chặn các trang cần đăng nhập TRƯỚC khi express.static gửi file HTML ra ngoài
// host.html ở trung tâm = chế độ tay (người đăng nhập tự chia sẻ màn hình). Trình duyệt máy chủ tự động
// mở host.html ở localhost của MÁY CHỦ GAME (src/may-chu-game.js), không qua đây nữa (mức 2).
app.get('/pages/host.html', yeuCauDangNhapTrang);
app.get('/pages/player.html', yeuCauDangNhapTrang);

// 3. Thư mục public/: trình duyệt xin file nào thì trả file đó (HTML, CSS, JS, ảnh)
app.use(express.static(path.join(__dirname, '..', 'public')));

// 4. Các đường dẫn API
app.use('/api/auth', require('./routes/auth.routes'));
app.use('/api/games', require('./routes/game.routes'));
app.use('/api/phien-choi', require('./routes/phien-choi.routes'));
app.use('/api/xa-hoi', require('./routes/xa-hoi.routes'));

// API thử: kiểm tra server còn sống
app.get('/api/ping', (req, res) => {
  res.json({ ok: true, gio: new Date().toLocaleString('vi-VN') });
});

// Socket.IO cần chạy chung một "cổng" với Express, nên tạo server http bọc cả hai
const server = http.createServer(app);
// CORS (cho phép trang ở "địa chỉ khác" kết nối tới): trình duyệt máy chủ tự động mở host.html ở
// http://localhost:3001 của máy chủ game, rồi kết nối signaling về đây (địa chỉ khác) -> phải cho phép.
// Chỉ cho trang ở localhost/127.0.0.1 (đúng chỗ máy chủ game mở), không mở cửa cho mọi trang web (mức 2, QD-14).
const io = new Server(server, {
  cors: { origin: [/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/] },
});
require('./sockets/room.socket')(io);
require('./sockets/may-chu.socket')(io); // máy chủ game kết nối về, nhận lệnh bật game (mức 2)

// Cho file test (tests/*.test.js) mượn app + server để tự bật ở cổng riêng
module.exports = { app, server };

// Chỉ tự bật server khi chạy trực tiếp "node src/app.js" (npm start), không bật khi file test require() vào
if (require.main === module) {
  // '0.0.0.0' = nghe trên mọi mạng của máy, để máy khác cùng Wi-Fi vào được (cần cho mức 2)
  server.listen(config.port, '0.0.0.0', () => {
    console.log(`Server chạy tại http://localhost:${config.port}`);
    // In địa chỉ IP trong mạng LAN để máy thứ 2 (player) biết gõ gì vào trình duyệt
    const os = require('os');
    // Máy có thể có nhiều card mạng (Wi-Fi, dây, card ảo VMware...) -> in kèm tên để chọn đúng cái Wi-Fi
    for (const [tenCard, danhSach] of Object.entries(os.networkInterfaces())) {
      for (const card of danhSach) {
        if (card.family === 'IPv4' && !card.internal) {
          console.log(`Máy khác cùng mạng mở: http://${card.address}:${config.port}  (${tenCard})`);
        }
      }
    }
  });
}
