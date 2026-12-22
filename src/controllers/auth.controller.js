// TÀI KHOẢN & XÁC THỰC: đăng ký, đăng nhập, làm mới token, đăng xuất, xem/đổi thông tin.
// Express 5: hàm async ném lỗi thì Express tự chuyển sang middleware xử lý lỗi, không cần try/catch.
const bcrypt = require('bcryptjs');
const db = require('../db/pool');
const kiemTra = require('../utils/kiem-tra');
const { LoiHttp } = require('../utils/loi-http');
const tokenSv = require('../services/token');
const nhatKy = require('../services/nhat-ky');

const DO_KHO_BCRYPT = 10;
// Mã băm giả để so sánh khi email không tồn tại: thời gian trả lời giống hệt email có thật
// -> kẻ gian không đo thời gian để dò email nào đã đăng ký.
const MA_BAM_GIA = bcrypt.hashSync('khong-co-tai-khoan-nay-1', DO_KHO_BCRYPT);

function thongTinMay(req) {
  return { ip: req.ip, trinhDuyet: req.get('user-agent') };
}

// Trả token cho trình duyệt: access token trong JSON, refresh token trong cookie httpOnly
function guiToken(req, res, nguoiDung, accessToken, refresh, status = 200) {
  res.cookie(tokenSv.TEN_COOKIE, refresh.token, { ...tokenSv.tuyChonCookie(req), expires: refresh.hetHan });
  res.status(status).json({
    accessToken,
    nguoiDung: { id: nguoiDung.id, email: nguoiDung.email, hoTen: nguoiDung.ho_ten, vaiTro: nguoiDung.vai_tro },
  });
}

// POST /api/auth/dang-ky  { email, hoTen, matKhau }
async function dangKy(req, res) {
  const email = kiemTra.email(req.body.email);
  const hoTen = kiemTra.chuoi(req.body.hoTen, 'Họ tên', { min: 2, max: 100 });
  const matKhau = kiemTra.matKhau(req.body.matKhau);

  const daCo = await db.mot('SELECT id FROM nguoi_dung WHERE email = ?', [email]);
  if (daCo) throw new LoiHttp(409, 'Email này đã được đăng ký');

  const maBam = await bcrypt.hash(matKhau, DO_KHO_BCRYPT);
  let ketQua;
  try {
    ketQua = await db.query('INSERT INTO nguoi_dung (email, ho_ten, mat_khau_bam) VALUES (?, ?, ?)', [email, hoTen, maBam]);
  } catch (err) {
    // 2 người đăng ký cùng email cùng lúc: UNIQUE của CSDL chặn người thứ hai
    if (err.code === 'ER_DUP_ENTRY') throw new LoiHttp(409, 'Email này đã được đăng ký');
    throw err;
  }
  const nguoiDung = { id: ketQua.insertId, email, ho_ten: hoTen, vai_tro: 'player' };
  await nhatKy.ghi('dang_ky', { nguoiDungId: nguoiDung.id, ip: req.ip });
  const refresh = await tokenSv.taoRefreshToken(nguoiDung.id, thongTinMay(req));
  guiToken(req, res, nguoiDung, tokenSv.taoAccessToken(nguoiDung), refresh, 201);
}

// POST /api/auth/dang-nhap  { email, matKhau }
async function dangNhap(req, res) {
  const email = typeof req.body.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const matKhau = typeof req.body.matKhau === 'string' ? req.body.matKhau : '';
  if (!email || !matKhau) throw new LoiHttp(400, 'Vui lòng nhập email và mật khẩu');

  const nd = await db.mot('SELECT id, email, ho_ten, mat_khau_bam, vai_tro, trang_thai FROM nguoi_dung WHERE email = ?', [email]);
  const dungMatKhau = await bcrypt.compare(matKhau, nd ? nd.mat_khau_bam : MA_BAM_GIA);
  if (!nd || !dungMatKhau) {
    await nhatKy.ghi('dang_nhap_that_bai', { mucDo: 'canh_bao', nguoiDungId: nd ? nd.id : null, ip: req.ip, chiTiet: { email } });
    // Thông báo chung: không cho biết là sai email hay sai mật khẩu
    throw new LoiHttp(401, 'Email hoặc mật khẩu không đúng');
  }
  if (nd.trang_thai !== 'hoat_dong') {
    await nhatKy.ghi('dang_nhap_bi_khoa', { mucDo: 'canh_bao', nguoiDungId: nd.id, ip: req.ip });
    throw new LoiHttp(403, 'Tài khoản đã bị khóa. Liên hệ quản trị viên');
  }

  await db.query('UPDATE nguoi_dung SET dang_nhap_cuoi = NOW() WHERE id = ?', [nd.id]);
  await nhatKy.ghi('dang_nhap', { nguoiDungId: nd.id, ip: req.ip });
  const refresh = await tokenSv.taoRefreshToken(nd.id, thongTinMay(req));
  guiToken(req, res, nd, tokenSv.taoAccessToken(nd), refresh);
}

