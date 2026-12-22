// QUẢN TRỊ & GIÁM SÁT: người dùng, phiên đang chạy, hàng chờ, nhật ký, đơn hàng, thống kê (/api/admin/...)
const db = require('../db/pool');
const kiemTra = require('../utils/kiem-tra');
const { LoiHttp } = require('../utils/loi-http');
const nhatKy = require('../services/nhat-ky');
const tokenSv = require('../services/token');
const dieuPhoi = require('../services/dieu-phoi');
const mayChuOnline = require('../services/may-chu-online');
const thongBao = require('../services/thong-bao');

// Thoát ký tự đặc biệt của LIKE (%, _)
function chuoiTim(q) {
  return `%${String(q).trim().slice(0, 100).replace(/[\\%_]/g, (k) => `\\${k}`)}%`;
}

// ===================== NGƯỜI DÙNG =====================

// GET /api/admin/nguoi-dung?q=&trang=
async function dsNguoiDung(req, res) {
  const { trang, soDong, boQua } = kiemTra.phanTrang(req.query);
  const q = typeof req.query.q === 'string' && req.query.q.trim() ? req.query.q : '';
  const where = q ? 'WHERE email LIKE ? OR ho_ten LIKE ?' : '';
  const thamSo = q ? [chuoiTim(q), chuoiTim(q)] : [];
  const [{ tong }] = await db.query(`SELECT COUNT(*) AS tong FROM nguoi_dung ${where}`, thamSo);
  const dong = await db.query(
    `SELECT id, email, ho_ten, vai_tro, trang_thai, so_du_giay, tao_luc, dang_nhap_cuoi FROM nguoi_dung ${where}
     ORDER BY id DESC LIMIT ? OFFSET ?`,
    [...thamSo, soDong, boQua]
  );
  res.json({ nguoiDung: dong, tong, trang, soDong });
}

// PUT /api/admin/nguoi-dung/:id/trang-thai  { trangThai: 'hoat_dong' | 'bi_khoa' }
async function doiTrangThaiNguoiDung(req, res) {
  const id = kiemTra.id(req.params.id);
  const trangThai = kiemTra.motTrong(req.body.trangThai, ['hoat_dong', 'bi_khoa'], 'Trạng thái');
  if (id === req.nguoiDung.id) throw new LoiHttp(400, 'Không thể tự khóa tài khoản của mình');
  const kq = await db.query('UPDATE nguoi_dung SET trang_thai = ? WHERE id = ?', [trangThai, id]);
  if (!kq.affectedRows) throw new LoiHttp(404, 'Không tìm thấy người dùng');
  if (trangThai === 'bi_khoa') {
    // Khóa = đăng xuất mọi thiết bị + kết thúc phiên đang chơi (BR-08)
    await tokenSv.thuHoiTatCa(id);
    const dang = await db.mot('SELECT id FROM phien_choi WHERE khoa_nguoi_dung = ?', [id]);
    if (dang) await dieuPhoi.dongPhien(dang.id, { lyDo: 'Tài khoản bị khóa', nguoiThucHien: req.nguoiDung.id });
    thongBao.ngatNguoiDung(id); // ngắt luôn các tab đang mở (socket không tự hết hạn như access token)
  }
  await nhatKy.ghi(trangThai === 'bi_khoa' ? 'admin_khoa_tai_khoan' : 'admin_mo_khoa_tai_khoan', {
    mucDo: 'canh_bao', nguoiDungId: req.nguoiDung.id, ip: req.ip, chiTiet: { nguoiBiTacDong: id },
  });
  res.json({ ok: true });
}

// ===================== PHIÊN & HÀNG CHỜ =====================

// GET /api/admin/phien?loai=dang-mo|lich-su&trang=
async function dsPhien(req, res) {
  const dangMo = req.query.loai !== 'lich-su';
  const { trang, soDong, boQua } = kiemTra.phanTrang(req.query, 100);
  const where = dangMo
    ? "WHERE p.trang_thai IN ('cho_may', 'dang_khoi_dong', 'dang_choi')"
    : "WHERE p.trang_thai IN ('ket_thuc', 'huy', 'loi')";
  const thuTu = dangMo ? 'ORDER BY p.vao_hang_luc, p.id' : 'ORDER BY p.id DESC';
  const [{ tong }] = await db.query(`SELECT COUNT(*) AS tong FROM phien_choi p ${where}`);
  const dong = await db.query(
    `SELECT p.id, p.trang_thai, p.vao_hang_luc, p.cap_may_luc, p.bat_dau_luc, p.ket_thuc_luc, p.so_giay_tinh_tien,
            p.ly_do_ket_thuc, nd.email, nd.ho_ten, nd.so_du_giay, g.ten AS ten_game, mc.ten AS ten_may_chu,
            IF(p.trang_thai = 'dang_choi', TIMESTAMPDIFF(SECOND, p.bat_dau_luc, NOW()), 0) AS da_choi_giay
     FROM phien_choi p JOIN nguoi_dung nd ON nd.id = p.nguoi_dung_id JOIN game g ON g.id = p.game_id
     LEFT JOIN may_chu mc ON mc.id = p.may_chu_id
     ${where} ${thuTu} LIMIT ? OFFSET ?`,
    [soDong, boQua]
  );
  res.json({ phien: dong, tong, trang, soDong });
}

