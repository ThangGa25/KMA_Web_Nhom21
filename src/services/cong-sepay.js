// ADAPTER CỔNG SEPAY: mọi thứ riêng của SePay nằm ở đây (xác thực webhook, đọc payload, tạo mã QR).
// Phần cộng giờ dùng chung với cổng mô phỏng nằm ở thanh-toan.js.
//
// Tài liệu đã đối chiếu (22/12/2026):
//   Webhook (payload, header, phản hồi, thử lại): https://docs.sepay.vn/tich-hop-webhooks.html
//     - Xác thực kiểu API Key: header `Authorization: Apikey <khóa>`
//     - Payload JSON: id, gateway, transactionDate, accountNumber, subAccount, code, content, transferType ('in'|'out'),
//       description, transferAmount, accumulated, referenceCode
//     - Phải trả HTTP 200/201 + {"success": true}; SePay thử lại tối đa 7 lần (~33 phút) nếu lỗi/timeout
//     - Cùng 1 giao dịch có thể đến nhiều lần -> chống trùng bằng trường `id`
//   Ảnh QR: https://qr.sepay.vn/img?acc=<số TK>&bank=<ngân hàng>&amount=<số tiền>&des=<nội dung>
//     (https://developer.sepay.vn/vi/sepay-webhooks/tao-qr-va-form-thanh-toan ; danh sách ngân hàng: https://qr.sepay.vn/banks.json)
const crypto = require('crypto');
const config = require('../config');

const bam = (s) => crypto.createHash('sha256').update(s).digest();

// So khóa API: băm cả 2 vế (độ dài cố định) rồi timingSafeEqual -> không lộ độ dài, không khớp "một phần đầu"
function dungApiKey(tieuDe) {
  const m = typeof tieuDe === 'string' ? /^Apikey (.+)$/.exec(tieuDe) : null;
  const khoaGui = m ? m[1] : '';
  const khop = crypto.timingSafeEqual(bam(khoaGui), bam(config.thanhToan.sepay.apiKey));
  return Boolean(m) && khop;
}

const laChuoiHoacRong = (v) => v === undefined || v === null || typeof v === 'string';

// Đọc + kiểm tra payload. Trả về null nếu không đúng dạng (-> 400).
function docGiaoDich(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return null;
  const { id, transferAmount, transferType, content, code } = body;
  const idHopLe = (typeof id === 'number' && Number.isSafeInteger(id) && id >= 0) || (typeof id === 'string' && /^\d{1,20}$/.test(id));
  if (!idHopLe) return null;
  const soTienHopLe = (typeof transferAmount === 'number' && Number.isSafeInteger(transferAmount) && transferAmount >= 0)
    || (typeof transferAmount === 'string' && /^\d{1,12}$/.test(transferAmount));
  if (!soTienHopLe) return null;
  if (!laChuoiHoacRong(content) || !laChuoiHoacRong(code)) return null;
  return {
    id: chuanHoaId(id), // 007 và 7 là cùng 1 giao dịch: khóa chống trùng phải ở dạng chuẩn
    soTien: Number(transferAmount),
    loai: typeof transferType === 'string' ? transferType : '',
    noiDung: (content || '').slice(0, 500),
    code: (code || '').slice(0, 100),
  };
}

// Chỉ chữ số, bỏ số 0 đứng đầu (BigInt: id có thể dài tới 20 chữ số)
const chuanHoaId = (id) => BigInt(id).toString();

// Nội dung chuyển khoản là chữ tự do của người chuyển (tên, số điện thoại...): vào nhật ký chỉ giữ 40 ký tự đầu, che dãy từ 6 chữ số
function rutGonNoiDung(noiDung) {
  return String(noiDung || '').replace(/\d{6,}/g, (d) => '*'.repeat(d.length)).slice(0, 40);
}

// Mã đơn do hệ thống tạo: CG + 13 chữ số (mili giây) + 6 ký tự hex. Ngân hàng có thể đổi chữ HOA/thường, thêm chữ xung quanh.
const MAU_MA_DON = /CG\d{13}[0-9A-F]{6}/gi;
// Trả TẤT CẢ mã đơn KHÁC NHAU tìm được (viết hoa, theo thứ tự xuất hiện; 'code' trước 'content'). Cùng 1 mã lặp lại chỉ tính 1.
// Từ 2 mã khác nhau trở lên thì không biết khách trả cho đơn nào -> người gọi không được tự cộng giờ (SEC-T-01 L5).
function trichCacMaDon(code, noiDung) {
  const ra = [];
  for (const nguon of [code, noiDung]) {
    for (const m of String(nguon || '').matchAll(MAU_MA_DON)) {
      const ma = m[0].toUpperCase();
      if (!ra.includes(ma)) ra.push(ma);
    }
  }
  return ra;
}

// Thông tin để trang web vẽ mã QR + hướng dẫn chuyển khoản tay
function thongTinQr(maDon, soTien) {
  const s = config.thanhToan.sepay;
  const url = new URL('https://qr.sepay.vn/img');
  url.searchParams.set('acc', s.soTaiKhoan);
  url.searchParams.set('bank', s.nganHang);
  url.searchParams.set('amount', String(soTien));
  url.searchParams.set('des', maDon);
  return { qrUrl: url.toString(), nganHang: s.nganHang, soTaiKhoan: s.soTaiKhoan, tenTaiKhoan: s.tenTaiKhoan, noiDung: maDon, soTien };
}

module.exports = { dungApiKey, docGiaoDich, trichCacMaDon, thongTinQr, chuanHoaId, rutGonNoiDung };
