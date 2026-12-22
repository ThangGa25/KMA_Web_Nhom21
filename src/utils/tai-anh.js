// TẢI ẢNH BÌA GAME LÊN: kiểm tra theo NỘI DUNG file (magic bytes), không tin đuôi file hay Content-Type trình duyệt gửi.
// Ví dụ kẻ gian đổi tên virus.html thành anh.png: đuôi là png nhưng nội dung không bắt đầu bằng chữ ký PNG -> từ chối.
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const multer = require('multer');
const config = require('../config');
const { LoiHttp } = require('./loi-http');

// Giữ file trong RAM (tối đa 2 MB) để kiểm tra trước, đúng thì mới ghi ra đĩa
const nhanAnh = multer({ storage: multer.memoryStorage(), limits: { fileSize: 2 * 1024 * 1024, files: 1 } }).single('anh');

// Đọc vài byte đầu để biết loại ảnh thật
function loaiAnh(buffer) {
  if (buffer.length < 12) return null;
  if (buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'png';
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return 'jpg';
  if (buffer.subarray(0, 4).toString('ascii') === 'RIFF' && buffer.subarray(8, 12).toString('ascii') === 'WEBP') return 'webp';
  return null;
}

// Ghi ảnh ra uploads/bia/<tên ngẫu nhiên>.<đuôi đúng loại>; trả đường dẫn web
function luuAnhBia(file) {
  if (!file) throw new LoiHttp(400, 'Chưa chọn ảnh');
  const loai = loaiAnh(file.buffer);
  if (!loai) throw new LoiHttp(400, 'Chỉ nhận ảnh PNG, JPEG hoặc WebP');
  const thuMuc = path.join(config.thuMucUpload, 'bia');
  fs.mkdirSync(thuMuc, { recursive: true });
  // Tên file do server tự đặt (ngẫu nhiên): không dùng tên người dùng gửi -> không có chuyện "../../" ghi đè file hệ thống
  const tenFile = `${crypto.randomBytes(12).toString('hex')}.${loai}`;
  fs.writeFileSync(path.join(thuMuc, tenFile), file.buffer);
  return `/uploads/bia/${tenFile}`;
}

module.exports = { nhanAnh, luuAnhBia, loaiAnh };
