// Kiểm thử XÁC THỰC (AC-01..06, AC-29): cố tình phá để xem hệ thống có giữ được không.
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const mt = require('./helpers/moi-truong');

let db;
const MAT_KHAU = 'Matkhau123';

// Lấy giá trị cookie cg_refresh từ header set-cookie
function layRefresh(cookie) {
  const dong = (cookie || []).find((c) => c.startsWith('cg_refresh='));
  return dong ? dong.split(';')[0].slice('cg_refresh='.length) : null;
}
const emailMoi = (tien = 'a') => `${tien}_${crypto.randomBytes(5).toString('hex')}@test.vn`;
const dangKy = (body) => mt.api().post('/api/auth/dang-ky').send(body);
const dangNhap = (email, matKhau = MAT_KHAU) => mt.api().post('/api/auth/dang-nhap').send({ email, matKhau });
const lamMoi = (cookie, goc) => {
  const r = mt.api().post('/api/auth/lam-moi').set('Cookie', cookie);
  return goc ? r.set('Origin', goc) : r;
};
async function soTokenConSong(nguoiDungId) {
  const [d] = await db.query('SELECT COUNT(*) AS so FROM refresh_token WHERE nguoi_dung_id = ? AND thu_hoi_luc IS NULL', [nguoiDungId]);
  return d.so;
}

