// QUẢN TRỊ DANH MỤC: game, máy chủ, gói giờ (/api/admin/...). Chỉ admin (chặn ở routes/index.js: canDangNhap + canVaiTro('admin')).
const crypto = require('crypto');
const db = require('../db/pool');
const kiemTra = require('../utils/kiem-tra');
const { LoiHttp } = require('../utils/loi-http');
const nhatKy = require('../services/nhat-ky');
const mayChuOnline = require('../services/may-chu-online');
const dieuPhoi = require('../services/dieu-phoi');
const thongBao = require('../services/thong-bao');
const { luuAnhBia } = require('../utils/tai-anh');
const { taoMaGhep } = require('../services/ma-ghep');

function ghiNhatKyAdmin(req, hanhDong, chiTiet) {
  return nhatKy.ghi(hanhDong, { nguoiDungId: req.nguoiDung.id, ip: req.ip, chiTiet });
}

// ===================== GAME =====================

// Đọc + kiểm tra dữ liệu form game (dùng cho cả thêm và sửa)
function docFormGame(body) {
  const maChay = kiemTra.chuoi(body.maChay, 'Mã chạy', { max: 50 }).toLowerCase();
  if (!/^[a-z0-9-]+$/.test(maChay)) throw new LoiHttp(400, 'Mã chạy chỉ gồm chữ thường không dấu, số và dấu gạch ngang');
  return {
    ten: kiemTra.chuoi(body.ten, 'Tên game', { max: 120 }),
    ma_chay: maChay,
    the_loai: kiemTra.chuoi(body.theLoai, 'Thể loại', { max: 50 }),
    mo_ta: kiemTra.chuoi(body.moTa, 'Mô tả', { max: 3000 }),
    nha_phat_hanh: kiemTra.chuoi(body.nhaPhatHanh, 'Nhà phát hành', { max: 120, batBuoc: false }),
    nam_phat_hanh: kiemTra.soNguyen(body.namPhatHanh, 'Năm phát hành', { min: 1970, max: 2100, batBuoc: false }),
    che_do_chuot: kiemTra.motTrong(body.cheDoChuot || 'tuyet_doi', ['tuyet_doi', 'khoa'], 'Chế độ chuột'),
    cau_hinh_goi_y: kiemTra.chuoi(body.cauHinhGoiY, 'Cấu hình gợi ý', { max: 255, batBuoc: false }),
    trang_thai: kiemTra.motTrong(body.trangThai || 'hien', ['hien', 'an'], 'Trạng thái'),
  };
}

// GET /api/admin/games – cả game đang ẩn
async function dsGame(req, res) {
  const games = await db.query(
    `SELECT g.*, (SELECT COUNT(*) FROM may_chu_game mcg WHERE mcg.game_id = g.id) AS so_may_cai,
            (SELECT COUNT(*) FROM phien_choi p WHERE p.game_id = g.id) AS so_phien
     FROM game g ORDER BY g.ten`
  );
  res.json({ games });
}

async function themGame(req, res) {
  const g = docFormGame(req.body);
  try {
    const kq = await db.query('INSERT INTO game SET ?', [g]);
    await ghiNhatKyAdmin(req, 'admin_them_game', { id: kq.insertId, ten: g.ten });
    res.status(201).json({ id: kq.insertId });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') throw new LoiHttp(409, 'Mã chạy này đã có game khác dùng');
    throw err;
  }
}

async function suaGame(req, res) {
  const id = kiemTra.id(req.params.id);
  const g = docFormGame(req.body);
  try {
    const kq = await db.query('UPDATE game SET ? WHERE id = ?', [g, id]);
    if (!kq.affectedRows) throw new LoiHttp(404, 'Không tìm thấy game');
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') throw new LoiHttp(409, 'Mã chạy này đã có game khác dùng');
    throw err;
  }
  await ghiNhatKyAdmin(req, 'admin_sua_game', { id, ten: g.ten, trangThai: g.trang_thai });
  res.json({ ok: true });
}

