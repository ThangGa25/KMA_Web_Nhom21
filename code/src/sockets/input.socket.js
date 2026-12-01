// Socket.IO trên MÁY CHỦ GAME: nhận thao tác (phím/chuột) từ trình duyệt máy chủ rồi chuyển cho agent (QD-11).
// Người làm: Thăng + Mây (30/11; từ mức 2 chạy trong src/may-chu-game.js, không chạy ở trung tâm)
//
// Ai được gửi 'thao-tac'? CHỈ trang host.html do chính máy này tự mở: nó kết nối kèm { phien, ve } (vé bí mật).
// Thêm nữa, chương trình máy chủ game chỉ nghe ở 127.0.0.1 -> máy khác trong mạng không kết nối tới được.
// Người chơi gửi phím qua DataChannel tới host (đường P2P đã ghép bằng mã phòng chỉ người đó nhận được).
//
// chayGame = src/services/chay-game.js (truyền vào cho dễ thay bằng bản giả khi test)
module.exports = function (io, chayGame) {
  io.on('connection', (socket) => {
    const { phien, ve } = socket.handshake.auth || {};
    if (!chayGame.veHopLe(phien, ve)) return socket.disconnect(true); // không phải trình duyệt máy chủ -> đuổi

    // Kiểm tra lại vé ở MỖI thao tác: phiên có thể đã kết thúc trong lúc socket vẫn mở
    socket.on('thao-tac', (thaoTac) => chayGame.nhanThaoTac(phien, ve, thaoTac));

    // Trình duyệt máy chủ mất kết nối -> nhả hết phím (tránh nhân vật chạy mãi)
    socket.on('disconnect', () => chayGame.nhanThaoTac(phien, ve, { type: 'nha-het' }));
  });
};
