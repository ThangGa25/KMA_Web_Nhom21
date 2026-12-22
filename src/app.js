// ỨNG DỤNG EXPRESS: gắn các lớp xử lý theo thứ tự. Mỗi yêu cầu đi từ trên xuống dưới:
//   bảo mật (helmet) -> đọc JSON/cookie -> ghi log -> giới hạn tần suất -> API -> file tĩnh -> 404 -> xử lý lỗi
// Tách riêng khỏi server.js để kiểm thử (supertest) gọi thẳng app mà không cần mở cổng mạng.
const path = require('path');
const express = require('express');
const helmet = require('helmet');
const cookieParser = require('cookie-parser');
const config = require('./config');
const apiRoutes = require('./routes');
const { ipDuPhong } = require('./middlewares/ip-du-phong');
const { gioiHanApi, gioiHanWebhook } = require('./middlewares/gioi-han');
const thanhToanCtl = require('./controllers/thanh-toan.controller');
const { khongTimThay, xuLyLoi } = require('./middlewares/xu-ly-loi');

function taoApp({ dungHttps = false } = {}) {
  const app = express();
  app.set('trust proxy', config.trustProxy);
  app.use(ipDuPhong); // Passenger qua socket: có thể không có IP
  app.disable('x-powered-by');

  // ----- 1. Header bảo mật (OWASP) -----
  // CSP: trình duyệt chỉ chạy script/CSS từ chính trang mình -> chèn được <script> lạ (XSS) cũng không chạy.
  app.use(helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'"],
        // qr.sepay.vn: ảnh mã QR chuyển khoản (chỉ mở khi dùng cổng sepay)
        imgSrc: ["'self'", 'data:', 'blob:', ...(config.thanhToan.cong === 'sepay' ? ['https://qr.sepay.vn'] : [])],
        mediaSrc: ["'self'", 'blob:'],
        connectSrc: ["'self'", 'ws:', 'wss:'],
        objectSrc: ["'none'"],
        frameAncestors: ["'none'"],
        baseUri: ["'self'"],
        formAction: ["'self'"],
        upgradeInsecureRequests: dungHttps ? [] : null,
      },
    },
    // HSTS: chỉ có nghĩa khi chạy HTTPS (trình duyệt nhớ "luôn dùng HTTPS cho trang này")
    strictTransportSecurity: dungHttps ? { maxAge: 15552000, includeSubDomains: true } : false,
    crossOriginEmbedderPolicy: false,
  }));

  // ----- 2. Đọc dữ liệu gửi lên -----
  app.use(express.json({ limit: '20kb' }));
  // Express 5: không có thân JSON (gửi form/text) thì req.body = undefined -> controller đọc req.body.x sẽ lỗi 500.
  // Đặt {} để mọi trường thiếu đi qua bước kiểm tra dữ liệu và trả 400 rõ ràng.
  app.use((req, res, next) => {
    if (req.body === undefined || req.body === null || typeof req.body !== 'object') req.body = {};
    next();
  });
  app.use(cookieParser());

  // ----- 3. Ghi log mỗi yêu cầu API (thời gian xử lý, mã trả về) -----
  if (!config.laTest) {
    app.use('/api', (req, res, next) => {
      const batDau = Date.now();
      res.on('finish', () => {
        console.log(`[HTTP] ${req.method} ${req.originalUrl.split('?')[0]} ${res.statusCode} ${Date.now() - batDau}ms`);
      });
      next();
    });
  }

  // ----- 4. API -----
  // Webhook SePay gắn TRƯỚC bộ giới hạn /api: người chơi dùng hết hạn mức (hoặc chung IP sau proxy) cũng không chặn được tiền về
  app.post('/api/thanh-toan/sepay-webhook', gioiHanWebhook, thanhToanCtl.sepayWebhook);
  app.use('/api', gioiHanApi, apiRoutes);
  app.use('/api', khongTimThay);

  // ----- 5. File tĩnh: giao diện (public/) + ảnh tải lên (uploads/) -----
  app.use('/uploads', express.static(path.resolve(config.thuMucUpload), { maxAge: '7d', fallthrough: true }));
  app.use(express.static(path.join(__dirname, '..', 'public'), { extensions: ['html'] }));
  app.use((req, res) => res.status(404).sendFile(path.join(__dirname, '..', 'public', '404.html')));

  // ----- 6. Xử lý lỗi tập trung -----
  app.use(xuLyLoi);
  return app;
}

module.exports = { taoApp };
