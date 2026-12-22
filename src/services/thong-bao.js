// THÔNG BÁO THỜI GIAN THỰC: các service gọi file này để "đẩy" tin tới trình duyệt qua Socket.IO,
// không cần biết Socket.IO được dựng ở đâu (tránh 2 file require lẫn nhau).
//   Người chơi: mỗi socket đăng nhập vào phòng "nd:<id>"   -> guiNguoiDung(id, ...)
//   Admin:      vào thêm phòng "admin"                       -> guiAdmin(...)
//   Máy chủ:    namespace /may-chu, phòng "mc:<id>"          -> guiMayChu(id, ...)
let io = null;

function datIo(ioMoi) {
  io = ioMoi;
}

function guiNguoiDung(nguoiDungId, suKien, duLieu) {
  if (io) io.to(`nd:${nguoiDungId}`).emit(suKien, duLieu);
}

function guiAdmin(suKien, duLieu) {
  if (io) io.to('admin').emit(suKien, duLieu);
}

function guiMayChu(mayChuId, suKien, duLieu) {
  if (io) io.of('/may-chu').to(`mc:${mayChuId}`).emit(suKien, duLieu);
}

// Ngắt hẳn kết nối của 1 máy chủ (cấp lại khóa / xóa máy): server tự ngắt, không trông chờ máy tự giác
function ngatMayChu(mayChuId) {
  if (io) io.of('/may-chu').in(`mc:${mayChuId}`).disconnectSockets(true);
}

// Gửi tới đúng 1 socket (vd: tab đang điều khiển phiên chơi)
function guiSocket(socketId, suKien, duLieu) {
  if (io) io.to(socketId).emit(suKien, duLieu);
}

// Người dùng có đang mở ít nhất 1 tab (socket) không? Hàng chờ chỉ cấp máy cho người còn ở đó.
function nguoiDungOnline(nguoiDungId) {
  if (!io) return true; // chưa dựng Socket.IO (vd: chạy script) -> không chặn
  const phong = io.of('/').adapter.rooms.get(`nd:${nguoiDungId}`);
  return Boolean(phong && phong.size > 0);
}

// Ngắt mọi tab của 1 người dùng (admin khóa tài khoản – BR-08)
function ngatNguoiDung(nguoiDungId) {
  if (io) io.in(`nd:${nguoiDungId}`).disconnectSockets(true);
}

module.exports = { datIo, guiNguoiDung, guiAdmin, guiMayChu, guiSocket, ngatMayChu, nguoiDungOnline, ngatNguoiDung };
