// E2E cổng SePay: mua gói -> trang QR -> (giả lập SePay gọi webhook) -> trang tự chuyển sang "Thanh toán thành công".
// Kèm: axe 0 vi phạm (máy tính + điện thoại), không lỗi console / 5xx, các trạng thái hết hạn / không tìm thấy.
// Ảnh QR thật nằm ở qr.sepay.vn (cần Internet) -> chặn request và trả ảnh giả để bài test không phụ thuộc mạng.
const { test, expect } = require('@playwright/test');
const { AxeBuilder } = require('@axe-core/playwright');

const KHOA_SEPAY = 'sepay-khoa-e2e-0123456789abcdef';
process.env.CONG_THANH_TOAN = 'sepay';
process.env.SEPAY_API_KEY = KHOA_SEPAY;
process.env.NGAN_HANG = 'MBBank';
process.env.SO_TAI_KHOAN = '0123456789';
process.env.TEN_TAI_KHOAN = 'CONG TY CLOUD GAMING';

const mt = require('../helpers/moi-truong');

const QR_GIA = '<svg xmlns="http://www.w3.org/2000/svg" width="276" height="276"><rect width="276" height="276" fill="#fff"/><rect x="30" y="30" width="60" height="60" fill="#000"/></svg>';
let db;
let goi;
let dem = 0;

test.beforeAll(async () => {
  test.setTimeout(300_000);
  await mt.batDau();
  db = require('../../src/db/pool');
  goi = (await mt.api().get('/api/goi-gio')).body.goiGio;
});
test.afterAll(() => mt.ketThuc());

function theoDoiLoi(page, ds) {
  page.on('console', (m) => { if (m.type() === 'error') ds.push(`console: ${m.text()}`); });
  page.on('pageerror', (e) => ds.push(`pageerror: ${e.message}`));
  page.on('response', (r) => { if (r.status() >= 500) ds.push(`http ${r.status()} ${r.url()}`); });
}

async function dangNhapMoi(page) {
  const nc = await mt.taoNguoiChoi();
  await page.route('https://qr.sepay.vn/**', (route) => route.fulfill({ status: 200, contentType: 'image/svg+xml', body: QR_GIA }));
  await page.goto(`${mt.layDiaChi()}/dang-nhap.html`);
  await page.fill('#email', nc.email);
  await page.fill('#mat-khau', 'Matkhau123');
  await page.click('button[type=submit]');
  await page.waitForURL((u) => !u.pathname.includes('dang-nhap'));
  return nc;
}

async function dangNhap(page, email, matKhau) {
  await page.goto(`${mt.layDiaChi()}/dang-nhap.html`);
  await page.fill('#email', email);
  await page.fill('#mat-khau', matKhau);
  await page.click('button[type=submit]');
  await page.waitForURL((u) => !u.pathname.includes('dang-nhap'));
}

async function axeSach(page) {
  const kq = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  return kq.violations.map((v) => `${v.id} (${v.impact}) x${v.nodes.length} – ${v.nodes[0].target.join(' ')}`);
}

async function guiWebhook(maDon, soTien) {
  dem += 1;
  return mt.api().post('/api/thanh-toan/sepay-webhook').set('Authorization', `Apikey ${KHOA_SEPAY}`).send({
    id: Date.now() * 10 + dem, transferType: 'in', transferAmount: soTien, content: `${maDon} chuyen tien`, code: null, gateway: 'MBBank',
  });
}

test('admin: đơn chuyển khoản chờ có nút xác nhận tay; bấm -> cộng giờ, đơn thành đã thanh toán; axe 0 vi phạm', async ({ page }) => {
  const loi = [];
  theoDoiLoi(page, loi);
  const nc = await mt.taoNguoiChoi();
  const tao = await mt.api().post('/api/thanh-toan/tao-don').set('Authorization', `Bearer ${nc.token}`).send({ goiId: goi[0].id });
  const maDon = tao.body.maDon;
  await dangNhap(page, mt.TAI_KHOAN.admin.email, mt.TAI_KHOAN.admin.matKhau);
  await page.goto(`${mt.layDiaChi()}/admin.html#don-hang`);
  const dong = page.getByRole('row').filter({ hasText: maDon });
  await expect(dong).toContainText('QR SePay');
  expect(await axeSach(page), 'axe admin đơn hàng').toEqual([]);
  await dong.getByRole('button', { name: 'Xác nhận đã nhận tiền' }).click();
  await page.getByLabel(/Mã giao dịch ngân hàng/).fill('FT26356000042');
  await page.getByLabel(/Ghi chú/).fill('Đã đối chiếu sao kê');
  await page.getByRole('button', { name: 'Xác nhận và cộng giờ' }).click();
  await expect(page.getByRole('row').filter({ hasText: maDon })).toContainText('Đã thanh toán');
  expect((await db.mot('SELECT so_du_giay FROM nguoi_dung WHERE id = ?', [nc.id])).so_du_giay).toBe(goi[0].soPhut * 60);
  await expect(page.getByRole('row').filter({ hasText: maDon }).getByRole('button', { name: 'Xác nhận đã nhận tiền' })).toHaveCount(0);
  expect(loi, loi.join('\n')).toEqual([]);
});