// POST /api/auth/lam-moi  (refresh token trong cookie)
async function lamMoi(req, res) {
  const tokenCu = req.cookies[tokenSv.TEN_COOKIE];
  const ketQua = await tokenSv.xoayRefreshToken(tokenCu, thongTinMay(req));
  if (ketQua && ketQua.biDungLai) {
    await nhatKy.ghi('refresh_token_bi_dung_lai', { mucDo: 'canh_bao', nguoiDungId: ketQua.nguoiDungId, ip: req.ip });
  }
  if (!ketQua || ketQua.biDungLai) {
    res.clearCookie(tokenSv.TEN_COOKIE, tokenSv.tuyChonCookie(req));
    throw new LoiHttp(401, 'Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại');
  }
  guiToken(req, res, ketQua.nguoiDung, ketQua.accessToken, ketQua.refresh);
}

// POST /api/auth/dang-xuat
async function dangXuat(req, res) {
  await tokenSv.thuHoiRefreshToken(req.cookies[tokenSv.TEN_COOKIE]);
  res.clearCookie(tokenSv.TEN_COOKIE, tokenSv.tuyChonCookie(req));
  res.json({ ok: true });
}

// GET /api/auth/toi  -> thông tin tài khoản đang đăng nhập + số dư
async function toi(req, res) {
  const nd = await db.mot(
    'SELECT id, email, ho_ten, vai_tro, so_du_giay, tao_luc FROM nguoi_dung WHERE id = ?', [req.nguoiDung.id]
  );
  res.json({
    nguoiDung: { id: nd.id, email: nd.email, hoTen: nd.ho_ten, vaiTro: nd.vai_tro, soDuGiay: nd.so_du_giay, taoLuc: nd.tao_luc },
  });
}

// PUT /api/auth/toi  { hoTen }
async function suaThongTin(req, res) {
  const hoTen = kiemTra.chuoi(req.body.hoTen, 'Họ tên', { min: 2, max: 100 });
  await db.query('UPDATE nguoi_dung SET ho_ten = ? WHERE id = ?', [hoTen, req.nguoiDung.id]);
  res.json({ ok: true });
}

// POST /api/auth/doi-mat-khau  { matKhauCu, matKhauMoi }
async function doiMatKhau(req, res) {
  const matKhauMoi = kiemTra.matKhau(req.body.matKhauMoi, 'Mật khẩu mới');
  const nd = await db.mot('SELECT mat_khau_bam FROM nguoi_dung WHERE id = ?', [req.nguoiDung.id]);
  const dung = await bcrypt.compare(String(req.body.matKhauCu || ''), nd.mat_khau_bam);
  if (!dung) throw new LoiHttp(400, 'Mật khẩu hiện tại không đúng');

  await db.query('UPDATE nguoi_dung SET mat_khau_bam = ? WHERE id = ?', [await bcrypt.hash(matKhauMoi, DO_KHO_BCRYPT), req.nguoiDung.id]);
  // Đăng xuất mọi thiết bị khác, giữ lại thiết bị đang dùng
  await tokenSv.thuHoiTatCa(req.nguoiDung.id, req.cookies[tokenSv.TEN_COOKIE] || null);
  await nhatKy.ghi('doi_mat_khau', { nguoiDungId: req.nguoiDung.id, ip: req.ip });
  res.json({ ok: true });
}

module.exports = { dangKy, dangNhap, lamMoi, dangXuat, toi, suaThongTin, doiMatKhau };
