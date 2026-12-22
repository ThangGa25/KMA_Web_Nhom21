// KIỂM TRA DỮ LIỆU ĐẦU VÀO: không bao giờ tin dữ liệu trình duyệt gửi lên.
// Mỗi hàm: đúng thì trả giá trị đã làm sạch, sai thì ném LoiHttp 400 với thông báo dễ hiểu.
const { LoiHttp } = require('./loi-http');

function chuoi(giaTri, tenTruong, { min = 1, max = 255, batBuoc = true } = {}) {
  if (giaTri === undefined || giaTri === null || giaTri === '') {
    if (!batBuoc) return '';
    throw new LoiHttp(400, `Thiếu ${tenTruong}`);
  }
  if (typeof giaTri !== 'string') throw new LoiHttp(400, `${tenTruong} không hợp lệ`);
  const s = giaTri.trim();
  if (s.length < min) throw new LoiHttp(400, `${tenTruong} phải có ít nhất ${min} ký tự`);
  if (s.length > max) throw new LoiHttp(400, `${tenTruong} tối đa ${max} ký tự`);
  return s;
}

function soNguyen(giaTri, tenTruong, { min = 0, max = Number.MAX_SAFE_INTEGER, batBuoc = true } = {}) {
  if (giaTri === undefined || giaTri === null || giaTri === '') {
    if (!batBuoc) return null;
    throw new LoiHttp(400, `Thiếu ${tenTruong}`);
  }
  // Chỉ nhận số hoặc chuỗi số: Number([1]) = 1 nên phải chặn mảng/đối tượng trước
  const n = typeof giaTri === 'number' || typeof giaTri === 'string' ? Number(giaTri) : NaN;
  if (!Number.isInteger(n) || n < min || n > max) {
    throw new LoiHttp(400, `${tenTruong} phải là số nguyên từ ${min} đến ${max}`);
  }
  return n;
}

function email(giaTri) {
  const s = chuoi(giaTri, 'Email', { max: 190 }).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(s)) throw new LoiHttp(400, 'Email không hợp lệ');
  return s;
}

// Mật khẩu: ≥ 8 ký tự, có cả chữ và số (GIA_DINH GD-05)
function matKhau(giaTri, tenTruong = 'Mật khẩu') {
  if (typeof giaTri !== 'string') throw new LoiHttp(400, `Thiếu ${tenTruong}`);
  if (giaTri.length < 8 || giaTri.length > 72) throw new LoiHttp(400, `${tenTruong} phải dài 8–72 ký tự`);
  if (!/[A-Za-z]/.test(giaTri) || !/\d/.test(giaTri)) throw new LoiHttp(400, `${tenTruong} phải có cả chữ và số`);
  return giaTri;
}

// Giá trị phải thuộc danh sách cho phép (dùng cho ENUM)
function motTrong(giaTri, danhSach, tenTruong) {
  if (!danhSach.includes(giaTri)) throw new LoiHttp(400, `${tenTruong} không hợp lệ`);
  return giaTri;
}

// id trên đường dẫn (/api/games/:id)
function id(giaTri) {
  return soNguyen(giaTri, 'Mã', { min: 1, max: 4294967295 });
}

// Phân trang: ?trang=1&soDong=20
function phanTrang(query, soDongToiDa = 50) {
  const trang = soNguyen(query.trang, 'Trang', { min: 1, max: 100000, batBuoc: false }) || 1;
  const soDong = soNguyen(query.soDong, 'Số dòng', { min: 1, max: soDongToiDa, batBuoc: false }) || 20;
  return { trang, soDong, boQua: (trang - 1) * soDong };
}

module.exports = { chuoi, soNguyen, email, matKhau, motTrong, id, phanTrang };
