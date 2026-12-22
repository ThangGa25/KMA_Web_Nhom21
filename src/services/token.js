// TOKEN ĐĂNG NHẬP
//   Access token  = JWT, sống 15 phút, gửi kèm mỗi yêu cầu API qua header "Authorization: Bearer <token>".
//                   Server KHÔNG cần lưu: chỉ kiểm tra chữ ký là biết token do mình phát hành.
//   Refresh token = chuỗi ngẫu nhiên, sống 7 ngày, nằm trong cookie httpOnly (JavaScript trên trang không đọc được).
//                   Dùng để xin access token mới. CSDL lưu MÃ BĂM của nó để còn thu hồi (đăng xuất, đổi mật khẩu).
const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const config = require('../config');
const db = require('../db/pool');

const TEN_COOKIE = 'cg_refresh';

function taoAccessToken(nguoiDung) {
  return jwt.sign({ sub: String(nguoiDung.id), vaiTro: nguoiDung.vai_tro }, config.jwt.biMat, {
    algorithm: 'HS256',
    expiresIn: config.jwt.thoiHanAccess,
    issuer: 'cloud-gaming',
  });
}

// Trả về payload nếu token hợp lệ, ném lỗi nếu sai chữ ký / hết hạn.
// Chỉ nhận đúng thuật toán HS256: chặn kiểu tấn công đổi "alg" thành "none".
function kiemTraAccessToken(token) {
  return jwt.verify(token, config.jwt.biMat, { algorithms: ['HS256'], issuer: 'cloud-gaming' });
}

function bam(chuoi) {
  return crypto.createHash('sha256').update(chuoi).digest('hex');
}

// Tạo refresh token mới, lưu mã băm vào CSDL. kn = kết nối trong transaction (nếu có)
async function taoRefreshToken(nguoiDungId, { ip, trinhDuyet } = {}, kn = null) {
  const token = crypto.randomBytes(48).toString('base64url');
  const hetHan = new Date(Date.now() + config.jwt.soNgayRefresh * 24 * 3600 * 1000);
  const sql = 'INSERT INTO refresh_token (nguoi_dung_id, token_bam, het_han_luc, ip, trinh_duyet) VALUES (?, ?, ?, ?, ?)';
  const thamSo = [nguoiDungId, bam(token), hetHan, ip || null, (trinhDuyet || '').slice(0, 255)];
  if (kn) await kn.query(sql, thamSo);
  else await db.query(sql, thamSo);
  return { token, hetHan };
}

// Đổi refresh token cũ lấy cặp token mới (XOAY VÒNG). Trả { nguoiDung, accessToken, refresh } hoặc null.
// Phát hiện dùng lại token đã thu hồi -> có thể token bị đánh cắp -> thu hồi TẤT CẢ phiên đăng nhập của người đó.
async function xoayRefreshToken(tokenCu, thongTin) {
  if (typeof tokenCu !== 'string' || tokenCu.length < 20) return null;
  return db.giaoDich(async (kn) => {
    const [dong] = await kn.query(
      `SELECT rt.id, rt.nguoi_dung_id, rt.het_han_luc, rt.thu_hoi_luc, nd.vai_tro, nd.trang_thai, nd.email, nd.ho_ten
       FROM refresh_token rt JOIN nguoi_dung nd ON nd.id = rt.nguoi_dung_id
       WHERE rt.token_bam = ? FOR UPDATE`,
      [bam(tokenCu)]
    );
    const rt = dong[0];
    if (!rt) return null;
    if (rt.thu_hoi_luc) {
      // (Nhiều tab cùng làm mới một lúc KHÔNG rơi vào đây: trình duyệt xếp hàng các tab bằng navigator.locks – xem public/js/api.js)
      await kn.query('UPDATE refresh_token SET thu_hoi_luc = NOW() WHERE nguoi_dung_id = ? AND thu_hoi_luc IS NULL', [rt.nguoi_dung_id]);
      return { biDungLai: true, nguoiDungId: rt.nguoi_dung_id };
    }
    if (new Date(rt.het_han_luc) < new Date() || rt.trang_thai !== 'hoat_dong') return null;

    await kn.query('UPDATE refresh_token SET thu_hoi_luc = NOW() WHERE id = ?', [rt.id]);
    const nguoiDung = { id: rt.nguoi_dung_id, vai_tro: rt.vai_tro, email: rt.email, ho_ten: rt.ho_ten };
    const refresh = await taoRefreshToken(rt.nguoi_dung_id, thongTin, kn);
    return { nguoiDung, accessToken: taoAccessToken(nguoiDung), refresh };
  });
}

async function thuHoiRefreshToken(token) {
  if (typeof token !== 'string') return;
  await db.query('UPDATE refresh_token SET thu_hoi_luc = NOW() WHERE token_bam = ? AND thu_hoi_luc IS NULL', [bam(token)]);
}

// Thu hồi mọi phiên đăng nhập của 1 người (đổi mật khẩu, bị khóa). Có thể chừa lại 1 token (phiên hiện tại).
async function thuHoiTatCa(nguoiDungId, chuaLaiToken = null) {
  if (chuaLaiToken) {
    await db.query('UPDATE refresh_token SET thu_hoi_luc = NOW() WHERE nguoi_dung_id = ? AND thu_hoi_luc IS NULL AND token_bam <> ?',
      [nguoiDungId, bam(chuaLaiToken)]);
  } else {
    await db.query('UPDATE refresh_token SET thu_hoi_luc = NOW() WHERE nguoi_dung_id = ? AND thu_hoi_luc IS NULL', [nguoiDungId]);
  }
}

// Cookie chứa refresh token: httpOnly (JS không đọc), SameSite=Strict (trang web khác không gửi kèm được -> chống CSRF),
// Secure khi chạy HTTPS, chỉ gửi cho đường dẫn /api/auth.
function tuyChonCookie(req) {
  return { httpOnly: true, sameSite: 'strict', secure: req.secure, path: '/api/auth' };
}

module.exports = {
  TEN_COOKIE, taoAccessToken, kiemTraAccessToken, taoRefreshToken, xoayRefreshToken,
  thuHoiRefreshToken, thuHoiTatCa, tuyChonCookie, bam,
};
