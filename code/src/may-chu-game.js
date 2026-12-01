// MÁY CHỦ GAME (mức 2, QD-14): chạy trên MỖI laptop cho mượn làm máy chủ. Lệnh: npm run may-chu
// Người làm: Thăng + Mây (30/11)
//
// Một nhóm có 2 loại chương trình:
//   npm start     = MÁY TRUNG TÂM (src/app.js): web, CSDL, đăng nhập, signaling, bộ điều phối. Chỉ 1 máy chạy.
//   npm run may-chu = MÁY CHỦ GAME (file này): nhận lệnh bật game, chạy game + agent. Máy nào cho mượn thì chạy.
// Máy trung tâm cũng có thể chạy thêm máy chủ game (mở 2 Terminal).
//
// File này làm 3 việc:
//   1. Kết nối về trung tâm (kênh /may-chu, có khóa chung), khai báo "tôi có game gì", chờ lệnh.
//   2. Mở 1 web server NHỎ chỉ cho chính máy này (127.0.0.1): phục vụ host.html ở localhost để getDisplayMedia
//      chạy được, nhận báo cáo mã phòng và nhận phím/chuột cho agent.
//   3. Nối hai bên: lệnh từ trung tâm -> chay-game.js; trạng thái từ chay-game.js -> trung tâm.
const os = require('os');
const path = require('path');
const http = require('http');
const express = require('express');
const { Server } = require('socket.io');
const { io: ketNoiToi } = require('socket.io-client');
const config = require('./config');
const chayGame = require('./services/chay-game');

if (!config.mayChuKhoa) {
  console.error('Thiếu MAY_CHU_KHOA trong file .env (phải giống hệt máy trung tâm). Xem .env.example.');
  process.exit(1);
}
if (process.platform !== 'win32') {
  console.error('Máy chủ game chỉ chạy trên Windows (agent dùng SendInput của Windows).');
  process.exit(1);
}

// ===== 2. WEB SERVER NHỎ (chỉ localhost) =====
const app = express();
app.use(express.json());

// host.html chỉ mở được bằng vé của phiên đang chạy trên máy này
app.get('/pages/host.html', (req, res, next) => {
  if (chayGame.veHopLe(req.query.phien, req.query.ve)) return next();
  res.status(403).send('Chỉ trình duyệt máy chủ (do máy chủ game tự mở) mới vào được trang này.');
});
// auth.js trên host.html có hỏi /api/auth/me: ở đây không có đăng nhập -> trả "chưa đăng nhập" cho gọn
app.get('/api/auth/me', (req, res) => res.status(401).json({ ok: false }));
app.use(express.static(path.join(__dirname, '..', 'public')));

// Trình duyệt máy chủ báo mã phòng / lỗi (host.js gọi bằng đường dẫn tương đối nên tới đúng máy này)
app.post('/api/phien-choi/:id/bao-cao', (req, res) => {
  const { ve, maPhong, loi } = req.body || {};
  const ok = chayGame.nhanBaoCao(req.params.id, ve, { maPhong, loi });
  res.status(ok ? 200 : 403).json({ ok });
});
// Trình duyệt máy chủ báo người chơi đã đi (30 giây không quay lại)
app.post('/api/phien-choi/:id/ket-thuc', (req, res) => {
  const ok = chayGame.ketThuc(req.params.id, { ve: req.body?.ve });
  res.status(ok ? 200 : 403).json({ ok });
});

const server = http.createServer(app);
require('./sockets/input.socket')(new Server(server), chayGame);

// ===== 1. KẾT NỐI VỀ TRUNG TÂM =====
const games = chayGame.layGameChayDuoc();
const trungTam = ketNoiToi(`${config.trungTam}/may-chu`, {
  auth: { khoa: config.mayChuKhoa, ten: os.hostname(), games },
  // Rớt mạng thì tự kết nối lại, chờ tối đa 5 giây giữa các lần thử
  reconnectionDelayMax: 5000,
});

trungTam.on('connect', () => console.log(`[Máy chủ game] Đã kết nối trung tâm ${config.trungTam}`));
trungTam.on('connect_error', (err) => {
  // err.message là lý do trung tâm trả về ("Sai khóa máy chủ"...) hoặc lỗi mạng (không tìm thấy máy)
  console.error(`[Máy chủ game] Chưa kết nối được trung tâm ${config.trungTam}: ${err.message}. Đang thử lại...`);
});
trungTam.on('disconnect', () => {
  console.log('[Máy chủ game] Mất kết nối trung tâm');
  chayGame.huyKhiMatTrungTam();
});

// ===== 3. NỐI HAI BÊN =====
trungTam.on('bat-game', (lenh, traLoi) => {
  try {
    chayGame.batDau(lenh || {});
    traLoi({ ok: true });
  } catch (err) {
    traLoi({ ok: false, loi: err.message });
  }
});
trungTam.on('ket-thuc', ({ phienId } = {}) => chayGame.ketThuc(phienId, { tuTrungTam: true }));
chayGame.datHamBao((trangThai) => trungTam.emit('trang-thai', trangThai));

// '127.0.0.1' (không phải '0.0.0.0' như trung tâm): chỉ chính máy này vào được -> người khác trong mạng
// không gọi được bao-cao / thao-tac của máy chủ game.
server.listen(config.mayChuPort, '127.0.0.1', () => {
  console.log(`[Máy chủ game] "${os.hostname()}" chạy ở http://localhost:${config.mayChuPort} (chỉ máy này)`);
  console.log(`[Máy chủ game] Game có trên máy: ${games.map((g) => g.maChay).join(', ') || '(chưa có – xem may-chu-game.json)'}`);
});
