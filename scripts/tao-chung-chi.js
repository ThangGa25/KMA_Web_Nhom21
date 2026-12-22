// TẠO CHỨNG CHỈ HTTPS TỰ KÝ để chạy thử HTTPS/WSS trên máy (npm run cert).
// Chứng chỉ tự ký chỉ dùng phát triển/demo: trình duyệt sẽ cảnh báo, bấm "Tiếp tục" là vào được.
// Chạy thật trên Internet: dùng chứng chỉ Let's Encrypt (miễn phí) qua Nginx/Caddy, KHÔNG dùng file này.
const fs = require('fs');
const path = require('path');
const selfsigned = require('selfsigned');

const THU_MUC = path.join(__dirname, '..', 'certs');
const tenMien = process.argv[2] || 'localhost';

const ketQua = selfsigned.generate([{ name: 'commonName', value: tenMien }], {
  days: 365,
  keySize: 2048,
  algorithm: 'sha256',
  extensions: [{ name: 'subjectAltName', altNames: [{ type: 2, value: tenMien }, { type: 7, ip: '127.0.0.1' }] }],
});

fs.mkdirSync(THU_MUC, { recursive: true });
fs.writeFileSync(path.join(THU_MUC, 'cert.pem'), ketQua.cert);
fs.writeFileSync(path.join(THU_MUC, 'key.pem'), ketQua.private, { mode: 0o600 }); // khóa bí mật: chỉ chủ file đọc được

console.log(`Đã tạo chứng chỉ cho "${tenMien}" trong thư mục certs/ (hạn 365 ngày).`);
console.log('Thêm vào .env rồi chạy lại server:');
console.log('  HTTPS_CERT=certs/cert.pem');
console.log('  HTTPS_KEY=certs/key.pem');