// POST /api/admin/phien/:id/ket-thuc  { lyDo }
async function ketThucCuongBuc(req, res) {
  const id = kiemTra.id(req.params.id);
  const lyDo = kiemTra.chuoi(req.body.lyDo, 'Lý do', { max: 80, batBuoc: false }) || 'Quản trị viên kết thúc';
  const kq = await dieuPhoi.dongPhien(id, {
    trangThai: 'ket_thuc', lyDo: `Admin: ${lyDo}`, nguoiThucHien: req.nguoiDung.id,
  });
  if (!kq) throw new LoiHttp(409, 'Phiên không tồn tại hoặc đã kết thúc');
  await nhatKy.ghi('admin_ket_thuc_phien', { mucDo: 'canh_bao', nguoiDungId: req.nguoiDung.id, ip: req.ip, chiTiet: { phienId: id, lyDo } });
  res.json({ ok: true, soGiayTru: kq.soGiayTru });
}

// ===================== NHẬT KÝ =====================

// GET /api/admin/nhat-ky?hanhDong=&mucDo=&tu=YYYY-MM-DD&den=YYYY-MM-DD&trang=
async function dsNhatKy(req, res) {
  const { trang, soDong, boQua } = kiemTra.phanTrang(req.query, 100);
  const dk = [];
  const thamSo = [];
  if (typeof req.query.hanhDong === 'string' && req.query.hanhDong) {
    dk.push('nk.hanh_dong = ?');
    thamSo.push(req.query.hanhDong.slice(0, 50));
  }
  if (req.query.mucDo) {
    dk.push('nk.muc_do = ?');
    thamSo.push(kiemTra.motTrong(req.query.mucDo, ['thong_tin', 'canh_bao', 'loi'], 'Mức độ'));
  }
  // Ngày theo giờ Việt Nam -> đổi sang UTC (trừ 7 giờ)
  for (const [ten, phepSo] of [['tu', '>='], ['den', '<']]) {
    const ngay = req.query[ten];
    if (!ngay) continue;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(ngay)) throw new LoiHttp(400, 'Ngày phải có dạng YYYY-MM-DD');
    dk.push(`nk.thoi_gian ${phepSo} DATE_SUB(${ten === 'den' ? 'DATE_ADD(?, INTERVAL 1 DAY)' : '?'}, INTERVAL 7 HOUR)`);
    thamSo.push(ngay);
  }
  const where = dk.length ? `WHERE ${dk.join(' AND ')}` : '';
  const [{ tong }] = await db.query(`SELECT COUNT(*) AS tong FROM nhat_ky nk ${where}`, thamSo);
  const dong = await db.query(
    `SELECT nk.id, nk.thoi_gian, nk.muc_do, nk.hanh_dong, nk.ip, nk.chi_tiet, nd.email
     FROM nhat_ky nk LEFT JOIN nguoi_dung nd ON nd.id = nk.nguoi_dung_id ${where}
     ORDER BY nk.id DESC LIMIT ? OFFSET ?`,
    [...thamSo, soDong, boQua]
  );
  const cacHanhDong = await db.query('SELECT DISTINCT hanh_dong FROM nhat_ky ORDER BY hanh_dong');
  res.json({ nhatKy: dong, tong, trang, soDong, cacHanhDong: cacHanhDong.map((d) => d.hanh_dong) });
}

// ===================== ĐƠN HÀNG =====================

