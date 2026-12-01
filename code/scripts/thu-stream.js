// CHẠY THỬ máy chủ stream mới (QD-15) mà chưa cần điều phối/agent. Người làm: Thăng + Mây (01/12)
//
// Cách dùng (Terminal 1 đang chạy npm start):
//   node scripts/thu-stream.js                    -> bộ nén h264_qsv (Intel), 60 FPS
//   node scripts/thu-stream.js h264_nvenc 60      -> bộ nén NVIDIA (cần driver NVIDIA mới)
// Rồi mở http://localhost:3000/pages/player.html, gõ mã phòng in ra ở đây. Ctrl+C để dừng.
// Phím/chuột người chơi chỉ IN RA màn hình, không bấm thật (bản thử không có agent).
require('dotenv').config();
const { taoMayChuStream } = require('../src/services/stream-host');

const [boNen = 'h264_qsv', fps = '60'] = process.argv.slice(2);

const mayChu = taoMayChuStream({
  trungTam: process.env.TRUNG_TAM || 'http://localhost:3000',
  ffmpeg: process.env.FFMPEG || 'ffmpeg',
  boNen,
  fps: Number(fps),
  onThaoTac: (tt) => { if (tt.type !== 'pos' && tt.type !== 'move') console.log('[Thao tác]', JSON.stringify(tt)); },
  onTrangThai: (chu) => console.log(`[Trạng thái] ${chu}`),
});

process.on('SIGINT', () => {
  mayChu.dung();
  setTimeout(() => process.exit(0), 300);
});
