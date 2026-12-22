// GIỚI HẠN TẦN SUẤT (rate limit): chặn dò mật khẩu và spam API.
// Đếm số yêu cầu theo IP trong một khoảng thời gian, vượt thì trả 429 "Quá nhiều yêu cầu".
const { rateLimit } = require('express-rate-limit');

const thongBao = (chu) => ({ loi: chu });

// API nói chung: 300 yêu cầu / phút / IP
const gioiHanApi = rateLimit({
  windowMs: 60 * 1000,
  limit: Number(process.env.RATE_LIMIT_API || 300),
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: thongBao('Bạn thao tác quá nhanh, vui lòng thử lại sau ít phút'),
});

// Đăng nhập / đăng ký: 10 lần / 15 phút / IP (chống dò mật khẩu)
const gioiHanDangNhap = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: Number(process.env.RATE_LIMIT_LOGIN || 10),
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: thongBao('Bạn đã thử quá nhiều lần, vui lòng đợi 15 phút rồi thử lại'),
});

// Ghi chú: đăng ký + đăng nhập dùng CHUNG bộ đếm này (AC-31), đếm cả lần đúng. Nhiều người dùng chung 1 IP
// (phòng máy trường) thì tăng RATE_LIMIT_LOGIN trong .env.
// Webhook SePay: bộ đếm RIÊNG (không chung với người chơi). Yêu cầu mang khóa API ĐÚNG không bị đếm (SePay là bên tin cậy, chặn
// nó = mất tiền khách đã trả); chỉ yêu cầu sai khóa mới bị giới hạn. Nạp cong-sepay lười để không kéo config khi chưa cần.
const gioiHanWebhook = rateLimit({
  windowMs: 60 * 1000,
  limit: Number(process.env.RATE_LIMIT_WEBHOOK || 600),
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  skip: (req) => require('../services/cong-sepay').dungApiKey(req.get('Authorization')),
  message: { success: false, loi: 'Quá nhiều yêu cầu' },
});

module.exports = { gioiHanApi, gioiHanDangNhap, gioiHanWebhook };
