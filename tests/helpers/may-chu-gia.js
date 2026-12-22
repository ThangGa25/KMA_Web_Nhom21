// MÁY CHỦ GIẢ cho kiểm thử: kết nối namespace /may-chu y như máy chủ thật, nhưng không chạy game.
// Ghi lại mọi lệnh nhận được để test kiểm tra.
const { io } = require('socket.io-client');

function ketNoiMayChu(diaChi, { maMay, khoa, games = [], headers = {} }) {
  return new Promise((xong, loi) => {
    const socket = io(`${diaChi}/may-chu`, { auth: { maMay, khoa, games }, reconnection: false, transports: ['websocket'], extraHeaders: headers });
    const nhanDuoc = [];
    socket.onAny((suKien, duLieu) => nhanDuoc.push({ suKien, duLieu }));
    socket.on('chao', () => xong({ socket, nhanDuoc, cho: (suKien, ms) => choSuKien(socket, nhanDuoc, suKien, ms) }));
    socket.on('connect_error', (err) => loi(err));
  });
}

// Đợi tới khi nhận sự kiện tên suKien (kể cả đã nhận từ trước)
function choSuKien(socket, nhanDuoc, suKien, ms = 3000) {
  return new Promise((xong, loi) => {
    const daCo = nhanDuoc.find((n) => n.suKien === suKien);
    if (daCo) return xong(daCo.duLieu);
    const henGio = setTimeout(() => loi(new Error(`Không nhận được "${suKien}" sau ${ms}ms`)), ms);
    socket.once(suKien, (duLieu) => {
      clearTimeout(henGio);
      xong(duLieu);
    });
  });
}

function ketNoiNguoiDung(diaChi, token) {
  return new Promise((xong, loi) => {
    const socket = io(diaChi, { auth: { token }, reconnection: false, transports: ['websocket'] });
    const nhanDuoc = [];
    socket.onAny((suKien, duLieu) => nhanDuoc.push({ suKien, duLieu }));
    socket.on('connect', () => xong({ socket, nhanDuoc, cho: (suKien, ms) => choSuKien(socket, nhanDuoc, suKien, ms) }));
    socket.on('connect_error', (err) => loi(err));
  });
}

function goi(socket, suKien, duLieu) {
  return new Promise((xong) => socket.emit(suKien, duLieu, xong));
}

module.exports = { ketNoiMayChu, ketNoiNguoiDung, choSuKien, goi };
