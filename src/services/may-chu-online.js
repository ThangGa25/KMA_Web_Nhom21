// DANH SÁCH MÁY CHỦ ĐANG ONLINE (lưu trong RAM của server).
// "Online" = đang giữ kết nối Socket.IO tới server. Mất kết nối là biết ngay, nên không lưu cái này trong CSDL.
// mayChuId -> { socketId, ten, ketNoiLuc }
const dangOnline = new Map();

function them(mayChuId, socketId, ten) {
  dangOnline.set(mayChuId, { socketId, ten, ketNoiLuc: new Date() });
}

// Chỉ xóa nếu đúng socket đó (máy kết nối lại bằng socket mới thì socket cũ rớt sau không được xóa nhầm)
function bo(mayChuId, socketId) {
  const may = dangOnline.get(mayChuId);
  if (may && may.socketId === socketId) dangOnline.delete(mayChuId);
}

function coOnline(mayChuId) {
  return dangOnline.has(mayChuId);
}

function layIdOnline() {
  return [...dangOnline.keys()];
}

function layThongTin(mayChuId) {
  return dangOnline.get(mayChuId) || null;
}

// Cho kiểm thử: xóa sạch
function xoaHet() {
  dangOnline.clear();
}

module.exports = { them, bo, coOnline, layIdOnline, layThongTin, xoaHet };
