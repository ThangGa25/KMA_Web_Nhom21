// GÓI GIỜ + THANH TOÁN (phía web của mình) + CỔNG THANH TOÁN MÔ PHỎNG
const db = require('../db/pool');
const kiemTra = require('../utils/kiem-tra');
const { LoiHttp } = require('../utils/loi-http');
const thanhToan = require('../services/thanh-toan');
const congSepay = require('../services/cong-sepay');
const nhatKy = require('../services/nhat-ky');
const config = require('../config');

// GET /api/goi-gio  (công khai) – các gói đang bán
async function dsGoiGio(req, res) {
  const goi = await db.query(
    "SELECT id, ten, so_phut, gia_vnd, mo_ta, noi_bat FROM goi_gio WHERE trang_thai = 'dang_ban' ORDER BY gia_vnd"
  );
  // congThanhToan: để trang bảng giá biết có hiện nhãn "cổng mô phỏng" hay không
  res.json({
    congThanhToan: config.thanhToan.cong,
    goiGio: goi.map((g) => ({ id: g.id, ten: g.ten, soPhut: g.so_phut, giaVnd: g.gia_vnd, moTa: g.mo_ta, noiBat: Boolean(g.noi_bat) })),
  });
}

const khongCoDuongDan = () => new LoiHttp(404, 'Không tìm thấy đường dẫn API này');
// Chọn cổng sepay -> cổng mô phỏng (IPN/kết quả ký HMAC) coi như không tồn tại
function canKhongPhaiSepay() {
  if (config.thanhToan.cong === 'sepay') throw khongCoDuongDan();
}

// POST /api/thanh-toan/tao-don  { goiId }
async function taoDon(req, res) {
  if (config.thanhToan.cong === 'mo_phong' && !config.thanhToan.congMoPhong) throw new LoiHttp(503, 'Hệ thống chưa kết nối cổng thanh toán, vui lòng quay lại sau');
  const goiId = kiemTra.id(req.body.goiId);
  const don = await thanhToan.taoDon(req.nguoiDung.id, goiId);
  if (!don) throw new LoiHttp(404, 'Gói giờ không tồn tại hoặc đã ngừng bán');
  res.status(201).json(don);
}

// Lấy đúng các trường cổng gửi về (bỏ trường lạ)
function layThamSoKetQua(nguon) {
  const { maDon, soTien, maGiaoDich, ketQua, chuKy } = nguon;
  return { maDon, soTien, maGiaoDich, ketQua, chuKy };
}

// GET /api/thanh-toan/ket-qua?...  (cổng chuyển TRÌNH DUYỆT về đây)
async function ketQuaTraVe(req, res) {
  canKhongPhaiSepay();
  const kq = await thanhToan.xuLyKetQua(layThamSoKetQua(req.query), req.ip);
  let trangThai = 'loi';
  if (kq.don && kq.ma !== '04') trangThai = kq.don.trang_thai;
  const maDon = kq.don ? kq.don.ma_don : '';
  res.redirect(`/ket-qua-thanh-toan.html?${new URLSearchParams({ maDon, trangThai })}`);
}

// GET /api/thanh-toan/ipn?...  (cổng gọi THẲNG server-server, không qua trình duyệt)
async function ipn(req, res) {
  canKhongPhaiSepay();
  const kq = await thanhToan.xuLyKetQua(layThamSoKetQua(req.query), req.ip);
  res.json({ ma: kq.ma, thongBao: kq.thongBao });
}

// GET /api/thanh-toan/don/:maDon – người chơi xem trạng thái đơn của CHÍNH MÌNH
async function xemDon(req, res) {
  const maDon = kiemTra.chuoi(req.params.maDon, 'Mã đơn', { max: 32 });
  const don = await db.mot(
    `SELECT ma_don, ten_goi, so_phut, so_tien, trang_thai, cong_thanh_toan, tao_luc, thanh_toan_luc, can_xem_xet,
            DATE_ADD(tao_luc, INTERVAL ? MINUTE) AS het_han_luc
     FROM don_hang WHERE ma_don = ? AND nguoi_dung_id = ?`,
    [config.thanhToan.phutHetHan, maDon, req.nguoiDung.id]
  );
  if (!don) throw new LoiHttp(404, 'Không tìm thấy đơn hàng');
  // Người trả chỉ biết "đơn đang chờ admin kiểm tra" (cờ boolean); ghi chú nội bộ (số tiền nhận, mã giao dịch) không trả ra ngoài
  don.canXemXet = Boolean(don.can_xem_xet);
  delete don.can_xem_xet;
  don.graceGio = config.thanhToan.graceGio; // trang QR dùng để nói đúng "tiền về trong N giờ sau hạn vẫn được cộng"
  // Đơn chuyển khoản QR: trả kèm thông tin để trang vẽ QR (tải lại trang vẫn xem được)
  if (don.cong_thanh_toan === thanhToan.TEN_CONG_SEPAY) don.thanhToanQr = congSepay.thongTinQr(don.ma_don, don.so_tien);
  res.json({ don });
}

// Sai khóa: mỗi IP chỉ ghi 1 dòng nhật ký mỗi phút (kẻ dò khóa không làm đầy nhật ký của admin); vẫn trả 401 mọi lần
const lanGhiSaiKhoa = new Map();
function choPhepGhiSaiKhoa(ip) {
  const bay = Date.now();
  if (bay - (lanGhiSaiKhoa.get(ip) || 0) < 60_000) return false;
  if (lanGhiSaiKhoa.size > 10_000) lanGhiSaiKhoa.clear();
  lanGhiSaiKhoa.set(ip, bay);
  return true;
}

