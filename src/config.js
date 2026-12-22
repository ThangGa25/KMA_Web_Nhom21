// CẤU HÌNH: đọc file .env một lần, kiểm tra, rồi cả chương trình dùng chung object này.
// Thiếu cấu hình quan trọng thì DỪNG NGAY lúc khởi động (fail fast), không đợi tới lúc người dùng bấm mới lỗi.
require('dotenv').config({ quiet: true });

const moiTruong = process.env.NODE_ENV || 'development';

function so(ten, macDinh) {
  const giaTri = process.env[ten];
  if (giaTri === undefined || giaTri === '') return macDinh;
  const n = Number(giaTri);
  if (!Number.isFinite(n)) throw new Error(`Cấu hình ${ten} phải là số`);
  return n;
}

function danhSach(ten, macDinh) {
  const giaTri = process.env[ten];
  if (giaTri === undefined) return macDinh;
  return giaTri.split(',').map((s) => s.trim()).filter(Boolean);
}

// PORT: số (chạy thường) hoặc CHUỖI (cPanel/Passenger có thể đưa đường dẫn socket, vd /home/user/.../passenger.sock).
// Chuỗi không phải số -> giữ nguyên để server.listen(chuoi) dùng làm socket, KHÔNG báo lỗi.
function docCong(giaTri) {
  if (giaTri === undefined || giaTri === null || String(giaTri).trim() === '') return 3000;
  const g = String(giaTri).trim();
  return /^\d+$/.test(g) ? Number(g) : g;
}
const cong = docCong(process.env.PORT);

const TOI_DA_BUOC_PROXY = 5;

// TRUST_PROXY: rỗng/0/false/no = không có proxy; true/yes = 1 bước; số nguyên 1..5 = đúng chừng đó bước (cPanel/nginx đứng sau 1 proxy = 1).
// Giá trị khác (âm, thập phân, chữ, dải mạng) trả NaN -> bị từ chối ở phần kiểm tra bên dưới.
function docBuocProxy(giaTri) {
  const g = String(giaTri === undefined ? '' : giaTri).trim().toLowerCase();
  if (['', '0', 'false', 'no'].includes(g)) return 0;
  if (['true', 'yes'].includes(g)) return 1;
  if (/^\d{1,2}$/.test(g) && Number(g) <= TOI_DA_BUOC_PROXY) return Number(g);
  return Number.NaN;
}

const config = {
  moiTruong,
  laProduction: moiTruong === 'production',
  laTest: moiTruong === 'test',
  port: cong,
  laSocket: typeof cong === 'string', // true = Passenger đưa đường dẫn socket thay vì số cổng
  // Địa chỉ người dùng gõ vào trình duyệt (dùng cho link trả về từ cổng thanh toán)
  diaChiCongKhai: process.env.PUBLIC_URL || (typeof cong === 'string' ? 'http://localhost' : `http://localhost:${cong}`),
  // Số bước proxy tin cậy đứng trước server (0 = không có proxy). Luôn là SỐ NGUYÊN: không bao giờ "tin tất cả" (Express true),
  // vì khi đó client tự khai IP bằng X-Forwarded-For. Xem docBuocProxy().
  trustProxy: docBuocProxy(process.env.TRUST_PROXY),

  db: {
    host: process.env.DB_HOST || '127.0.0.1',
    port: so('DB_PORT', 3306),
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'cloud_gaming',
  },

  jwt: {
    biMat: process.env.JWT_SECRET || '',
    thoiHanAccess: process.env.JWT_ACCESS_TTL || '15m',
    soNgayRefresh: so('REFRESH_TTL_DAYS', 7),
  },

  https: {
    fileChungChi: process.env.HTTPS_CERT || '',
    fileKhoa: process.env.HTTPS_KEY || '',
  },

  // WebRTC: STUN giúp 2 bên tìm địa chỉ công khai; TURN chuyển tiếp hình khi 2 bên không nối thẳng được
  ice: {
    stun: danhSach('STUN_URLS', ['stun:stun.l.google.com:19302']),
    turn: danhSach('TURN_URLS', []),
    biMatTurn: process.env.TURN_SECRET || '',
    thoiHanTurnGiay: so('TURN_TTL_SECONDS', 3600),
  },

  thanhToan: {
    // Khóa ký HMAC dùng chung giữa web và cổng thanh toán (cổng mô phỏng nằm ngay trong dự án)
    biMat: process.env.PAYMENT_SECRET || '',
    phutHetHan: so('PAYMENT_EXPIRE_MINUTES', 15),
    // Tiền về SAU khi đơn hết hạn: tự cộng giờ nếu trong số giờ này và gói còn bán cùng giá; quá thì chờ admin xác nhận tay
    graceGio: so('PAYMENT_LATE_GRACE_HOURS', 24),
    // Cổng MÔ PHỎNG: ai có link đơn của mình là tự bấm "đã trả" được -> chỉ để demo/chấm bài.
    // Mặc định BẬT khi phát triển, TẮT ở production (muốn demo trên mạng phải chủ động đặt =1). Xem CAU_HOI_KHACH Q-01.
    // Chọn cổng: 'mo_phong' (mặc định, demo/kiểm thử) hoặc 'sepay' (chuyển khoản QR động thật, SePay báo về bằng webhook)
    cong: process.env.CONG_THANH_TOAN || 'mo_phong',
    // Chỉ bật khi chọn cổng mô phỏng; chọn sepay thì cổng mô phỏng LUÔN tắt (không để lộ nút "đã trả" trên hệ thống thật)
    congMoPhong: (process.env.CONG_THANH_TOAN || 'mo_phong') === 'mo_phong'
      && (process.env.CONG_MO_PHONG ? process.env.CONG_MO_PHONG === '1' : moiTruong !== 'production'),
    sepay: {
      apiKey: process.env.SEPAY_API_KEY || '',
      nganHang: (process.env.NGAN_HANG || '').trim(),
      soTaiKhoan: (process.env.SO_TAI_KHOAN || '').trim(),
      tenTaiKhoan: (process.env.TEN_TAI_KHOAN || '').trim(),
    },
  },

  phien: {
    hangChoToiDaPhut: so('HANG_CHO_TOI_DA_PHUT', 15),
    khoiDongToiDaGiay: so('KHOI_DONG_TOI_DA_GIAY', 180), // > 90 giây agent chờ cửa sổ game + thời gian nối WebRTC
    soDuToiThieuGiay: 60,
    canhBaoTruocGiay: 300,
    chuKyGiamSatMs: so('CHU_KY_GIAM_SAT_MS', 10000),
  },

  thuMucUpload: process.env.UPLOAD_DIR || 'uploads',
};

