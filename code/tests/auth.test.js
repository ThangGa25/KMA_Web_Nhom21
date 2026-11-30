// Kiểm thử tự động: CSDL + tài khoản + session. Người làm: Thăng + Mây (30/11)
// Chạy: npm test   (trong thư mục code)
//
// Kiểm thử tự động = viết code để thử code. Thay vì mỗi lần sửa lại phải mở F12 gõ tay 10 bước,
// chỉ cần 1 lệnh là biết có gì vừa bị hỏng không. Dùng node:test có sẵn trong Node, không cần cài thêm.
// Ngoài kia hay dùng Jest/Mocha/Vitest + supertest; ý tưởng giống hệt.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

// 1. Dùng file CSDL TẠM, không đụng vào cloudgaming.db thật. Phải đặt TRƯỚC khi require app.
const fileTam = path.join(os.tmpdir(), `cloudgaming-test-${process.pid}.db`);
process.env.DB_PATH = fileTam;

const { server } = require('../src/app');
const db = require('../src/database/db');

let goc; // địa chỉ server test, vd http://127.0.0.1:54321

before(async () => {
  // Cổng 0 = để hệ điều hành chọn cổng trống bất kỳ -> không đụng server 3000 đang chạy
  await new Promise((xong) => server.listen(0, '127.0.0.1', xong));
  goc = `http://127.0.0.1:${server.address().port}`;
});

after(() => {
  server.close();
  db.close();
  fs.rmSync(fileTam, { force: true });
});

// Hàm phụ: gửi JSON lên API, trả về { status, body, cookie }
async function goiApi(duongDan, { method = 'GET', body, cookie } = {}) {
  const res = await fetch(goc + duongDan, {
    method,
    headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}) },
    body: body ? JSON.stringify(body) : undefined,
    redirect: 'manual', // không tự đi theo chuyển hướng, để kiểm tra được mã 302
  });
  const setCookie = res.headers.get('set-cookie');
  const text = await res.text();
  return {
    status: res.status,
    body: text.startsWith('{') ? JSON.parse(text) : text,
    cookie: setCookie ? setCookie.split(';')[0] : null, // chỉ giữ phần "connect.sid=..."
    location: res.headers.get('location'),
  };
}

// ===== CSDL =====
test('migration: tạo đủ bảng và ghi lại file đã chạy', () => {
  const bang = db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all().map((d) => d.name);
  assert.ok(bang.includes('users'));
  assert.ok(bang.includes('phien_dang_nhap'));
  const daChay = db.prepare('SELECT ten FROM migrations').all().map((d) => d.ten);
  assert.deepEqual(daChay.slice(0, 2), ['001_tao_users.sql', '002_tao_phien_dang_nhap.sql']);
});

test('khóa ngoại đã BẬT: thêm dòng trỏ tới id không tồn tại thì bị chặn', () => {
  assert.equal(db.pragma('foreign_keys', { simple: true }), 1);
  // Tạo 2 bảng tạm (TEMP: tự mất khi đóng kết nối) để thử
  db.exec(`CREATE TEMP TABLE cha (id INTEGER PRIMARY KEY);
           CREATE TEMP TABLE con (id INTEGER PRIMARY KEY, cha_id INTEGER REFERENCES cha(id));`);
  assert.throws(() => db.prepare('INSERT INTO con (cha_id) VALUES (999)').run(), /FOREIGN KEY constraint failed/);
});

test('index het_han được dùng khi dọn phiên hết hạn', () => {
  // EXPLAIN QUERY PLAN = hỏi SQLite "mày định tìm kiểu gì?"
  const keHoach = db.prepare('EXPLAIN QUERY PLAN DELETE FROM phien_dang_nhap WHERE het_han <= 1').all();
  assert.match(JSON.stringify(keHoach), /idx_phien_dang_nhap_het_han/);
});

// ===== TÀI KHOẢN + SESSION =====
const ten = 'kiemthu';
const matKhau = 'matkhau123';
let cookie;

test('đăng ký: hợp lệ 201, trùng tên 409, mật khẩu ngắn 400', async () => {
  assert.equal((await goiApi('/api/auth/dang-ky', { method: 'POST', body: { username: ten, password: matKhau } })).status, 201);
  assert.equal((await goiApi('/api/auth/dang-ky', { method: 'POST', body: { username: ten, password: matKhau } })).status, 409);
  assert.equal((await goiApi('/api/auth/dang-ky', { method: 'POST', body: { username: 'abcd', password: '123' } })).status, 400);
});

test('mật khẩu lưu dạng băm, không lưu mật khẩu gốc', () => {
  const dong = db.prepare('SELECT password_hash FROM users WHERE username = ?').get(ten);
  assert.notEqual(dong.password_hash, matKhau);
  assert.match(dong.password_hash, /^\$2[aby]\$/); // chuỗi bcrypt luôn bắt đầu bằng $2a$/$2b$
});

test('đăng nhập sai mật khẩu -> 401 "Sai mật khẩu"', async () => {
  const kq = await goiApi('/api/auth/dang-nhap', { method: 'POST', body: { username: ten, password: 'sai' } });
  assert.equal(kq.status, 401);
  assert.equal(kq.body.loi, 'Sai mật khẩu');
});

test('đăng nhập đúng -> có cookie, và phiên được LƯU VÀO CSDL', async () => {
  const kq = await goiApi('/api/auth/dang-nhap', { method: 'POST', body: { username: ten, password: matKhau } });
  assert.equal(kq.status, 200);
  assert.ok(kq.cookie, 'phải có cookie connect.sid');
  cookie = kq.cookie;

  const soPhien = db.prepare('SELECT COUNT(*) AS n FROM phien_dang_nhap').get().n;
  assert.equal(soPhien, 1);
});

test('/me: có cookie -> 200, không cookie -> 401', async () => {
  const coCookie = await goiApi('/api/auth/me', { cookie });
  assert.equal(coCookie.status, 200);
  assert.equal(coCookie.body.user.username, ten);
  assert.equal((await goiApi('/api/auth/me')).status, 401);
});

test('trang host.html: chưa đăng nhập bị chuyển về login, đã đăng nhập thì vào được', async () => {
  const chuaDangNhap = await goiApi('/pages/host.html');
  assert.equal(chuaDangNhap.status, 302);
  assert.equal(chuaDangNhap.location, '/pages/login.html');
  assert.equal((await goiApi('/pages/host.html', { cookie })).status, 200);
});

test('phiên hết hạn trong CSDL thì coi như chưa đăng nhập', async () => {
  // Giả lập: sửa hạn của mọi phiên thành quá khứ
  db.prepare('UPDATE phien_dang_nhap SET het_han = 0').run();
  assert.equal((await goiApi('/api/auth/me', { cookie })).status, 401);

  // Đăng nhập lại để thử bước sau
  cookie = (await goiApi('/api/auth/dang-nhap', { method: 'POST', body: { username: ten, password: matKhau } })).cookie;
});

test('đăng xuất -> xóa phiên khỏi CSDL, /me bị chặn lại', async () => {
  assert.equal((await goiApi('/api/auth/dang-xuat', { method: 'POST', cookie })).status, 200);
  const conLai = db.prepare('SELECT COUNT(*) AS n FROM phien_dang_nhap WHERE het_han > ?').get(Date.now()).n;
  assert.equal(conLai, 0);
  assert.equal((await goiApi('/api/auth/me', { cookie })).status, 401);
});