// POST /api/thanh-toan/sepay-webhook  (SePay gọi server-server, xác thực bằng header Authorization: Apikey <khóa>)
// Luôn trả 200 {success:true} cho mọi giao dịch đã xác thực và đúng dạng (kể cả ca không cộng giờ) để SePay ngừng gửi lại.
async function sepayWebhook(req, res) {
  if (config.thanhToan.cong !== 'sepay') throw khongCoDuongDan();
  if (!congSepay.dungApiKey(req.get('Authorization'))) {
    if (choPhepGhiSaiKhoa(req.ip)) {
      await nhatKy.ghi('thanh_toan_webhook_sai_khoa', { mucDo: 'canh_bao', ip: req.ip, chiTiet: { coHeader: Boolean(req.get('Authorization')) } });
    }
    return res.status(401).json({ success: false, loi: 'Sai khóa xác thực' });
  }
  const gd = congSepay.docGiaoDich(req.body);
  if (!gd) return res.status(400).json({ success: false, loi: 'Dữ liệu giao dịch không đúng định dạng' });
  await thanhToan.xuLyGiaoDichSepay(gd, req.ip);
  res.json({ success: true });
}

// POST /api/admin/don-hang/:maDon/xac-nhan-da-nhan-tien  { ghiChu? }  (chỉ admin)
async function adminXacNhanDon(req, res) {
  const maDon = kiemTra.chuoi(req.params.maDon, 'Mã đơn', { max: 32 });
  const ghiChu = kiemTra.chuoi(req.body.ghiChu, 'Ghi chú', { max: 200, batBuoc: false });
  // Mã giao dịch trên sao kê ngân hàng: bắt buộc, để đối soát được (SEC-T-01 L4)
  const maGd = kiemTra.chuoi(req.body.maGiaoDichNganHang, 'Mã giao dịch ngân hàng', { min: 4, max: 64 });
  if (!/^[A-Za-z0-9._-]+$/.test(maGd)) throw new LoiHttp(400, 'Mã giao dịch ngân hàng chỉ gồm chữ, số, dấu . _ -');
  const don = await thanhToan.adminXacNhanDaNhanTien(maDon, req.nguoiDung.id, maGd, ghiChu, req.ip);
  res.json({ don: { ma_don: don.ma_don, trang_thai: don.trang_thai } });
}

// ===== CỔNG THANH TOÁN MÔ PHỎNG =====
// Đóng vai "bên thứ ba" (VNPay/MoMo). Trang /cong-thanh-toan-mo-phong.html gọi 2 API dưới đây.
// Cổng thật nằm ở máy chủ khác; ở đây chung server cho dễ chạy, nhưng vẫn giao tiếp đúng kiểu: ký số, IPN, chuyển hướng.

// GET /api/cong-mo-phong/kiem-tra?... – cổng kiểm tra link thanh toán do web gửi sang
// Cổng mô phỏng bị TẮT (mặc định ở production) -> 2 API này coi như không tồn tại
function canCongMoPhong() {
  if (!config.thanhToan.congMoPhong) throw new LoiHttp(404, 'Không tìm thấy đường dẫn API này');
}

function congKiemTra(req, res) {
  canCongMoPhong();
  const { maDon, soTien, noiDung, urlTraVe, hetHan, chuKy } = req.query;
  const thamSo = { maDon, soTien, noiDung, urlTraVe, hetHan, chuKy };
  if (!thanhToan.dungChuKy(thamSo)) throw new LoiHttp(400, 'Link thanh toán không hợp lệ (sai chữ ký)');
  if (Number(hetHan) * 1000 < Date.now()) throw new LoiHttp(400, 'Link thanh toán đã hết hạn');
  res.json({ maDon, soTien: Number(soTien), noiDung });
}

// POST /api/cong-mo-phong/xac-nhan  { ...thamSoLink, ketQua: 'thanh_cong' | 'huy' }
async function congXacNhan(req, res) {
  canCongMoPhong();
  const { maDon, soTien, noiDung, urlTraVe, hetHan, chuKy } = req.body;
  const thamSoLink = { maDon, soTien, noiDung, urlTraVe, hetHan, chuKy };
  if (!thanhToan.dungChuKy(thamSoLink)) throw new LoiHttp(400, 'Link thanh toán không hợp lệ (sai chữ ký)');
  if (Number(hetHan) * 1000 < Date.now()) throw new LoiHttp(400, 'Link thanh toán đã hết hạn');
  // Chỉ chuyển về đúng địa chỉ web của mình (chống "open redirect" sang trang lừa đảo)
  if (!String(urlTraVe).startsWith(`${config.diaChiCongKhai}/api/thanh-toan/`)) throw new LoiHttp(400, 'Địa chỉ trả về không hợp lệ');

  const ketQua = {
    maDon,
    soTien,
    maGiaoDich: `MP${Date.now()}`,
    ketQua: req.body.ketQua === 'thanh_cong' ? '00' : '24', // 24 = khách hủy (theo kiểu VNPay)
  };
  ketQua.chuKy = thanhToan.kyThamSo(ketQua);
  // Gửi IPN (server-server). Cổng mô phỏng chung server nên gọi thẳng hàm, không cần HTTP.
  await thanhToan.xuLyKetQua(ketQua, 'cong-mo-phong');
  res.json({ chuyenHuong: `/api/thanh-toan/ket-qua?${new URLSearchParams(ketQua)}` });
}

module.exports = { dsGoiGio, taoDon, ketQuaTraVe, ipn, xemDon, sepayWebhook, adminXacNhanDon, congKiemTra, congXacNhan };
