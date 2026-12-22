// T-04: dọn dẹp sau review phần thanh toán SePay: nhiều mã đơn trong 1 nội dung (SEC-T-01 L5), người trả thấy đơn chờ kiểm tra (RV M-6),
// lọc "Cần xem xét" cho admin (RV M-1), thông báo đúng khi xác nhận tay đơn đã trả (RV L-3), số bước proxy tin cậy (SEC-T-02 R3).
// Biến môi trường phải đặt TRƯỚC khi nạp app (config đọc 1 lần).
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const { execFileSync } = require('child_process');
const path = require('path');

const KHOA_SEPAY = 'sepay-khoa-kiem-thu-0123456789abcdef';
process.env.CONG_THANH_TOAN = 'sepay';
process.env.SEPAY_API_KEY = KHOA_SEPAY;
process.env.NGAN_HANG = 'MBBank';
process.env.SO_TAI_KHOAN = '0123456789';
process.env.TEN_TAI_KHOAN = 'CONG TY CLOUD GAMING';
process.env.TRUST_PROXY = '1';

const mt = require('./helpers/moi-truong');

let db;
let tokenAdmin;
let goi;
let idSepay = 5000000;

const bearer = (nc) => ({ Authorization: `Bearer ${nc.token}` });
const ad = (pt, duong) => mt.api()[pt](duong).set('Authorization', `Bearer ${tokenAdmin}`);
const donTrongDb = (maDon) => db.mot('SELECT * FROM don_hang WHERE ma_don = ?', [maDon]);
const demNhatKy = async (hanhDong) => (await db.mot('SELECT COUNT(*) AS so FROM nhat_ky WHERE hanh_dong = ?', [hanhDong])).so;

async function taoDon(nc, goiId) {
  const res = await mt.api().post('/api/thanh-toan/tao-don').set(bearer(nc)).send({ goiId });
  assert.equal(res.status, 201, JSON.stringify(res.body));
  return res.body;
}
async function trangThai(nguoiDungId) {
  const nd = await db.mot('SELECT so_du_giay FROM nguoi_dung WHERE id = ?', [nguoiDungId]);
  const [nap] = await db.query("SELECT COUNT(*) AS so FROM so_cai_gio WHERE nguoi_dung_id = ? AND loai = 'nap'", [nguoiDungId]);
  return { soDu: nd.so_du_giay, soDongNap: nap.so };
}
function giaoDich(rieng = {}) {
  idSepay += 1;
  return {
    id: idSepay, gateway: 'MBBank', transactionDate: '2026-12-22 10:00:00', accountNumber: '0123456789', subAccount: null,
    code: null, content: 'chuyen tien', transferType: 'in', description: 'BankAPINotify', transferAmount: 0,
    referenceCode: `FT${idSepay}`, accumulated: 0, ...rieng,
  };
}
const guiWebhook = (body, tieuDe = `Apikey ${KHOA_SEPAY}`, header = {}) => {
  const yc = mt.api().post('/api/thanh-toan/sepay-webhook').set(header);
  if (tieuDe !== null) yc.set('Authorization', tieuDe);
  return yc.send(body);
};

