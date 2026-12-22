// Kiểm thử cổng SePay (T-01): webhook xác nhận chuyển khoản QR động.
// Cấu hình cổng đọc từ biến môi trường lúc nạp -> đặt TRƯỚC khi mt.batDau (mỗi file test chạy trong 1 tiến trình riêng).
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

const mt = require('./helpers/moi-truong');

let db;
let tokenAdmin;
let goi;
let idSepay = 900000; // mỗi giao dịch SePay có id riêng, không trùng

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
  const [tong] = await db.query('SELECT COALESCE(SUM(so_giay), 0) AS tong FROM so_cai_gio WHERE nguoi_dung_id = ?', [nguoiDungId]);
  return { soDu: nd.so_du_giay, soDongNap: nap.so, tongSoCai: Number(tong.tong) };
}
// Giao dịch tiền vào đúng như SePay gửi (docs.sepay.vn/tich-hop-webhooks.html)
function giaoDich(don, rieng = {}) {
  idSepay += 1;
  return {
    id: idSepay, gateway: 'MBBank', transactionDate: '2026-12-22 10:00:00', accountNumber: '0123456789', subAccount: null,
    code: null, content: `${don.maDon} chuyen tien`, transferType: 'in', description: 'BankAPINotify', transferAmount: don.soTien,
    referenceCode: `FT${idSepay}`, accumulated: 0, ...rieng,
  };
}
const guiWebhook = (body, tieuDe = `Apikey ${KHOA_SEPAY}`) => {
  const yc = mt.api().post('/api/thanh-toan/sepay-webhook');
  if (tieuDe !== null) yc.set('Authorization', tieuDe);
  return yc.send(body);
};