const KICH_THUOC = { 'may-tinh': { width: 1280, height: 800 }, 'dien-thoai': { width: 375, height: 812 } };

for (const [ten, viewport] of Object.entries(KICH_THUOC)) {
  test.describe(`QR SePay – ${ten}`, () => {
    test.use({ viewport });

    test('mua gói -> trang QR đúng thông tin -> webhook -> tự chuyển trang thành công; axe 0 vi phạm', async ({ page }) => {
      const loi = [];
      theoDoiLoi(page, loi);
      const nc = await dangNhapMoi(page);

      await page.goto(`${mt.layDiaChi()}/goi-gio.html`);
      await expect(page.locator('#luoi-goi button').first()).toBeVisible();
      await expect(page.locator('#ghi-chu-mo-phong')).toBeHidden(); // cổng thật: không còn nhãn "mô phỏng"
      await page.locator('#luoi-goi button').first().click();
      await page.waitForURL(/thanh-toan-qr\.html\?maDon=CG\d+[0-9A-F]{6}$/);
      const maDon = new URL(page.url()).searchParams.get('maDon');

      // Trạng thái có dữ liệu: QR + số tiền + tài khoản + nội dung = mã đơn + đếm ngược
      const anhQr = page.locator('.qr-anh-hop img');
      await expect(anhQr).toBeVisible();
      await expect.poll(() => anhQr.evaluate((i) => i.naturalWidth)).toBeGreaterThan(0);
      const src = new URL(await anhQr.getAttribute('src'));
      expect(src.origin + src.pathname).toBe('https://qr.sepay.vn/img');
      expect(src.searchParams.get('des')).toBe(maDon);
      expect(src.searchParams.get('amount')).toBe(String(goi[0].giaVnd));
      await expect(page.locator('.qr-bang')).toContainText(maDon);
      await expect(page.locator('.qr-bang')).toContainText('0123456789');
      await expect(page.locator('.qr-bang')).toContainText('CONG TY CLOUD GAMING');
      await expect(page.locator('#dem-nguoc')).toHaveText(/^1[45]:\d\d$/);
      await expect(page.getByRole('button', { name: 'Sao chép nội dung chuyển khoản' })).toBeVisible();

      if (ten === 'dien-thoai') {
        const tranNgang = await page.evaluate(() => {
          const goc = globalThis.document.documentElement;
          return goc.scrollWidth > goc.clientWidth;
        });
        expect(tranNgang, 'không được cuộn ngang trên điện thoại').toBe(false);
      }
      expect(await axeSach(page), 'axe trang QR').toEqual([]);

      // Chưa trả tiền thì vẫn ở trang QR
      await page.waitForTimeout(3500);
      expect(page.url()).toContain('thanh-toan-qr.html');
      expect((await db.mot('SELECT so_du_giay FROM nguoi_dung WHERE id = ?', [nc.id])).so_du_giay).toBe(0);

      // SePay báo tiền về -> trang tự chuyển (hỏi lại mỗi 3 giây)
      const res = await guiWebhook(maDon, goi[0].giaVnd);
      expect(res.status).toBe(200);
      await page.waitForURL(/ket-qua-thanh-toan\.html/, { timeout: 15_000 });
      await expect(page.getByText('Thanh toán thành công')).toBeVisible();
      await expect(page.getByText(`Đã cộng`)).toBeVisible();
      expect((await db.mot('SELECT so_du_giay FROM nguoi_dung WHERE id = ?', [nc.id])).so_du_giay).toBe(goi[0].soPhut * 60);
      expect(await axeSach(page), 'axe trang kết quả').toEqual([]);
      expect(loi, loi.join('\n')).toEqual([]);
    });

    test('trạng thái hết hạn và không tìm thấy: hiện rõ ràng, axe 0 vi phạm, đơn hết hạn mà tiền về vẫn được cộng', async ({ page }) => {
      const loi = [];
      theoDoiLoi(page, loi);
      const nc = await dangNhapMoi(page);
      const tao = await page.request.post(`${mt.layDiaChi()}/api/thanh-toan/tao-don`, { headers: { Authorization: `Bearer ${nc.token}` }, data: { goiId: goi[1].id } });
      const don = await tao.json();

      // Đơn quá hạn 15 phút: hiện "Đã hết hạn" + nút tạo đơn mới
      await db.query('UPDATE don_hang SET tao_luc = NOW() - INTERVAL 20 MINUTE WHERE ma_don = ?', [don.maDon]);
      await page.goto(`${mt.layDiaChi()}${don.urlThanhToan}`);
      await expect(page.getByRole('heading', { name: 'Đơn đã hết hạn' })).toBeVisible();
      await expect(page.getByRole('link', { name: 'Tạo đơn mới' })).toBeVisible();
      await expect(page.getByRole('button', { name: /Sao chép/ })).toHaveCount(0);
      await expect(page.locator('.qr-anh-hop')).toHaveCount(0);
      await expect(page.locator('main')).toContainText('24 giờ');
      expect(await axeSach(page), 'axe trạng thái hết hạn').toEqual([]);

      // Tiền vẫn về sau hạn -> trang tự chuyển sang thành công
      expect((await guiWebhook(don.maDon, don.soTien)).status).toBe(200);
      await page.waitForURL(/ket-qua-thanh-toan\.html/, { timeout: 15_000 });
      await expect(page.getByText('Thanh toán thành công')).toBeVisible();

      // Đơn không tồn tại / của người khác
      await page.goto(`${mt.layDiaChi()}/thanh-toan-qr.html?maDon=CG0000000000000AAAAAA`);
      await expect(page.getByRole('heading', { name: 'Không tìm thấy đơn hàng' })).toBeVisible();
      expect(await axeSach(page), 'axe trạng thái không tìm thấy').toEqual([]);
      await page.goto(`${mt.layDiaChi()}/thanh-toan-qr.html`);
      await expect(page.getByText('Không có thông tin đơn hàng')).toBeVisible();
      expect(loi.filter((l) => !/404/.test(l)), loi.join('\n')).toEqual([]);
    });
  });
}

