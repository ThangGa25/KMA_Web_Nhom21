// Kiểm thử ICE khi KHÔNG cấu hình TURN (AC-19): chỉ STUN, không phát credential nào; cấu hình sai thì dừng ngay lúc nạp.
// Biến môi trường đặt trước khi nạp config.
process.env.TURN_URLS = '';
process.env.TURN_SECRET = '';

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('child_process');
const path = require('path');
const mt = require('./helpers/moi-truong');
const { ketNoiMayChu } = require('./helpers/may-chu-gia');

const cacSocket = [];
let db;

describe('ICE không có TURN (AC-19)', () => {
  before(async () => {
    await mt.batDau();
    db = require('../src/db/pool');
  });
  after(async () => {
    cacSocket.forEach((s) => s.disconnect());
    await new Promise((x) => setTimeout(x, 500));
    await mt.ketThuc();
  });

  it('AC-19: TURN_URLS rỗng -> layCauHinhIce chỉ có STUN, không có username/credential', () => {
    const turn = require('../src/services/turn');
    const cauHinh = turn.layCauHinhIce('nd-1');
    assert.equal(cauHinh.iceServers.length, 1);
    assert.ok(cauHinh.iceServers[0].urls.every((u) => u.startsWith('stun:')));
    assert.equal(cauHinh.iceServers[0].username, undefined);
    assert.equal(cauHinh.iceServers[0].credential, undefined);
  });

  it('AC-19: qua API: chủ phiên nhận ICE chỉ có STUN, không có TURN; vẫn chỉ chủ phiên mới lấy được', async () => {
    const may = await ketNoiMayChu(mt.layDiaChi(), { maMay: 1, khoa: 'khoa-may-demo-kiem-thu-0123456789', games: ['demo-ne-thien-thach'] });
    cacSocket.push(may.socket);
    const idGame = (await db.mot("SELECT id FROM game WHERE ma_chay = 'demo-ne-thien-thach'")).id;
    const chu = await mt.taoNguoiChoi(3600);
    const la = await mt.taoNguoiChoi(3600);
    const r = await mt.api().post('/api/phien').set('Authorization', `Bearer ${chu.token}`).send({ gameId: idGame });
    const ice = await mt.api().get(`/api/phien/${r.body.phien.id}/ice`).set('Authorization', `Bearer ${chu.token}`);
    assert.equal(ice.status, 200);
    assert.ok(ice.body.iceServers.length >= 1);
    assert.ok(ice.body.iceServers.every((s) => !s.username && !s.credential));
    assert.equal((await mt.api().get(`/api/phien/${r.body.phien.id}/ice`).set('Authorization', `Bearer ${la.token}`)).status, 404);
    const lenh = await may.cho('phien:bat-dau');
    assert.ok(lenh.ice.iceServers.every((s) => !s.username));
    await mt.api().post(`/api/phien/${r.body.phien.id}/ket-thuc`).set('Authorization', `Bearer ${chu.token}`);
  });

  it('AC-19: có TURN_URLS mà TURN_SECRET thiếu/ngắn (< 16 ký tự) -> config từ chối khởi động (không phát credential yếu)', () => {
    const goc = path.join(__dirname, '..');
    const chay = (turnSecret) => spawnSync(process.execPath, ['-e', "require('./src/config')"], {
      cwd: goc,
      encoding: 'utf8',
      env: {
        ...process.env,
        NODE_ENV: 'test',
        JWT_SECRET: 'jwt-bi-mat-chi-dung-cho-kiem-thu-0123456789',
        PAYMENT_SECRET: 'thanh-toan-bi-mat-chi-dung-cho-kiem-thu-0123456789',
        TURN_URLS: 'turn:turn.example.com:3478',
        TURN_SECRET: turnSecret,
      },
    });
    for (const bimat of ['', 'ngan', '123456789012345']) {
      const r = chay(bimat);
      assert.notEqual(r.status, 0, `TURN_SECRET="${bimat}" phải bị từ chối`);
      assert.match(r.stderr, /TURN_SECRET/);
    }
    const ok = chay('mot-bi-mat-du-dai-1234');
    assert.equal(ok.status, 0, ok.stderr);
  });
});
