// IP DỰ PHÒNG: khi Passenger nói chuyện với ứng dụng qua socket (không phải TCP) mà proxy không gửi X-Forwarded-For,
// Express không biết IP (req.ip = undefined) -> bộ đếm giới hạn tần suất lỗi. Gán 0.0.0.0 (cả nhóm dùng chung 1 bộ đếm - an toàn hơn là lỗi).
// Có X-Forwarded-For và TRUST_PROXY đúng thì req.ip đã đúng, không đụng tới.
function ipDuPhong(req, res, next) {
  if (req.ip === undefined) Object.defineProperty(req, 'ip', { value: '0.0.0.0', configurable: true });
  next();
}

module.exports = { ipDuPhong };