// ---- T-04: đơn cần xem xét, bảng đơn hàng admin dùng được trên 1280 và 390, QR chờ ảnh ----
const ANH = require('node:path').join(__dirname, '..', '..', 'test-results', 'anh-don-hang');
require('node:fs').mkdirSync(ANH, { recursive: true });

async function taoDonCanXemXet(nc, viTri = 0) {
  const tao = await mt.api().post('/api/thanh-toan/tao-don').set('Authorization', `Bearer ${nc.token}`).send({ goiId: goi[viTri].id });
  await db.query("UPDATE don_hang SET can_xem_xet = 1, ghi_chu_xem_xet = 'Tiền về thiếu so với đơn (test)' WHERE ma_don = ?", [tao.body.maDon]);
  return tao.body;
}

for (const [ten, viewport] of [['1280', { width: 1280, height: 800 }], ['390', { width: 390, height: 844 }]]) {
  test.describe(`T-04 đơn cần xem xét – ${ten}`, () => {
    test.use({ viewport });

    test('admin: bảng đơn hàng không tràn, nút luôn thấy, lọc "Cần xem xét", axe 0', async ({ page }) => {
      const loi = [];
      theoDoiLoi(page, loi);
      const nc = await mt.taoNguoiChoi();
      const cho = (await mt.api().post('/api/thanh-toan/tao-don').set('Authorization', `Bearer ${nc.token}`).send({ goiId: goi[0].id })).body;
      const xem = await taoDonCanXemXet(nc, 1);
      await dangNhap(page, mt.TAI_KHOAN.admin.email, mt.TAI_KHOAN.admin.matKhau);
      await page.goto(`${mt.layDiaChi()}/admin.html#don-hang`);
      const dongCho = page.locator('tr', { hasText: cho.maDon });
      const nut = dongCho.getByRole('button', { name: 'Xác nhận đã nhận tiền' });
      await expect(nut).toBeVisible();
      const hop = await nut.boundingBox();
      expect(hop.x + hop.width, 'nút phải nằm trong màn hình').toBeLessThanOrEqual(viewport.width);
      expect(hop.height, 'nút đủ lớn để chạm').toBeGreaterThanOrEqual(36);
      await expect(dongCho).toContainText('Chờ thanh toán');
      await expect(dongCho).toContainText('QR SePay');
      const tranNgang = await page.evaluate(() => {
        const goc = globalThis.document.documentElement;
        const bang = globalThis.document.querySelector('.bang-don-hang');
        const cha = bang.parentElement;
        return { trang: goc.scrollWidth > goc.clientWidth, bang: cha.scrollWidth > cha.clientWidth + 1 };
      });
      expect(tranNgang.trang, 'trang không cuộn ngang').toBe(false);
      expect(tranNgang.bang, 'bảng không cuộn ngang').toBe(false);

      // Lọc "Cần xem xét": chỉ còn đơn bị cắm cờ + banner cảnh báo
      await expect(page.locator('#dem-don')).toHaveText(/^[1-9]/);
      await page.locator('.canh-bao-don').getByRole('button', { name: /Chỉ xem các đơn này/ }).click();
      await expect(page.locator('tr', { hasText: xem.maDon })).toBeVisible();
      // regression: replaceChildren(null) từng chèn chữ "null" khi lọc xong (không còn banner)
      expect(await page.evaluate(() => globalThis.document.body.innerText.split('\n').map((s) => s.trim()).includes('null')), 'không có dòng "null"').toBe(false);
      await expect(page.locator('tr', { hasText: cho.maDon })).toHaveCount(0);
      await expect(page.locator('tr', { hasText: xem.maDon })).toContainText('Tiền về thiếu so với đơn');
      await page.screenshot({ path: require('node:path').join(ANH, `admin-don-hang-${ten}.png`), fullPage: true });
      expect(await axeSach(page), 'axe admin đơn hàng (lọc)').toEqual([]);
      expect(loi, loi.join('\n')).toEqual([]);
    });

    test('người mua thấy "Đơn đang chờ kiểm tra" ở trang QR, trang kết quả và lịch sử đơn; axe 0', async ({ page }) => {
      const loi = [];
      theoDoiLoi(page, loi);
      const nc = await dangNhapMoi(page);
      const don = await taoDonCanXemXet(nc, 0);

      await page.goto(`${mt.layDiaChi()}${don.urlThanhToan}`);
      await expect(page.getByRole('heading', { name: 'Đơn đang chờ kiểm tra' })).toBeVisible();
      await expect(page.getByText('Đang chờ kiểm tra').first()).toBeVisible();
      await expect(page.getByRole('button', { name: /Sao chép/ })).toHaveCount(0);
      await page.screenshot({ path: require('node:path').join(ANH, `qr-cho-kiem-tra-${ten}.png`), fullPage: true });
      expect(await axeSach(page), 'axe QR chờ kiểm tra').toEqual([]);

      await page.goto(`${mt.layDiaChi()}/ket-qua-thanh-toan.html?maDon=${don.maDon}`);
      await expect(page.getByRole('heading', { name: 'Đơn đang chờ kiểm tra' })).toBeVisible();
      await expect(page.getByRole('button', { name: /Thử lại/ })).toHaveCount(0);
      await page.screenshot({ path: require('node:path').join(ANH, `ket-qua-cho-kiem-tra-${ten}.png`), fullPage: true });
      expect(await axeSach(page), 'axe kết quả chờ kiểm tra').toEqual([]);

      await page.goto(`${mt.layDiaChi()}/tai-khoan.html`);
      await page.locator('#tab-don-hang').click();
      await expect(page.locator('#bang-lich-su')).toContainText('Đang chờ kiểm tra');
      await page.screenshot({ path: require('node:path').join(ANH, `tai-khoan-don-${ten}.png`), fullPage: true });
      expect(await axeSach(page), 'axe lịch sử đơn').toEqual([]);
      expect(loi, loi.join('\n')).toEqual([]);
    });

    test('trang QR: có ô chờ khi ảnh chưa tải, không lặp tiêu đề gói; hết hạn có chữ 24 giờ; axe 0', async ({ page }) => {
      const loi = [];
      theoDoiLoi(page, loi);
      const nc = await dangNhapMoi(page);
      await page.unroute('https://qr.sepay.vn/**');
      await page.route('https://qr.sepay.vn/**', async (route) => {
        await new Promise((r) => setTimeout(r, 1500));
        await route.fulfill({ status: 200, contentType: 'image/svg+xml', body: QR_GIA });
      });
      const tao = (await mt.api().post('/api/thanh-toan/tao-don').set('Authorization', `Bearer ${nc.token}`).send({ goiId: goi[0].id })).body;
      await page.goto(`${mt.layDiaChi()}${tao.urlThanhToan}`);
      await expect(page.locator('.qr-tai')).toBeVisible();
      await expect(page.locator('.qr-anh-hop img')).not.toHaveClass(/da-tai/);
      await expect(page.locator('.qr-tai')).toBeHidden({ timeout: 10_000 });
      await expect(page.locator('.qr-anh-hop img')).toHaveClass(/da-tai/);
      await page.screenshot({ path: require('node:path').join(ANH, `qr-${ten}.png`), fullPage: true });
      expect(await axeSach(page), 'axe QR').toEqual([]);

      await db.query('UPDATE don_hang SET tao_luc = NOW() - INTERVAL 20 MINUTE WHERE ma_don = ?', [tao.maDon]);
      await page.goto(`${mt.layDiaChi()}${tao.urlThanhToan}`);
      await expect(page.getByRole('heading', { name: 'Đơn đã hết hạn' })).toBeVisible();
      await page.screenshot({ path: require('node:path').join(ANH, `qr-het-han-${ten}.png`), fullPage: true });
      expect(loi, loi.join('\n')).toEqual([]);
    });
  });
}