// ===== KIỂM TRA =====
const loi = [];
if (Number.isNaN(config.trustProxy)) loi.push(`TRUST_PROXY phải là số bước proxy từ 0 đến ${TOI_DA_BUOC_PROXY} (1 khi chạy sau cPanel/nginx), hoặc true/false`);
if (config.jwt.biMat.length < 32) loi.push('JWT_SECRET phải dài ít nhất 32 ký tự');
if (config.thanhToan.biMat.length < 32) loi.push('PAYMENT_SECRET phải dài ít nhất 32 ký tự');
if (!['mo_phong', 'sepay'].includes(config.thanhToan.cong)) loi.push('CONG_THANH_TOAN chỉ nhận mo_phong hoặc sepay');
if (config.thanhToan.cong === 'sepay') {
  const s = config.thanhToan.sepay;
  if (s.apiKey.length < 16) loi.push('CONG_THANH_TOAN=sepay thì SEPAY_API_KEY phải có (ít nhất 16 ký tự)');
  if (!/^[A-Za-z0-9_-]{2,30}$/.test(s.nganHang)) loi.push('CONG_THANH_TOAN=sepay thì NGAN_HANG phải có (mã/tên ngắn của ngân hàng, vd MBBank, chỉ chữ-số)');
  if (!/^[0-9A-Za-z]{4,30}$/.test(s.soTaiKhoan)) loi.push('CONG_THANH_TOAN=sepay thì SO_TAI_KHOAN phải có (4-30 chữ-số, không dấu cách)');
  if (!s.tenTaiKhoan || s.tenTaiKhoan.length > 100) loi.push('CONG_THANH_TOAN=sepay thì TEN_TAI_KHOAN phải có (tối đa 100 ký tự)');
  if (config.laProduction && /doi-ngay|change-me/i.test(s.apiKey)) loi.push('Đang chạy production mà SEPAY_API_KEY vẫn là giá trị mẫu');
}
if (config.ice.turn.length && config.ice.biMatTurn.length < 16) loi.push('Có TURN_URLS thì TURN_SECRET phải dài ít nhất 16 ký tự');
if (config.laProduction && /doi-ngay|change-me/i.test(config.jwt.biMat + config.thanhToan.biMat)) {
  loi.push('Đang chạy production mà JWT_SECRET/PAYMENT_SECRET vẫn là giá trị mẫu');
}
// Khóa máy demo trong .env.example ai cũng biết -> production mà dùng nó là ai cũng giả làm máy chủ được
if (config.laProduction && /doi-ngay|change-me/i.test(process.env.DEMO_HOST_KEY || '')) {
  loi.push('Đang chạy production mà DEMO_HOST_KEY vẫn là giá trị mẫu (xóa dòng này hoặc đổi khóa)');
}
// Mã ghép máy chủ và khóa máy đi qua PUBLIC_URL -> production phải là https (trừ khi chủ động cho phép, vd mạng LAN thử nghiệm)
if (config.laProduction && !/^https:\/\//i.test(config.diaChiCongKhai) && process.env.ALLOW_HTTP_PUBLIC_URL !== '1') {
  loi.push('Đang chạy production mà PUBLIC_URL không phải https (đặt PUBLIC_URL=https://..., hoặc ALLOW_HTTP_PUBLIC_URL=1 nếu chấp nhận rủi ro)');
}
if (loi.length) {
  throw new Error(`Cấu hình sai (sửa file .env, xem .env.example):\n - ${loi.join('\n - ')}`);
}

module.exports = config;
