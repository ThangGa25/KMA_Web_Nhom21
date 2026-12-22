// Kiểm thử THANH TOÁN (AC-21..24, BR-02/03): chữ ký, số tiền, cộng giờ đúng 1 lần, sổ cái khớp số dư.
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const mt = require('./helpers/moi-truong');

let db;
let thanhToan; // require SAU khi batDau (cấu hình đọc từ biến môi trường lúc nạp)
let tokenAdmin;
let goi; // các gói seed theo thứ tự giá

const bearer = (nc) => ({ Authorization: `Bearer ${nc.token}` });
const ad = (pt, duong) => mt.api()[pt](duong).set('Authorization', `Bearer ${tokenAdmin}`);
const ky = (thamSo) => ({ ...thamSo, chuKy: thanhToan.kyThamSo(thamSo) });
const thamSoTuUrl = (url) => Object.fromEntries(new URL(url, 'http://x').searchParams);
const ipn = (thamSo) => mt.api().get('/api/thanh-toan/ipn').query(thamSo);
const ketQuaIpn = (maDon, soTien, ketQua = '00') => ky({ maDon, soTien, maGiaoDich: `GD${crypto.randomBytes(3).toString('hex')}`, ketQua });

async function taoDon(nc, goiId) {
  const res = await mt.api().post('/api/thanh-toan/tao-don').set(bearer(nc)).send({ goiId });
  assert.equal(res.status, 201, JSON.stringify(res.body));
  return { ...res.body, link: thamSoTuUrl(res.body.urlThanhToan) };
}
async function trangThai(nguoiDungId) {
  const nd = await db.mot('SELECT so_du_giay FROM nguoi_dung WHERE id = ?', [nguoiDungId]);
  const [nap] = await db.query("SELECT COUNT(*) AS so, COALESCE(SUM(so_giay), 0) AS tong FROM so_cai_gio WHERE nguoi_dung_id = ? AND loai = 'nap'", [nguoiDungId]);
  const [tong] = await db.query('SELECT COALESCE(SUM(so_giay), 0) AS tong FROM so_cai_gio WHERE nguoi_dung_id = ?', [nguoiDungId]);
  return { soDu: nd.so_du_giay, soDongNap: nap.so, tongNap: Number(nap.tong), tongSoCai: Number(tong.tong) };
}
const donTrongDb = (maDon) => db.mot('SELECT * FROM don_hang WHERE ma_don = ?', [maDon]);
const demNhatKy = async (hanhDong) => (await db.mot('SELECT COUNT(*) AS so FROM nhat_ky WHERE hanh_dong = ?', [hanhDong])).so;