describe('Cổng SePay', () => {
  before(async () => {
    await mt.batDau();
    db = require('../src/db/pool');
    tokenAdmin = (await mt.dangNhap(mt.TAI_KHOAN.admin.email, mt.TAI_KHOAN.admin.matKhau)).token;
    goi = (await mt.api().get('/api/goi-gio')).body.goiGio;
  });
  after(() => mt.ketThuc());

  describe('Tạo đơn + thông tin QR', () => {
    it('tạo đơn -> đơn cong_thanh_toan=sepay, link sang trang QR; thông tin QR đúng số tiền, nội dung = mã đơn', async () => {
      const nc = await mt.taoNguoiChoi();
      const don = await taoDon(nc, goi[1].id);
      assert.equal(don.urlThanhToan, `/thanh-toan-qr.html?maDon=${don.maDon}`);
      assert.equal((await donTrongDb(don.maDon)).cong_thanh_toan, 'sepay');
      const xem = await mt.api().get(`/api/thanh-toan/don/${don.maDon}`).set(bearer(nc));
      assert.equal(xem.status, 200);
      const qr = xem.body.don.thanhToanQr;
      assert.ok(qr, 'thiếu thanhToanQr');
      assert.equal(qr.nganHang, 'MBBank');
      assert.equal(qr.soTaiKhoan, '0123456789');
      assert.equal(qr.tenTaiKhoan, 'CONG TY CLOUD GAMING');
      assert.equal(qr.noiDung, don.maDon);
      assert.match(don.maDon, /^[A-Z0-9]+$/, 'nội dung chuyển khoản chỉ gồm chữ HOA và số');
      const url = new URL(qr.qrUrl);
      assert.equal(url.origin + url.pathname, 'https://qr.sepay.vn/img');
      assert.equal(url.searchParams.get('acc'), '0123456789');
      assert.equal(url.searchParams.get('bank'), 'MBBank');
      assert.equal(url.searchParams.get('amount'), String(goi[1].giaVnd));
      assert.equal(url.searchParams.get('des'), don.maDon);
      const hetHan = new Date(xem.body.don.het_han_luc).getTime() - Date.now();
      assert.ok(hetHan > 14 * 60 * 1000 && hetHan <= 15 * 60 * 1000 + 2000, `hạn đơn ${hetHan}ms`);
    });

    it('AC-6 IDOR: người chơi B không đọc được đơn/QR của A (404 giống đơn không tồn tại)', async () => {
      const a = await mt.taoNguoiChoi();
      const b = await mt.taoNguoiChoi();
      const don = await taoDon(a, goi[0].id);
      const cuaB = await mt.api().get(`/api/thanh-toan/don/${don.maDon}`).set(bearer(b));
      const khongCo = await mt.api().get('/api/thanh-toan/don/CG0000000000000AAAAAA').set(bearer(b));
      assert.equal(cuaB.status, 404);
      assert.deepEqual(cuaB.body, khongCo.body);
      assert.ok(!JSON.stringify(cuaB.body).includes('0123456789'));
      assert.equal((await mt.api().get(`/api/thanh-toan/don/${don.maDon}`)).status, 401);
    });

    it('trang gói giờ báo cổng đang dùng là sepay (để ẩn nhãn "mô phỏng")', async () => {
      assert.equal((await mt.api().get('/api/goi-gio')).body.congThanhToan, 'sepay');
    });
  });

  describe('AC-7 cổng mô phỏng bị tắt khi dùng sepay', () => {
    it('/cong-mo-phong/*, /thanh-toan/ipn, /thanh-toan/ket-qua đều 404; đơn không thể bị cộng giờ bằng chữ ký HMAC', async () => {
      const nc = await mt.taoNguoiChoi();
      const don = await taoDon(nc, goi[0].id);
      const thanhToan = require('../src/services/thanh-toan');
      const kq = { maDon: don.maDon, soTien: don.soTien, maGiaoDich: 'X1', ketQua: '00' };
      kq.chuKy = thanhToan.kyThamSo(kq);
      assert.equal((await mt.api().get('/api/cong-mo-phong/kiem-tra')).status, 404);
      assert.equal((await mt.api().post('/api/cong-mo-phong/xac-nhan').send({})).status, 404);
      assert.equal((await mt.api().get('/api/thanh-toan/ipn').query(kq)).status, 404);
      assert.equal((await mt.api().get('/api/thanh-toan/ket-qua').query(kq).redirects(0)).status, 404);
      assert.equal((await trangThai(nc.id)).soDu, 0);
      assert.equal((await donTrongDb(don.maDon)).trang_thai, 'cho_thanh_toan');
    });

    it('phòng thủ nhiều lớp: kết quả ký HMAC đúng khóa vẫn KHÔNG cộng giờ cho đơn của cổng sepay (hàm dịch vụ trả mã 01)', async () => {
      const nc = await mt.taoNguoiChoi();
      const don = await taoDon(nc, goi[0].id);
      const thanhToan = require('../src/services/thanh-toan');
      const kq = { maDon: don.maDon, soTien: don.soTien, maGiaoDich: 'X2', ketQua: '00' };
      kq.chuKy = thanhToan.kyThamSo(kq);
      assert.equal((await thanhToan.xuLyKetQua(kq)).ma, '01');
      assert.equal((await trangThai(nc.id)).soDu, 0);
      assert.equal((await donTrongDb(don.maDon)).trang_thai, 'cho_thanh_toan');
    });
  });

  describe('AC-1 xác thực webhook', () => {
    it('thiếu/sai API key -> 401, không đổi số dư, không đổi đơn, ghi nhật ký cảnh báo', async () => {
      const nc = await mt.taoNguoiChoi();
      const don = await taoDon(nc, goi[0].id);
      const truoc = await demNhatKy('thanh_toan_webhook_sai_khoa');
      const cacCa = {
        'không có header': null,
        'khóa sai hoàn toàn': 'Apikey khoa-khac-hoan-toan',
        'khóa là TIỀN TỐ của khóa thật': `Apikey ${KHOA_SEPAY.slice(0, 12)}`,
        'khóa thật + ký tự thừa': `Apikey ${KHOA_SEPAY}x`,
        'khóa thật bỏ ký tự cuối': `Apikey ${KHOA_SEPAY.slice(0, -1)}`,
        'sai kiểu Bearer': `Bearer ${KHOA_SEPAY}`,
        'chỉ có chữ Apikey': 'Apikey',
        'Apikey rỗng': 'Apikey ',
        'khóa không kèm Apikey': KHOA_SEPAY,
        'khóa viết hoa': `Apikey ${KHOA_SEPAY.toUpperCase()}`,
      };
      for (const [ten, tieuDe] of Object.entries(cacCa)) {
        const res = await guiWebhook(giaoDich(don), tieuDe);
        assert.equal(res.status, 401, ten);
        assert.notEqual(res.body.success, true, ten);
      }
      assert.equal((await trangThai(nc.id)).soDu, 0);
      assert.equal((await donTrongDb(don.maDon)).trang_thai, 'cho_thanh_toan');
      // 40 lần sai khóa nữa từ cùng IP: nhật ký chỉ ghi 1 dòng mỗi IP mỗi phút (chống làm đầy nhật ký)
      await Promise.all(Array.from({ length: 40 }, () => guiWebhook(giaoDich(don), 'Apikey sai')));
      assert.equal((await demNhatKy('thanh_toan_webhook_sai_khoa')) - truoc, 1);
      assert.equal((await db.mot("SELECT muc_do FROM nhat_ky WHERE hanh_dong = 'thanh_toan_webhook_sai_khoa' ORDER BY id DESC LIMIT 1")).muc_do, 'canh_bao');
    });

    it('khóa đúng nhưng nội dung gửi rác (không phải JSON object, thiếu id/số tiền) -> 400, không 500, không cộng giờ', async () => {
      const nc = await mt.taoNguoiChoi();
      const don = await taoDon(nc, goi[0].id);
      const xau = [
        {},
        { ...giaoDich(don), id: undefined },
        { ...giaoDich(don), transferAmount: 'abc' },
        { ...giaoDich(don), transferAmount: 1.5 },
        { ...giaoDich(don), transferAmount: -5 },
        { ...giaoDich(don), id: { $gt: 0 } },
        { ...giaoDich(don), content: { x: 1 } },
      ];
      for (const [i, body] of xau.entries()) {
        const res = await guiWebhook(body);
        assert.equal(res.status, 400, `ca ${i}`);
      }
      const chuoi = await mt.api().post('/api/thanh-toan/sepay-webhook').set('Authorization', `Apikey ${KHOA_SEPAY}`).set('Content-Type', 'text/plain').send('khong phai json');
      assert.equal(chuoi.status, 400);
      assert.equal((await trangThai(nc.id)).soDu, 0);
    });
  });

  describe('AC-2 thanh toán thành công', () => {
    it('webhook hợp lệ cho từng gói -> 200 {success:true}, đơn da_thanh_toan, cộng đúng số_phút×60, đúng 1 dòng sổ cái, lưu id SePay', async () => {
      for (const g of goi) {
        const nc = await mt.taoNguoiChoi();
        const don = await taoDon(nc, g.id);
        const gd = giaoDich(don);
        const res = await guiWebhook(gd);
        assert.equal(res.status, 200);
        assert.deepEqual(res.body, { success: true });
        const dong = await donTrongDb(don.maDon);
        assert.equal(dong.trang_thai, 'da_thanh_toan');
        assert.equal(dong.ma_giao_dich_cong, String(gd.id));
        assert.ok(dong.thanh_toan_luc);
        assert.equal(dong.can_xem_xet, 0);
        const tt = await trangThai(nc.id);
        assert.equal(tt.soDu, g.soPhut * 60);
        assert.equal(tt.soDongNap, 1);
        assert.equal(tt.tongSoCai, tt.soDu);
        const sc = await db.mot("SELECT so_giay, so_du_sau, don_hang_id FROM so_cai_gio WHERE nguoi_dung_id = ? AND loai = 'nap'", [nc.id]);
        assert.equal(sc.don_hang_id, dong.id);
        assert.equal(sc.so_giay, g.soPhut * 60);
        assert.ok(await db.mot("SELECT id FROM nhat_ky WHERE hanh_dong = 'thanh_toan_thanh_cong' AND nguoi_dung_id = ?", [nc.id]));
        // trang QR hỏi lại -> thấy đã thanh toán
        const xem = await mt.api().get(`/api/thanh-toan/don/${don.maDon}`).set(bearer(nc));
        assert.equal(xem.body.don.trang_thai, 'da_thanh_toan');
      }
    });

    it('mã đơn nằm ở trường code, hoặc lẫn trong content (chữ thường, có chữ khác xung quanh) -> vẫn nhận đúng đơn', async () => {
      const nc = await mt.taoNguoiChoi();
      const don1 = await taoDon(nc, goi[0].id);
      assert.equal((await guiWebhook(giaoDich(don1, { code: don1.maDon, content: 'khong co ma' }))).status, 200);
      assert.equal((await donTrongDb(don1.maDon)).trang_thai, 'da_thanh_toan');
      const don2 = await taoDon(nc, goi[0].id);
      assert.equal((await guiWebhook(giaoDich(don2, { content: `MBVCB.123456.${don2.maDon.toLowerCase()}.CT tu NGUYEN VAN A` }))).status, 200);
      assert.equal((await donTrongDb(don2.maDon)).trang_thai, 'da_thanh_toan');
      assert.equal((await trangThai(nc.id)).soDongNap, 2);
    });
  });

  describe('AC-3 chỉ cộng một lần', () => {
    it('cùng 1 webhook gửi 5 lần liên tiếp -> cộng 1 lần, các lần sau vẫn trả 200 success', async () => {
      const nc = await mt.taoNguoiChoi();
      const don = await taoDon(nc, goi[1].id);
      const gd = giaoDich(don);
      for (let i = 0; i < 5; i++) {
        const res = await guiWebhook(gd);
        assert.equal(res.status, 200);
        assert.deepEqual(res.body, { success: true });
      }
      const tt = await trangThai(nc.id);
      assert.equal(tt.soDu, goi[1].soPhut * 60);
      assert.equal(tt.soDongNap, 1);
    });

    it('10 webhook ĐỒNG THỜI cùng 1 giao dịch -> cộng 1 lần, sổ cái khớp số dư', async () => {
      const nc = await mt.taoNguoiChoi();
      const don = await taoDon(nc, goi[2].id);
      const gd = giaoDich(don);
      const tatCa = await Promise.all(Array.from({ length: 10 }, () => guiWebhook(gd)));
      tatCa.forEach((r) => {
        assert.equal(r.status, 200);
        assert.deepEqual(r.body, { success: true });
      });
      const tt = await trangThai(nc.id);
      assert.equal(tt.soDu, goi[2].soPhut * 60);
      assert.equal(tt.soDongNap, 1);
      assert.equal(tt.tongSoCai, tt.soDu);
    });

    it('2 giao dịch KHÁC id cùng trả 1 đơn (chuyển khoản 2 lần) đồng thời -> chỉ cộng 1 lần, lần thừa được ghi nhật ký để hoàn tiền', async () => {
      const nc = await mt.taoNguoiChoi();
      const don = await taoDon(nc, goi[0].id);
      const truoc = await demNhatKy('thanh_toan_trung_don');
      const tatCa = await Promise.all([guiWebhook(giaoDich(don)), guiWebhook(giaoDich(don)), guiWebhook(giaoDich(don))]);
      tatCa.forEach((r) => assert.equal(r.status, 200));
      const tt = await trangThai(nc.id);
      assert.equal(tt.soDu, goi[0].soPhut * 60);
      assert.equal(tt.soDongNap, 1);
      assert.equal((await demNhatKy('thanh_toan_trung_don')) - truoc, 2);
    });

    it('CÙNG 1 id SePay nhưng mã đơn khác (2 đơn) đồng thời -> UNIQUE chặn: chỉ 1 đơn được cộng', async () => {
      const nc = await mt.taoNguoiChoi();
      const don1 = await taoDon(nc, goi[0].id);
      const don2 = await taoDon(nc, goi[0].id);
      const gd1 = giaoDich(don1);
      const gd2 = giaoDich(don2, { id: gd1.id });
      const tatCa = await Promise.all([guiWebhook(gd1), guiWebhook(gd2)]);
      tatCa.forEach((r) => assert.equal(r.status, 200));
      const daTra = [await donTrongDb(don1.maDon), await donTrongDb(don2.maDon)].filter((d) => d.trang_thai === 'da_thanh_toan');
      assert.equal(daTra.length, 1);
      assert.equal((await trangThai(nc.id)).soDongNap, 1);
    });

    it('bất biến: 30 đơn ngẫu nhiên, mỗi giao dịch gửi lặp 1-5 lần xen kẽ -> tổng cộng = tổng giá trị đã trả, sổ cái khớp từng người', async () => {
      const nc = await mt.taoNguoiChoi();
      const cacDon = [];
      let mongDoi = 0;
      for (let i = 0; i < 30; i++) {
        const g = goi[crypto.randomInt(goi.length)];
        cacDon.push({ don: await taoDon(nc, g.id), g });
        mongDoi += g.soPhut * 60;
      }
      const luot = [];
      for (const { don } of cacDon) {
        const gd = giaoDich(don);
        const lan = 1 + crypto.randomInt(5);
        for (let k = 0; k < lan; k++) luot.push(gd);
      }
      luot.sort(() => crypto.randomInt(3) - 1);
      const tatCa = await Promise.all(luot.map((gd) => guiWebhook(gd)));
      tatCa.forEach((r) => assert.equal(r.status, 200));
      const tt = await trangThai(nc.id);
      assert.equal(tt.soDu, mongDoi);
      assert.equal(tt.soDongNap, 30);
      assert.equal(tt.tongSoCai, tt.soDu);
      const [{ khacNhau }] = await db.query("SELECT COUNT(DISTINCT so_du_sau) AS khacNhau FROM so_cai_gio WHERE nguoi_dung_id = ? AND loai = 'nap'", [nc.id]);
      assert.equal(khacNhau, 30);
    });
  });

  describe('AC-4 sai số tiền', () => {
    it('thiếu/thừa/0 đồng -> 200 cho SePay, KHÔNG cộng giờ, đơn gắn cờ cần xem xét, có nhật ký; trả đủ sau đó vẫn cộng', async () => {
      const nc = await mt.taoNguoiChoi();
      const don = await taoDon(nc, goi[1].id);
      const truoc = await demNhatKy('thanh_toan_sai_so_tien');
      for (const soTien of [don.soTien - 1, don.soTien + 1, 1, 0, don.soTien * 10]) {
        const res = await guiWebhook(giaoDich(don, { transferAmount: soTien }));
        assert.equal(res.status, 200, `soTien=${soTien}`);
        assert.deepEqual(res.body, { success: true });
      }
      const dong = await donTrongDb(don.maDon);
      assert.equal(dong.trang_thai, 'cho_thanh_toan');
      assert.equal(dong.can_xem_xet, 1);
      assert.equal(dong.ma_giao_dich_cong, null);
      assert.equal((await trangThai(nc.id)).soDu, 0);
      assert.equal((await trangThai(nc.id)).soDongNap, 0);
      assert.equal((await demNhatKy('thanh_toan_sai_so_tien')) - truoc, 5);
      assert.equal((await guiWebhook(giaoDich(don))).status, 200);
      const sau = await donTrongDb(don.maDon);
      assert.equal(sau.trang_thai, 'da_thanh_toan');
      assert.equal(sau.can_xem_xet, 0);
      assert.equal((await trangThai(nc.id)).soDu, goi[1].soPhut * 60);
    });
  });

  describe('AC-5 không phải tiền vào / không rõ đơn', () => {
    it('transferType=out đúng mã đơn + đúng tiền -> 200, không cộng', async () => {
      const nc = await mt.taoNguoiChoi();
      const don = await taoDon(nc, goi[0].id);
      for (const loai of ['out', 'OUT', '', null, 'in ']) {
        assert.equal((await guiWebhook(giaoDich(don, { transferType: loai }))).status, 200, String(loai));
      }
      assert.equal((await trangThai(nc.id)).soDu, 0);
      assert.equal((await donTrongDb(don.maDon)).trang_thai, 'cho_thanh_toan');
    });

    it('mã đơn lạ / không có mã / SQL injection -> 200, không cộng cho ai, ghi nhật ký; đơn khác không bị đụng', async () => {
      const nc = await mt.taoNguoiChoi();
      const don = await taoDon(nc, goi[0].id);
      const truoc = await demNhatKy('thanh_toan_khong_ro_don');
      const noiDung = ['CG0000000000000AAAAAA chuyen tien', 'chuyen tien an trua', "x'; DROP TABLE don_hang; --", '', `${don.maDon.slice(0, -1)}`];
      for (const content of noiDung) {
        assert.equal((await guiWebhook(giaoDich(don, { content, code: null }))).status, 200, content);
      }
      assert.equal((await demNhatKy('thanh_toan_khong_ro_don')) - truoc, noiDung.length);
      assert.equal((await trangThai(nc.id)).soDu, 0);
      assert.ok((await db.mot('SELECT COUNT(*) AS so FROM don_hang')).so > 0);
    });
  });

  describe('Đơn hết hạn nhưng tiền đã về', () => {
    it('đơn het_han + đúng số tiền -> vẫn cộng giờ (tiền thật đã nhận) và ghi nhật ký', async () => {
      const nc = await mt.taoNguoiChoi();
      const don = await taoDon(nc, goi[0].id);
      await db.query("UPDATE don_hang SET trang_thai = 'het_han' WHERE ma_don = ?", [don.maDon]);
      const truoc = await demNhatKy('thanh_toan_don_het_han');
      assert.equal((await guiWebhook(giaoDich(don))).status, 200);
      assert.equal((await donTrongDb(don.maDon)).trang_thai, 'da_thanh_toan');
      assert.equal((await trangThai(nc.id)).soDu, goi[0].soPhut * 60);
      assert.equal((await trangThai(nc.id)).soDongNap, 1);
      assert.equal((await demNhatKy('thanh_toan_don_het_han')) - truoc, 1);
    });

    it('đơn that_bai (không phải hết hạn) + tiền về -> KHÔNG tự cộng, gắn cờ cho admin', async () => {
      const nc = await mt.taoNguoiChoi();
      const don = await taoDon(nc, goi[0].id);
      await db.query("UPDATE don_hang SET trang_thai = 'that_bai' WHERE ma_don = ?", [don.maDon]);
      assert.equal((await guiWebhook(giaoDich(don))).status, 200);
      assert.equal((await donTrongDb(don.maDon)).trang_thai, 'that_bai');
      assert.equal((await donTrongDb(don.maDon)).can_xem_xet, 1);
      assert.equal((await trangThai(nc.id)).soDu, 0);
    });
  });

  describe('Admin: danh sách + xác nhận tay đã nhận tiền', () => {
    it('danh sách đơn hiện cổng, mã giao dịch SePay và cờ cần xem xét', async () => {
      const nc = await mt.taoNguoiChoi();
      const don = await taoDon(nc, goi[0].id);
      const gd = giaoDich(don);
      await guiWebhook(gd);
      const sai = await taoDon(nc, goi[1].id);
      await guiWebhook(giaoDich(sai, { transferAmount: 5 }));
      const ds = (await ad('get', '/api/admin/don-hang?soDong=100')).body.donHang;
      const dong = ds.find((d) => d.ma_don === don.maDon);
      assert.equal(dong.cong_thanh_toan, 'sepay');
      assert.equal(dong.ma_giao_dich_cong, String(gd.id));
      assert.equal(ds.find((d) => d.ma_don === sai.maDon).can_xem_xet, 1);
    });

    it('admin xác nhận tay đơn chờ -> cộng giờ 1 lần, ghi nhật ký có admin; gọi lại -> 409, không cộng thêm', async () => {
      const nc = await mt.taoNguoiChoi();
      const don = await taoDon(nc, goi[0].id);
      const truoc = await demNhatKy('admin_xac_nhan_don');
      const res = await ad('post', `/api/admin/don-hang/${don.maDon}/xac-nhan-da-nhan-tien`).send({ ghiChu: 'Mất webhook, đã đối chiếu sao kê', maGiaoDichNganHang: 'FT26356000123' });
      assert.equal(res.status, 200, JSON.stringify(res.body));
      assert.equal((await donTrongDb(don.maDon)).trang_thai, 'da_thanh_toan');
      assert.equal((await donTrongDb(don.maDon)).ma_giao_dich_cong, 'FT26356000123');
      assert.equal((await trangThai(nc.id)).soDu, goi[0].soPhut * 60);
      assert.equal((await demNhatKy('admin_xac_nhan_don')) - truoc, 1);
      const nk = await db.mot("SELECT nguoi_dung_id, chi_tiet FROM nhat_ky WHERE hanh_dong = 'admin_xac_nhan_don' ORDER BY id DESC LIMIT 1");
      assert.ok(nk.nguoi_dung_id);
      assert.ok(nk.chi_tiet.includes(don.maDon));
      assert.ok(nk.chi_tiet.includes('FT26356000123'), 'nhật ký phải ghi mã giao dịch ngân hàng');
      const lai = await ad('post', `/api/admin/don-hang/${don.maDon}/xac-nhan-da-nhan-tien`).send({ maGiaoDichNganHang: 'FT26356000999' });
      assert.equal(lai.status, 409);
      assert.equal((await trangThai(nc.id)).soDongNap, 1);
      // webhook thật đến muộn sau khi admin đã xác nhận -> không cộng lần 2
      assert.equal((await guiWebhook(giaoDich(don))).status, 200);
      assert.equal((await trangThai(nc.id)).soDongNap, 1);
    });

    it('admin xác nhận tay 5 lần đồng thời -> cộng đúng 1 lần', async () => {
      const nc = await mt.taoNguoiChoi();
      const don = await taoDon(nc, goi[0].id);
      const tatCa = await Promise.all(Array.from({ length: 5 }, () => ad('post', `/api/admin/don-hang/${don.maDon}/xac-nhan-da-nhan-tien`).send({ maGiaoDichNganHang: 'FT26356000555' })));
      assert.equal(tatCa.filter((r) => r.status === 200).length, 1);
      assert.equal(tatCa.filter((r) => r.status === 409).length, 4);
      assert.equal((await trangThai(nc.id)).soDongNap, 1);
    });

    it('người chơi (kể cả chủ đơn) và khách không xác nhận tay được: 403/401, không cộng; đơn không tồn tại -> 404', async () => {
      const nc = await mt.taoNguoiChoi();
      const don = await taoDon(nc, goi[0].id);
      const duong = `/api/admin/don-hang/${don.maDon}/xac-nhan-da-nhan-tien`;
      assert.equal((await mt.api().post(duong).set(bearer(nc)).send({})).status, 403);
      assert.equal((await mt.api().post(duong).send({})).status, 401);
      assert.equal((await trangThai(nc.id)).soDu, 0);
      assert.equal((await ad('post', '/api/admin/don-hang/CG0000000000000AAAAAA/xac-nhan-da-nhan-tien').send({ maGiaoDichNganHang: 'FT26356000777' })).status, 404);
    });
  });

  describe('Vòng sửa 1 (SEC-T-01)', () => {
    it('M2: đơn hết hạn 1 giờ + đúng tiền + gói không đổi -> cộng; hết hạn 25 giờ -> KHÔNG cộng, gắn cờ, 200', async () => {
      const nc = await mt.taoNguoiChoi();
      const gan = await taoDon(nc, goi[0].id);
      await db.query("UPDATE don_hang SET trang_thai = 'het_han', tao_luc = NOW() - INTERVAL 75 MINUTE WHERE ma_don = ?", [gan.maDon]);
      assert.equal((await guiWebhook(giaoDich(gan))).status, 200);
      assert.equal((await donTrongDb(gan.maDon)).trang_thai, 'da_thanh_toan');
      const xa = await taoDon(nc, goi[0].id);
      await db.query("UPDATE don_hang SET trang_thai = 'het_han', tao_luc = NOW() - INTERVAL 25 HOUR - INTERVAL 20 MINUTE WHERE ma_don = ?", [xa.maDon]);
      assert.equal((await guiWebhook(giaoDich(xa))).status, 200);
      const dong = await donTrongDb(xa.maDon);
      assert.equal(dong.trang_thai, 'het_han');
      assert.equal(dong.can_xem_xet, 1);
      assert.equal((await trangThai(nc.id)).soDongNap, 1);
    });

    it('M2: kể cả khi cron chưa đổi trạng thái (vẫn cho_thanh_toan nhưng đã quá hạn + 24 giờ) -> không cộng, gắn cờ', async () => {
      const nc = await mt.taoNguoiChoi();
      const don = await taoDon(nc, goi[0].id);
      await db.query('UPDATE don_hang SET tao_luc = NOW() - INTERVAL 3 DAY WHERE ma_don = ?', [don.maDon]);
      assert.equal((await guiWebhook(giaoDich(don))).status, 200);
      assert.equal((await donTrongDb(don.maDon)).trang_thai, 'cho_thanh_toan');
      assert.equal((await donTrongDb(don.maDon)).can_xem_xet, 1);
      assert.equal((await trangThai(nc.id)).soDu, 0);
    });

    it('M2: đơn hết hạn (trong 24 giờ) nhưng gói đã đổi giá hoặc ngừng bán -> không cộng, gắn cờ; gói giữ nguyên -> cộng', async () => {
      const g = (await ad('post', '/api/admin/goi-gio').send({ ten: 'Gói Thử M2', soPhut: 10, giaVnd: 5000, moTa: 'x', noiBat: false, trangThai: 'dang_ban' })).body.id;
      const form = (rieng) => ({ ten: 'Gói Thử M2', soPhut: 10, giaVnd: 5000, moTa: 'x', noiBat: false, trangThai: 'dang_ban', ...rieng });
      const ca = async (suaGoi) => {
        await ad('put', `/api/admin/goi-gio/${g}`).send(form({}));
        const nc = await mt.taoNguoiChoi();
        const don = await taoDon(nc, g);
        await db.query("UPDATE don_hang SET trang_thai = 'het_han', tao_luc = NOW() - INTERVAL 1 HOUR WHERE ma_don = ?", [don.maDon]);
        await ad('put', `/api/admin/goi-gio/${g}`).send(form(suaGoi));
        await guiWebhook(giaoDich(don));
        return { dong: await donTrongDb(don.maDon), soDu: (await trangThai(nc.id)).soDu };
      };
      const doiGia = await ca({ giaVnd: 9000 });
      assert.equal(doiGia.dong.trang_thai, 'het_han');
      assert.equal(doiGia.dong.can_xem_xet, 1);
      assert.equal(doiGia.soDu, 0);
      const ngung = await ca({ trangThai: 'ngung_ban' });
      assert.equal(ngung.dong.can_xem_xet, 1);
      assert.equal(ngung.soDu, 0);
      const nguyen = await ca({});
      assert.equal(nguyen.dong.trang_thai, 'da_thanh_toan');
      assert.equal(nguyen.soDu, 600);
    });

    it('L1: id SePay viết kèm số 0 đứng đầu là CÙNG giao dịch -> không cộng cho đơn thứ hai; id chứa chữ -> 400', async () => {
      const a = await mt.taoNguoiChoi();
      const c = await mt.taoNguoiChoi();
      const dA = await taoDon(a, goi[0].id);
      const dC = await taoDon(c, goi[0].id);
      const g1 = giaoDich(dA);
      assert.equal((await guiWebhook(g1)).status, 200);
      assert.equal((await guiWebhook(giaoDich(dC, { id: `000${g1.id}` }))).status, 200);
      assert.equal((await donTrongDb(dC.maDon)).trang_thai, 'cho_thanh_toan');
      assert.equal((await trangThai(c.id)).soDu, 0);
      assert.equal((await donTrongDb(dA.maDon)).ma_giao_dich_cong, String(g1.id));
      assert.equal((await guiWebhook(giaoDich(dC, { id: `${g1.id}abc` }))).status, 400);
      assert.equal((await guiWebhook(giaoDich(dC, { id: '1e5' }))).status, 400);
    });

    it('L1: id có số 0 đứng đầu gửi lần đầu được lưu ở dạng chuẩn (không số 0)', async () => {
      const a = await mt.taoNguoiChoi();
      const don = await taoDon(a, goi[0].id);
      const gd = giaoDich(don);
      assert.equal((await guiWebhook({ ...gd, id: `00${gd.id}` })).status, 200);
      assert.equal((await donTrongDb(don.maDon)).ma_giao_dich_cong, String(gd.id));
    });

    it('L3: nhật ký không lưu nguyên nội dung chuyển khoản: cắt 40 ký tự, che dãy số từ 6 chữ số', async () => {
      const nc = await mt.taoNguoiChoi();
      const don = await taoDon(nc, goi[0].id);
      await guiWebhook(giaoDich(don, { content: 'NGUYEN VAN A 0912345678 chuyen tien an trua cho ca nha nhe 1234567890', code: null, transferAmount: 123000 }));
      const khongRo = await db.mot("SELECT chi_tiet FROM nhat_ky WHERE hanh_dong = 'thanh_toan_khong_ro_don' ORDER BY id DESC LIMIT 1");
      const ct = JSON.parse(khongRo.chi_tiet);
      assert.ok(!khongRo.chi_tiet.includes('0912345678'));
      assert.ok(!khongRo.chi_tiet.includes('1234567890'));
      assert.ok(ct.noiDung.length <= 40, ct.noiDung);
      assert.ok(ct.noiDung.startsWith('NGUYEN VAN A '));
      assert.equal(ct.soTien, 123000);
      assert.ok(ct.sepayId);
      // đơn khớp mã nhưng sai tiền: vẫn ghi mã đơn đầy đủ, nội dung đã che
      await guiWebhook(giaoDich(don, { content: `${don.maDon} SDT 0987654321`, transferAmount: 1 }));
      const saiTien = await db.mot("SELECT chi_tiet FROM nhat_ky WHERE hanh_dong = 'thanh_toan_sai_so_tien' ORDER BY id DESC LIMIT 1");
      assert.ok(saiTien.chi_tiet.includes(don.maDon));
      assert.ok(!saiTien.chi_tiet.includes('0987654321'));
    });

    it('L4: xác nhận tay bắt buộc mã giao dịch ngân hàng 4-64 ký tự hợp lệ; thiếu/ngắn/dài/ký tự lạ -> 400, không cộng', async () => {
      const nc = await mt.taoNguoiChoi();
      const don = await taoDon(nc, goi[0].id);
      const duong = `/api/admin/don-hang/${don.maDon}/xac-nhan-da-nhan-tien`;
      for (const maGiaoDichNganHang of [undefined, '', 'abc', 'a'.repeat(65), 'FT 123 456', "FT1';--", 12345678, ['FT123456']]) {
        assert.equal((await ad('post', duong).send({ maGiaoDichNganHang })).status, 400, JSON.stringify(maGiaoDichNganHang));
      }
      assert.equal((await trangThai(nc.id)).soDu, 0);
      assert.equal((await ad('post', duong).send({ maGiaoDichNganHang: 'abcd' })).status, 200);
      assert.equal((await ad('get', '/api/admin/don-hang?soDong=100')).body.donHang.find((d) => d.ma_don === don.maDon).ma_giao_dich_cong, 'abcd');
    });

    it('L4: một mã giao dịch ngân hàng chỉ dùng được cho 1 đơn (đơn thứ hai -> 409, không cộng); trùng với id SePay đã cộng cũng bị chặn', async () => {
      const a = await mt.taoNguoiChoi();
      const b = await mt.taoNguoiChoi();
      const dA = await taoDon(a, goi[0].id);
      const dB = await taoDon(b, goi[0].id);
      const ma = { maGiaoDichNganHang: 'FT26356009001' };
      assert.equal((await ad('post', `/api/admin/don-hang/${dA.maDon}/xac-nhan-da-nhan-tien`).send(ma)).status, 200);
      assert.equal((await ad('post', `/api/admin/don-hang/${dB.maDon}/xac-nhan-da-nhan-tien`).send(ma)).status, 409);
      assert.equal((await trangThai(b.id)).soDu, 0);
      assert.equal((await donTrongDb(dB.maDon)).trang_thai, 'cho_thanh_toan');
      // id SePay đã dùng để cộng đơn khác
      const c = await mt.taoNguoiChoi();
      const dC = await taoDon(c, goi[0].id);
      const dD = await taoDon(c, goi[0].id);
      await guiWebhook(giaoDich(dC));
      const idDaDung = (await donTrongDb(dC.maDon)).ma_giao_dich_cong;
      assert.equal((await ad('post', `/api/admin/don-hang/${dD.maDon}/xac-nhan-da-nhan-tien`).send({ maGiaoDichNganHang: idDaDung })).status, 409);
      assert.equal((await trangThai(c.id)).soDongNap, 1);
    });
  });

  describe('Cấu hình', () => {
    const goiConfig = (moiTruong) => {
      const env = { ...process.env, ...moiTruong };
      try {
        execFileSync(process.execPath, ['-e', "require('./src/config')"], { cwd: path.join(__dirname, '..'), env, stdio: 'pipe' });
        return null;
      } catch (err) {
        return String(err.stderr);
      }
    };
    it('CONG_THANH_TOAN=sepay thiếu bất kỳ biến nào trong 4 biến -> từ chối khởi động, nêu đúng tên biến', () => {
      for (const ten of ['SEPAY_API_KEY', 'NGAN_HANG', 'SO_TAI_KHOAN', 'TEN_TAI_KHOAN']) {
        const loi = goiConfig({ [ten]: '' });
        assert.ok(loi && loi.includes(ten), `thiếu ${ten} phải báo lỗi, nhận: ${loi}`);
      }
      assert.equal(goiConfig({}), null, 'đủ biến thì khởi động được');
    });
    it('giá trị CONG_THANH_TOAN lạ -> từ chối khởi động; số tài khoản chứa ký tự lạ -> từ chối', () => {
      assert.ok(goiConfig({ CONG_THANH_TOAN: 'vnpay' }));
      assert.ok(goiConfig({ SO_TAI_KHOAN: '123&amount=1' }));
    });
  });

  describe('BR-02 bất biến sổ cái sau toàn bộ bài', () => {
    it('mọi người dùng: tổng sổ cái = số dư; mỗi đơn đã thanh toán có đúng 1 dòng nap; một id SePay không xuất hiện ở 2 đơn', async () => {
      const lech = await db.query(
        `SELECT nd.id FROM nguoi_dung nd LEFT JOIN so_cai_gio sc ON sc.nguoi_dung_id = nd.id
         GROUP BY nd.id, nd.so_du_giay HAVING nd.so_du_giay <> COALESCE(SUM(sc.so_giay), 0)`
      );
      assert.deepEqual(lech, []);
      const daTraKhongNap = await db.query(
        "SELECT d.ma_don FROM don_hang d LEFT JOIN so_cai_gio sc ON sc.don_hang_id = d.id AND sc.loai = 'nap' WHERE d.trang_thai = 'da_thanh_toan' GROUP BY d.id, d.ma_don HAVING COUNT(sc.id) <> 1"
      );
      assert.deepEqual(daTraKhongNap, []);
      const trung = await db.query("SELECT ma_giao_dich_cong FROM don_hang WHERE cong_thanh_toan = 'sepay' AND ma_giao_dich_cong IS NOT NULL GROUP BY ma_giao_dich_cong HAVING COUNT(*) > 1");
      assert.deepEqual(trung, []);
    });
  });
});