async function dsDonHang(req, res) {
  const { trang, soDong, boQua } = kiemTra.phanTrang(req.query, 100);
  const dk = [];
  const thamSo = [];
  if (req.query.trangThai) {
    dk.push('d.trang_thai = ?');
    thamSo.push(kiemTra.motTrong(req.query.trangThai, ['cho_thanh_toan', 'da_thanh_toan', 'that_bai', 'het_han'], 'Trạng thái'));
  }
  // ?canXemXet=1: chỉ đơn webhook báo tiền về nhưng chưa tự cộng được (sai tiền, trễ hạn, nhiều mã...)
  if (req.query.canXemXet !== undefined) {
    if (kiemTra.motTrong(req.query.canXemXet, ['1'], 'Bộ lọc cần xem xét') === '1') dk.push('d.can_xem_xet = 1');
  }
  const where = dk.length ? `WHERE ${dk.join(' AND ')}` : '';
  const [{ tong }] = await db.query(`SELECT COUNT(*) AS tong FROM don_hang d ${where}`, thamSo);
  const dong = await db.query(
    `SELECT d.ma_don, d.ten_goi, d.so_phut, d.so_tien, d.trang_thai, d.cong_thanh_toan, d.ma_giao_dich_cong,
            d.can_xem_xet, d.ghi_chu_xem_xet, d.tao_luc, d.thanh_toan_luc, nd.email
     FROM don_hang d JOIN nguoi_dung nd ON nd.id = d.nguoi_dung_id ${where} ORDER BY d.id DESC LIMIT ? OFFSET ?`,
    [...thamSo, soDong, boQua]
  );
  // Số đơn cần xem xét trên TOÀN BỘ đơn (không phụ thuộc bộ lọc đang chọn) để hiện cạnh ô lọc
  const [{ canXemXetTong }] = await db.query('SELECT COUNT(*) AS canXemXetTong FROM don_hang WHERE can_xem_xet = 1');
  res.json({ donHang: dong, tong, trang, soDong, canXemXetTong });
}

// ===================== THỐNG KÊ BẢNG ĐIỀU KHIỂN =====================

async function thongKe(req, res) {
  const [nguoiDung] = await db.query("SELECT COUNT(*) AS tong, SUM(tao_luc >= NOW() - INTERVAL 7 DAY) AS moi_7_ngay FROM nguoi_dung WHERE vai_tro = 'player'");
  const [mayChu] = await db.query("SELECT COUNT(*) AS tong, SUM(trang_thai = 'bao_tri') AS bao_tri FROM may_chu");
  const [phien] = await db.query(
    `SELECT SUM(trang_thai = 'dang_choi') AS dang_choi, SUM(trang_thai = 'cho_may') AS dang_cho,
            SUM(trang_thai = 'dang_khoi_dong') AS dang_khoi_dong FROM phien_choi
     WHERE trang_thai IN ('cho_may', 'dang_khoi_dong', 'dang_choi')`
  );
  const [homNay] = await db.query(
    `SELECT COUNT(*) AS so_phien, COALESCE(SUM(so_giay_tinh_tien), 0) AS tong_giay FROM phien_choi
     WHERE vao_hang_luc >= DATE_SUB(DATE(DATE_ADD(NOW(), INTERVAL 7 HOUR)), INTERVAL 7 HOUR)`
  );
  const doanhThu = await db.query(
    `SELECT DATE_FORMAT(DATE_ADD(thanh_toan_luc, INTERVAL 7 HOUR), '%Y-%m-%d') AS ngay, SUM(so_tien) AS tong, COUNT(*) AS so_don
     FROM don_hang WHERE trang_thai = 'da_thanh_toan' AND thanh_toan_luc >= NOW() - INTERVAL 14 DAY
     GROUP BY ngay ORDER BY ngay`
  );
  const topGame = await db.query(
    `SELECT g.ten, COUNT(*) AS so_phien, SUM(p.so_giay_tinh_tien) AS tong_giay FROM phien_choi p JOIN game g ON g.id = p.game_id
     WHERE p.so_giay_tinh_tien > 0 AND p.ket_thuc_luc >= NOW() - INTERVAL 30 DAY
     GROUP BY g.id, g.ten ORDER BY tong_giay DESC LIMIT 5`
  );
  const [canhBao] = await db.query("SELECT COUNT(*) AS so FROM nhat_ky WHERE muc_do <> 'thong_tin' AND thoi_gian >= NOW() - INTERVAL 1 DAY");
  const [donCanXemXet] = await db.query('SELECT COUNT(*) AS so FROM don_hang WHERE can_xem_xet = 1'); // hiện số trên menu "Đơn hàng"
  res.json({
    donCanXemXet: donCanXemXet.so,
    nguoiDung: { tong: nguoiDung.tong, moi7Ngay: Number(nguoiDung.moi_7_ngay) || 0 },
    mayChu: { tong: mayChu.tong, online: mayChuOnline.layIdOnline().length, baoTri: Number(mayChu.bao_tri) || 0 },
    phien: {
      dangChoi: Number(phien.dang_choi) || 0, dangCho: Number(phien.dang_cho) || 0, dangKhoiDong: Number(phien.dang_khoi_dong) || 0,
      homNay: homNay.so_phien, giayHomNay: Number(homNay.tong_giay),
    },
    doanhThu14Ngay: doanhThu.map((d) => ({ ngay: d.ngay, tong: Number(d.tong), soDon: d.so_don })),
    topGame: topGame.map((g) => ({ ten: g.ten, soPhien: g.so_phien, tongGiay: Number(g.tong_giay) })),
    canhBao24h: canhBao.so,
  });
}

module.exports = { dsNguoiDung, doiTrangThaiNguoiDung, dsPhien, ketThucCuongBuc, dsNhatKy, dsDonHang, thongKe };