describe('Thanh toán', () => {
  before(async () => {
    await mt.batDau();
    db = require('../src/db/pool');
    thanhToan = require('../src/services/thanh-toan');
    tokenAdmin = (await mt.dangNhap(mt.TAI_KHOAN.admin.email, mt.TAI_KHOAN.admin.matKhau)).token;
    goi = (await mt.api().get('/api/goi-gio')).body.goiGio;
  });
  after(() => mt.ketThuc());

  describe('AC-21 luồng đầy đủ', () => {
    it('AC-21: gói giờ công khai: chỉ gói đang bán, đủ trường, gói ngừng bán không hiện', async () => {
      assert.equal(goi.length, 4);
      assert.deepEqual(goi.map((g) => g.giaVnd), [15000, 59000, 199000, 449000]);
      for (const truong of ['id', 'ten', 'soPhut', 'giaVnd', 'moTa', 'noiBat']) assert.ok(truong in goi[0], truong);
      const tao = await ad('post', '/api/admin/goi-gio').send({ ten: 'Gói Đã Ngừng', soPhut: 5, giaVnd: 2000, trangThai: 'ngung_ban' });
      assert.equal(tao.status, 201);
      const ds = (await mt.api().get('/api/goi-gio')).body.goiGio;
      assert.ok(!ds.some((g) => g.ten === 'Gói Đã Ngừng'));
    });

    it('AC-21: tạo đơn -> cổng kiểm tra link -> xác nhận thành công -> cộng ĐÚNG số_phút×60 giây, đơn da_thanh_toan, đúng 1 dòng sổ cái nap (cho cả 4 gói)', async () => {
      for (const g of goi) {
        const nc = await mt.taoNguoiChoi();
        const don = await taoDon(nc, g.id);
        assert.equal(don.soTien, g.giaVnd);
        assert.match(don.maDon, /^CG\d+[0-9A-F]{6}$/);
        assert.match(don.urlThanhToan, /^\/cong-thanh-toan-mo-phong\.html\?/);
        assert.equal(don.link.maDon, don.maDon);
        assert.equal(don.link.soTien, String(g.giaVnd));
        const hetHan = Number(don.link.hetHan) * 1000 - Date.now();
        assert.ok(hetHan > 14 * 60 * 1000 && hetHan <= 15 * 60 * 1000 + 2000, `hạn link ${hetHan}ms`);
        assert.equal((await donTrongDb(don.maDon)).trang_thai, 'cho_thanh_toan');
        assert.equal((await trangThai(nc.id)).soDu, 0, 'tạo đơn chưa được cộng giờ');

        const kiemTra = await mt.api().get('/api/cong-mo-phong/kiem-tra').query(don.link);
        assert.equal(kiemTra.status, 200);
        assert.equal(kiemTra.body.soTien, g.giaVnd);
        const xacNhan = await mt.api().post('/api/cong-mo-phong/xac-nhan').send({ ...don.link, ketQua: 'thanh_cong' });
        assert.equal(xacNhan.status, 200);
        assert.match(xacNhan.body.chuyenHuong, /^\/api\/thanh-toan\/ket-qua\?/);

        const tt = await trangThai(nc.id);
        assert.equal(tt.soDu, g.soPhut * 60);
        assert.equal(tt.soDongNap, 1);
        assert.equal(tt.tongNap, g.soPhut * 60);
        const dong = await donTrongDb(don.maDon);
        assert.equal(dong.trang_thai, 'da_thanh_toan');
        assert.ok(dong.thanh_toan_luc);
        const sc = await db.mot("SELECT so_giay, so_du_sau, don_hang_id FROM so_cai_gio WHERE nguoi_dung_id = ? AND loai = 'nap'", [nc.id]);
        assert.equal(sc.don_hang_id, dong.id);
        assert.equal(sc.so_du_sau, g.soPhut * 60);
        // số dư hiện qua API
        assert.equal((await mt.api().get('/api/auth/toi').set(bearer(nc))).body.nguoiDung.soDuGiay, g.soPhut * 60);
        assert.ok(await db.mot("SELECT id FROM nhat_ky WHERE hanh_dong = 'thanh_toan_thanh_cong' AND nguoi_dung_id = ?", [nc.id]));
      }
    });

    it('AC-21: trình duyệt được chuyển về /ket-qua -> 302 tới trang kết quả đúng trạng thái; gọi lại không cộng thêm', async () => {
      const nc = await mt.taoNguoiChoi();
      const don = await taoDon(nc, goi[0].id);
      const xn = await mt.api().post('/api/cong-mo-phong/xac-nhan').send({ ...don.link, ketQua: 'thanh_cong' });
      const lai = await mt.api().get(xn.body.chuyenHuong).redirects(0);
      assert.equal(lai.status, 302);
      assert.match(lai.headers.location, /^\/ket-qua-thanh-toan\.html\?/);
      const q = thamSoTuUrl(lai.headers.location);
      assert.equal(q.maDon, don.maDon);
      assert.equal(q.trangThai, 'da_thanh_toan');
      assert.equal((await trangThai(nc.id)).soDongNap, 1);
      assert.equal((await trangThai(nc.id)).soDu, goi[0].soPhut * 60);
    });

    it('AC-21: /ket-qua có chữ ký sai -> 302 trangThai=loi, KHÔNG cộng giờ, không đổi đơn', async () => {
      const nc = await mt.taoNguoiChoi();
      const don = await taoDon(nc, goi[0].id);
      const dung = ketQuaIpn(don.maDon, don.soTien);
      const sai = { ...dung, chuKy: dung.chuKy.replace(/.$/, dung.chuKy.endsWith('0') ? '1' : '0') };
      const res = await mt.api().get('/api/thanh-toan/ket-qua').query(sai).redirects(0);
      assert.equal(res.status, 302);
      assert.equal(thamSoTuUrl(res.headers.location).trangThai, 'loi');
      assert.equal((await trangThai(nc.id)).soDu, 0);
      assert.equal((await donTrongDb(don.maDon)).trang_thai, 'cho_thanh_toan');
    });
  });

  describe('AC-22 chữ ký và số tiền', () => {
    it('AC-22: IPN sai chữ ký -> mã 97, không cộng giờ, không đổi đơn, ghi nhật ký canh_bao', async () => {
      const nc = await mt.taoNguoiChoi();
      const don = await taoDon(nc, goi[1].id);
      const truoc = await demNhatKy('thanh_toan_sai_chu_ky');
      const dung = ketQuaIpn(don.maDon, don.soTien);
      const doiCuoi = (s) => s.slice(0, -1) + (s.endsWith('a') ? 'b' : 'a');
      const cacCa = {
        'đổi 1 ký tự chữ ký': { ...dung, chuKy: doiCuoi(dung.chuKy) },
        'không có chữ ký': { maDon: dung.maDon, soTien: dung.soTien, maGiaoDich: dung.maGiaoDich, ketQua: '00' },
        'chữ ký rỗng': { ...dung, chuKy: '' },
        'chữ ký ngắn': { ...dung, chuKy: 'abc' },
        'chữ ký viết hoa': { ...dung, chuKy: dung.chuKy.toUpperCase() },
        'sửa số tiền sau khi ký': { ...dung, soTien: 1000 },
        'sửa mã đơn sau khi ký': { ...dung, maDon: dung.maDon + 'X' },
        'sửa ketQua sau khi ký (24 -> 00)': { ...ketQuaIpn(don.maDon, don.soTien, '24'), ketQua: '00' },
        'ký bằng khóa khác': { ...dung, chuKy: crypto.createHmac('sha512', 'khoa-khac').update('x').digest('hex') },
      };
      for (const [ten, thamSo] of Object.entries(cacCa)) {
        const res = await ipn(thamSo);
        assert.equal(res.status, 200, ten);
        assert.equal(res.body.ma, '97', ten);
      }
      assert.equal((await trangThai(nc.id)).soDu, 0);
      assert.equal((await donTrongDb(don.maDon)).trang_thai, 'cho_thanh_toan');
      assert.equal((await demNhatKy('thanh_toan_sai_chu_ky')) - truoc, Object.keys(cacCa).length);
      assert.equal((await db.mot("SELECT muc_do FROM nhat_ky WHERE hanh_dong = 'thanh_toan_sai_chu_ky' ORDER BY id DESC LIMIT 1")).muc_do, 'canh_bao');
    });

    it('AC-22: IPN thiếu tham số / tham số dạng mảng / rác -> 200 mã 97, không 500', async () => {
      for (const duong of ['/api/thanh-toan/ipn', '/api/thanh-toan/ipn?maDon[]=a&chuKy[]=b', '/api/thanh-toan/ipn?maDon[x]=1&soTien[y]=2&chuKy=zz', `/api/thanh-toan/ipn?maDon=${'A'.repeat(5000)}`]) {
        const res = await mt.api().get(duong);
        assert.equal(res.status, 200, duong.slice(0, 60));
        assert.equal(res.body.ma, '97', duong.slice(0, 60));
      }
    });

    it('AC-22: chữ ký đúng nhưng SAI SỐ TIỀN (thấp hơn, cao hơn, 0, âm, chữ) -> mã 04, không cộng giờ, đơn vẫn chờ, có nhật ký', async () => {
      const nc = await mt.taoNguoiChoi();
      const don = await taoDon(nc, goi[1].id);
      const truoc = await demNhatKy('thanh_toan_sai_so_tien');
      const cacSoTien = [don.soTien - 1, don.soTien + 1, 1000, 0, -59000, 'abc', '59000abc'];
      for (const soTien of cacSoTien) {
        const res = await ipn(ketQuaIpn(don.maDon, soTien));
        assert.equal(res.body.ma, '04', `soTien=${soTien}`);
      }
      assert.equal((await trangThai(nc.id)).soDu, 0);
      assert.equal((await trangThai(nc.id)).soDongNap, 0);
      assert.equal((await donTrongDb(don.maDon)).trang_thai, 'cho_thanh_toan');
      assert.equal((await demNhatKy('thanh_toan_sai_so_tien')) - truoc, cacSoTien.length);
      // sau các lần sai, thanh toán đúng vẫn cộng bình thường
      assert.equal((await ipn(ketQuaIpn(don.maDon, don.soTien))).body.ma, '00');
      assert.equal((await trangThai(nc.id)).soDu, goi[1].soPhut * 60);
    });

    it('AC-22: đơn không tồn tại (chữ ký đúng) -> mã 01; mã đơn chứa SQL injection -> 01, bảng đơn nguyên vẹn', async () => {
      for (const maDon of ['CG000NOTEXIST', "' OR 1=1 --", "x'; DROP TABLE don_hang; --"]) {
        const res = await ipn(ketQuaIpn(maDon, 15000));
        assert.equal(res.body.ma, '01', maDon);
      }
      assert.ok((await db.mot('SELECT COUNT(*) AS so FROM don_hang')).so > 0);
    });

    it('AC-22: cổng mô phỏng: link bị sửa/giả/hết hạn -> 400 ở cả /kiem-tra và /xac-nhan, không cộng giờ', async () => {
      const nc = await mt.taoNguoiChoi();
      const don = await taoDon(nc, goi[0].id);
      const luaChon = {
        'sửa số tiền': { ...don.link, soTien: '1000' },
        'sửa mã đơn': { ...don.link, maDon: don.maDon + '0' },
        'sửa nội dung': { ...don.link, noiDung: 'Mua gói khác' },
        'sửa hạn': { ...don.link, hetHan: String(Number(don.link.hetHan) + 99999) },
        'thiếu chữ ký': { ...don.link, chuKy: undefined },
        'chữ ký rác': { ...don.link, chuKy: 'x'.repeat(128) },
        'link hết hạn (ký đúng)': ky({ maDon: don.maDon, soTien: don.soTien, noiDung: don.link.noiDung, urlTraVe: don.link.urlTraVe, hetHan: Math.floor(Date.now() / 1000) - 5 }),
        'urlTraVe sang trang lạ (ký đúng)': ky({ maDon: don.maDon, soTien: don.soTien, noiDung: don.link.noiDung, urlTraVe: 'http://evil.example/api/thanh-toan/ket-qua', hetHan: Math.floor(Date.now() / 1000) + 600 }),
      };
      for (const [ten, link] of Object.entries(luaChon)) {
        if (!ten.startsWith('urlTraVe')) {
          const kt = await mt.api().get('/api/cong-mo-phong/kiem-tra').query(link);
          assert.equal(kt.status, 400, `kiem-tra: ${ten}`);
        }
        const xn = await mt.api().post('/api/cong-mo-phong/xac-nhan').send({ ...link, ketQua: 'thanh_cong' });
        assert.equal(xn.status, 400, `xac-nhan: ${ten}`);
      }
      const rong = await mt.api().get('/api/cong-mo-phong/kiem-tra');
      assert.equal(rong.status, 400);
      assert.equal((await mt.api().post('/api/cong-mo-phong/xac-nhan').send({})).status, 400);
      assert.equal((await trangThai(nc.id)).soDu, 0);
      assert.equal((await donTrongDb(don.maDon)).trang_thai, 'cho_thanh_toan');
    });

    it('AC-22: biên hạn link: còn 5 giây vẫn hợp lệ; quá hạn 1 giây bị từ chối', async () => {
      const nc = await mt.taoNguoiChoi();
      const don = await taoDon(nc, goi[0].id);
      const co = (hetHan) => ky({ maDon: don.maDon, soTien: don.soTien, noiDung: don.link.noiDung, urlTraVe: don.link.urlTraVe, hetHan });
      const bay = Math.floor(Date.now() / 1000);
      assert.equal((await mt.api().get('/api/cong-mo-phong/kiem-tra').query(co(bay + 5))).status, 200);
      assert.equal((await mt.api().get('/api/cong-mo-phong/kiem-tra').query(co(bay - 1))).status, 400);
    });
  });

  describe('AC-23 một đơn chỉ cộng một lần', () => {
    it('AC-23: cùng một IPN gọi 2 lần -> lần 1 mã 00, lần 2 mã 02; cộng đúng 1 lần, đúng 1 dòng sổ cái', async () => {
      const nc = await mt.taoNguoiChoi();
      const don = await taoDon(nc, goi[1].id);
      const kq = ketQuaIpn(don.maDon, don.soTien);
      assert.equal((await ipn(kq)).body.ma, '00');
      assert.equal((await ipn(kq)).body.ma, '02');
      assert.equal((await ipn(kq)).body.ma, '02');
      const tt = await trangThai(nc.id);
      assert.equal(tt.soDu, goi[1].soPhut * 60);
      assert.equal(tt.soDongNap, 1);
    });

    it('AC-23: 10 IPN ĐỒNG THỜI cùng một đơn -> đúng 1 mã 00 + 9 mã 02, cộng giờ 1 lần', async () => {
      const nc = await mt.taoNguoiChoi();
      const don = await taoDon(nc, goi[2].id);
      const kq = ketQuaIpn(don.maDon, don.soTien);
      const tatCa = await Promise.all(Array.from({ length: 10 }, () => ipn(kq)));
      tatCa.forEach((r) => assert.equal(r.status, 200));
      const maTraVe = tatCa.map((r) => r.body.ma).sort();
      assert.deepEqual(maTraVe, ['00', ...Array(9).fill('02')]);
      const tt = await trangThai(nc.id);
      assert.equal(tt.soDu, goi[2].soPhut * 60);
      assert.equal(tt.soDongNap, 1);
      assert.equal(tt.tongSoCai, tt.soDu);
    });

    it('AC-23: IPN và trình duyệt /ket-qua và cổng xác-nhận cùng lúc -> vẫn chỉ cộng 1 lần', async () => {
      const nc = await mt.taoNguoiChoi();
      const don = await taoDon(nc, goi[0].id);
      const kq = ketQuaIpn(don.maDon, don.soTien);
      const gui = [
        ...Array.from({ length: 3 }, () => ipn(kq)),
        ...Array.from({ length: 3 }, () => mt.api().get('/api/thanh-toan/ket-qua').query(kq).redirects(0)),
        ...Array.from({ length: 3 }, () => mt.api().post('/api/cong-mo-phong/xac-nhan').send({ ...don.link, ketQua: 'thanh_cong' })),
      ];
      const tatCa = await Promise.all(gui);
      tatCa.forEach((r) => assert.ok(r.status < 500, `status ${r.status}`));
      const tt = await trangThai(nc.id);
      assert.equal(tt.soDu, goi[0].soPhut * 60);
      assert.equal(tt.soDongNap, 1);
    });

    it('AC-23: 5 đơn KHÁC NHAU của cùng một người được trả cùng lúc -> cộng đủ 5 lần, sổ cái khớp số dư', async () => {
      const nc = await mt.taoNguoiChoi();
      const cacDon = await Promise.all(Array.from({ length: 5 }, () => taoDon(nc, goi[0].id)));
      const kq = await Promise.all(cacDon.map((d) => ipn(ketQuaIpn(d.maDon, d.soTien))));
      assert.ok(kq.every((r) => r.body.ma === '00'), JSON.stringify(kq.map((r) => r.body)));
      const tt = await trangThai(nc.id);
      assert.equal(tt.soDu, 5 * goi[0].soPhut * 60);
      assert.equal(tt.soDongNap, 5);
      assert.equal(tt.tongSoCai, tt.soDu);
      const [{ khacNhau }] = await db.query("SELECT COUNT(DISTINCT so_du_sau) AS khacNhau FROM so_cai_gio WHERE nguoi_dung_id = ? AND loai = 'nap'", [nc.id]);
      assert.equal(khacNhau, 5, 'so_du_sau của các dòng phải tăng dần, không trùng (không bị mất cập nhật)');
    });

    it('AC-23: đã thanh toán rồi, cổng gửi "hủy" (24) -> mã 02, đơn VẪN da_thanh_toan, không mất giờ', async () => {
      const nc = await mt.taoNguoiChoi();
      const don = await taoDon(nc, goi[0].id);
      assert.equal((await ipn(ketQuaIpn(don.maDon, don.soTien))).body.ma, '00');
      assert.equal((await ipn(ketQuaIpn(don.maDon, don.soTien, '24'))).body.ma, '02');
      assert.equal((await donTrongDb(don.maDon)).trang_thai, 'da_thanh_toan');
      assert.equal((await trangThai(nc.id)).soDu, goi[0].soPhut * 60);
    });

    it('AC-23: xác nhận thành công qua cổng 2 lần liên tiếp -> cộng 1 lần', async () => {
      const nc = await mt.taoNguoiChoi();
      const don = await taoDon(nc, goi[0].id);
      for (let i = 0; i < 3; i++) {
        const xn = await mt.api().post('/api/cong-mo-phong/xac-nhan').send({ ...don.link, ketQua: 'thanh_cong' });
        assert.equal(xn.status, 200);
      }
      assert.equal((await trangThai(nc.id)).soDongNap, 1);
    });
  });

  describe('Hủy thanh toán', () => {
    it('AC-21: khách hủy ở cổng -> đơn that_bai, KHÔNG cộng giờ, không có dòng sổ cái; /ket-qua báo that_bai', async () => {
      const nc = await mt.taoNguoiChoi();
      const don = await taoDon(nc, goi[0].id);
      const xn = await mt.api().post('/api/cong-mo-phong/xac-nhan').send({ ...don.link, ketQua: 'huy' });
      assert.equal(xn.status, 200);
      assert.equal(thamSoTuUrl(xn.body.chuyenHuong).ketQua, '24');
      const tt = await trangThai(nc.id);
      assert.equal(tt.soDu, 0);
      assert.equal(tt.soDongNap, 0);
      assert.equal((await donTrongDb(don.maDon)).trang_thai, 'that_bai');
      const lai = await mt.api().get(xn.body.chuyenHuong).redirects(0);
      assert.equal(thamSoTuUrl(lai.headers.location).trangThai, 'that_bai');
      // ketQua lạ cũng không phải thành công
      const don2 = await taoDon(nc, goi[0].id);
      await mt.api().post('/api/cong-mo-phong/xac-nhan').send({ ...don2.link, ketQua: 'bat-ky-gi-khac' });
      assert.equal((await donTrongDb(don2.maDon)).trang_thai, 'that_bai');
      assert.equal((await trangThai(nc.id)).soDu, 0);
    });

    it('AC-21: IPN ketQua=24 (ký đúng) -> that_bai; sau đó IPN thành công cho đơn đã that_bai -> mã 02, không cộng', async () => {
      const nc = await mt.taoNguoiChoi();
      const don = await taoDon(nc, goi[0].id);
      const huy = await ipn(ketQuaIpn(don.maDon, don.soTien, '24'));
      assert.equal(huy.body.ma, '00');
      assert.equal((await donTrongDb(don.maDon)).trang_thai, 'that_bai');
      assert.equal((await ipn(ketQuaIpn(don.maDon, don.soTien, '00'))).body.ma, '02');
      assert.equal((await trangThai(nc.id)).soDu, 0);
      assert.equal((await trangThai(nc.id)).soDongNap, 0);
    });

    it('AC-21: mã kết quả khác "00" (07, 11, 24, rỗng) -> không bao giờ cộng giờ', async () => {
      const nc = await mt.taoNguoiChoi();
      for (const ketQua of ['07', '11', '24', '0', '000', 'OK']) {
        const don = await taoDon(nc, goi[0].id);
        await ipn(ketQuaIpn(don.maDon, don.soTien, ketQua));
        assert.equal((await donTrongDb(don.maDon)).trang_thai, 'that_bai', ketQua);
      }
      assert.equal((await trangThai(nc.id)).soDu, 0);
    });
  });

  describe('Tạo đơn + phân quyền đơn', () => {
    it('AC-21: tạo đơn cần đăng nhập; gói sai/ngừng bán -> 404; goiId sai kiểu -> 400; số tiền lấy từ DB, bỏ qua giá client gửi', async () => {
      assert.equal((await mt.api().post('/api/thanh-toan/tao-don').send({ goiId: goi[0].id })).status, 401);
      const nc = await mt.taoNguoiChoi();
      const tao = (body) => mt.api().post('/api/thanh-toan/tao-don').set(bearer(nc)).send(body);
      assert.equal((await tao({ goiId: 99999 })).status, 404);
      for (const goiId of ['abc', 0, -1, 1.5, null, undefined, {}]) {
        assert.equal((await tao({ goiId })).status, 400, JSON.stringify(goiId));
      }
      const ngung = (await ad('post', '/api/admin/goi-gio').send({ ten: 'Gói Ngừng Bán', soPhut: 5, giaVnd: 2000, trangThai: 'ngung_ban' })).body.id;
      assert.equal((await tao({ goiId: ngung })).status, 404);
      const gia = await tao({ goiId: goi[0].id, soTien: 1, giaVnd: 1, soPhut: 99999 });
      assert.equal(gia.status, 201);
      assert.equal(gia.body.soTien, goi[0].giaVnd);
      const dong = await donTrongDb(gia.body.maDon);
      assert.equal(dong.so_tien, goi[0].giaVnd);
      assert.equal(dong.so_phut, goi[0].soPhut);
      assert.equal(dong.nguoi_dung_id, nc.id);
    });

    it('AC-21: xem đơn của chính mình 200; đơn người khác -> 404 (không lộ tồn tại); không token -> 401; /toi/don-hang không lẫn đơn người khác', async () => {
      const a = await mt.taoNguoiChoi();
      const b = await mt.taoNguoiChoi();
      const don = await taoDon(a, goi[0].id);
      const cua = await mt.api().get(`/api/thanh-toan/don/${don.maDon}`).set(bearer(a));
      assert.equal(cua.status, 200);
      assert.equal(cua.body.don.ma_don, don.maDon);
      assert.equal(cua.body.don.so_tien, goi[0].giaVnd);
      const cuaNguoiKhac = await mt.api().get(`/api/thanh-toan/don/${don.maDon}`).set(bearer(b));
      assert.equal(cuaNguoiKhac.status, 404);
      const khongTonTai = await mt.api().get('/api/thanh-toan/don/CG0000000000000').set(bearer(b));
      assert.equal(khongTonTai.status, 404);
      assert.deepEqual(cuaNguoiKhac.body, khongTonTai.body, 'không phân biệt "có nhưng của người khác" với "không có"');
      assert.equal((await mt.api().get(`/api/thanh-toan/don/${don.maDon}`)).status, 401);
      assert.equal((await mt.api().get(`/api/thanh-toan/don/${'A'.repeat(40)}`).set(bearer(a))).status, 400);
      const dsB = await mt.api().get('/api/toi/don-hang').set(bearer(b));
      assert.equal(dsB.status, 200);
      assert.ok(!JSON.stringify(dsB.body).includes(don.maDon));
      assert.ok(JSON.stringify((await mt.api().get('/api/toi/don-hang').set(bearer(a))).body).includes(don.maDon));
    });

    it('AC-21: người chơi A không dùng được link/đơn của B để nạp giờ cho chính mình (giờ vào đúng chủ đơn)', async () => {
      const a = await mt.taoNguoiChoi();
      const b = await mt.taoNguoiChoi();
      const donB = await taoDon(b, goi[0].id);
      await mt.api().post('/api/cong-mo-phong/xac-nhan').set(bearer(a)).send({ ...donB.link, ketQua: 'thanh_cong' });
      assert.equal((await trangThai(a.id)).soDu, 0);
      assert.equal((await trangThai(b.id)).soDu, goi[0].soPhut * 60);
    });
  });

  describe('AC-24 gói giờ do admin quản lý', () => {
    const formGoi = (rieng = {}) => ({ ten: 'Gói Thử Giá', soPhut: 10, giaVnd: 5000, moTa: 'Gói thử', noiBat: false, trangThai: 'dang_ban', ...rieng });

    it('AC-24: thêm gói -> xuất hiện công khai; sửa giá/số phút -> đơn ĐÃ TẠO giữ nguyên giá và số phút, IPN giá cũ vẫn cộng theo số phút cũ', async () => {
      const them = await ad('post', '/api/admin/goi-gio').send(formGoi());
      assert.equal(them.status, 201);
      const goiId = them.body.id;
      assert.ok((await mt.api().get('/api/goi-gio')).body.goiGio.some((g) => g.id === goiId && g.giaVnd === 5000 && g.soPhut === 10));

      const nc = await mt.taoNguoiChoi();
      const donCu = await taoDon(nc, goiId);
      assert.equal(donCu.soTien, 5000);
      const sua = await ad('put', `/api/admin/goi-gio/${goiId}`).send(formGoi({ soPhut: 20, giaVnd: 9000, ten: 'Gói Thử Giá Mới' }));
      assert.equal(sua.status, 200);

      const dong = await donTrongDb(donCu.maDon);
      assert.equal(dong.so_tien, 5000);
      assert.equal(dong.so_phut, 10);
      assert.equal(dong.ten_goi, 'Gói Thử Giá');
      // IPN với giá MỚI thì sai tiền; với giá CŨ thì cộng theo số phút lúc mua
      assert.equal((await ipn(ketQuaIpn(donCu.maDon, 9000))).body.ma, '04');
      assert.equal((await ipn(ketQuaIpn(donCu.maDon, 5000))).body.ma, '00');
      assert.equal((await trangThai(nc.id)).soDu, 10 * 60);
      // link thanh toán cũ vẫn dùng được vì ký theo giá cũ
      const donCu2 = await taoDon(nc, goiId); // đơn tạo SAU khi đổi giá -> giá mới
      assert.equal(donCu2.soTien, 9000);
      assert.equal((await ipn(ketQuaIpn(donCu2.maDon, 9000))).body.ma, '00');
      assert.equal((await trangThai(nc.id)).soDu, 10 * 60 + 20 * 60);
      assert.ok(await db.mot("SELECT id FROM nhat_ky WHERE hanh_dong = 'admin_sua_goi'"));
    });

    it('AC-24: ngừng bán gói -> không tạo đơn mới được, nhưng đơn đã tạo trước đó vẫn thanh toán được', async () => {
      const goiId = (await ad('post', '/api/admin/goi-gio').send(formGoi({ ten: 'Gói Sắp Ngừng' }))).body.id;
      const nc = await mt.taoNguoiChoi();
      const don = await taoDon(nc, goiId);
      assert.equal((await ad('put', `/api/admin/goi-gio/${goiId}`).send(formGoi({ ten: 'Gói Sắp Ngừng', trangThai: 'ngung_ban' }))).status, 200);
      assert.ok(!(await mt.api().get('/api/goi-gio')).body.goiGio.some((g) => g.id === goiId));
      assert.equal((await mt.api().post('/api/thanh-toan/tao-don').set(bearer(nc)).send({ goiId })).status, 404);
      assert.equal((await ipn(ketQuaIpn(don.maDon, don.soTien))).body.ma, '00');
      assert.equal((await trangThai(nc.id)).soDu, 600);
      // admin vẫn thấy gói ngừng bán
      assert.ok((await ad('get', '/api/admin/goi-gio')).body.goiGio.some((g) => g.id === goiId && g.trang_thai === 'ngung_ban'));
    });

    it('AC-24: biên giá/số phút: giá 999 ->400, 1000 ->201, 100000000 ->201, 100000001 ->400; số phút 0/-1/1.5/100001 ->400; 1 và 100000 ->201', async () => {
      const thu = async (rieng) => (await ad('post', '/api/admin/goi-gio').send(formGoi(rieng))).status;
      assert.equal(await thu({ giaVnd: 999 }), 400);
      assert.equal(await thu({ giaVnd: 1000 }), 201);
      assert.equal(await thu({ giaVnd: 100000000 }), 201);
      assert.equal(await thu({ giaVnd: 100000001 }), 400);
      assert.equal(await thu({ giaVnd: 1999.5 }), 400);
      assert.equal(await thu({ giaVnd: -5000 }), 400);
      assert.equal(await thu({ giaVnd: 'miễn phí' }), 400);
      assert.equal(await thu({ soPhut: 0 }), 400);
      assert.equal(await thu({ soPhut: -1 }), 400);
      assert.equal(await thu({ soPhut: 1.5 }), 400);
      assert.equal(await thu({ soPhut: 100001 }), 400);
      assert.equal(await thu({ soPhut: 1 }), 201);
      assert.equal(await thu({ soPhut: 100000 }), 201);
      assert.equal(await thu({ trangThai: 'xoa' }), 400);
      assert.equal(await thu({ ten: '' }), 400);
      assert.equal((await ad('put', '/api/admin/goi-gio/99999').send(formGoi())).status, 404);
    });

    it('AC-24: người chơi/khách không thêm-sửa gói được (403/401) và giá gói không đổi', async () => {
      const nc = await mt.taoNguoiChoi();
      const truoc = (await db.mot('SELECT gia_vnd FROM goi_gio WHERE id = ?', [goi[0].id])).gia_vnd;
      assert.equal((await mt.api().put(`/api/admin/goi-gio/${goi[0].id}`).set(bearer(nc)).send(formGoi({ giaVnd: 1000 }))).status, 403);
      assert.equal((await mt.api().post('/api/admin/goi-gio').set(bearer(nc)).send(formGoi())).status, 403);
      assert.equal((await mt.api().put(`/api/admin/goi-gio/${goi[0].id}`).send(formGoi())).status, 401);
      assert.equal((await db.mot('SELECT gia_vnd FROM goi_gio WHERE id = ?', [goi[0].id])).gia_vnd, truoc);
    });
  });

  describe('T-01 cổng mô phỏng (mặc định) không lẫn với SePay', () => {
    it('T-01: CONG_THANH_TOAN mặc định = mo_phong: bảng giá báo mo_phong; webhook SePay 404 dù có header; đơn tạo ra là cổng mo_phong', async () => {
      assert.equal((await mt.api().get('/api/goi-gio')).body.congThanhToan, 'mo_phong');
      const res = await mt.api().post('/api/thanh-toan/sepay-webhook').set('Authorization', 'Apikey bat-ky').send({ id: 1, transferAmount: 15000, transferType: 'in', content: 'CG0000000000000AAAAAA' });
      assert.equal(res.status, 404);
      const nc = await mt.taoNguoiChoi();
      const don = await taoDon(nc, goi[0].id);
      assert.equal((await donTrongDb(don.maDon)).cong_thanh_toan, 'mo_phong');
      assert.equal((await mt.api().get(`/api/thanh-toan/don/${don.maDon}`).set(bearer(nc))).body.don.thanhToanQr, undefined);
    });

    it('T-01: admin không xác nhận tay được đơn của cổng mô phỏng (409), không cộng giờ', async () => {
      const nc = await mt.taoNguoiChoi();
      const don = await taoDon(nc, goi[0].id);
      const res = await ad('post', `/api/admin/don-hang/${don.maDon}/xac-nhan-da-nhan-tien`).send({ maGiaoDichNganHang: 'FT26356001234' });
      assert.equal(res.status, 409);
      assert.equal((await trangThai(nc.id)).soDu, 0);
    });
  });

  describe('BR-02/03 bất biến sổ cái', () => {
    it('BR-02: với MỌI người dùng, tổng sổ cái = số dư; mỗi đơn đã thanh toán có đúng 1 dòng nap; không đơn nào chưa trả mà có dòng nap', async () => {
      const lech = await db.query(
        `SELECT nd.id, nd.so_du_giay, COALESCE(SUM(sc.so_giay), 0) AS tong
         FROM nguoi_dung nd LEFT JOIN so_cai_gio sc ON sc.nguoi_dung_id = nd.id
         GROUP BY nd.id, nd.so_du_giay HAVING nd.so_du_giay <> COALESCE(SUM(sc.so_giay), 0)`
      );
      assert.deepEqual(lech, [], `người dùng lệch sổ cái: ${JSON.stringify(lech)}`);
      const daTraKhongNap = await db.query(
        "SELECT d.ma_don FROM don_hang d LEFT JOIN so_cai_gio sc ON sc.don_hang_id = d.id AND sc.loai = 'nap' WHERE d.trang_thai = 'da_thanh_toan' GROUP BY d.id, d.ma_don HAVING COUNT(sc.id) <> 1"
      );
      assert.deepEqual(daTraKhongNap, []);
      const napMaChuaTra = await db.query(
        "SELECT sc.id FROM so_cai_gio sc JOIN don_hang d ON d.id = sc.don_hang_id WHERE d.trang_thai <> 'da_thanh_toan'"
      );
      assert.deepEqual(napMaChuaTra, []);
      const soDuAm = await db.query('SELECT id FROM nguoi_dung WHERE so_du_giay < 0');
      assert.deepEqual(soDuAm, []);
    });

    it('BR-03: số giây nạp của mỗi dòng nap = số phút của ĐƠN × 60 và so_du_sau khớp số dư lũy kế', async () => {
      const sai = await db.query(
        "SELECT sc.id FROM so_cai_gio sc JOIN don_hang d ON d.id = sc.don_hang_id WHERE sc.loai = 'nap' AND sc.so_giay <> d.so_phut * 60"
      );
      assert.deepEqual(sai, []);
      const cacDong = await db.query('SELECT nguoi_dung_id, so_giay, so_du_sau FROM so_cai_gio ORDER BY nguoi_dung_id, id');
      let nguoi = null;
      let luyKe = 0;
      for (const d of cacDong) {
        if (d.nguoi_dung_id !== nguoi) { nguoi = d.nguoi_dung_id; luyKe = 0; }
        luyKe += d.so_giay;
        assert.equal(d.so_du_sau, luyKe, `người ${nguoi}: so_du_sau lệch lũy kế`);
      }
    });
  });
});