// POST /api/admin/games/:id/anh-bia  (multipart, trường "anh")
async function taiAnhBia(req, res) {
  const id = kiemTra.id(req.params.id);
  const game = await db.mot('SELECT id FROM game WHERE id = ?', [id]);
  if (!game) throw new LoiHttp(404, 'Không tìm thấy game');
  const duongDan = luuAnhBia(req.file);
  await db.query('UPDATE game SET anh_bia = ? WHERE id = ?', [duongDan, id]);
  await ghiNhatKyAdmin(req, 'admin_doi_anh_bia', { id });
  res.json({ anhBia: duongDan });
}

// ===================== MÁY CHỦ =====================

// Khóa máy chủ: 32 byte ngẫu nhiên. CSDL chỉ giữ sha256 -> khóa thật chỉ hiện 1 lần cho admin chép.
function taoKhoaMayChu() {
  const khoa = crypto.randomBytes(32).toString('base64url');
  return { khoa, khoaBam: crypto.createHash('sha256').update(khoa).digest('hex') };
}

async function dsMayChu(req, res) {
  const may = await db.query(
    `SELECT mc.id, mc.ten, mc.mo_ta, mc.trang_thai, mc.online_cuoi, mc.dia_chi_ip, mc.tao_luc, mc.bitrate, mc.fps, mc.ma_hoa,
            (SELECT GROUP_CONCAT(g.ten ORDER BY g.ten SEPARATOR ', ') FROM may_chu_game mcg JOIN game g ON g.id = mcg.game_id
              WHERE mcg.may_chu_id = mc.id) AS games,
            (SELECT p.id FROM phien_choi p WHERE p.khoa_may_chu = mc.id) AS phien_dang_chay
     FROM may_chu mc ORDER BY mc.id`
  );
  res.json({ mayChu: may.map((m) => ({ ...m, online: mayChuOnline.coOnline(m.id) })) });
}

async function themMayChu(req, res) {
  const ten = kiemTra.chuoi(req.body.ten, 'Tên máy', { max: 80 });
  const moTa = kiemTra.chuoi(req.body.moTa, 'Mô tả', { max: 255, batBuoc: false });
  const { khoa, khoaBam } = taoKhoaMayChu();
  try {
    const kq = await db.query('INSERT INTO may_chu (ten, mo_ta, khoa_bam) VALUES (?, ?, ?)', [ten, moTa, khoaBam]);
    await ghiNhatKyAdmin(req, 'admin_them_may_chu', { id: kq.insertId, ten });
    // maGhep là token dùng 1 lần (không chứa khóa); khóa thô chỉ dành cho máy chủ trình duyệt và bị xoay khi ghép máy Windows
    res.status(201).json({ id: kq.insertId, khoa, maGhep: await taoMaGhep(kq.insertId) });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') throw new LoiHttp(409, 'Tên máy đã tồn tại');
    throw err;
  }
}

// PUT /api/admin/may-chu/:id  { ten, moTa, trangThai: 'hoat_dong' | 'bao_tri' }
async function suaMayChu(req, res) {
  const id = kiemTra.id(req.params.id);
  const ten = kiemTra.chuoi(req.body.ten, 'Tên máy', { max: 80 });
  const moTa = kiemTra.chuoi(req.body.moTa, 'Mô tả', { max: 255, batBuoc: false });
  const trangThai = kiemTra.motTrong(req.body.trangThai, ['hoat_dong', 'bao_tri'], 'Trạng thái');
  try {
    const kq = await db.query('UPDATE may_chu SET ten = ?, mo_ta = ?, trang_thai = ? WHERE id = ?', [ten, moTa, trangThai, id]);
    if (!kq.affectedRows) throw new LoiHttp(404, 'Không tìm thấy máy chủ');
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') throw new LoiHttp(409, 'Tên máy đã tồn tại');
    throw err;
  }
  await ghiNhatKyAdmin(req, 'admin_sua_may_chu', { id, trangThai });
  if (trangThai === 'hoat_dong') await dieuPhoi.capMay(); // hết bảo trì -> cấp cho người đang chờ
  res.json({ ok: true });
}

