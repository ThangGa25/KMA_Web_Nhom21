// E2E: quét khả năng truy cập WCAG 2.1 AA bằng axe trên các trang chính, cả máy tính (1280x800) và điện thoại (375x812).
const { test, expect } = require('@playwright/test');
const { AxeBuilder } = require('@axe-core/playwright');

const KICH_THUOC = { 'may-tinh': { width: 1280, height: 800 }, 'dien-thoai': { width: 375, height: 812 } };
const TRANG_CONG_KHAI = ['/', '/thu-vien.html', '/game.html?id=1', '/goi-gio.html', '/dang-nhap.html', '/dang-ky.html', '/may-chu.html', '/khong-ton-tai.html'];
const TRANG_NGUOI_CHOI = ['/tai-khoan.html', '/choi.html'];
const TRANG_ADMIN = ['/admin.html#tong-quan', '/admin.html#phien', '/admin.html#may-chu', '/admin.html#games', '/admin.html#goi-gio', '/admin.html#nguoi-dung', '/admin.html#don-hang', '/admin.html#nhat-ky'];

async function quet(page, duongDan) {
  await page.goto(duongDan);
  await page.waitForLoadState('networkidle');
  await page.waitForTimeout(300);
  const kq = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  const viPham = kq.violations.map((v) => `${duongDan}: ${v.id} (${v.impact}) x${v.nodes.length} – ${v.nodes[0].target.join(' ')}`);
  return viPham;
}

async function dangNhap(page, email, matKhau) {
  await page.goto('/dang-nhap.html');
  await page.fill('#email', email);
  await page.fill('#mat-khau', matKhau);
  await page.click('button[type=submit]');
  await page.waitForURL((u) => !u.pathname.includes('dang-nhap'));
}

for (const [ten, viewport] of Object.entries(KICH_THUOC)) {
  test.describe(`axe – ${ten}`, () => {
    test.use({ viewport });

    test('trang công khai', async ({ page }) => {
      const viPham = [];
      for (const d of TRANG_CONG_KHAI) viPham.push(...await quet(page, d));
      expect(viPham, viPham.join('\n')).toEqual([]);
    });

    test('trang người chơi', async ({ page }) => {
      await dangNhap(page, 'nguoichoi@cloudgaming.vn', 'Choigame2026');
      const viPham = [];
      for (const d of TRANG_NGUOI_CHOI) viPham.push(...await quet(page, d));
      expect(viPham, viPham.join('\n')).toEqual([]);
    });

    test('trang quản trị', async ({ page }) => {
      await dangNhap(page, 'admin@cloudgaming.vn', 'Admin@2026');
      const viPham = [];
      for (const d of TRANG_ADMIN) viPham.push(...await quet(page, d));
      expect(viPham, viPham.join('\n')).toEqual([]);
    });
  });
}
