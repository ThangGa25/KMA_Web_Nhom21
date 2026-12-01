// Kiểm thử: bảng game (migration 003–005) + BỘ ĐIỀU PHỐI TRUNG TÂM nhiều máy chủ game (mức 2, QD-14).
// Người làm: Thăng + Mây (30/11)
// Chạy: npm test. KHÔNG bật game thật: "máy chủ game" ở đây là máy GIẢ (một kết nối socket.io-client
// đóng vai laptop chạy npm run may-chu), tự trả lời lệnh như máy thật.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { io: ketNoiToi } = require('socket.io-client');

const fileTam = path.join(os.tmpdir(), `cloudgaming-test-phien-${process.pid}.db`);
process.env.DB_PATH = fileTam;
process.env.MAY_CHU_KHOA = 'khoa-thu-nghiem'; // phải đặt TRƯỚC khi require app (config đọc lúc require)

const { server } = require('../src/app');
const db = require('../src/database/db');

let goc;
const cacMayGia = [];

before(async () => {
  await new Promise((xong) => server.listen(0, '127.0.0.1', xong));
  goc = `http://127.0.0.1:${server.address().port}`;
});

after(() => {
  cacMayGia.forEach((m) => m.disconnect());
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

async function dangKyVaDangNhap(username) {
  const body = { username, password: 'matkhau123', confirmPassword: 'matkhau123' };
  await goiApi('/api/auth/dang-ky', { method: 'POST', body });
  const dn = await goiApi('/api/auth/dang-nhap', { method: 'POST', body });
  assert.ok(dn.cookie, 'đăng nhập phải trả cookie');
  return dn.cookie;
}

// Máy chủ game GIẢ: kết nối kênh /may-chu như src/may-chu-game.js.
// lenhNhanDuoc: các lệnh trung tâm gửi tới. traLoiBatGame: câu trả lời khi được bảo bật game.
function taoMayGia(ten, games, { khoa = 'khoa-thu-nghiem', traLoiBatGame = { ok: true } } = {}) {
  const may = ketNoiToi(`${goc}/may-chu`, { auth: { khoa, ten, games }, reconnection: false, forceNew: true });
  may.lenhNhanDuoc = [];
  may.on('bat-game', (lenh, traLoi) => {
    may.lenhNhanDuoc.push({ ten: 'bat-game', ...lenh });
    traLoi(traLoiBatGame);
  });
  may.on('ket-thuc', (lenh) => may.lenhNhanDuoc.push({ ten: 'ket-thuc', ...lenh }));
  cacMayGia.push(may);
  return may;
}

function choKetNoi(may) {
  return new Promise((xong, loi) => {
    may.once('connect', xong);
    may.once('connect_error', loi);
  });
}

const cho = (ms) => new Promise((r) => setTimeout(r, ms));
const idGame = (maChay) => db.prepare('SELECT id FROM games WHERE ma_chay = ?').get(maChay).id;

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

// ===== BỘ ĐIỀU PHỐI TRUNG TÂM =====
let cookieAn;   // người chơi 1
let cookieBinh; // người chơi 2
let mayA;
let mayB;
let phienAn;

test('chưa đăng nhập: không xin máy chủ được (401); host.html ở trung tâm phải đăng nhập (không còn cửa vé)', async () => {
  assert.equal((await goiApi('/api/phien-choi', { method: 'POST', body: { gameId: 1 } })).status, 401);
  const trang = await goiApi('/pages/host.html?phien=abc&ve=abc');
  assert.equal(trang.status, 302);
  assert.equal(trang.location, '/pages/login.html');
});

test('máy chủ game SAI KHÓA bị trung tâm từ chối', async () => {
  const mayLa = taoMayGia('may-la', [{ maChay: 'supertuxkart' }], { khoa: 'doan-bua' });
  await assert.rejects(choKetNoi(mayLa), /Sai khóa máy chủ/);
});

test('chưa có máy chủ game nào: danh sách rỗng, xin chơi báo 400', async () => {
  cookieAn = await dangKyVaDangNhap('nguoichoi_an');
  cookieBinh = await dangKyVaDangNhap('nguoichoi_binh');
  const ds = await goiApi('/api/phien-choi/games', { cookie: cookieAn });
  assert.deepEqual(ds.body.games, []);
  const r = await goiApi('/api/phien-choi', { method: 'POST', body: { gameId: idGame('supertuxkart') }, cookie: cookieAn });
  assert.equal(r.status, 400);
  assert.match(r.body.loi, /Chưa máy chủ game nào/);
  assert.equal((await goiApi('/api/phien-choi', { method: 'POST', body: { gameId: 9999 }, cookie: cookieAn })).status, 404);
});

test('máy A đăng ký -> danh sách có game của máy A, 1/1 máy rảnh', async () => {
  mayA = taoMayGia('may-A', [{ maChay: 'supertuxkart' }, { maChay: 'pikachu-co-dien-2' }, { maChay: 'MA LA!' }]);
  await choKetNoi(mayA);
  await cho(50);
  const { games } = (await goiApi('/api/phien-choi/games', { cookie: cookieAn })).body;
  assert.deepEqual(games.map((g) => g.ten).sort(), ['Pikachu Cổ Điển 2', 'SuperTuxKart']); // "MA LA!" bị bỏ
  assert.ok(games.every((g) => g.soMay === 1 && g.soMayRanh === 1));
});

test('An bấm chơi -> máy A nhận lệnh bật game kèm vé; máy A báo sẵn sàng -> An thấy mã phòng', async () => {
  const r = await goiApi('/api/phien-choi', { method: 'POST', body: { gameId: idGame('supertuxkart') }, cookie: cookieAn });
  assert.equal(r.status, 201);
  phienAn = r.body.phienId;
  await cho(50);

  const lenh = mayA.lenhNhanDuoc.find((l) => l.ten === 'bat-game');
  assert.equal(lenh.phienId, phienAn);
  assert.equal(lenh.maChay, 'supertuxkart');
  assert.ok(lenh.ve.length >= 32, 'phải có vé bí mật đủ dài');

  let tt = (await goiApi(`/api/phien-choi/${phienAn}`, { cookie: cookieAn })).body;
  assert.equal(tt.trangThai, 'dang-bat-game');
  assert.equal(tt.tenMayChu, 'may-A');
  assert.equal(tt.cheDoChuot, 'tuyet-doi');

  mayA.emit('trang-thai', { phienId: phienAn, trangThai: 'san-sang', maPhong: 'ABC234' });
  await cho(50);
  tt = (await goiApi(`/api/phien-choi/${phienAn}`, { cookie: cookieAn })).body;
  assert.equal(tt.trangThai, 'san-sang');
  assert.equal(tt.maPhong, 'ABC234');
});

test('người khác không đọc được phiên của An (403)', async () => {
  assert.equal((await goiApi(`/api/phien-choi/${phienAn}`, { cookie: cookieBinh })).status, 403);
});

test('máy A bận -> Bình xin cùng game bị 409 "Hết máy rảnh"', async () => {
  const r = await goiApi('/api/phien-choi', { method: 'POST', body: { gameId: idGame('supertuxkart') }, cookie: cookieBinh });
  assert.equal(r.status, 409);
  assert.match(r.body.loi, /Hết máy rảnh/);
});

test('máy B vào -> Bình được chia sang máy B; máy B không sửa được phiên của máy A', async () => {
  mayB = taoMayGia('may-B', [{ maChay: 'supertuxkart', chuot: 'khoa' }]);
  await choKetNoi(mayB);
  await cho(50);
  const r = await goiApi('/api/phien-choi', { method: 'POST', body: { gameId: idGame('supertuxkart') }, cookie: cookieBinh });
  assert.equal(r.status, 201);
  await cho(50);
  assert.ok(mayB.lenhNhanDuoc.some((l) => l.ten === 'bat-game' && l.phienId === r.body.phienId));
  const tt = (await goiApi(`/api/phien-choi/${r.body.phienId}`, { cookie: cookieBinh })).body;
  assert.equal(tt.tenMayChu, 'may-B');
  assert.equal(tt.cheDoChuot, 'khoa'); // chế độ chuột lấy theo cấu hình của máy được chọn

  // Máy B giả báo "phiên của An hỏng" -> phải bị lờ đi
  mayB.emit('trang-thai', { phienId: phienAn, trangThai: 'loi', loi: 'phá' });
  await cho(50);
  assert.equal((await goiApi(`/api/phien-choi/${phienAn}`, { cookie: cookieAn })).body.trangThai, 'san-sang');
});

test('An thoát -> máy A nhận lệnh kết thúc, phiên xóa, máy A rảnh lại', async () => {
  await goiApi(`/api/phien-choi/${phienAn}/ket-thuc`, { method: 'POST', cookie: cookieAn });
  await cho(50);
  assert.ok(mayA.lenhNhanDuoc.some((l) => l.ten === 'ket-thuc' && l.phienId === phienAn));
  assert.equal((await goiApi(`/api/phien-choi/${phienAn}`, { cookie: cookieAn })).body.trangThai, 'da-ket-thuc');
  const stk = (await goiApi('/api/phien-choi/games', { cookie: cookieAn })).body.games.find((g) => g.ten === 'SuperTuxKart');
  assert.equal(stk.soMay, 2);
  assert.equal(stk.soMayRanh, 1); // máy A rảnh, máy B vẫn đang có Bình
});

test('máy B rớt mạng -> phiên của Bình báo lỗi "mất kết nối"', async () => {
  const phienBinh = (await goiApi('/api/phien-choi', { method: 'POST', body: { gameId: idGame('supertuxkart') }, cookie: cookieBinh })).body.phienId;
  mayB.disconnect();
  await cho(100);
  const tt = (await goiApi(`/api/phien-choi/${phienBinh}`, { cookie: cookieBinh })).body;
  assert.equal(tt.trangThai, 'loi');
  assert.match(tt.loi, /mất kết nối/);
});

test('máy chủ game từ chối lệnh (vd chưa cài game) -> người chơi thấy đúng lý do', async () => {
  const mayC = taoMayGia('may-C', [{ maChay: 'flappy-bird' }], { traLoiBatGame: { ok: false, loi: 'Máy chủ game này chưa cài game đó' } });
  await choKetNoi(mayC);
  await cho(50);
  const r = await goiApi('/api/phien-choi', { method: 'POST', body: { gameId: idGame('flappy-bird') }, cookie: cookieAn });
  await cho(50);
  const tt = (await goiApi(`/api/phien-choi/${r.body.phienId}`, { cookie: cookieAn })).body;
  assert.equal(tt.trangThai, 'loi');
  assert.equal(tt.loi, 'Máy chủ game này chưa cài game đó');
});