describe('Xác thực', () => {
  before(async () => {
    await mt.batDau();
    db = require('../src/db/pool');
  });
  after(() => mt.ketThuc());

  describe('AC-01 đăng ký', () => {
    it('AC-01: mật khẩu yếu -> 400 và KHÔNG tạo tài khoản (ngắn, thiếu số, thiếu chữ, quá dài, sai kiểu)', async () => {
      const email = emailMoi('yeu');
      for (const matKhau of ['Ab1', 'abcdefgh', '12345678', 'a1'.repeat(40), 12345678, null, { $gt: '' }]) {
        const res = await dangKy({ email, hoTen: 'Người Yếu', matKhau });
        assert.equal(res.status, 400, `matKhau=${JSON.stringify(matKhau)}`);
      }
      assert.equal(await db.mot('SELECT id FROM nguoi_dung WHERE email = ?', [email]), null);
    });

    it('AC-01: biên mật khẩu 7 ký tự -> 400, 8 ký tự có chữ+số -> 201', async () => {
      assert.equal((await dangKy({ email: emailMoi(), hoTen: 'Biên Bảy', matKhau: 'abcdef1' })).status, 400);
      assert.equal((await dangKy({ email: emailMoi(), hoTen: 'Biên Tám', matKhau: 'abcdefg1' })).status, 201);
    });

    it('AC-01: đăng ký đúng -> 201, vai player, mật khẩu băm bcrypt, có access token + cookie httpOnly', async () => {
      const email = emailMoi('ok');
      const res = await dangKy({ email, hoTen: 'Người Mới', matKhau: MAT_KHAU });
      assert.equal(res.status, 201);
      assert.ok(res.body.accessToken.split('.').length === 3);
      assert.equal(res.body.nguoiDung.vaiTro, 'player');
      const ck = res.headers['set-cookie'].find((c) => c.startsWith('cg_refresh='));
      assert.match(ck, /HttpOnly/i);
      assert.match(ck, /SameSite=Strict/i);
      const dong = await db.mot('SELECT mat_khau_bam, vai_tro, so_du_giay FROM nguoi_dung WHERE email = ?', [email]);
      assert.match(dong.mat_khau_bam, /^\$2[aby]\$/);
      assert.notEqual(dong.mat_khau_bam, MAT_KHAU);
      assert.equal(dong.vai_tro, 'player');
      assert.equal(dong.so_du_giay, 0);
    });

    it('AC-01: không cho tự khai vaiTro/soDuGiay khi đăng ký (mass assignment)', async () => {
      const email = emailMoi('mass');
      const res = await dangKy({ email, hoTen: 'Kẻ Gian', matKhau: MAT_KHAU, vaiTro: 'admin', vai_tro: 'admin', soDuGiay: 99999, so_du_giay: 99999 });
      assert.equal(res.status, 201);
      const dong = await db.mot('SELECT vai_tro, so_du_giay FROM nguoi_dung WHERE email = ?', [email]);
      assert.equal(dong.vai_tro, 'player');
      assert.equal(dong.so_du_giay, 0);
    });

    it('AC-01: email trùng -> 409 (kể cả khác hoa/thường); email lưu chữ thường', async () => {
      const goc = emailMoi('Hoa');
      const r1 = await dangKy({ email: goc.toUpperCase(), hoTen: 'Người Hoa', matKhau: MAT_KHAU });
      assert.equal(r1.status, 201);
      assert.ok(await db.mot('SELECT id FROM nguoi_dung WHERE email = ?', [goc.toLowerCase()]));
      assert.equal(await db.mot('SELECT id FROM nguoi_dung WHERE BINARY email = ?', [goc.toUpperCase()]), null);
      const r2 = await dangKy({ email: goc, hoTen: 'Người Hoa', matKhau: MAT_KHAU });
      assert.equal(r2.status, 409);
      const r3 = await dangKy({ email: ` ${goc.toUpperCase()} `, hoTen: 'Người Hoa', matKhau: MAT_KHAU });
      assert.equal(r3.status, 409);
      const [d] = await db.query('SELECT COUNT(*) AS so FROM nguoi_dung WHERE email = ?', [goc.toLowerCase()]);
      assert.equal(d.so, 1);
    });

    it('AC-01: 5 đăng ký đồng thời cùng email -> đúng 1 cái 201, còn lại 409, không có 500', async () => {
      const email = emailMoi('dong');
      const kq = await Promise.all(Array.from({ length: 5 }, () => dangKy({ email, hoTen: 'Song Song', matKhau: MAT_KHAU })));
      assert.equal(kq.filter((r) => r.status === 201).length, 1);
      assert.equal(kq.filter((r) => r.status === 409).length, 4);
    });

    it('AC-01: email/họ tên sai định dạng -> 400', async () => {
      for (const email of ['khong-co-a-cong', 'a@b', '@x.vn', 'a b@x.vn', '', null, 123, ['a@x.vn'], 'a@x.vn'.padStart(200, 'a')]) {
        const res = await dangKy({ email, hoTen: 'Tên Hợp Lệ', matKhau: MAT_KHAU });
        assert.equal(res.status, 400, `email=${JSON.stringify(email)}`);
      }
      assert.equal((await dangKy({ email: emailMoi(), hoTen: 'A', matKhau: MAT_KHAU })).status, 400);
      assert.equal((await dangKy({ email: emailMoi(), hoTen: 'A'.repeat(101), matKhau: MAT_KHAU })).status, 400);
      assert.equal((await dangKy({ email: emailMoi(), hoTen: 'A'.repeat(100), matKhau: MAT_KHAU })).status, 201);
    });
  });

  describe('AC-02 đăng nhập', () => {
    it('AC-02: sai email và sai mật khẩu trả CÙNG mã 401 và CÙNG thông báo chung', async () => {
      const nc = await mt.taoNguoiChoi();
      const saiEmail = await dangNhap('khong-ton-tai@test.vn', MAT_KHAU);
      const saiMk = await dangNhap(nc.email, 'SaiMatKhau99');
      assert.equal(saiEmail.status, 401);
      assert.equal(saiMk.status, 401);
      assert.equal(saiEmail.body.loi, 'Email hoặc mật khẩu không đúng');
      assert.equal(saiMk.body.loi, saiEmail.body.loi);
      assert.deepEqual(saiMk.body, saiEmail.body);
    });

    it('AC-02: đăng nhập đúng -> JWT 15 phút HS256 + refresh cookie 7 ngày; email không phân biệt hoa/thường', async () => {
      const nc = await mt.taoNguoiChoi();
      const res = await dangNhap(nc.email.toUpperCase());
      assert.equal(res.status, 200);
      const giaiMa = jwt.decode(res.body.accessToken, { complete: true });
      assert.equal(giaiMa.header.alg, 'HS256');
      assert.equal(giaiMa.payload.sub, String(nc.id));
      assert.equal(giaiMa.payload.exp - giaiMa.payload.iat, 15 * 60);
      const ck = res.headers['set-cookie'].find((c) => c.startsWith('cg_refresh='));
      assert.match(ck, /HttpOnly/i);
      assert.match(ck, /Path=\/api\/auth/);
      const dong = await db.mot('SELECT token_bam, het_han_luc FROM refresh_token WHERE nguoi_dung_id = ? ORDER BY id DESC LIMIT 1', [nc.id]);
      // DB chỉ giữ sha256 của token, không giữ token thật
      assert.equal(dong.token_bam, crypto.createHash('sha256').update(layRefresh(res.headers['set-cookie'])).digest('hex'));
      const conLai = new Date(dong.het_han_luc).getTime() - Date.now();
      assert.ok(Math.abs(conLai - 7 * 86400000) < 5 * 60 * 1000, `hạn refresh ${conLai}ms`);
    });

    it('AC-02: thiếu / sai kiểu dữ liệu -> 400, không 500', async () => {
      for (const body of [{}, { email: 'a@x.vn' }, { matKhau: MAT_KHAU }, { email: { $ne: null }, matKhau: { $ne: null } }, { email: 123, matKhau: 456 }]) {
        const res = await mt.api().post('/api/auth/dang-nhap').send(body);
        assert.equal(res.status, 400, JSON.stringify(body));
      }
    });

    it('AC-02: đăng nhập thất bại được ghi nhật ký canh_bao, thành công ghi dang_nhap', async () => {
      const nc = await mt.taoNguoiChoi();
      await dangNhap(nc.email, 'SaiMatKhau99');
      await dangNhap(nc.email);
      const that = await db.mot("SELECT muc_do, nguoi_dung_id FROM nhat_ky WHERE hanh_dong = 'dang_nhap_that_bai' AND nguoi_dung_id = ?", [nc.id]);
      assert.equal(that.muc_do, 'canh_bao');
      assert.ok(await db.mot("SELECT id FROM nhat_ky WHERE hanh_dong = 'dang_nhap' AND nguoi_dung_id = ?", [nc.id]));
    });

    it('AC-29: tài khoản bị khóa (seed long.phan) -> 403 khi đúng mật khẩu, 401 chung khi sai mật khẩu', async () => {
      const dung = await dangNhap('long.phan@gmail.com', 'Choigame2026');
      assert.equal(dung.status, 403);
      assert.equal(dung.body.accessToken, undefined);
      assert.equal(dung.headers['set-cookie'], undefined);
      const sai = await dangNhap('long.phan@gmail.com', 'SaiMatKhau99');
      assert.equal(sai.status, 401);
    });
  });

  describe('AC-03/04 làm mới + đăng xuất', () => {
    it('AC-03: làm mới thành công -> cặp token mới, token cũ bị thu hồi trong DB', async () => {
      const nc = await mt.taoNguoiChoi();
      const cu = layRefresh(nc.cookie);
      const res = await lamMoi(nc.cookie);
      assert.equal(res.status, 200);
      const moi = layRefresh(res.headers['set-cookie']);
      assert.ok(moi && moi !== cu);
      assert.ok(res.body.accessToken);
      const dongCu = await db.mot('SELECT thu_hoi_luc FROM refresh_token WHERE token_bam = ?', [crypto.createHash('sha256').update(cu).digest('hex')]);
      assert.ok(dongCu.thu_hoi_luc, 'token cũ phải bị thu hồi');
      assert.equal(await soTokenConSong(nc.id), 1);
      // token mới dùng được
      assert.equal((await lamMoi([`cg_refresh=${moi}`])).status, 200);
    });

    it('AC-03: dùng lại token cũ -> 401 VÀ thu hồi TẤT CẢ token của người đó (kể cả token mới)', async () => {
      const nc = await mt.taoNguoiChoi();
      const maySau = await dangNhap(nc.email); // thiết bị thứ 2
      const cu = nc.cookie;
      const r1 = await lamMoi(cu);
      assert.equal(r1.status, 200);
      const moi = r1.headers['set-cookie'];
      assert.equal(await soTokenConSong(nc.id), 2); // token mới của thiết bị 1 + thiết bị 2
      const dungLai = await lamMoi(cu);
      assert.equal(dungLai.status, 401);
      assert.equal(await soTokenConSong(nc.id), 0);
      assert.equal((await lamMoi(moi)).status, 401, 'token mới cũng phải chết');
      assert.equal((await lamMoi(maySau.headers['set-cookie'])).status, 401, 'thiết bị khác cũng chết');
      assert.ok(await db.mot("SELECT id FROM nhat_ky WHERE hanh_dong = 'refresh_token_bi_dung_lai' AND nguoi_dung_id = ?", [nc.id]));
    });

    it('AC-03: 6 lần làm mới đồng thời cùng một token -> không có 500, và tối đa 1 lần được cấp token ban đầu', async () => {
      const nc = await mt.taoNguoiChoi();
      const kq = await Promise.all(Array.from({ length: 6 }, () => lamMoi(nc.cookie)));
      kq.forEach((r) => assert.ok([200, 401].includes(r.status), `status ${r.status}`));
      assert.equal(kq.filter((r) => r.status === 200).length, 1);
    });

    it('AC-03: không cookie / cookie rác / cookie ngắn -> 401', async () => {
      assert.equal((await mt.api().post('/api/auth/lam-moi')).status, 401);
      assert.equal((await lamMoi(['cg_refresh=rac'])).status, 401);
      assert.equal((await lamMoi([`cg_refresh=${'x'.repeat(64)}`])).status, 401);
    });

    it('AC-03: refresh token hết hạn (sửa hạn trong DB) -> 401', async () => {
      const nc = await mt.taoNguoiChoi();
      await db.query('UPDATE refresh_token SET het_han_luc = NOW() - INTERVAL 1 MINUTE WHERE nguoi_dung_id = ?', [nc.id]);
      assert.equal((await lamMoi(nc.cookie)).status, 401);
    });

    it('AC-03: /lam-moi có Origin lạ -> 403 và token KHÔNG bị tiêu thụ; Origin đúng -> 200', async () => {
      const nc = await mt.taoNguoiChoi();
      const la = await lamMoi(nc.cookie, 'http://evil.example');
      assert.equal(la.status, 403);
      assert.equal(await soTokenConSong(nc.id), 1);
      const dangXuatLa = await mt.api().post('/api/auth/dang-xuat').set('Cookie', nc.cookie).set('Origin', 'https://evil.example');
      assert.equal(dangXuatLa.status, 403);
      assert.equal(await soTokenConSong(nc.id), 1, 'đăng xuất từ trang lạ không được thu hồi token');
      const dung = await lamMoi(nc.cookie, mt.layDiaChi());
      assert.equal(dung.status, 200);
    });

    it('AC-04: đăng xuất -> token bị thu hồi trong DB, cookie bị xóa, làm mới sau đó 401', async () => {
      const nc = await mt.taoNguoiChoi();
      const res = await mt.api().post('/api/auth/dang-xuat').set('Cookie', nc.cookie);
      assert.equal(res.status, 200);
      assert.equal(res.body.ok, true);
      const xoa = res.headers['set-cookie'].find((c) => c.startsWith('cg_refresh='));
      assert.match(xoa, /cg_refresh=;/);
      assert.match(xoa, /Expires=Thu, 01 Jan 1970/);
      assert.equal(await soTokenConSong(nc.id), 0);
      assert.equal((await lamMoi(nc.cookie)).status, 401);
    });

    it('AC-04: đăng xuất không có cookie vẫn 200 (idempotent), không ảnh hưởng người khác', async () => {
      const khac = await mt.taoNguoiChoi();
      assert.equal((await mt.api().post('/api/auth/dang-xuat')).status, 200);
      assert.equal(await soTokenConSong(khac.id), 1);
    });
  });

  describe('AC-06 đổi mật khẩu', () => {
    it('AC-06: đổi đúng -> thiết bị khác bị thu hồi, thiết bị hiện tại còn sống, mật khẩu cũ hết dùng', async () => {
      const nc = await mt.taoNguoiChoi();
      const b = await dangNhap(nc.email);
      const res = await mt.api().post('/api/auth/doi-mat-khau').set('Authorization', `Bearer ${nc.token}`).set('Cookie', nc.cookie)
        .send({ matKhauCu: MAT_KHAU, matKhauMoi: 'MatKhauMoi456' });
      assert.equal(res.status, 200);
      // kiểm tra TRƯỚC khi thử dùng token B (dùng lại token đã thu hồi sẽ kích hoạt thu hồi toàn bộ, đúng AC-03)
      assert.equal(await soTokenConSong(nc.id), 1);
      const dongB = await db.mot('SELECT thu_hoi_luc FROM refresh_token WHERE token_bam = ?', [crypto.createHash('sha256').update(layRefresh(b.headers['set-cookie'])).digest('hex')]);
      assert.ok(dongB.thu_hoi_luc, 'thiết bị B phải bị đăng xuất');
      assert.equal((await lamMoi(nc.cookie)).status, 200, 'thiết bị đang đổi vẫn dùng được');
      assert.equal((await lamMoi(b.headers['set-cookie'])).status, 401);
      assert.equal((await dangNhap(nc.email, MAT_KHAU)).status, 401);
      assert.equal((await dangNhap(nc.email, 'MatKhauMoi456')).status, 200);
    });

    it('AC-06: sai mật khẩu cũ -> 400, mật khẩu không đổi, token không bị thu hồi', async () => {
      const nc = await mt.taoNguoiChoi();
      const res = await mt.api().post('/api/auth/doi-mat-khau').set('Authorization', `Bearer ${nc.token}`)
        .send({ matKhauCu: 'SaiHoanToan1', matKhauMoi: 'MatKhauMoi456' });
      assert.equal(res.status, 400);
      assert.equal((await dangNhap(nc.email, MAT_KHAU)).status, 200);
      assert.equal((await dangNhap(nc.email, 'MatKhauMoi456')).status, 401);
    });

    it('AC-06: mật khẩu mới yếu / thiếu mật khẩu cũ -> 400; không đăng nhập -> 401', async () => {
      const nc = await mt.taoNguoiChoi();
      const goi = (body) => mt.api().post('/api/auth/doi-mat-khau').set('Authorization', `Bearer ${nc.token}`).send(body);
      assert.equal((await goi({ matKhauCu: MAT_KHAU, matKhauMoi: 'yeu' })).status, 400);
      assert.equal((await goi({ matKhauCu: MAT_KHAU, matKhauMoi: 'khongcoso' })).status, 400);
      assert.equal((await goi({ matKhauMoi: 'MatKhauMoi456' })).status, 400);
      assert.equal((await mt.api().post('/api/auth/doi-mat-khau').send({ matKhauCu: MAT_KHAU, matKhauMoi: 'MatKhauMoi456' })).status, 401);
    });
  });

  describe('Access token', () => {
    const bi = () => process.env.JWT_SECRET;
    const kyToken = (payload, tuyChon = {}, khoa = bi()) => jwt.sign(payload, khoa, { algorithm: 'HS256', issuer: 'cloud-gaming', expiresIn: '15m', ...tuyChon });
    const goiToi = (token) => mt.api().get('/api/auth/toi').set('Authorization', `Bearer ${token}`);

    it('AC-02: token hợp lệ -> /toi trả đúng người; thiếu / sai tiền tố Bearer -> 401', async () => {
      const nc = await mt.taoNguoiChoi();
      const res = await goiToi(nc.token);
      assert.equal(res.status, 200);
      assert.equal(res.body.nguoiDung.id, nc.id);
      assert.equal((await mt.api().get('/api/auth/toi')).status, 401);
      assert.equal((await mt.api().get('/api/auth/toi').set('Authorization', nc.token)).status, 401);
      assert.equal((await mt.api().get('/api/auth/toi').set('Authorization', 'Bearer ')).status, 401);
      assert.equal((await mt.api().get('/api/auth/toi').set('Authorization', 'Basic abc')).status, 401);
    });

    it('AC-03: token bị sửa payload/chữ ký -> 401', async () => {
      const nc = await mt.taoNguoiChoi();
      const [h, p, s] = nc.token.split('.');
      const payload = JSON.parse(Buffer.from(p, 'base64url').toString());
      payload.sub = '1'; // giả làm admin id 1
      const pGia = Buffer.from(JSON.stringify(payload)).toString('base64url');
      assert.equal((await goiToi(`${h}.${pGia}.${s}`)).status, 401);
      const sGia = s.slice(0, -2) + (s.endsWith('AA') ? 'BB' : 'AA');
      assert.equal((await goiToi(`${h}.${p}.${sGia}`)).status, 401);
      assert.equal((await goiToi(`${h}.${p}.`)).status, 401);
      assert.equal((await goiToi('khong.phai.jwt')).status, 401);
    });

    it('AC-03: token alg=none -> 401 (kể cả khi giả làm admin)', async () => {
      const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
      const payload = { sub: '1', vaiTro: 'admin', iss: 'cloud-gaming', exp: Math.floor(Date.now() / 1000) + 600 };
      for (const alg of ['none', 'None', 'NONE']) {
        const tok = `${b64({ alg, typ: 'JWT' })}.${b64(payload)}.`;
        const res = await mt.api().get('/api/admin/thong-ke').set('Authorization', `Bearer ${tok}`);
        assert.equal(res.status, 401, `alg=${alg}`);
      }
    });

    it('AC-03: token hết hạn / ký bằng khóa khác / sai issuer / alg HS512 -> 401', async () => {
      const nc = await mt.taoNguoiChoi();
      const hetHan = kyToken({ sub: String(nc.id), vaiTro: 'player' }, { expiresIn: -10 });
      assert.equal((await goiToi(hetHan)).status, 401);
      const saiKhoa = kyToken({ sub: String(nc.id), vaiTro: 'player' }, {}, 'khoa-khac-hoan-toan-0123456789-abcdef');
      assert.equal((await goiToi(saiKhoa)).status, 401);
      const saiIss = kyToken({ sub: String(nc.id), vaiTro: 'player' }, { issuer: 'ke-gian' });
      assert.equal((await goiToi(saiIss)).status, 401);
      const hs512 = kyToken({ sub: String(nc.id), vaiTro: 'player' }, { algorithm: 'HS512' });
      assert.equal((await goiToi(hs512)).status, 401);
      // chính token đúng khuôn thì vào được -> chứng tỏ các trường hợp trên bị chặn đúng lý do
      assert.equal((await goiToi(kyToken({ sub: String(nc.id), vaiTro: 'player' }))).status, 200);
    });

    it('AC-05: vai trò đọc từ DB, không tin claim trong token (token tự xưng admin của player vẫn 403)', async () => {
      const nc = await mt.taoNguoiChoi();
      const tokGia = kyToken({ sub: String(nc.id), vaiTro: 'admin' });
      assert.equal((await mt.api().get('/api/admin/thong-ke').set('Authorization', `Bearer ${tokGia}`)).status, 403);
    });

    it('AC-05/AC-29: hạ quyền admin trong DB -> token cũ bị 403 ngay; nâng quyền -> 200 ngay', async () => {
      const nc = await mt.taoNguoiChoi();
      await db.query("UPDATE nguoi_dung SET vai_tro = 'admin' WHERE id = ?", [nc.id]);
      const dn = await dangNhap(nc.email);
      assert.equal(jwt.decode(dn.body.accessToken).vaiTro, 'admin');
      const goi = () => mt.api().get('/api/admin/thong-ke').set('Authorization', `Bearer ${dn.body.accessToken}`);
      assert.equal((await goi()).status, 200);
      await db.query("UPDATE nguoi_dung SET vai_tro = 'player' WHERE id = ?", [nc.id]);
      assert.equal((await goi()).status, 403);
      // token cấp lúc còn là player, sau được nâng quyền -> có hiệu lực ngay
      await db.query("UPDATE nguoi_dung SET vai_tro = 'admin' WHERE id = ?", [nc.id]);
      assert.equal((await mt.api().get('/api/admin/thong-ke').set('Authorization', `Bearer ${nc.token}`)).status, 200);
    });

    it('AC-29: bị khóa -> access token còn hạn bị 401 ngay, làm mới 401, đăng nhập 403; mở khóa -> dùng lại được', async () => {
      const nc = await mt.taoNguoiChoi();
      assert.equal((await goiToi(nc.token)).status, 200);
      await db.query("UPDATE nguoi_dung SET trang_thai = 'bi_khoa' WHERE id = ?", [nc.id]);
      assert.equal((await goiToi(nc.token)).status, 401);
      assert.equal((await lamMoi(nc.cookie)).status, 401);
      assert.equal((await dangNhap(nc.email)).status, 403);
      await db.query("UPDATE nguoi_dung SET trang_thai = 'hoat_dong' WHERE id = ?", [nc.id]);
      assert.equal((await goiToi(nc.token)).status, 200);
    });

    it('AC-05: token của tài khoản đã bị xóa khỏi DB -> 401', async () => {
      const nc = await mt.taoNguoiChoi();
      await db.query('DELETE FROM refresh_token WHERE nguoi_dung_id = ?', [nc.id]);
      await db.query('DELETE FROM nhat_ky WHERE nguoi_dung_id = ?', [nc.id]);
      await db.query('DELETE FROM nguoi_dung WHERE id = ?', [nc.id]);
      assert.equal((await goiToi(nc.token)).status, 401);
    });
  });

  describe('AC-05 phân quyền admin', () => {
    const DUONG_ADMIN = [
      ['get', '/api/admin/thong-ke'], ['get', '/api/admin/games'], ['post', '/api/admin/games'], ['put', '/api/admin/games/1'],
      ['post', '/api/admin/games/1/anh-bia'], ['get', '/api/admin/may-chu'], ['post', '/api/admin/may-chu'], ['put', '/api/admin/may-chu/1'],
      ['post', '/api/admin/may-chu/1/cap-lai-khoa'], ['delete', '/api/admin/may-chu/1'], ['get', '/api/admin/goi-gio'],
      ['post', '/api/admin/goi-gio'], ['put', '/api/admin/goi-gio/1'], ['get', '/api/admin/nguoi-dung'],
      ['put', '/api/admin/nguoi-dung/1/trang-thai'], ['get', '/api/admin/phien'], ['post', '/api/admin/phien/1/ket-thuc'],
      ['get', '/api/admin/nhat-ky'], ['get', '/api/admin/don-hang'],
    ];

    it('AC-05: MỌI đường dẫn /api/admin/* -> 401 khi không token, 403 khi là người chơi, và không thay đổi dữ liệu', async () => {
      const nc = await mt.taoNguoiChoi();
      const truoc = await db.mot('SELECT (SELECT COUNT(*) FROM game) AS g, (SELECT COUNT(*) FROM may_chu) AS m, (SELECT COUNT(*) FROM goi_gio) AS p, (SELECT trang_thai FROM nguoi_dung WHERE id = 1) AS t');
      for (const [pt, duong] of DUONG_ADMIN) {
        const khong = await mt.api()[pt](duong).send({});
        assert.equal(khong.status, 401, `${pt} ${duong} không token`);
        const choi = await mt.api()[pt](duong).set('Authorization', `Bearer ${nc.token}`).send({ trangThai: 'bi_khoa', ten: 'x' });
        assert.equal(choi.status, 403, `${pt} ${duong} player`);
      }
      const sau = await db.mot('SELECT (SELECT COUNT(*) FROM game) AS g, (SELECT COUNT(*) FROM may_chu) AS m, (SELECT COUNT(*) FROM goi_gio) AS p, (SELECT trang_thai FROM nguoi_dung WHERE id = 1) AS t');
      assert.deepEqual(sau, truoc);
    });

    it('AC-05: admin thật gọi được (đối chứng, tránh 403 giả do hỏng cấu hình)', async () => {
      const ad = await mt.dangNhap(mt.TAI_KHOAN.admin.email, mt.TAI_KHOAN.admin.matKhau);
      assert.equal((await mt.api().get('/api/admin/thong-ke').set('Authorization', `Bearer ${ad.token}`)).status, 200);
    });
  });

  describe('Hồ sơ', () => {
    it('PUT /api/auth/toi đổi họ tên; họ tên rỗng/quá dài -> 400', async () => {
      const nc = await mt.taoNguoiChoi();
      const put = (hoTen) => mt.api().put('/api/auth/toi').set('Authorization', `Bearer ${nc.token}`).send({ hoTen });
      assert.equal((await put('Tên Mới Đẹp')).status, 200);
      assert.equal((await db.mot('SELECT ho_ten FROM nguoi_dung WHERE id = ?', [nc.id])).ho_ten, 'Tên Mới Đẹp');
      assert.equal((await put('')).status, 400);
      assert.equal((await put('x'.repeat(101))).status, 400);
      assert.equal((await put({ a: 1 })).status, 400);
    });
  });
});
