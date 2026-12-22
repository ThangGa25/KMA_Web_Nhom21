// Kiểm thử TURN credential tạm thời (AC-19) KHI có cấu hình TURN. Trường hợp không có TURN: tests/turn-khong-co.test.js.
// Biến môi trường PHẢI đặt trước khi nạp config (config đọc 1 lần lúc require).
process.env.TURN_URLS = 'turn:turn.example.com:3478';
process.env.TURN_SECRET = 'turn-secret-for-test-1234';
delete process.env.TURN_TTL_SECONDS;

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const mt = require('./helpers/moi-truong');
const { ketNoiMayChu } = require('./helpers/may-chu-gia');

const BI_MAT = 'turn-secret-for-test-1234';
const TTL = 3600;
// Cách tính theo chuẩn coturn REST API, viết lại độc lập với mã sản phẩm
const hmac = (username) => crypto.createHmac('sha1', BI_MAT).update(username).digest('base64');
const cacSocket = [];
let turn;
let db;

describe('TURN credential (AC-19)', () => {
  before(async () => {
    await mt.batDau(); // nạp biến môi trường kiểm thử + CSDL cho phần kiểm tra qua API
    turn = require('../src/services/turn');
    db = require('../src/db/pool');
  });
  after(async () => {
    cacSocket.forEach((s) => s.disconnect());
    await new Promise((x) => setTimeout(x, 500));
    await mt.ketThuc();
  });

  describe('đơn vị: src/services/turn.js', () => {
    it('AC-19: username = "<hết hạn>:<tên>" với hết hạn = bây giờ + TTL; credential = base64(HMAC-SHA1(secret, username))', () => {
      const truoc = Math.floor(Date.now() / 1000);
      const { username, credential, hetHan } = turn.taoMatKhauTurn('nd-12');
      const sau = Math.floor(Date.now() / 1000);
      assert.ok(hetHan >= truoc + TTL && hetHan <= sau + TTL, `hết hạn ${hetHan} ngoài [${truoc + TTL}, ${sau + TTL}]`);
      assert.equal(username, `${hetHan}:nd-12`);
      assert.equal(credential, hmac(username));
      assert.equal(Buffer.from(credential, 'base64').length, 20, 'HMAC-SHA1 = 20 byte');
    });

    it('AC-19: với thời điểm cố định -> kết quả xác định đúng bằng tay (vector tính độc lập)', () => {
      const r = turn.taoMatKhauTurn('mc-3', 1_800_000_000);
      assert.equal(r.hetHan, 1_800_000_000 + TTL);
      assert.equal(r.username, '1800003600:mc-3');
      assert.equal(r.credential, crypto.createHmac('sha1', 'turn-secret-for-test-1234').update('1800003600:mc-3').digest('base64'));
    });

    it('AC-19: tên khác -> credential khác; thời điểm khác -> credential khác; cùng đầu vào -> cùng kết quả', () => {
      const a = turn.taoMatKhauTurn('nd-1', 1000);
      const b = turn.taoMatKhauTurn('nd-2', 1000);
      const c = turn.taoMatKhauTurn('nd-1', 1001);
      assert.notEqual(a.credential, b.credential);
      assert.notEqual(a.credential, c.credential);
      assert.deepEqual(turn.taoMatKhauTurn('nd-1', 1000), a);
    });

    it('AC-19: layCauHinhIce có STUN + TURN (đúng urls, username, credential), thoiHanGiay = TTL, không lộ khóa bí mật', () => {
      const cauHinh = turn.layCauHinhIce('nd-7');
      assert.equal(cauHinh.thoiHanGiay, TTL);
      assert.equal(cauHinh.iceServers.length, 2);
      const stun = cauHinh.iceServers.find((s) => !s.username);
      const may = cauHinh.iceServers.find((s) => s.username);
      assert.ok(stun.urls.every((u) => u.startsWith('stun:')));
      assert.deepEqual(may.urls, ['turn:turn.example.com:3478']);
      assert.match(may.username, /^\d{10}:nd-7$/);
      assert.equal(may.credential, hmac(may.username));
      assert.ok(!JSON.stringify(cauHinh).includes(BI_MAT));
      const het = Number(may.username.split(':')[0]);
      assert.ok(het > Date.now() / 1000 + TTL - 5 && het <= Date.now() / 1000 + TTL + 5);
    });

    it('AC-19: mỗi lần gọi cho 2 người khác nhau cho username khác nhau (không phát chung 1 mật khẩu)', () => {
      const a = turn.layCauHinhIce('nd-1').iceServers.find((s) => s.username);
      const b = turn.layCauHinhIce('nd-2').iceServers.find((s) => s.username);
      assert.notEqual(a.username, b.username);
      assert.notEqual(a.credential, b.credential);
    });
  });

  describe('tích hợp: GET /api/phien/:id/ice và lệnh cấp máy', () => {
    it('AC-19/AC-20: chỉ CHỦ phiên (đã được cấp máy) lấy được TURN credential hợp lệ; người khác/admin/khách không; phiên chưa cấp máy -> 409', async () => {
      const may = await ketNoiMayChu(mt.layDiaChi(), { maMay: 1, khoa: 'khoa-may-demo-kiem-thu-0123456789', games: ['demo-ne-thien-thach'] });
      cacSocket.push(may.socket);
      const idGame = (await db.mot("SELECT id FROM game WHERE ma_chay = 'demo-ne-thien-thach'")).id;
      const chu = await mt.taoNguoiChoi(3600);
      const la = await mt.taoNguoiChoi(3600);
      const r = await mt.api().post('/api/phien').set('Authorization', `Bearer ${chu.token}`).send({ gameId: idGame });
      assert.equal(r.body.phien.trangThai, 'dang_khoi_dong');
      const id = r.body.phien.id;

      const ice = await mt.api().get(`/api/phien/${id}/ice`).set('Authorization', `Bearer ${chu.token}`);
      assert.equal(ice.status, 200);
      assert.equal(ice.headers['cache-control'], 'no-store');
      const turnSv = ice.body.iceServers.find((s) => s.username);
      assert.ok(turnSv, 'phải có máy chủ TURN');
      assert.equal(turnSv.username.split(':')[1], `nd-${chu.id}`);
      assert.equal(turnSv.credential, hmac(turnSv.username));

      // người khác, admin, khách
      assert.equal((await mt.api().get(`/api/phien/${id}/ice`).set('Authorization', `Bearer ${la.token}`)).status, 404);
      const ad = await mt.dangNhap(mt.TAI_KHOAN.admin.email, mt.TAI_KHOAN.admin.matKhau);
      assert.equal((await mt.api().get(`/api/phien/${id}/ice`).set('Authorization', `Bearer ${ad.token}`)).status, 404);
      assert.equal((await mt.api().get(`/api/phien/${id}/ice`)).status, 401);

      // máy chủ nhận credential TURN riêng của máy (mc-1), không dùng chung với người chơi
      const lenh = await may.cho('phien:bat-dau');
      const turnMay = lenh.ice.iceServers.find((s) => s.username);
      assert.equal(turnMay.username.split(':')[1], 'mc-1');
      assert.equal(turnMay.credential, hmac(turnMay.username));
      assert.notEqual(turnMay.credential, turnSv.credential);

      // người chơi thứ hai đang chờ (máy bận) -> chưa cấp máy -> 409
      const cho = await mt.api().post('/api/phien').set('Authorization', `Bearer ${la.token}`).send({ gameId: idGame });
      assert.equal(cho.body.phien.trangThai, 'cho_may');
      assert.equal((await mt.api().get(`/api/phien/${cho.body.phien.id}/ice`).set('Authorization', `Bearer ${la.token}`)).status, 409);

      // phiên đã kết thúc -> không lấy được nữa
      await mt.api().post(`/api/phien/${id}/ket-thuc`).set('Authorization', `Bearer ${chu.token}`);
      assert.equal((await mt.api().get(`/api/phien/${id}/ice`).set('Authorization', `Bearer ${chu.token}`)).status, 409);
      await mt.api().post(`/api/phien/${cho.body.phien.id}/ket-thuc`).set('Authorization', `Bearer ${la.token}`);
    });
  });
});
