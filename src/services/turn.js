// CẤU HÌNH ICE CHO WEBRTC (STUN + TURN credential TẠM THỜI)
//
// STUN: giúp trình duyệt biết "địa chỉ công khai" của mình để 2 bên nối thẳng với nhau (miễn phí, không tốn băng thông).
// TURN: khi 2 bên không nối thẳng được (mạng công ty, 4G...), hình đi VÒNG qua máy chủ TURN (tốn băng thông -> phải có mật khẩu).
//
// Không phát 1 mật khẩu TURN cố định cho mọi người (lộ là ai cũng dùng ké được). Dùng chuẩn "TURN REST API"
// mà coturn hỗ trợ (use-auth-secret): server web và coturn dùng chung 1 khóa bí mật TURN_SECRET.
//   username   = "<thời điểm hết hạn (giây)>:<tên>"
//   credential = base64( HMAC-SHA1(TURN_SECRET, username) )
// coturn tự tính lại HMAC để kiểm tra, và từ chối khi đã quá thời điểm hết hạn -> mật khẩu tự hết hạn, không cần lưu CSDL.
const crypto = require('crypto');
const config = require('../config');

function taoMatKhauTurn(ten, bayGioGiay = Math.floor(Date.now() / 1000)) {
  const hetHan = bayGioGiay + config.ice.thoiHanTurnGiay;
  const username = `${hetHan}:${ten}`;
  const credential = crypto.createHmac('sha1', config.ice.biMatTurn).update(username).digest('base64');
  return { username, credential, hetHan };
}

// ten: ai dùng (vd "nd-12" hoặc "mc-3") để coturn ghi log được
function layCauHinhIce(ten) {
  const iceServers = [];
  if (config.ice.stun.length) iceServers.push({ urls: config.ice.stun });
  if (config.ice.turn.length && config.ice.biMatTurn) {
    const { username, credential } = taoMatKhauTurn(ten);
    iceServers.push({ urls: config.ice.turn, username, credential });
  }
  return { iceServers, thoiHanGiay: config.ice.thoiHanTurnGiay };
}

module.exports = { layCauHinhIce, taoMatKhauTurn };
