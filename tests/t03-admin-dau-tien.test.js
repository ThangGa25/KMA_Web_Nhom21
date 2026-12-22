// T-03: tao admin dau tien tren production KHONG can du lieu mau (du lieu mau co mat khau cong khai).
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const mt = require('./helpers/moi-truong');

describe('T-03 admin dau tien tu bien moi truong', () => {
  before(() => mt.batDau({ seed: false }));
  after(() => mt.ketThuc());

  it('thieu bien / mat khau yeu / mat khau mau -> khong tao, tra ly do', async () => {
    const { taoAdminDauTien } = require('../src/db/tao-admin');
    assert.equal((await taoAdminDauTien({})).daTao, false);
    const yeu = await taoAdminDauTien({ ADMIN_EMAIL: 'chu@vd.vn', ADMIN_MAT_KHAU: 'ngan' });
    assert.equal(yeu.daTao, false);
    assert.match(yeu.lyDo, /12 ký tự/);
    const mau = await taoAdminDauTien({ ADMIN_EMAIL: 'chu@vd.vn', ADMIN_MAT_KHAU: 'doi-ngay-mat-khau-thu-xxx' });
    assert.equal(mau.daTao, false);
    const sai = await taoAdminDauTien({ ADMIN_EMAIL: 'khong-phai-email', ADMIN_MAT_KHAU: 'MatKhauRatDai2026!' });
    assert.equal(sai.daTao, false);
    assert.equal((await require('../src/db/pool').query('SELECT id FROM nguoi_dung')).length, 0);
  });

  it('CSDL trong + du bien -> tao admin dang nhap duoc; chay lai khong tao them', async () => {
    const { taoAdminDauTien } = require('../src/db/tao-admin');
    const env = { ADMIN_EMAIL: 'Chu@Vd.vn', ADMIN_MAT_KHAU: 'MatKhauRatDai2026!' };
    assert.equal((await taoAdminDauTien(env)).daTao, true);
    const dn = await mt.api().post('/api/auth/dang-nhap').send({ email: 'chu@vd.vn', matKhau: env.ADMIN_MAT_KHAU });
    assert.equal(dn.status, 200);
    assert.equal(dn.body.nguoiDung.vaiTro, 'admin');
    const lan2 = await taoAdminDauTien({ ADMIN_EMAIL: 'khac@vd.vn', ADMIN_MAT_KHAU: 'MatKhauRatDai2026!' });
    assert.equal(lan2.daTao, false);
    assert.equal((await require('../src/db/pool').query('SELECT id FROM nguoi_dung')).length, 1);
  });
});
