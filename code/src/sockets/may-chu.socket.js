// Kênh Socket.IO "/may-chu" ở MÁY TRUNG TÂM: các máy chủ game kết nối vào đây để nhận lệnh (mức 2, QD-14).
// Người làm: Thăng + Mây (30/11)
//
// Vì sao kênh riêng ("namespace")? Trình duyệt người chơi dùng kênh mặc định "/" cho signaling (của Phúc).
// Tách kênh để máy chủ game có "cửa" riêng, có người gác (khóa) riêng, không lẫn với người chơi.
const crypto = require('crypto');
const config = require('../config');
const dieuPhoi = require('../services/dieu-phoi');

// So khóa kiểu "thời gian cố định": so từng ký tự rồi dừng ngay khi sai thì kẻ gian đo được thời gian trả lời
// để đoán dần khóa. timingSafeEqual luôn so hết -> không lộ gì. (Băm trước để 2 chuỗi luôn dài bằng nhau.)
function khopKhoa(khoa) {
  if (!config.mayChuKhoa || typeof khoa !== 'string') return false;
  const bam = (chu) => crypto.createHash('sha256').update(chu).digest();
  return crypto.timingSafeEqual(bam(khoa), bam(config.mayChuKhoa));
}

module.exports = function (io) {
  const kenh = io.of('/may-chu');

  // "Người gác cổng" của Socket.IO: chạy TRƯỚC khi cho kết nối. Gọi next(lỗi) = đuổi về.
  kenh.use((socket, next) => {
    if (!config.mayChuKhoa) return next(new Error('Trung tâm chưa đặt MAY_CHU_KHOA trong .env'));
    if (!khopKhoa(socket.handshake.auth?.khoa)) return next(new Error('Sai khóa máy chủ'));
    next();
  });

  kenh.on('connection', (socket) => {
    dieuPhoi.themMayChu(socket, socket.handshake.auth);
    socket.on('trang-thai', (tt) => dieuPhoi.nhanTrangThai(socket.id, tt));
    socket.on('disconnect', () => dieuPhoi.boMayChu(socket.id));
  });
};