describe('T-04 thanh toán SePay: dọn dẹp sau review', () => {
  before(async () => {
    await mt.batDau();
    db = require('../src/db/pool');
    tokenAdmin = (await mt.dangNhap(mt.TAI_KHOAN.admin.email, mt.TAI_KHOAN.admin.matKhau)).token;
    goi = (await mt.api().get('/api/goi-gio')).body.goiGio;
  });
  after(() => mt.ketThuc());

  describe('SEC-T-01 L5: nội dung chuyển khoản có nhiều mã đơn', () => {
    it('2 mã đơn khác nhau trong content (đủ tiền đơn đầu) -> KHÔNG cộng cho đơn nào, cả 2 đơn gắn cờ, có nhật ký, vẫn trả 200', async () => {
      const a = await mt.taoNguoiChoi();
      const b = await mt.taoNguoiChoi();
      const donA = await taoDon(a, goi[0].id);
      const donB = await taoDon(b, goi[0].id);
      const truoc = await demNhatKy('thanh_toan_nhieu_ma_don');
      const res = await guiWebhook(giaoDich({ content: `${donA.maDon} ${donB.maDon}`, transferAmount: donA.soTien }));
      assert.equal(res.status, 200);
      assert.deepEqual(res.body, { success: true });
      for (const [nc, don] of [[a, donA], [b, donB]]) {
        const dong = await donTrongDb(don.maDon);
        assert.equal(dong.trang_thai, 'cho_thanh_toan');
        assert.equal(dong.can_xem_xet, 1, 'phải gắn cờ Cần xem xét');
        assert.match(dong.ghi_chu_xem_xet, /nhiều mã đơn/);
        assert.equal(dong.ma_giao_dich_cong, null);
        assert.deepEqual(await trangThai(nc.id), { soDu: 0, soDongNap: 0 });
      }
      assert.equal((await demNhatKy('thanh_toan_nhieu_ma_don')) - truoc, 1);
    });

    it('bất biến: 12 cặp mã ngẫu nhiên, thứ tự/nơi đặt mã (code, content) đổi liên tục -> không bao giờ cộng giờ', async () => {
      for (let i = 0; i < 12; i++) {
        const a = await mt.taoNguoiChoi();
        const b = await mt.taoNguoiChoi();
        const donA = await taoDon(a, goi[i % goi.length].id);
        const donB = await taoDon(b, goi[(i + 1) % goi.length].id);
        const dang = [
          { content: `${donA.maDon} ${donB.maDon}` }, { content: `${donB.maDon}-${donA.maDon}` },
          { code: donA.maDon, content: `ck ${donB.maDon}` }, { code: donB.maDon, content: donA.maDon.toLowerCase() },
        ][i % 4];
        const tien = [donA.soTien, donB.soTien][i % 2];
        assert.equal((await guiWebhook(giaoDich({ ...dang, transferAmount: tien }))).status, 200);
        assert.deepEqual(await trangThai(a.id), { soDu: 0, soDongNap: 0 }, `vòng ${i} người A`);
        assert.deepEqual(await trangThai(b.id), { soDu: 0, soDongNap: 0 }, `vòng ${i} người B`);
      }
    });

    it('mã thứ hai không thuộc đơn nào cũng tính là nhiều mã: không cộng, đơn thật được gắn cờ; đơn đã trả không bị gắn cờ', async () => {
      const a = await mt.taoNguoiChoi();
      const donA = await taoDon(a, goi[0].id);
      const la = `CG${Date.now()}ABCDEF`;
      assert.equal((await guiWebhook(giaoDich({ content: `${donA.maDon} ${la}`, transferAmount: donA.soTien }))).status, 200);
      assert.equal((await donTrongDb(donA.maDon)).can_xem_xet, 1);
      assert.equal((await trangThai(a.id)).soDu, 0);

      const c = await mt.taoNguoiChoi();
      const donC = await taoDon(c, goi[0].id);
      assert.equal((await guiWebhook(giaoDich({ content: donC.maDon, transferAmount: donC.soTien }))).status, 200);
      const d = await mt.taoNguoiChoi();
      const donD = await taoDon(d, goi[0].id);
      assert.equal((await guiWebhook(giaoDich({ content: `${donC.maDon} ${donD.maDon}`, transferAmount: donD.soTien }))).status, 200);
      assert.equal((await donTrongDb(donC.maDon)).can_xem_xet, 0, 'đơn đã thanh toán không bị gắn cờ');
      assert.equal((await donTrongDb(donC.maDon)).trang_thai, 'da_thanh_toan');
      assert.equal((await trangThai(c.id)).soDongNap, 1);
      assert.equal((await donTrongDb(donD.maDon)).can_xem_xet, 1);
      assert.equal((await trangThai(d.id)).soDu, 0);
    });

    it('cùng 1 mã lặp lại nhiều lần (code + content) vẫn là MỘT mã: cộng giờ đúng 1 lần', async () => {
      const a = await mt.taoNguoiChoi();
      const don = await taoDon(a, goi[1].id);
      const res = await guiWebhook(giaoDich({ code: don.maDon, content: `${don.maDon} ${don.maDon.toLowerCase()} cam on`, transferAmount: don.soTien }));
      assert.equal(res.status, 200);
      assert.equal((await donTrongDb(don.maDon)).trang_thai, 'da_thanh_toan');
      assert.deepEqual(await trangThai(a.id), { soDu: goi[1].soPhut * 60, soDongNap: 1 });
    });
  });

  describe('RV M-6: người trả thấy đơn đang chờ kiểm tra', () => {
    it('đơn bị gắn cờ: API đơn trả canXemXet=true + graceGio, KHÔNG lộ ghi chú nội bộ; đơn thường canXemXet=false', async () => {
      const a = await mt.taoNguoiChoi();
      const don = await taoDon(a, goi[0].id);
      const truocCo = (await mt.api().get(`/api/thanh-toan/don/${don.maDon}`).set(bearer(a))).body.don;
      assert.equal(truocCo.canXemXet, false);
      assert.equal(truocCo.graceGio, 24);
      await guiWebhook(giaoDich({ content: don.maDon, transferAmount: don.soTien - 1000 })); // thiếu tiền -> gắn cờ
      const res = await mt.api().get(`/api/thanh-toan/don/${don.maDon}`).set(bearer(a));
      assert.equal(res.status, 200);
      assert.equal(res.body.don.canXemXet, true);
      assert.equal(res.body.don.trang_thai, 'cho_thanh_toan');
      const chuoi = JSON.stringify(res.body);
      assert.ok(!chuoi.includes('ghi_chu_xem_xet') && !/giao dịch \d+/.test(chuoi) && !chuoi.includes('can_xem_xet'), 'không lộ ghi chú nội bộ / mã giao dịch');
    });

    it('lịch sử đơn của tôi: đơn bị gắn cờ có canXemXet=true, đơn khác false; không lộ ghi chú nội bộ; người khác không thấy (IDOR)', async () => {
      const a = await mt.taoNguoiChoi();
      const khac = await mt.taoNguoiChoi();
      const donCo = await taoDon(a, goi[0].id);
      const donThuong = await taoDon(a, goi[1].id);
      await guiWebhook(giaoDich({ content: donCo.maDon, transferAmount: 1 }));
      const ls = (await mt.api().get('/api/toi/don-hang').set(bearer(a))).body.donHang;
      assert.equal(ls.find((d) => d.ma_don === donCo.maDon).canXemXet, true);
      assert.equal(ls.find((d) => d.ma_don === donThuong.maDon).canXemXet, false);
      assert.ok(!JSON.stringify(ls).includes('ghi_chu_xem_xet'));
      const lsKhac = (await mt.api().get('/api/toi/don-hang').set(bearer(khac))).body.donHang;
      assert.equal(lsKhac.length, 0);
      assert.equal((await mt.api().get(`/api/thanh-toan/don/${donCo.maDon}`).set(bearer(khac))).status, 404);
    });
  });

  describe('RV M-1: admin lọc đơn "Cần xem xét"', () => {
    it('?canXemXet=1 chỉ trả đơn bị gắn cờ, tổng đúng; có số đơn cần xem xét; giá trị lạ -> 400; người chơi -> 403', async () => {
      const a = await mt.taoNguoiChoi();
      const cacDon = [];
      for (let i = 0; i < 3; i++) cacDon.push(await taoDon(a, goi[0].id));
      await guiWebhook(giaoDich({ content: cacDon[0].maDon, transferAmount: 7 }));
      await guiWebhook(giaoDich({ content: cacDon[1].maDon, transferAmount: 9 }));
      const tatCa = (await ad('get', '/api/admin/don-hang?soDong=100')).body;
      const soCo = tatCa.donHang.filter((d) => d.can_xem_xet === 1).length;
      assert.ok(soCo >= 2);
      const loc = (await ad('get', '/api/admin/don-hang?soDong=100&canXemXet=1')).body;
      assert.equal(loc.donHang.length, soCo);
      assert.equal(loc.tong, soCo);
      assert.ok(loc.donHang.every((d) => d.can_xem_xet === 1));
      assert.ok(loc.donHang.some((d) => d.ma_don === cacDon[0].maDon) && !loc.donHang.some((d) => d.ma_don === cacDon[2].maDon));
      assert.equal(loc.canXemXetTong, soCo);
      assert.equal(tatCa.canXemXetTong, soCo, 'số cần xem xét không phụ thuộc bộ lọc đang chọn');
      // kết hợp với trạng thái: không đơn đã thanh toán nào bị gắn cờ
      assert.equal((await ad('get', '/api/admin/don-hang?canXemXet=1&trangThai=da_thanh_toan')).body.tong, 0);
      assert.equal((await ad('get', '/api/admin/thong-ke')).body.donCanXemXet, soCo, 'số hiện trên menu Đơn hàng');
      assert.equal((await ad('get', '/api/admin/don-hang?canXemXet=abc')).status, 400);
      assert.equal((await mt.api().get('/api/admin/don-hang?canXemXet=1').set(bearer(a))).status, 403);
    });
  });

  describe('RV L-3: xác nhận tay đơn đã thanh toán', () => {
    it('trả 409 với đúng thông báo "đã được thanh toán" (không phải lỗi mã giao dịch); đơn, số dư, sổ cái giữ nguyên; mã ngân hàng mới còn dùng được cho đơn khác', async () => {
      const a = await mt.taoNguoiChoi();
      const b = await mt.taoNguoiChoi();
      const donA = await taoDon(a, goi[0].id);
      await guiWebhook(giaoDich({ content: donA.maDon, transferAmount: donA.soTien }));
      const truoc = await donTrongDb(donA.maDon);
      const res = await ad('post', `/api/admin/don-hang/${donA.maDon}/xac-nhan-da-nhan-tien`).send({ maGiaoDichNganHang: 'FT-L3-MOI-0001' });
      assert.equal(res.status, 409);
      assert.match(res.body.loi, /đã được thanh toán/);
      assert.ok(!/đã được dùng cho một đơn khác/.test(res.body.loi));
      const sau = await donTrongDb(donA.maDon);
      assert.equal(sau.ma_giao_dich_cong, truoc.ma_giao_dich_cong);
      assert.deepEqual(await trangThai(a.id), { soDu: goi[0].soPhut * 60, soDongNap: 1 });
      const donB = await taoDon(b, goi[0].id);
      assert.equal((await ad('post', `/api/admin/don-hang/${donB.maDon}/xac-nhan-da-nhan-tien`).send({ maGiaoDichNganHang: 'FT-L3-MOI-0001' })).status, 200, 'mã chưa bị tiêu thụ bởi lần thất bại');
    });
  });

  describe('SEC-T-02 R3: chỉ tin đúng số bước proxy đã cấu hình', () => {
    it('TRUST_PROXY=1: thêm 1 địa chỉ giả bên trái X-Forwarded-For không đổi IP bị đếm (webhook sai khóa chỉ ghi 1 dòng/phút/IP; IP ghi = phần tử cuối)', async () => {
      const ipThat = `203.0.113.${100 + Math.floor(Math.random() * 100)}`;
      const truoc = await demNhatKy('thanh_toan_webhook_sai_khoa');
      for (const xff of [`${ipThat}`, `6.6.6.6, ${ipThat}`, `7.7.7.7, 8.8.8.8, ${ipThat}`, `${crypto.randomBytes(1)[0]}.1.1.1, ${ipThat}`]) {
        const res = await guiWebhook({}, 'Apikey sai-khoa', { 'X-Forwarded-For': xff });
        assert.equal(res.status, 401);
      }
      const dong = await db.query("SELECT ip FROM nhat_ky WHERE hanh_dong = 'thanh_toan_webhook_sai_khoa' ORDER BY id DESC LIMIT 5");
      assert.equal((await demNhatKy('thanh_toan_webhook_sai_khoa')) - truoc, 1, '4 yêu cầu từ cùng 1 IP thật chỉ tính là 1');
      assert.equal(dong[0].ip, ipThat);
    });

    describe('cấu hình TRUST_PROXY', () => {
      const doc = (gt) => {
        const env = { ...process.env, TRUST_PROXY: gt };
        try {
          return { ok: true, ra: execFileSync(process.execPath, ['-e', "process.stdout.write(String(require('./src/config').trustProxy))"],
            { cwd: path.join(__dirname, '..'), env, stdio: 'pipe' }).toString() };
        } catch (err) {
          return { ok: false, loi: String(err.stderr) };
        }
      };
      it('số nguyên n = tin n bước; true/yes = 1 bước (không bao giờ "tin tất cả"); rỗng/0/false = không proxy', () => {
        assert.equal(doc('1').ra, '1');
        assert.equal(doc('2').ra, '2');
        assert.equal(doc('true').ra, '1');
        assert.equal(doc('yes').ra, '1');
        assert.equal(doc('0').ra, '0');
        assert.equal(doc('false').ra, '0');
        assert.equal(doc('').ra, '0');
      });
      it('giá trị không hợp lệ (âm, thập phân, chữ lạ, quá lớn) -> từ chối khởi động, nêu TRUST_PROXY', () => {
        for (const gt of ['-1', '1.5', 'abc', '99', 'loopback', '10.0.0.0/8']) {
          const r = doc(gt);
          assert.equal(r.ok, false, gt);
          assert.ok(r.loi.includes('TRUST_PROXY'), gt);
        }
      });
    });
  });
});
