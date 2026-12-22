// MIDDLEWARE XÁC THỰC + PHÂN QUYỀN (RBAC)
//   canDangNhap: yêu cầu phải có access token hợp lệ -> gắn req.nguoiDung = { id, vaiTro, email, hoTen }
//   canVaiTro('admin'): sau canDangNhap, chỉ cho vai được liệt kê
// Vai trò + trạng thái khóa được đọc LẠI từ CSDL mỗi yêu cầu (không tin hoàn toàn vào token):
// admin khóa tài khoản / đổi vai là có hiệu lực ngay, không phải chờ token 15 phút hết hạn.
const db = require('../db/pool');
const { kiemTraAccessToken } = require('../services/token');
const { LoiHttp } = require('../utils/loi-http');

// Dùng chung cho HTTP và Socket.IO: từ chuỗi token -> người dùng (hoặc ném LoiHttp 401)
async function nguoiDungTuToken(token) {
  if (!token) throw new LoiHttp(401, 'Bạn cần đăng nhập');
  let payload;
  try {
    payload = kiemTraAccessToken(token);
  } catch {
    throw new LoiHttp(401, 'Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại');
  }
  const nd = await db.mot('SELECT id, email, ho_ten, vai_tro, trang_thai FROM nguoi_dung WHERE id = ?', [Number(payload.sub)]);
  if (!nd) throw new LoiHttp(401, 'Tài khoản không tồn tại');
  if (nd.trang_thai !== 'hoat_dong') throw new LoiHttp(401, 'Tài khoản đã bị khóa');
  return { id: nd.id, email: nd.email, hoTen: nd.ho_ten, vaiTro: nd.vai_tro };
}

function layTokenTuHeader(req) {
  const header = req.get('authorization') || '';
  return header.startsWith('Bearer ') ? header.slice(7).trim() : null;
}

async function canDangNhap(req, res, next) {
  try {
    req.nguoiDung = await nguoiDungTuToken(layTokenTuHeader(req));
    next();
  } catch (err) {
    next(err);
  }
}

function canVaiTro(...cacVai) {
  return (req, res, next) => {
    if (!req.nguoiDung) return next(new LoiHttp(401, 'Bạn cần đăng nhập'));
    if (!cacVai.includes(req.nguoiDung.vaiTro)) return next(new LoiHttp(403, 'Bạn không có quyền làm việc này'));
    next();
  };
}

module.exports = { canDangNhap, canVaiTro, nguoiDungTuToken };