// POST /api/admin/may-chu/:id/cap-lai-khoa – khóa cũ hết hiệu lực, máy đang online bị ngắt
async function capLaiKhoa(req, res) {
  const id = kiemTra.id(req.params.id);
  const { khoa, khoaBam } = taoKhoaMayChu();
  const kq = await db.query('UPDATE may_chu SET khoa_bam = ? WHERE id = ?', [khoaBam, id]);
  if (!kq.affectedRows) throw new LoiHttp(404, 'Không tìm thấy máy chủ');
  thongBao.ngatMayChu(id); // ngắt ngay; lần kết nối sau phải dùng khóa mới
  await ghiNhatKyAdmin(req, 'admin_cap_lai_khoa', { id });
  res.json({ khoa, maGhep: await taoMaGhep(id) }); // mã cũ chưa dùng bị thu hồi
}

// DELETE /api/admin/may-chu/:id – chỉ xóa được máy CHƯA có lịch sử phiên
async function xoaMayChu(req, res) {
  const id = kiemTra.id(req.params.id);
  const [{ so }] = await db.query('SELECT COUNT(*) AS so FROM phien_choi WHERE may_chu_id = ?', [id]);
  if (so) throw new LoiHttp(409, 'Máy đã có lịch sử phiên chơi, không xóa được. Hãy chuyển sang Bảo trì');
  const kq = await db.query('DELETE FROM may_chu WHERE id = ?', [id]);
  if (!kq.affectedRows) throw new LoiHttp(404, 'Không tìm thấy máy chủ');
  thongBao.ngatMayChu(id);
  await ghiNhatKyAdmin(req, 'admin_xoa_may_chu', { id });
  res.json({ ok: true });
}

// ===================== GÓI GIỜ =====================

function docFormGoi(body) {
  return {
    ten: kiemTra.chuoi(body.ten, 'Tên gói', { max: 80 }),
    so_phut: kiemTra.soNguyen(body.soPhut, 'Số phút', { min: 1, max: 100000 }),
    gia_vnd: kiemTra.soNguyen(body.giaVnd, 'Giá', { min: 1000, max: 100000000 }),
    mo_ta: kiemTra.chuoi(body.moTa, 'Mô tả', { max: 255, batBuoc: false }),
    noi_bat: body.noiBat ? 1 : 0,
    trang_thai: kiemTra.motTrong(body.trangThai || 'dang_ban', ['dang_ban', 'ngung_ban'], 'Trạng thái'),
  };
}

async function dsGoi(req, res) {
  const goi = await db.query(
    `SELECT g.*, (SELECT COUNT(*) FROM don_hang d WHERE d.goi_gio_id = g.id AND d.trang_thai = 'da_thanh_toan') AS so_da_ban
     FROM goi_gio g ORDER BY g.gia_vnd`
  );
  res.json({ goiGio: goi });
}

async function themGoi(req, res) {
  const g = docFormGoi(req.body);
  const kq = await db.query('INSERT INTO goi_gio SET ?', [g]);
  await ghiNhatKyAdmin(req, 'admin_them_goi', { id: kq.insertId, ten: g.ten, gia: g.gia_vnd });
  res.status(201).json({ id: kq.insertId });
}

// Sửa gói KHÔNG ảnh hưởng đơn đã tạo: đơn hàng đã chụp lại số phút + giá lúc mua
async function suaGoi(req, res) {
  const id = kiemTra.id(req.params.id);
  const g = docFormGoi(req.body);
  const kq = await db.query('UPDATE goi_gio SET ? WHERE id = ?', [g, id]);
  if (!kq.affectedRows) throw new LoiHttp(404, 'Không tìm thấy gói');
  await ghiNhatKyAdmin(req, 'admin_sua_goi', { id, gia: g.gia_vnd, trangThai: g.trang_thai });
  res.json({ ok: true });
}

module.exports = {
  dsGame, themGame, suaGame, taiAnhBia,
  dsMayChu, themMayChu, suaMayChu, capLaiKhoa, xoaMayChu,
  dsGoi, themGoi, suaGoi,
};
