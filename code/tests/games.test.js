// Kiểm thử tự động API game (/api/games). Người làm: Thắng + Mây
// Chạy cùng bộ test chung bằng lệnh: npm test (trong thư mục code)
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

// Dùng file CSDL tạm riêng để không ảnh hưởng cloudgaming.db thật và không đụng test khác
const fileTam = path.join(os.tmpdir(), `cloudgaming-games-test-${process.pid}.db`);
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

async function goiGet(duongDan) {
  const res = await fetch(goc + duongDan);
  const body = await res.json();
  return { status: res.status, body };
}

test('GET /api/games trả về đủ 15 game (5 tự bật + 10 mẫu) kèm mảng thể loại', async () => {
  const { status, body } = await goiGet('/api/games');
  assert.equal(status, 200);
  assert.equal(body.ok, true);
  assert.equal(body.games.length, 15);
  const genshin = body.games.find((g) => g.slug === 'genshin-impact');
  assert.ok(genshin);
  assert.ok(Array.isArray(genshin.the_loai));
  assert.ok(genshin.the_loai.length > 0);
  const itTakesTwo = body.games.find((g) => g.ma_chay === 'it-takes-two');
  assert.ok(itTakesTwo);
});

test('GET /api/games?q=... tìm đúng game và không phân biệt hoa thường', async () => {
  const timValorant = await goiGet('/api/games?q=valorant');
  assert.equal(timValorant.status, 200);
  assert.equal(timValorant.body.games.length, 1);
  assert.equal(timValorant.body.games[0].slug, 'valorant');

  const timKhongCo = await goiGet('/api/games?q=mario');
  assert.equal(timKhongCo.status, 200);
  assert.equal(timKhongCo.body.games.length, 0);
});

test('GET /api/games?genre=fps lọc đúng các game thuộc thể loại fps', async () => {
  const { status, body } = await goiGet('/api/games?genre=fps');
  assert.equal(status, 200);
  const danhSachSlug = body.games.map((g) => g.slug).sort();
  assert.deepEqual(danhSachSlug, ['counter-strike-2', 'valorant']);
});

test('GET /api/games?sort=top và trending tạm thời trả danh sách rỗng khi chưa có dữ liệu thật', async () => {
  const top = await goiGet('/api/games?sort=top');
  assert.equal(top.status, 200);
  assert.equal(top.body.games.length, 0);

  const trending = await goiGet('/api/games?sort=trending');
  assert.equal(trending.status, 200);
  assert.equal(trending.body.games.length, 0);
});

test('GET /api/games/the-loai trả về đầy đủ thể loại kèm số lượng game', async () => {
  const { status, body } = await goiGet('/api/games/the-loai');
  assert.equal(status, 200);
  assert.equal(body.ok, true);
  assert.ok(body.the_loai.length >= 16);
  const fps = body.the_loai.find((t) => t.ma === 'fps');
  assert.equal(fps.so_game, 2);
});

test('GET /api/games/:idOrSlug tìm được theo slug và id, sai thì trả 404', async () => {
  const theoSlug = await goiGet('/api/games/genshin-impact');
  assert.equal(theoSlug.status, 200);
  assert.equal(theoSlug.body.game.ten, 'Genshin Impact');
  assert.equal(theoSlug.body.game.do_tuoi, '12+');
  assert.ok(theoSlug.body.game.trang_chu_url.startsWith('https://'));
  assert.ok(theoSlug.body.game.mo_ta_chi_tiet.length > 20);

  const theoId = await goiGet(`/api/games/${theoSlug.body.game.id}`);
  assert.equal(theoId.status, 200);
  assert.equal(theoId.body.game.slug, 'genshin-impact');

  const khongCo = await goiGet('/api/games/game-khong-ton-tai');
  assert.equal(khongCo.status, 404);
  assert.equal(khongCo.body.ok, false);
});

test('GET /api/games hỗ trợ lọc nhiều thể loại (any/all), năm, chữ cái đầu và nhà phát hành', async () => {
  const matchAll = await goiGet('/api/games?genre=action,fps&match=all');
  assert.equal(matchAll.status, 200);
  assert.deepEqual(matchAll.body.games.map((g) => g.slug).sort(), ['counter-strike-2', 'valorant']);

  const theoNam = await goiGet('/api/games?year=2024');
  assert.equal(theoNam.status, 200);
  assert.deepEqual(theoNam.body.games.map((g) => g.slug), ['wuthering-waves']);

  const theoChu = await goiGet('/api/games?letter=D');
  assert.equal(theoChu.status, 200);
  assert.deepEqual(
    theoChu.body.games.map((g) => g.slug).sort(),
    ['dead-or-alive-xtreme-venus-vacation', 'doki-doki-literature-club', 'dota-2']
  );

  const theoNph = await goiGet('/api/games?publisher=Valve');
  assert.equal(theoNph.status, 200);
  assert.deepEqual(theoNph.body.games.map((g) => g.slug).sort(), ['counter-strike-2', 'dota-2']);
});
