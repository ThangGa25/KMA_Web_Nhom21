// MÔI TRƯỜNG KIỂM THỬ: mỗi file test có CSDL MySQL RIÊNG (tên ngẫu nhiên), không đụng dữ liệu thật.
//
// MySQL lấy từ đâu?
//   - Có biến TEST_DB_HOST (CI dùng service MySQL): dùng máy đó.
//   - Không có: tự bật MySQL tạm bằng mysql-memory-server (lần đầu tải MySQL về, vài phút).
//
// Cách dùng trong file test:
//   const mt = require('./helpers/moi-truong');
//   before(mt.batDau); after(mt.ketThuc);
//   const res = await mt.api().post('/api/auth/dang-nhap').send({...});
const crypto = require('crypto');
const http = require('http');

let mysqlTam = null;
let server = null;
let diaChi = null;

async function chuanBiBienMoiTruong() {
  process.env.NODE_ENV = 'test';
  process.env.JWT_SECRET = 'jwt-bi-mat-chi-dung-cho-kiem-thu-0123456789';
  process.env.PAYMENT_SECRET = 'thanh-toan-bi-mat-chi-dung-cho-kiem-thu-0123456789';
  process.env.DEMO_HOST_KEY = 'khoa-may-demo-kiem-thu-0123456789';
  process.env.RATE_LIMIT_API = process.env.RATE_LIMIT_API || '100000';
  process.env.RATE_LIMIT_LOGIN = process.env.RATE_LIMIT_LOGIN || '100000';
  process.env.CHU_KY_GIAM_SAT_MS = '3600000';
  process.env.UPLOAD_DIR = require('path').join(require('os').tmpdir(), `cg-upload-${crypto.randomBytes(4).toString('hex')}`);
  process.env.DB_NAME = `cg_test_${crypto.randomBytes(5).toString('hex')}`;
  if (process.env.TEST_DB_HOST) {
    process.env.DB_HOST = process.env.TEST_DB_HOST;
    process.env.DB_PORT = process.env.TEST_DB_PORT || '3306';
    process.env.DB_USER = process.env.TEST_DB_USER || 'root';
    process.env.DB_PASSWORD = process.env.TEST_DB_PASSWORD || '';
  } else {
    const { createDB } = require('mysql-memory-server');
    mysqlTam = await createDB({ version: process.env.MYSQL_VERSION_TAM || '8.4.x', logLevel: 'ERROR' });
    process.env.DB_HOST = '127.0.0.1';
    process.env.DB_PORT = String(mysqlTam.port);
    process.env.DB_USER = mysqlTam.username;
    process.env.DB_PASSWORD = '';
  }
}

// Bật toàn bộ hệ thống thật (Express + Socket.IO) trên 1 cổng ngẫu nhiên
async function batDau({ seed = true } = {}) {
  await chuanBiBienMoiTruong();
  const { chayMigration } = require('../../src/db/migrate');
  await chayMigration({ imLang: true });
  if (seed) await require('../../src/db/seed').napDuLieuMau();
  const { taoApp } = require('../../src/app');
  const { taoSocket } = require('../../src/sockets');
  server = http.createServer(taoApp());
  taoSocket(server);
  await new Promise((xong) => server.listen(0, '127.0.0.1', xong));
  diaChi = `http://127.0.0.1:${server.address().port}`;
}

async function ketThuc() {
  const db = require('../../src/db/pool');
  try {
    await db.query(`DROP DATABASE IF EXISTS \`${process.env.DB_NAME}\``);
  } catch {
    // bỏ qua
  }
  await db.dong();
  if (server) {
    require('../../src/services/thong-bao').datIo(null);
    server.closeAllConnections?.();
    await new Promise((xong) => server.close(xong));
  }
  if (mysqlTam) await mysqlTam.stop();
}

function api() {
  return require('supertest')(diaChi);
}

function layDiaChi() {
  return diaChi;
}

// Đăng nhập -> { token, cookie, nguoiDung }
async function dangNhap(email, matKhau) {
  const res = await api().post('/api/auth/dang-nhap').send({ email, matKhau });
  if (res.status !== 200) throw new Error(`Đăng nhập ${email} thất bại: ${res.status} ${JSON.stringify(res.body)}`);
  return { token: res.body.accessToken, cookie: res.headers['set-cookie'], nguoiDung: res.body.nguoiDung };
}

// Tạo người chơi mới (đã có sẵn số dư nếu soDuGiay > 0, ghi sổ cái đúng như thật)
async function taoNguoiChoi(soDuGiay = 0) {
  const email = `nc_${crypto.randomBytes(5).toString('hex')}@test.vn`;
  const res = await api().post('/api/auth/dang-ky').send({ email, hoTen: 'Người Thử', matKhau: 'Matkhau123' });
  if (res.status !== 201) throw new Error(`Đăng ký thất bại: ${res.status} ${JSON.stringify(res.body)}`);
  const id = res.body.nguoiDung.id;
  if (soDuGiay > 0) {
    const db = require('../../src/db/pool');
    await db.query('UPDATE nguoi_dung SET so_du_giay = ? WHERE id = ?', [soDuGiay, id]);
    await db.query("INSERT INTO so_cai_gio (nguoi_dung_id, loai, so_giay, so_du_sau, ghi_chu) VALUES (?, 'dieu_chinh', ?, ?, 'test')",
      [id, soDuGiay, soDuGiay]);
  }
  return { id, email, token: res.body.accessToken, cookie: res.headers['set-cookie'] };
}

const TAI_KHOAN = {
  admin: { email: 'admin@cloudgaming.vn', matKhau: 'Admin@2026' },
  nguoiChoi: { email: 'nguoichoi@cloudgaming.vn', matKhau: 'Choigame2026' },
};

module.exports = { batDau, ketThuc, api, layDiaChi, dangNhap, taoNguoiChoi, TAI_KHOAN };
