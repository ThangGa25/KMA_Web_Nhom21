// E2E: hành trình đầy đủ của người chơi trên trình duyệt thật.
// Đăng ký -> mua gói qua cổng mô phỏng -> máy chủ trình duyệt online -> chơi qua WebRTC -> bấm phím -> thoát -> xem lịch sử.
// Bài này cũng bắt lỗi console + phản hồi 5xx trên toàn hành trình.
const { test, expect } = require('@playwright/test');

const KHOA_MAY_DEMO = process.env.DEMO_HOST_KEY;

function theoDoiLoi(page, ds) {
  page.on('console', (m) => { if (m.type() === 'error') ds.push(`console: ${m.text()}`); });
  page.on('pageerror', (e) => ds.push(`pageerror: ${e.message}`));
  page.on('response', (r) => { if (r.status() >= 500) ds.push(`http ${r.status()} ${r.url()}`); });
}

test('hành trình: đăng ký, mua giờ, chơi game demo, thoát, xem lịch sử', async ({ browser }) => {
  expect(KHOA_MAY_DEMO, 'cần DEMO_HOST_KEY trong .env (giống giá trị server dùng)').toBeTruthy();
  const loi = [];

  // 1) Máy chủ game chạy ngay trong 1 tab trình duyệt (máy demo id 1)
  const tabMay = await (await browser.newContext()).newPage();
  theoDoiLoi(tabMay, loi);
  await tabMay.goto('/may-chu.html');
  await tabMay.fill('#ma-may', '1');
  await tabMay.fill('#khoa-may', KHOA_MAY_DEMO);
  await tabMay.click('#nut-ket-noi');
  await expect(tabMay.locator('#tt-may')).toContainText('Online', { timeout: 15_000 });

  // 2) Người chơi mới đăng ký
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  theoDoiLoi(page, loi);
  const email = `e2e.${Date.now()}@vidu.vn`;
  await page.goto('/dang-ky.html');
  await page.fill('#ho-ten', 'Người Thử E2E');
  await page.fill('#email', email);
  await page.fill('#mat-khau', 'MatKhau2026');
  await page.fill('#nhap-lai', 'MatKhau2026');
  await page.click('#form-dang-ky button[type=submit]');
  await page.waitForURL(/goi-gio\.html\?moi=1/);
  await expect(page.locator('#chao-moi')).toBeVisible();

  // 3) Mua gói đầu tiên qua cổng thanh toán mô phỏng (có chữ ký HMAC)
  await page.locator('#luoi-goi button').first().click();
  await page.waitForURL(/cong-thanh-toan-mo-phong\.html/);
  await page.getByRole('button', { name: /^Thanh toán/ }).click();
  await page.waitForURL(/ket-qua-thanh-toan\.html/);
  await expect(page.getByText('Thanh toán thành công')).toBeVisible();

  // 4) Mở game demo và bấm chơi
  const { games } = await (await page.request.get('/api/games')).json();
  const gameDemo = games.find((g) => g.ten === 'Né Thiên Thạch');
  expect(gameDemo, 'seed phải có game demo').toBeTruthy();
  await page.goto(`/game.html?id=${gameDemo.id}`);
  await page.getByRole('button', { name: 'Chơi ngay' }).click();
  await page.waitForURL(/choi\.html\?phien=\d+/);

  // 5) Hình từ máy chủ về tới thẻ <video> (WebRTC thật, không giả lập)
  await expect(page.locator('#khung-choi')).toBeVisible({ timeout: 30_000 });
  await expect.poll(() => page.locator('#video-game').evaluate((v) => v.videoWidth), { timeout: 30_000 }).toBeGreaterThan(0);
  await expect(tabMay.locator('#tt-nguoi-choi')).not.toHaveText('–');

  // 6) Bấm phím trong video -> máy chủ nhận thao tác qua DataChannel
  await page.locator('#video-game').click();
  for (let i = 0; i < 5; i++) await page.keyboard.press('ArrowLeft');
  await expect.poll(async () => Number(await tabMay.locator('#tt-thao-tac').textContent()), { timeout: 10_000 }).toBeGreaterThan(0);

  // 7) Thoát game (có hộp xác nhận) -> màn kết thúc
  page.once('dialog', (d) => d.accept());
  await page.click('#nut-thoat');
  await expect(page.getByRole('link', { name: 'Xem lịch sử' })).toBeVisible({ timeout: 15_000 });

  // 8) Lịch sử: phiên vừa chơi đã kết thúc
  await page.goto('/tai-khoan.html');
  await expect(page.locator('table').getByText('Né Thiên Thạch').first()).toBeVisible();
  await expect(page.locator('table').getByText('Đã kết thúc').first()).toBeVisible();

  expect(loi, loi.join('\n')).toEqual([]);
  await tabMay.context().close();
  await ctx.close();
});
