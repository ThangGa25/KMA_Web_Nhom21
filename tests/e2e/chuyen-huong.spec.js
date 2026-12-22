// E2E: sau đăng nhập, tham số ?tiep= chỉ được đưa về trang CỦA MÌNH (chống open redirect – rà soát vòng 2 R2-M1).
const { test, expect } = require('@playwright/test');

async function dangNhapVoi(page, tiep) {
  await page.goto(`/dang-nhap.html?tiep=${encodeURIComponent(tiep)}`);
  await page.fill('#email', 'nguoichoi@cloudgaming.vn');
  await page.fill('#mat-khau', 'Choigame2026');
  await page.click('button[type=submit]');
  await page.waitForURL((u) => !u.pathname.includes('dang-nhap'), { timeout: 10_000 });
  return new URL(page.url());
}

const DIA_CHI_LA = ['https://trang-la.test/x', '//trang-la.test/x', '/\\trang-la.test/x', '/.//trang-la.test/x', '/..//trang-la.test/x', '/%2e//trang-la.test/x'];

for (const tiep of DIA_CHI_LA) {
  test(`?tiep=${tiep} -> vẫn ở lại trang của mình`, async ({ page, baseURL }) => {
    const den = await dangNhapVoi(page, tiep);
    expect(den.origin).toBe(new URL(baseURL).origin);
  });
}

test('?tiep=/tai-khoan.html hợp lệ -> về đúng trang đang xem dở', async ({ page }) => {
  const den = await dangNhapVoi(page, '/tai-khoan.html');
  expect(den.pathname).toBe('/tai-khoan.html');
});
