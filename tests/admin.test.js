// Kiểm thử QUẢN TRỊ & GIÁM SÁT (AC-27..30): thống kê, khóa tài khoản, kết thúc cưỡng bức, nhật ký, đơn hàng.
const { describe, it, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const mt = require('./helpers/moi-truong');
const { ketNoiMayChu } = require('./helpers/may-chu-gia');

let db;
let thanhToan;
let tokenAdmin;
let idAdmin;
let idGameDemo;
let idGameKhac;
const KHOA_DEMO = 'khoa-may-demo-kiem-thu-0123456789';
const cacSocket = [];

const ad = (pt, duong) => mt.api()[pt](duong).set('Authorization', `Bearer ${tokenAdmin}`);
const nghi = (ms) => new Promise((x) => setTimeout(x, ms));
const bearer = (nc) => ({ Authorization: `Bearer ${nc.token}` });

async function mayDemo() {
  const may = await ketNoiMayChu(mt.layDiaChi(), { maMay: 1, khoa: KHOA_DEMO, games: ['demo-ne-thien-thach'] });
  cacSocket.push(may.socket);
  return may;
}
// Người chơi vào phiên và được báo "đang chơi" (giờ bắt đầu tính)
async function batDauChoi(may, soDu = 3600) {
  const nc = await mt.taoNguoiChoi(soDu);
  const r = await mt.api().post('/api/phien').set(bearer(nc)).send({ gameId: idGameDemo });
  assert.equal(r.status, 201);
  await may.cho('phien:bat-dau');
  may.socket.emit('phien:trang-thai', { phienId: r.body.phien.id, trangThai: 'dang_choi' });
  await nghi(300);
  assert.equal((await db.mot('SELECT trang_thai FROM phien_choi WHERE id = ?', [r.body.phien.id])).trang_thai, 'dang_choi');
  return { nc, phienId: r.body.phien.id };
}
async function soCaiKhop(nguoiDungId) {
  const [t] = await db.query('SELECT COALESCE(SUM(so_giay), 0) AS tong FROM so_cai_gio WHERE nguoi_dung_id = ?', [nguoiDungId]);
  const nd = await db.mot('SELECT so_du_giay FROM nguoi_dung WHERE id = ?', [nguoiDungId]);
  return { soCai: Number(t.tong), soDu: nd.so_du_giay };
}
const demNhatKy = async (hanhDong) => (await db.mot('SELECT COUNT(*) AS so FROM nhat_ky WHERE hanh_dong = ?', [hanhDong])).so;
// Ngày theo giờ Việt Nam (UTC+7) dạng YYYY-MM-DD
const ngayVn = (date) => new Date(date.getTime() + 7 * 3600 * 1000).toISOString().slice(0, 10);

describe('Quản trị & giám sát', () => {
  before(async () => {
    await mt.batDau();
    db = require('../src/db/pool');
    thanhToan = require('../src/services/thanh-toan');
    const ad0 = await mt.dangNhap(mt.TAI_KHOAN.admin.email, mt.TAI_KHOAN.admin.matKhau);
    tokenAdmin = ad0.token;
    idAdmin = ad0.nguoiDung.id;
    idGameDemo = (await db.mot("SELECT id FROM game WHERE ma_chay = 'demo-ne-thien-thach'")).id;
    idGameKhac = (await db.mot("SELECT id FROM game WHERE ma_chay = 'supertuxkart'")).id;
  });
  after(async () => {
    cacSocket.forEach((s) => s.disconnect());
    await nghi(600);
    await mt.ketThuc();
  });
  beforeEach(async () => {
    cacSocket.splice(0).forEach((s) => s.disconnect());
    await nghi(200);
    await require('../src/services/dieu-phoi').doiCapMayXong();
    await db.query("UPDATE phien_choi SET trang_thai = 'huy' WHERE trang_thai IN ('cho_may','dang_khoi_dong','dang_choi')");
  });

  describe('AC-27 bảng điều khiển', () => {
    it('AC-27: cấu trúc đầy đủ và các con số khớp truy vấn độc lập trên DB (người dùng, máy, đơn bảo trì)', async () => {
      const res = await ad('get', '/api/admin/thong-ke');
      assert.equal(res.status, 200);
      for (const k of ['nguoiDung', 'mayChu', 'phien', 'doanhThu14Ngay', 'topGame', 'canhBao24h']) assert.ok(k in res.body, `thiếu ${k}`);
      const [{ so: soPlayer }] = await db.query("SELECT COUNT(*) AS so FROM nguoi_dung WHERE vai_tro = 'player'");
      assert.equal(res.body.nguoiDung.tong, soPlayer);
      const [{ so: moi }] = await db.query("SELECT COUNT(*) AS so FROM nguoi_dung WHERE vai_tro = 'player' AND tao_luc >= ?", [new Date(Date.now() - 7 * 86400000)]);
      assert.ok(Math.abs(res.body.nguoiDung.moi7Ngay - moi) <= 1);
      const [{ so: soMay }] = await db.query('SELECT COUNT(*) AS so FROM may_chu');
      assert.equal(res.body.mayChu.tong, soMay);
      assert.equal(res.body.mayChu.baoTri, (await db.mot("SELECT COUNT(*) AS so FROM may_chu WHERE trang_thai = 'bao_tri'")).so);
      assert.equal(res.body.mayChu.online, 0);
      assert.equal(res.body.phien.dangChoi + res.body.phien.dangCho + res.body.phien.dangKhoiDong, 0);
    });

    it('AC-27: có phiên đang chơi + đang chờ + máy online -> số liệu đổi đúng (online 1, đang chơi 1, hàng chờ 1)', async () => {
      const may = await mayDemo();
      await may.cho('chao');
      await batDauChoi(may);
      const nc2 = await mt.taoNguoiChoi(3600);
      await mt.api().post('/api/phien').set(bearer(nc2)).send({ gameId: idGameKhac }); // không máy nào có -> chờ
      const res = (await ad('get', '/api/admin/thong-ke')).body;
      assert.equal(res.mayChu.online, 1);
      assert.equal(res.phien.dangChoi, 1);
      assert.equal(res.phien.dangCho, 1);
      assert.equal(res.phien.dangKhoiDong, 0);
      for (const [cot, giaTri] of [['dang_choi', res.phien.dangChoi], ['cho_may', res.phien.dangCho]]) {
        assert.equal((await db.mot('SELECT COUNT(*) AS so FROM phien_choi WHERE trang_thai = ?', [cot])).so, giaTri);
      }
      // phiên hôm nay (giờ VN): đếm độc lập bằng mốc tính ở JS
      const vnMs = Date.now() + 7 * 3600 * 1000;
      const dauNgayUtc = new Date(Math.floor(vnMs / 86400000) * 86400000 - 7 * 3600 * 1000);
      const hn = await db.mot('SELECT COUNT(*) AS so FROM phien_choi WHERE vao_hang_luc >= ?', [dauNgayUtc]);
      assert.equal(res.phien.homNay, hn.so);
    });

    it('AC-27: doanh thu 14 ngày khớp tổng đơn đã thanh toán gom theo ngày VN, sắp tăng dần, và tăng đúng số tiền khi có đơn mới', async () => {
      const layDoanhThu = async () => (await ad('get', '/api/admin/thong-ke')).body.doanhThu14Ngay;
      const tinhTuDb = async () => {
        const don = await db.query("SELECT so_tien, thanh_toan_luc FROM don_hang WHERE trang_thai = 'da_thanh_toan' AND thanh_toan_luc >= ?", [new Date(Date.now() - 14 * 86400000)]);
        const theoNgay = new Map();
        for (const d of don) {
          const k = ngayVn(new Date(d.thanh_toan_luc));
          const cu = theoNgay.get(k) || { tong: 0, soDon: 0 };
          theoNgay.set(k, { tong: cu.tong + d.so_tien, soDon: cu.soDon + 1 });
        }
        return [...theoNgay.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([ngay, v]) => ({ ngay, ...v }));
      };
      const truoc = await layDoanhThu();
      assert.ok(truoc.length > 0, 'seed phải có doanh thu 14 ngày');
      assert.deepEqual(truoc, await tinhTuDb());
      assert.deepEqual(truoc.map((d) => d.ngay), truoc.map((d) => d.ngay).sort());
      assert.ok(truoc.every((d) => /^\d{4}-\d{2}-\d{2}$/.test(d.ngay) && Number.isInteger(d.tong) && d.tong > 0));
      // thêm 1 đơn thật qua IPN
      const goi = (await mt.api().get('/api/goi-gio')).body.goiGio[2];
      const nc = await mt.taoNguoiChoi();
      const don = (await mt.api().post('/api/thanh-toan/tao-don').set(bearer(nc)).send({ goiId: goi.id })).body;
      const ketQua = { maDon: don.maDon, soTien: don.soTien, maGiaoDich: 'GDQA1', ketQua: '00' };
      assert.equal((await mt.api().get('/api/thanh-toan/ipn').query({ ...ketQua, chuKy: thanhToan.kyThamSo(ketQua) })).body.ma, '00');
      const sau = await layDoanhThu();
      assert.deepEqual(sau, await tinhTuDb());
      const homNay = ngayVn(new Date());
      const truocHn = truoc.find((d) => d.ngay === homNay) || { tong: 0, soDon: 0 };
      const sauHn = sau.find((d) => d.ngay === homNay);
      assert.equal(sauHn.tong - truocHn.tong, goi.giaVnd);
      assert.equal(sauHn.soDon - truocHn.soDon, 1);
    });

    it('AC-27: top game đúng thứ tự giảm dần, tối đa 5, tổng giây khớp DB; cảnh báo 24h khớp nhật ký', async () => {
      const res = (await ad('get', '/api/admin/thong-ke')).body;
      assert.ok(res.topGame.length > 0 && res.topGame.length <= 5);
      const tongGiay = res.topGame.map((g) => g.tongGiay);
      assert.deepEqual(tongGiay, [...tongGiay].sort((a, b) => b - a));
      const dong = await db.query(
        'SELECT g.ten, SUM(p.so_giay_tinh_tien) AS tong FROM phien_choi p JOIN game g ON g.id = p.game_id WHERE p.so_giay_tinh_tien > 0 AND p.ket_thuc_luc >= ? GROUP BY g.id, g.ten ORDER BY tong DESC',
        [new Date(Date.now() - 30 * 86400000)]
      );
      assert.deepEqual(tongGiay, dong.slice(0, 5).map((d) => Number(d.tong)));
      for (const g of res.topGame) assert.equal(g.tongGiay, Number(dong.find((d) => d.ten === g.ten).tong));
      const canhBao = await db.mot("SELECT COUNT(*) AS so FROM nhat_ky WHERE muc_do <> 'thong_tin' AND thoi_gian >= ?", [new Date(Date.now() - 86400000)]);
      assert.ok(Math.abs(res.canhBao24h - canhBao.so) <= 2, `canhBao24h ${res.canhBao24h} vs ${canhBao.so}`);
    });
  });

  describe('AC-29 khóa tài khoản', () => {
    it('AC-29: khóa người đang chơi -> refresh bị thu hồi hết, phiên kết thúc đúng tiền, máy nhận lệnh kết thúc, ghi admin_khoa_tai_khoan, đăng nhập 403', async () => {
      const may = await mayDemo();
      await may.cho('chao');
      const { nc, phienId } = await batDauChoi(may);
      await mt.api().post('/api/auth/dang-nhap').send({ email: nc.email, matKhau: 'Matkhau123' }); // thêm 1 thiết bị
      assert.ok((await db.mot('SELECT COUNT(*) AS so FROM refresh_token WHERE nguoi_dung_id = ? AND thu_hoi_luc IS NULL', [nc.id])).so >= 2);
      await db.query('UPDATE phien_choi SET bat_dau_luc = NOW() - INTERVAL 40 SECOND WHERE id = ?', [phienId]);

      const res = await ad('put', `/api/admin/nguoi-dung/${nc.id}/trang-thai`).send({ trangThai: 'bi_khoa' });
      assert.equal(res.status, 200);
      assert.equal((await db.mot('SELECT trang_thai FROM nguoi_dung WHERE id = ?', [nc.id])).trang_thai, 'bi_khoa');
      assert.equal((await db.mot('SELECT COUNT(*) AS so FROM refresh_token WHERE nguoi_dung_id = ? AND thu_hoi_luc IS NULL', [nc.id])).so, 0);
      const p = await db.mot('SELECT trang_thai, so_giay_tinh_tien, ly_do_ket_thuc FROM phien_choi WHERE id = ?', [phienId]);
      assert.equal(p.trang_thai, 'ket_thuc');
      assert.ok(p.so_giay_tinh_tien >= 40 && p.so_giay_tinh_tien <= 43, `trừ ${p.so_giay_tinh_tien}`);
      assert.match(p.ly_do_ket_thuc, /khóa/);
      const { soCai, soDu } = await soCaiKhop(nc.id);
      assert.equal(soDu, 3600 - p.so_giay_tinh_tien);
      assert.equal(soCai, soDu);
      assert.equal((await may.cho('phien:ket-thuc')).phienId, phienId);
      // hiệu lực ngay
      assert.equal((await mt.api().get('/api/auth/toi').set(bearer(nc))).status, 401);
      assert.equal((await mt.api().post('/api/auth/lam-moi').set('Cookie', nc.cookie)).status, 401);
      assert.equal((await mt.api().post('/api/auth/dang-nhap').send({ email: nc.email, matKhau: 'Matkhau123' })).status, 403);
      // nhật ký: người thực hiện là admin, nạn nhân nằm trong chi tiết
      const nk = await db.mot("SELECT muc_do, nguoi_dung_id, chi_tiet FROM nhat_ky WHERE hanh_dong = 'admin_khoa_tai_khoan' ORDER BY id DESC LIMIT 1");
      assert.equal(nk.nguoi_dung_id, idAdmin);
      assert.equal(nk.muc_do, 'canh_bao');
      assert.equal(JSON.parse(nk.chi_tiet).nguoiBiTacDong, nc.id);
    });

    it('AC-29: mở khóa -> đăng nhập lại được, ghi admin_mo_khoa_tai_khoan; khóa lặp lại không lỗi', async () => {
      const nc = await mt.taoNguoiChoi();
      const khoa = () => ad('put', `/api/admin/nguoi-dung/${nc.id}/trang-thai`).send({ trangThai: 'bi_khoa' });
      assert.equal((await khoa()).status, 200);
      assert.equal((await khoa()).status, 200);
      assert.equal((await mt.api().post('/api/auth/dang-nhap').send({ email: nc.email, matKhau: 'Matkhau123' })).status, 403);
      const mo = await ad('put', `/api/admin/nguoi-dung/${nc.id}/trang-thai`).send({ trangThai: 'hoat_dong' });
      assert.equal(mo.status, 200);
      assert.equal((await mt.api().post('/api/auth/dang-nhap').send({ email: nc.email, matKhau: 'Matkhau123' })).status, 200);
      const nk = await db.mot("SELECT chi_tiet FROM nhat_ky WHERE hanh_dong = 'admin_mo_khoa_tai_khoan' ORDER BY id DESC LIMIT 1");
      assert.equal(JSON.parse(nk.chi_tiet).nguoiBiTacDong, nc.id);
    });

    it('AC-29: admin KHÔNG tự khóa mình (400, trạng thái không đổi); id không tồn tại 404; trạng thái sai 400; người chơi 403', async () => {
      const tuKhoa = await ad('put', `/api/admin/nguoi-dung/${idAdmin}/trang-thai`).send({ trangThai: 'bi_khoa' });
      assert.equal(tuKhoa.status, 400);
      assert.equal((await db.mot('SELECT trang_thai FROM nguoi_dung WHERE id = ?', [idAdmin])).trang_thai, 'hoat_dong');
      assert.equal((await mt.api().get('/api/admin/thong-ke').set('Authorization', `Bearer ${tokenAdmin}`)).status, 200);
      assert.equal((await ad('put', '/api/admin/nguoi-dung/9999999/trang-thai').send({ trangThai: 'bi_khoa' })).status, 404);
      const nc = await mt.taoNguoiChoi();
      for (const trangThai of ['xoa', '', null, undefined]) {
        assert.equal((await ad('put', `/api/admin/nguoi-dung/${nc.id}/trang-thai`).send({ trangThai })).status, 400, String(trangThai));
      }
      assert.equal((await ad('put', '/api/admin/nguoi-dung/abc/trang-thai').send({ trangThai: 'bi_khoa' })).status, 400);
      const khac = await mt.taoNguoiChoi();
      assert.equal((await mt.api().put(`/api/admin/nguoi-dung/${nc.id}/trang-thai`).set(bearer(khac)).send({ trangThai: 'bi_khoa' })).status, 403);
      assert.equal((await db.mot('SELECT trang_thai FROM nguoi_dung WHERE id = ?', [nc.id])).trang_thai, 'hoat_dong');
    });

    it('AC-29: khóa người đang xếp hàng -> phiên không còn mở, không trừ giờ, hàng chờ không giữ người đã bị khóa', async () => {
      const nc = await mt.taoNguoiChoi(3600);
      const r = await mt.api().post('/api/phien').set(bearer(nc)).send({ gameId: idGameKhac });
      assert.equal(r.body.phien.trangThai, 'cho_may');
      assert.equal((await ad('put', `/api/admin/nguoi-dung/${nc.id}/trang-thai`).send({ trangThai: 'bi_khoa' })).status, 200);
      const p = await db.mot('SELECT trang_thai, so_giay_tinh_tien FROM phien_choi WHERE id = ?', [r.body.phien.id]);
      assert.ok(!['cho_may', 'dang_khoi_dong', 'dang_choi'].includes(p.trang_thai), `phiên vẫn mở: ${p.trang_thai}`);
      assert.equal(p.so_giay_tinh_tien, 0);
      assert.deepEqual(await soCaiKhop(nc.id), { soCai: 3600, soDu: 3600 });
    });

    it('AC-29: danh sách người dùng: không lộ mat_khau_bam; tìm theo q có thoát % _; phân trang đúng biên', async () => {
      const res = await ad('get', '/api/admin/nguoi-dung?soDong=50');
      assert.equal(res.status, 200);
      assert.ok(!JSON.stringify(res.body).includes('mat_khau'));
      assert.ok(!JSON.stringify(res.body).includes('$2'));
      const [{ so }] = await db.query('SELECT COUNT(*) AS so FROM nguoi_dung');
      assert.equal(res.body.tong, so);
      const nd = (await ad('get', '/api/admin/nguoi-dung?q=long.phan')).body.nguoiDung.find((u) => u.email === 'long.phan@gmail.com');
      assert.equal(nd.trang_thai, 'bi_khoa');
      assert.equal((await ad('get', '/api/admin/nguoi-dung').query({ q: '%' })).body.tong, 0);
      // "_" chỉ được khớp đúng ký tự gạch dưới thật (không phải "1 ký tự bất kỳ")
      const coGachDuoi = (await db.mot("SELECT COUNT(*) AS so FROM nguoi_dung WHERE INSTR(email, '_') > 0 OR INSTR(ho_ten, '_') > 0")).so;
      const tongNguoi = (await db.mot('SELECT COUNT(*) AS so FROM nguoi_dung')).so;
      assert.ok(coGachDuoi < tongNguoi);
      assert.equal((await ad('get', '/api/admin/nguoi-dung').query({ q: '_' })).body.tong, coGachDuoi);
      assert.equal((await ad('get', '/api/admin/nguoi-dung').query({ q: 'LONG.phan' })).body.tong, 1);
      assert.equal((await ad('get', '/api/admin/nguoi-dung').query({ q: "' OR 1=1 --" })).body.tong, 0);
      assert.equal((await ad('get', '/api/admin/nguoi-dung?soDong=50')).status, 200);
      assert.equal((await ad('get', '/api/admin/nguoi-dung?soDong=51')).status, 400);
    });
  });

  describe('AC-28 kết thúc cưỡng bức', () => {
    it('AC-28: kết thúc phiên đang chơi đã chơi 90 giây -> trừ đúng ~90 giây, sổ cái khớp, máy nhận lệnh, ghi nhật ký, kết thúc lần 2 -> 409', async () => {
      const may = await mayDemo();
      await may.cho('chao');
      const { nc, phienId } = await batDauChoi(may);
      await db.query('UPDATE phien_choi SET bat_dau_luc = NOW() - INTERVAL 90 SECOND WHERE id = ?', [phienId]);
      const res = await ad('post', `/api/admin/phien/${phienId}/ket-thuc`).send({ lyDo: 'Vi phạm nội quy' });
      assert.equal(res.status, 200);
      assert.ok(res.body.soGiayTru >= 90 && res.body.soGiayTru <= 92, `soGiayTru=${res.body.soGiayTru}`);
      const p = await db.mot('SELECT trang_thai, so_giay_tinh_tien, ly_do_ket_thuc FROM phien_choi WHERE id = ?', [phienId]);
      assert.equal(p.trang_thai, 'ket_thuc');
      assert.equal(p.so_giay_tinh_tien, res.body.soGiayTru);
      assert.equal(p.ly_do_ket_thuc, 'Admin: Vi phạm nội quy');
      const { soCai, soDu } = await soCaiKhop(nc.id);
      assert.equal(soDu, 3600 - res.body.soGiayTru);
      assert.equal(soCai, soDu);
      const dongTru = await db.mot("SELECT so_giay, phien_choi_id FROM so_cai_gio WHERE nguoi_dung_id = ? AND loai = 'tru'", [nc.id]);
      assert.equal(dongTru.so_giay, -res.body.soGiayTru);
      assert.equal(dongTru.phien_choi_id, phienId);
      const lenh = await may.cho('phien:ket-thuc');
      assert.equal(lenh.phienId, phienId);
      assert.ok(await db.mot("SELECT id FROM nhat_ky WHERE hanh_dong = 'admin_ket_thuc_phien' AND nguoi_dung_id = ?", [idAdmin]));
      // lần 2: không trừ thêm
      const lai = await ad('post', `/api/admin/phien/${phienId}/ket-thuc`).send({});
      assert.equal(lai.status, 409);
      assert.equal((await soCaiKhop(nc.id)).soDu, soDu);
      // người chơi thấy phiên đã kết thúc và còn giờ
      const phienCuaToi = await mt.api().get(`/api/phien/${phienId}`).set(bearer(nc));
      assert.equal(phienCuaToi.body.phien.trangThai, 'ket_thuc');
    });

    it('AC-28: không số dư thì không trừ quá: người chơi 100 giây đã chơi 500 giây bị admin kết thúc -> trừ đúng 100, số dư 0 (không âm)', async () => {
      const may = await mayDemo();
      await may.cho('chao');
      const { nc, phienId } = await batDauChoi(may, 100);
      await db.query('UPDATE phien_choi SET bat_dau_luc = NOW() - INTERVAL 500 SECOND WHERE id = ?', [phienId]);
      const res = await ad('post', `/api/admin/phien/${phienId}/ket-thuc`).send({ lyDo: 'Test' });
      assert.equal(res.body.soGiayTru, 100);
      assert.deepEqual(await soCaiKhop(nc.id), { soCai: 0, soDu: 0 });
    });

    it('AC-28: kết thúc phiên đang chờ -> không trừ giờ; máy rảnh được cấp cho người chờ kế tiếp', async () => {
      const may = await mayDemo();
      await may.cho('chao');
      const a = await batDauChoi(may);
      const b = await mt.taoNguoiChoi(3600);
      const rb = await mt.api().post('/api/phien').set(bearer(b)).send({ gameId: idGameDemo });
      assert.equal(rb.body.phien.trangThai, 'cho_may');
      assert.equal((await ad('post', `/api/admin/phien/${a.phienId}/ket-thuc`).send({})).status, 200);
      await require('../src/services/dieu-phoi').doiCapMayXong();
      assert.equal((await db.mot('SELECT trang_thai FROM phien_choi WHERE id = ?', [rb.body.phien.id])).trang_thai, 'dang_khoi_dong');
      // kết thúc phiên đang khởi động của B: không trừ
      assert.equal((await ad('post', `/api/admin/phien/${rb.body.phien.id}/ket-thuc`).send({})).status, 200);
      assert.deepEqual(await soCaiKhop(b.id), { soCai: 3600, soDu: 3600 });
    });

    it('AC-28: lý do mặc định khi không nhập; lý do quá 80 ký tự -> 400; phiên không tồn tại -> 409; id sai -> 400; người chơi -> 403', async () => {
      const may = await mayDemo();
      await may.cho('chao');
      const { nc, phienId } = await batDauChoi(may);
      assert.equal((await ad('post', `/api/admin/phien/${phienId}/ket-thuc`).send({ lyDo: 'x'.repeat(81) })).status, 400);
      assert.equal((await mt.api().post(`/api/admin/phien/${phienId}/ket-thuc`).set(bearer(nc)).send({})).status, 403);
      assert.equal((await db.mot('SELECT trang_thai FROM phien_choi WHERE id = ?', [phienId])).trang_thai, 'dang_choi');
      assert.equal((await ad('post', '/api/admin/phien/99999999/ket-thuc').send({})).status, 409);
      assert.equal((await ad('post', '/api/admin/phien/abc/ket-thuc').send({})).status, 400);
      assert.equal((await ad('post', `/api/admin/phien/${phienId}/ket-thuc`).send({})).status, 200);
      assert.equal((await db.mot('SELECT ly_do_ket_thuc FROM phien_choi WHERE id = ?', [phienId])).ly_do_ket_thuc, 'Admin: Quản trị viên kết thúc');
    });

    it('AC-28: danh sách phiên đang mở có hàng chờ theo thứ tự đến trước; sau khi kết thúc chuyển sang lịch sử; biên soDong', async () => {
      const may = await mayDemo();
      await may.cho('chao');
      const { phienId } = await batDauChoi(may);
      const cho1 = await mt.taoNguoiChoi(3600);
      const cho2 = await mt.taoNguoiChoi(3600);
      const r1 = await mt.api().post('/api/phien').set(bearer(cho1)).send({ gameId: idGameDemo });
      const r2 = await mt.api().post('/api/phien').set(bearer(cho2)).send({ gameId: idGameDemo });
      const moLai = (await ad('get', '/api/admin/phien?loai=dang-mo')).body;
      assert.equal(moLai.tong, 3);
      const idCacPhien = moLai.phien.map((p) => p.id);
      assert.ok(idCacPhien.indexOf(r1.body.phien.id) < idCacPhien.indexOf(r2.body.phien.id));
      assert.ok(moLai.phien.every((p) => p.email && p.ten_game && !('mat_khau_bam' in p)));
      const dangChoi = moLai.phien.find((p) => p.id === phienId);
      assert.equal(dangChoi.trang_thai, 'dang_choi');
      assert.equal(dangChoi.ten_may_chu, 'MAY-DEMO-TRINH-DUYET');
      await ad('post', `/api/admin/phien/${phienId}/ket-thuc`).send({});
      const lichSu = (await ad('get', '/api/admin/phien?loai=lich-su&soDong=100')).body;
      assert.ok(lichSu.phien.some((p) => p.id === phienId && p.trang_thai === 'ket_thuc'));
      assert.ok(!lichSu.phien.some((p) => p.id === r2.body.phien.id));
      assert.equal((await ad('get', '/api/admin/phien?soDong=100')).status, 200);
      assert.equal((await ad('get', '/api/admin/phien?soDong=101')).status, 400);
    });
  });

  describe('AC-30 nhật ký hệ thống', () => {
    it('AC-30: đăng nhập thất bại hiện trong nhật ký (mức canh_bao, đúng email, đúng IP), mật khẩu KHÔNG bị ghi lại', async () => {
      const nc = await mt.taoNguoiChoi();
      const saiMk = `SaiMatKhau${crypto.randomBytes(3).toString('hex')}9`;
      await mt.api().post('/api/auth/dang-nhap').send({ email: nc.email, matKhau: saiMk });
      const res = await ad('get', '/api/admin/nhat-ky?hanhDong=dang_nhap_that_bai&soDong=100');
      assert.equal(res.status, 200);
      const dong = res.body.nhatKy.find((n) => JSON.parse(n.chi_tiet).email === nc.email);
      assert.ok(dong, 'không thấy dòng đăng nhập thất bại');
      assert.equal(dong.muc_do, 'canh_bao');
      assert.equal(dong.email, nc.email);
      assert.ok(dong.ip);
      assert.equal((await db.mot('SELECT COUNT(*) AS so FROM nhat_ky WHERE chi_tiet LIKE ?', [`%${saiMk}%`])).so, 0);
      assert.equal((await db.mot("SELECT COUNT(*) AS so FROM nhat_ky WHERE chi_tiet LIKE '%Matkhau123%'")).so, 0);
      assert.ok(res.body.nhatKy.every((n) => n.hanh_dong === 'dang_nhap_that_bai'));
    });

    it('AC-30: lọc theo hanhDong / mucDo (kết hợp); mức sai -> 400; tổng khớp DB; cacHanhDong liệt kê đủ', async () => {
      const [{ tong }] = await db.query("SELECT COUNT(*) AS tong FROM nhat_ky WHERE hanh_dong = 'dang_nhap'");
      const a = (await ad('get', '/api/admin/nhat-ky?hanhDong=dang_nhap&soDong=1')).body;
      assert.equal(a.tong, tong);
      assert.ok(tong >= 1);
      const [{ canhBao }] = await db.query("SELECT COUNT(*) AS canhBao FROM nhat_ky WHERE muc_do = 'canh_bao'");
      const b = (await ad('get', '/api/admin/nhat-ky?mucDo=canh_bao&soDong=100')).body;
      assert.equal(b.tong, canhBao);
      assert.ok(b.nhatKy.every((n) => n.muc_do === 'canh_bao'));
      const c = (await ad('get', '/api/admin/nhat-ky?mucDo=canh_bao&hanhDong=dang_nhap')).body;
      assert.equal(c.tong, 0, 'đăng nhập thành công không phải cảnh báo');
      assert.equal((await ad('get', '/api/admin/nhat-ky?hanhDong=khong-co-hanh-dong-nay')).body.tong, 0);
      assert.equal((await ad('get', '/api/admin/nhat-ky?mucDo=nghiem-trong')).status, 400);
      const ds = (await ad('get', '/api/admin/nhat-ky')).body.cacHanhDong;
      const tatCa = (await db.query('SELECT DISTINCT hanh_dong FROM nhat_ky')).map((d) => d.hanh_dong).sort();
      assert.deepEqual([...ds].sort(), tatCa);
      assert.equal((await ad('get', '/api/admin/nhat-ky?hanhDong=%27%20OR%201=1%20--')).body.tong, 0);
    });

    it('AC-30: lọc theo ngày giờ VN (UTC+7) đúng biên 23:59:59 / 00:00:00; sai định dạng -> 400', async () => {
      const them = (thoiGian) => db.query("INSERT INTO nhat_ky (thoi_gian, hanh_dong, chi_tiet) VALUES (?, 'qa_moc_gio', '{}')", [thoiGian]);
      await them('2020-01-10 16:59:59'); // VN 10/01 23:59:59
      await them('2020-01-10 17:00:00'); // VN 11/01 00:00:00
      await them('2020-01-11 16:59:59'); // VN 11/01 23:59:59
      await them('2020-01-11 17:00:00'); // VN 12/01 00:00:00
      const lay = async (qs) => (await ad('get', `/api/admin/nhat-ky?hanhDong=qa_moc_gio&${qs}`)).body.nhatKy.map((n) => new Date(n.thoi_gian).toISOString().slice(0, 19)).sort();
      assert.deepEqual(await lay('tu=2020-01-11&den=2020-01-11'), ['2020-01-10T17:00:00', '2020-01-11T16:59:59']);
      assert.deepEqual(await lay('tu=2020-01-10&den=2020-01-10'), ['2020-01-10T16:59:59']);
      assert.deepEqual(await lay('tu=2020-01-12'), ['2020-01-11T17:00:00']);
      assert.deepEqual(await lay('den=2020-01-10'), ['2020-01-10T16:59:59']);
      assert.deepEqual(await lay('tu=2020-01-12&den=2020-01-10'), []);
      assert.equal((await lay('tu=2020-01-10&den=2020-01-12')).length, 4);
      for (const loiNgay of ['tu=10/01/2020', 'den=2020-1-1', 'tu=hom-nay', 'tu=2020-01-10T00:00', "den=2020-01-10';--"]) {
        assert.equal((await ad('get', `/api/admin/nhat-ky?${loiNgay}`)).status, 400, loiNgay);
      }
    });

    it('AC-30: các sự kiện bắt buộc đều được ghi: đăng nhập, thanh toán, cấp máy, bắt đầu/kết thúc phiên, máy kết nối, sai khóa, thao tác quản trị', async () => {
      const may = await mayDemo();
      await may.cho('chao');
      const { phienId } = await batDauChoi(may);
      await ad('post', `/api/admin/phien/${phienId}/ket-thuc`).send({});
      await assert.rejects(ketNoiMayChu(mt.layDiaChi(), { maMay: 1, khoa: 'khoa-sai-0123456789abcdefgh', games: [] }));
      await ad('post', '/api/admin/goi-gio').send({ ten: 'Gói Nhật Ký', soPhut: 1, giaVnd: 1000 });
      const nc = await mt.taoNguoiChoi();
      const goi = (await mt.api().get('/api/goi-gio')).body.goiGio[0];
      const don = (await mt.api().post('/api/thanh-toan/tao-don').set(bearer(nc)).send({ goiId: goi.id })).body;
      const kq = { maDon: don.maDon, soTien: don.soTien, maGiaoDich: 'GDQA', ketQua: '00' };
      await mt.api().get('/api/thanh-toan/ipn').query({ ...kq, chuKy: thanhToan.kyThamSo(kq) });
      for (const hanhDong of ['dang_ky', 'dang_nhap', 'host_ket_noi', 'host_sai_khoa', 'vao_hang_cho', 'cap_may', 'bat_dau_choi', 'ket_thuc_phien',
        'tao_don_hang', 'thanh_toan_thanh_cong', 'admin_ket_thuc_phien', 'admin_them_goi']) {
        assert.ok((await demNhatKy(hanhDong)) >= 1, `thiếu nhật ký ${hanhDong}`);
      }
      // mọi dòng nhật ký có thời gian + mức hợp lệ
      assert.equal((await db.mot("SELECT COUNT(*) AS so FROM nhat_ky WHERE thoi_gian IS NULL OR muc_do NOT IN ('thong_tin','canh_bao','loi')")).so, 0);
    });

    it('AC-30: biên phân trang nhật ký; người chơi/khách -> 403/401', async () => {
      assert.equal((await ad('get', '/api/admin/nhat-ky?soDong=100')).status, 200);
      assert.equal((await ad('get', '/api/admin/nhat-ky?soDong=101')).status, 400);
      assert.equal((await ad('get', '/api/admin/nhat-ky?trang=0')).status, 400);
      const nc = await mt.taoNguoiChoi();
      assert.equal((await mt.api().get('/api/admin/nhat-ky').set(bearer(nc))).status, 403);
      assert.equal((await mt.api().get('/api/admin/nhat-ky')).status, 401);
      const t1 = (await ad('get', '/api/admin/nhat-ky?soDong=5&trang=1')).body.nhatKy.map((n) => n.id);
      const t2 = (await ad('get', '/api/admin/nhat-ky?soDong=5&trang=2')).body.nhatKy.map((n) => n.id);
      assert.equal(t1.length, 5);
      assert.ok(t1.every((id) => !t2.includes(id)));
      assert.ok(Math.min(...t1) > Math.max(...t2), 'mới nhất xếp trước');
    });
  });

  describe('Đơn hàng (admin)', () => {
    it('AC-24/AC-30: lọc đơn theo trạng thái khớp DB; trạng thái sai -> 400; có email người mua; phân trang', async () => {
      const nc = await mt.taoNguoiChoi();
      const goi = (await mt.api().get('/api/goi-gio')).body.goiGio[0];
      const tao = async () => (await mt.api().post('/api/thanh-toan/tao-don').set(bearer(nc)).send({ goiId: goi.id })).body;
      const dTra = await tao();
      const dHuy = await tao();
      const dCho = await tao();
      const ipn = (don, ketQua) => {
        const kq = { maDon: don.maDon, soTien: don.soTien, maGiaoDich: 'GDQA', ketQua };
        return mt.api().get('/api/thanh-toan/ipn').query({ ...kq, chuKy: thanhToan.kyThamSo(kq) });
      };
      await ipn(dTra, '00');
      await ipn(dHuy, '24');
      for (const trangThai of ['da_thanh_toan', 'that_bai', 'cho_thanh_toan', 'het_han']) {
        const res = await ad('get', `/api/admin/don-hang?trangThai=${trangThai}&soDong=100`);
        assert.equal(res.status, 200);
        const [{ so }] = await db.query('SELECT COUNT(*) AS so FROM don_hang WHERE trang_thai = ?', [trangThai]);
        assert.equal(res.body.tong, so, trangThai);
        assert.ok(res.body.donHang.every((d) => d.trang_thai === trangThai));
      }
      const tra = (await ad('get', '/api/admin/don-hang?trangThai=da_thanh_toan&soDong=100')).body.donHang.find((d) => d.ma_don === dTra.maDon);
      assert.equal(tra.email, nc.email);
      assert.equal(tra.so_tien, goi.giaVnd);
      assert.ok((await ad('get', '/api/admin/don-hang?trangThai=that_bai&soDong=100')).body.donHang.some((d) => d.ma_don === dHuy.maDon));
      assert.ok((await ad('get', '/api/admin/don-hang?trangThai=cho_thanh_toan&soDong=100')).body.donHang.some((d) => d.ma_don === dCho.maDon));
      const tatCa = (await ad('get', '/api/admin/don-hang?soDong=1')).body;
      assert.equal(tatCa.tong, (await db.mot('SELECT COUNT(*) AS so FROM don_hang')).so);
      assert.equal(tatCa.donHang.length, 1);
      for (const sai of ['xoa', "' OR 1=1", 'DA_THANH_TOAN']) {
        assert.equal((await ad('get', '/api/admin/don-hang').query({ trangThai: sai })).status, 400, sai);
      }
      assert.equal((await ad('get', '/api/admin/don-hang?soDong=101')).status, 400);
    });

    it('AC-24: đơn "chờ thanh toán" quá 30 phút được bộ giám sát chuyển sang het_han; đơn mới tạo thì không', async () => {
      const nc = await mt.taoNguoiChoi();
      const goi = (await mt.api().get('/api/goi-gio')).body.goiGio[0];
      const cu = (await mt.api().post('/api/thanh-toan/tao-don').set(bearer(nc)).send({ goiId: goi.id })).body;
      const moi = (await mt.api().post('/api/thanh-toan/tao-don').set(bearer(nc)).send({ goiId: goi.id })).body;
      await db.query("UPDATE don_hang SET tao_luc = NOW() - INTERVAL 31 MINUTE WHERE ma_don = ?", [cu.maDon]);
      await require('../src/services/dieu-phoi').giamSat();
      assert.equal((await db.mot('SELECT trang_thai FROM don_hang WHERE ma_don = ?', [cu.maDon])).trang_thai, 'het_han');
      assert.equal((await db.mot('SELECT trang_thai FROM don_hang WHERE ma_don = ?', [moi.maDon])).trang_thai, 'cho_thanh_toan');
    });
  });
});
