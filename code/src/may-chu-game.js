// MÁY CHỦ GAME (mức 2, QD-14): chạy trên MỖI laptop cho mượn làm máy chủ. Lệnh: npm run may-chu
// Người làm: Thăng + Mây (30/11; 01/12 bỏ Edge + web server nhỏ, stream bằng ffmpeg + WebRTC – QD-15)
//
// Một nhóm có 2 loại chương trình:
//   npm start     = MÁY TRUNG TÂM (src/app.js): web, CSDL, đăng nhập, signaling, bộ điều phối. Chỉ 1 máy chạy.
//   npm run may-chu = MÁY CHỦ GAME (file này): nhận lệnh bật game, chạy game + stream + agent. Máy nào cho mượn thì chạy.
// Máy trung tâm cũng có thể chạy thêm máy chủ game (mở 2 Terminal).
//
// File này làm 2 việc:
//   1. Kết nối về trung tâm (kênh /may-chu, có khóa chung), khai báo "tôi có game gì", chờ lệnh.
//   2. Nối hai bên: lệnh từ trung tâm -> chay-game.js; trạng thái từ chay-game.js -> trung tâm.
// Máy chủ game KHÔNG mở cổng web nào: stream (stream-host.js) tự kết nối RA trung tâm để signaling,
// video + phím/chuột đi thẳng qua WebRTC tới người chơi. Ít cửa mở = ít chỗ cho người lạ gõ vào.
const os = require('os');
const { io: ketNoiToi } = require('socket.io-client');
const config = require('./config');
const chayGame = require('./services/chay-game');

if (!config.mayChuKhoa) {
  console.error('Thiếu MAY_CHU_KHOA trong file .env (phải giống hệt máy trung tâm). Xem .env.example.');
  process.exit(1);
}
if (process.platform !== 'win32') {
  console.error('Máy chủ game chỉ chạy trên Windows (agent dùng SendInput của Windows, quay màn hình bằng ddagrab).');
  process.exit(1);
}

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

// ===== 2. NỐI HAI BÊN =====
trungTam.on('bat-game', (lenh, traLoi) => {
  try {
    chayGame.batDau(lenh || {});
    traLoi({ ok: true });
  } catch (err) {
    traLoi({ ok: false, loi: err.message });
  }
});
trungTam.on('ket-thuc', ({ phienId } = {}) => chayGame.ketThuc(phienId));
chayGame.datHamBao((trangThai) => trungTam.emit('trang-thai', trangThai));

console.log(`[Máy chủ game] "${os.hostname()}" – game có trên máy: ${games.map((g) => g.maChay).join(', ') || '(chưa có – xem may-chu-game.json)'}`);
// Kiểm tra ffmpeg ngay lúc khởi động: thiếu/cũ thì báo luôn, khỏi đợi người chơi bấm Chơi mới biết
chayGame.kiemTraFfmpeg().then((loi) => {
  if (loi) console.error(`[Máy chủ game] ⚠ ${loi}. Sửa "ffmpeg" trong may-chu-game.json.`);
  else console.log('[Máy chủ game] ffmpeg OK (có gfxcapture)');
});
