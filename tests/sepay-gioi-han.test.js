// Giới hạn tần suất: webhook SePay có bộ đếm RIÊNG, người chơi dùng hết hạn mức /api cũng không chặn được tiền về (SEC-T-01 M1).
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');

const KHOA = 'sepay-khoa-kiem-thu-0123456789abcdef';
process.env.CONG_THANH_TOAN = 'sepay';
process.env.SEPAY_API_KEY = KHOA;
process.env.NGAN_HANG = 'MBBank';
process.env.SO_TAI_KHOAN = '0123456789';
process.env.TEN_TAI_KHOAN = 'CONG TY CLOUD GAMING';
process.env.RATE_LIMIT_API = '25'; // đặt TRƯỚC khi nạp helper (helper chỉ đặt mặc định khi chưa có)
const mt = require('./helpers/moi-truong');

describe('Webhook SePay không dùng chung giới hạn /api của người chơi', () => {
  let db;
  before(async () => {
    await mt.batDau();
    db = require('../src/db/pool');
  });
  after(() => mt.ketThuc());

  it('M1: người chơi bị 429 vì hết hạn mức /api, webhook hợp lệ cùng IP vẫn 200 và cộng giờ; webhook sai khóa vẫn 401', async () => {
    const nc = await mt.taoNguoiChoi();
    const goi = (await mt.api().get('/api/goi-gio')).body.goiGio;
    const tao = await mt.api().post('/api/thanh-toan/tao-don').set('Authorization', `Bearer ${nc.token}`).send({ goiId: goi[0].id });
    assert.equal(tao.status, 201, JSON.stringify(tao.body));
    let thay429 = false;
    for (let i = 0; i < 60 && !thay429; i += 1) thay429 = (await mt.api().get('/api/goi-gio')).status === 429;
    assert.ok(thay429, 'phải chạm giới hạn /api của người chơi');

    const gd = (id, tieuDe) => mt.api().post('/api/thanh-toan/sepay-webhook').set('Authorization', tieuDe)
      .send({ id, transferType: 'in', transferAmount: tao.body.soTien, content: `${tao.body.maDon} chuyen tien` });
    assert.equal((await gd(5550001, 'Apikey sai')).status, 401);
    const res = await gd(5550001, `Apikey ${KHOA}`);
    assert.equal(res.status, 200, JSON.stringify(res.body));
    const nd = await db.mot('SELECT so_du_giay FROM nguoi_dung WHERE id = ?', [nc.id]);
    assert.equal(nd.so_du_giay, goi[0].soPhut * 60);
  });
});
