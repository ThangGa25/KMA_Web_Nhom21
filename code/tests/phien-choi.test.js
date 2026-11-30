// Kiểm thử: bảng game (migration 003, 004) + API phiên chơi máy chủ tự bật. Người làm: Thăng + Mây (30/11)
// Chạy: npm test. Test KHÔNG bật game thật (chỉ thử các đường bị chặn / báo lỗi).
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

const fileTam = path.join(os.tmpdir(), `cloudgaming-test-phien-${process.pid}.db`);
process.env.DB_PATH = fileTam;

const { server } = require('../src/app');
const db = require('../src/database/db');

let goc;

before(async () => {
  await new Promise((xong) => server.listen(0, '127.0.0.1', xong));
  goc = `http://127.0.0.1:${server.address().port}`;
});

after(() => {
  server.close();
  db.close();
  fs.rmSync(fileTam, { force: true });
});

async function goiApi(duongDan, { method = 'GET', body, cookie } = {}) {
  const res = await fetch(goc + duongDan, {
    method,
    headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}) },
    body: body ? JSON.stringify(body) : undefined,
    redirect: 'manual',
  });
  const setCookie = res.headers.get('set-cookie');
  const text = await res.text();
  return {
    status: res.status,
    body: text.startsWith('{') ? JSON.parse(text) : text,
    cookie: setCookie ? setCookie.split(';')[0] : null,
    location: res.headers.get('location'),
  };
}

// ===== CSDL =====
test('migration 003 + 004: có bảng game và It Takes Two kèm 3 thể loại', () => {
  const game = db.prepare("SELECT id, ten FROM games WHERE ma_chay = 'it-takes-two'").get();
  assert.equal(game.ten, 'It Takes Two');
  const theLoai = db
    .prepare(
      `SELECT t.ten FROM the_loai t JOIN game_the_loai gt ON gt.the_loai_id = t.id
       WHERE gt.game_id = ? ORDER BY t.ten`
    )
    .all(game.id)
    .map((d) => d.ten);
  assert.deepEqual(theLoai, ['Co-op', 'Giải đố', 'Phiêu lưu']);
});

test('migration 005: có 4 game nhẹ, mỗi game có thể loại', () => {
  const dong = db
    .prepare(
      `SELECT g.ma_chay, COUNT(gt.the_loai_id) AS so_the_loai FROM games g
       JOIN game_the_loai gt ON gt.game_id = g.id
       WHERE g.ma_chay IN ('supertuxkart', 'pikachu-co-dien-2', 'flappy-bird', 'plants-vs-zombies')
       GROUP BY g.id ORDER BY g.ma_chay`
    )
    .all();
  assert.deepEqual(
    dong.map((d) => d.ma_chay),
    ['flappy-bird', 'pikachu-co-dien-2', 'plants-vs-zombies', 'supertuxkart']
  );
  assert.ok(dong.every((d) => d.so_the_loai >= 1));
});

test('ma_chay không được trùng (UNIQUE)', () => {
  assert.throws(
    () => db.prepare("INSERT INTO games (ten, ma_chay) VALUES ('Bản sao', 'it-takes-two')").run(),
    /UNIQUE constraint failed/
  );
});

test('lọc theo thể loại dùng index idx_game_the_loai_the_loai', () => {
  const keHoach = db.prepare('EXPLAIN QUERY PLAN SELECT game_id FROM game_the_loai WHERE the_loai_id = 1').all();
  assert.match(JSON.stringify(keHoach), /idx_game_the_loai_the_loai/);
});

// ===== API PHIÊN CHƠI =====
let cookie;

test('chưa đăng nhập: không xin máy chủ được (401)', async () => {
  const r = await goiApi('/api/phien-choi', { method: 'POST', body: { gameId: 1 } });
  assert.equal(r.status, 401);
});

test('đăng nhập rồi: danh sách game là mảng, game không có thì 404, thiếu gameId thì 400', async () => {
  await goiApi('/api/auth/dang-ky', {
    method: 'POST',
    body: { username: 'nguoichoi', password: 'matkhau123', confirmPassword: 'matkhau123' },
  });
  const dn = await goiApi('/api/auth/dang-nhap', {
    method: 'POST',
    body: { username: 'nguoichoi', password: 'matkhau123' },
  });
  cookie = dn.cookie;
  assert.ok(cookie, 'đăng nhập phải trả cookie');

  const ds = await goiApi('/api/phien-choi/games', { cookie });
  assert.equal(ds.status, 200);
  assert.ok(Array.isArray(ds.body.games)); // máy có may-chu-game.json thì có It Takes Two, máy khác thì rỗng

  assert.equal((await goiApi('/api/phien-choi', { method: 'POST', body: { gameId: 9999 }, cookie })).status, 404);
  assert.equal((await goiApi('/api/phien-choi', { method: 'POST', body: {}, cookie })).status, 400);
});

test('phiên không tồn tại: trạng thái "da-ket-thuc"', async () => {
  const r = await goiApi('/api/phien-choi/khong-co', { cookie });
  assert.equal(r.body.trangThai, 'da-ket-thuc');
});

test('vé sai: không báo cáo được (403) và host.html vẫn bị đẩy về đăng nhập', async () => {
  const bc = await goiApi('/api/phien-choi/khong-co/bao-cao', { method: 'POST', body: { ve: 'sai', maPhong: 'AAAAAA' } });
  assert.equal(bc.status, 403);
  const trang = await goiApi('/pages/host.html?phien=khong-co&ve=sai');
  assert.equal(trang.status, 302);
  assert.equal(trang.location, '/pages/login.html');
});
