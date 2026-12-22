// GIỚI HẠN ĐỔI MÃ GHÉP: chỉ đếm yêu cầu THẤT BẠI theo IP (chống dò mã); yêu cầu đúng không bị đếm.
// Tách khỏi gioi-han.js (dùng chung) để không đụng file của phần thanh toán.
const { rateLimit } = require('express-rate-limit');

function taoGioiHanGhep(soLan = Number(process.env.RATE_LIMIT_GHEP || 30)) {
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: soLan,
    skipSuccessfulRequests: true,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { loi: 'Thử mã ghép sai quá nhiều lần, vui lòng đợi 15 phút rồi thử lại' },
  });
}

module.exports = { taoGioiHanGhep, gioiHanGhep: taoGioiHanGhep() };
