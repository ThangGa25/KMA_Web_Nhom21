// Socket.IO nhận thao tác (phím/chuột) từ TRÌNH DUYỆT MÁY CHỦ rồi chuyển cho agent (QD-11). Người làm: Thăng + Mây (30/11)
// Tách riêng khỏi room.socket.js (signaling của Phúc) để không sửa chung một file.
//
// Ai được gửi 'thao-tac'? CHỈ trang host.html do bộ điều phối tự mở: nó kết nối kèm { phien, ve } (vé bí mật).
// Trình duyệt người chơi không có vé -> có gửi 'thao-tac' cũng bị lờ đi.
// Người chơi gửi phím qua DataChannel tới host (đường P2P đã được ghép bằng mã phòng chỉ người đó nhận được).
const dieuPhoi = require('../services/dieu-phoi');

module.exports = function (io) {
  io.on('connection', (socket) => {
    const { phien, ve } = socket.handshake.auth || {};
    if (!dieuPhoi.veHopLe(phien, ve)) return; // không phải trình duyệt máy chủ -> không nghe

    // Kiểm tra lại vé ở MỖI thao tác: phiên có thể đã kết thúc trong lúc socket vẫn mở
    socket.on('thao-tac', (thaoTac) => dieuPhoi.nhanThaoTac(phien, ve, thaoTac));

    // Trình duyệt máy chủ mất kết nối -> nhả hết phím (tránh nhân vật chạy mãi)
    socket.on('disconnect', () => dieuPhoi.nhanThaoTac(phien, ve, { type: 'nha-het' }));
  });
};
