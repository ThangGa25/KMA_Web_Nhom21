// E2E T-02 (AC7): admin thêm máy -> thấy MÃ GHÉP đúng 1 lần -> máy giả báo kết quả quét -> admin gán game cho máy -> lưu bền.
// Cả máy tính (1280x800) lẫn điện thoại (375x812), axe 0 vi phạm ở: hộp mã ghép, trang chi tiết rỗng, trang chi tiết có danh sách.
const { test, expect } = require('@playwright/test');
const { AxeBuilder } = require('@axe-core/playwright');
const crypto = require('crypto');
const { ketNoiMayChu } = require('../helpers/may-chu-gia');
const { giaiMaGhep } = require('../../host-agent/ghep');

const CONG = process.env.PORT || 3000;
const KICH_THUOC = { 'may-tinh': { width: 1280, height: 800 }, 'dien-thoai': { width: 375, height: 812 } };
const EXE = 'C:\\Games\\SuperTuxKart\\supertuxkart.exe';
const EXE_KHAC = 'C:\\Games\\Mindustry\\Mindustry.exe';

async function dangNhapAdmin(page) {
  await page.goto('/dang-nhap.html');
  await page.fill('#email', 'admin@cloudgaming.vn');
  await page.fill('#mat-khau', 'Admin@2026');
  await page.click('button[type=submit]');
  await page.waitForURL((u) => !u.pathname.includes('dang-nhap'));
}

async function axe(page, boQua = []) {
  // Chờ mọi hiệu ứng (vd toast mờ dần vào 0,2 giây) chạy xong: axe đo độ tương phản giữa chừng hiệu ứng sẽ báo sai
  // eslint-disable-next-line no-undef -- chạy trong trình duyệt
  await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running'));
  const kq = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).disableRules(boQua).analyze();
  return kq.violations.map((v) => `${v.id} (${v.impact}) x${v.nodes.length} – ${v.nodes[0].target.join(' ')}`);
}

for (const [ten, viewport] of Object.entries(KICH_THUOC)) {
  test.describe(`thêm máy chủ và gán game – ${ten}`, () => {
    test.use({ viewport });

    test('thêm máy -> mã ghép hiện 1 lần -> gán game từ danh sách quét -> lưu bền', async ({ page, request }) => {
      const tenMay = `PC-E2E-${ten}-${crypto.randomBytes(3).toString('hex')}`;
      await dangNhapAdmin(page);
      await page.goto('/admin.html#may-chu');
      await expect(page.getByRole('heading', { name: 'Máy chủ chơi game' })).toBeVisible();

      // 1. Thêm máy -> hộp mã ghép
      await page.getByRole('button', { name: 'Thêm máy chủ' }).click();
      await page.fill('#f-ten', tenMay);
      await page.fill('#f-moTa', 'Máy thử E2E');
      await page.getByRole('button', { name: 'Tạo máy chủ' }).click();
      const hop = page.locator('#hop-thoai');
      await expect(hop.getByRole('heading', { name: /Ghép máy #\d+ với trung tâm/ })).toBeVisible();
      const lenh = (await hop.locator('#lenh-ghep').textContent()).trim();
      expect(lenh).toMatch(/^npm run host-agent -- --ghep [A-Za-z0-9_-]+$/);
      await expect(hop).toContainText('dùng được MỘT LẦN');
      await expect(hop).toContainText('15 phút');
      const maGhep = lenh.split(' ').pop();
      const thongTin = giaiMaGhep(maGhep);
      expect(thongTin.maMay).toBeGreaterThan(0);
      expect(await axe(page), 'axe hộp mã ghép').toEqual([]);
      await hop.getByRole('button', { name: 'Đã chép, đóng' }).click();
      await expect(hop).not.toBeVisible();

      // 2. Mã chỉ hiện 1 lần: không còn ở bất cứ đâu trên trang sau khi đóng và tải lại
      await page.reload();
      await expect(page.getByRole('heading', { name: 'Máy chủ chơi game' })).toBeVisible();
      expect(await page.content()).not.toContain(thongTin.ma);
      expect(await page.content()).not.toContain(maGhep);
      expect(thongTin.khoa, 'mã ghép không chứa khóa máy').toBeUndefined();

      // 3. Chi tiết máy khi chưa quét: trạng thái rỗng + offline
      const dong = page.getByRole('row').filter({ hasText: tenMay });
      await dong.getByRole('button', { name: 'Quản lý game' }).click();
      await expect(page.getByRole('heading', { name: new RegExp(`Máy #${thongTin.maMay}`) })).toBeVisible();
      await expect(page.getByText('Chưa có danh sách game của máy này')).toBeVisible();
      await expect(page.getByText('Máy đang offline')).toBeVisible();
      await expect(page.getByRole('button', { name: 'Quét lại game' })).toBeDisabled();
      expect(await axe(page), 'axe chi tiết máy rỗng').toEqual([]);

      // 4. Máy giả (dùng đúng mã máy + khóa trong mã ghép) kết nối và báo kết quả quét khi được yêu cầu
      // (agent thật làm bước đổi mã này khi chạy --ghep) mã dùng 1 lần -> khóa thật; lần đổi thứ hai bị từ chối
      const doi = await request.post('/api/may-chu/doi-ma-ghep', { data: { maMay: thongTin.maMay, ma: thongTin.ma } });
      expect(doi.status()).toBe(200);
      const { khoa } = await doi.json();
      expect((await request.post('/api/may-chu/doi-ma-ghep', { data: { maMay: thongTin.maMay, ma: thongTin.ma } })).status()).toBe(401);
      const may = await ketNoiMayChu(`http://localhost:${CONG}`, { maMay: thongTin.maMay, khoa, games: [] });
      try {
        may.socket.on('quet:yeu-cau', () => may.socket.emit('quet:ket-qua', { exes: [EXE, EXE_KHAC], maHoa: 'h264_nvenc', coFfmpeg: true }));
        await expect(page.getByRole('button', { name: 'Quét lại game' })).toBeEnabled({ timeout: 10000 });
        await page.getByRole('button', { name: 'Quét lại game' }).click();
        const oChon = page.getByLabel('File chạy của SuperTuxKart');
        await expect(oChon).toBeVisible({ timeout: 10000 });
        await expect(page.getByText('NVIDIA (NVENC)')).toBeVisible();

        // 5. Lọc + chọn + lưu
        await page.getByLabel('Lọc danh sách file game').fill('supertux');
        await expect(oChon.locator('option')).toHaveCount(2); // "(Chưa gán)" + file khớp
        await oChon.selectOption(EXE);
        const dongGame = page.getByRole('row').filter({ has: oChon });
        await dongGame.getByRole('button', { name: 'Lưu' }).click();
        await expect(page.getByText('Đã gán SuperTuxKart cho máy')).toBeVisible();
        await expect(dongGame.getByText('Đã gán')).toBeVisible();
        expect(await axe(page), 'axe chi tiết máy có danh sách').toEqual([]);
        if (process.env.CHUP_ANH) await page.screenshot({ path: `${process.env.CHUP_ANH}/chi-tiet-may-${ten}.png`, fullPage: true });

        // 6. Lưu bền: tải lại trang, vào lại chi tiết, thấy đúng file đã chọn
        await page.reload();
        await page.getByRole('row').filter({ hasText: tenMay }).getByRole('button', { name: 'Quản lý game' }).click();
        await expect(page.getByLabel('File chạy của SuperTuxKart')).toHaveValue(EXE);

        // 7. Trang Game cho biết game có trên bao nhiêu máy
        await page.goto('/admin.html#games');
        await expect(page.getByRole('row').filter({ hasText: 'SuperTuxKart' }).getByText(/Có trên \d+ máy/)).toBeVisible();
      } finally {
        may.socket.disconnect();
      }
    });
    // T-04 (R1, M-4, L-5, L-7): tham số chọn trong danh sách cho phép của máy, gợi ý file, cảnh báo quét bị cắt
    test('gợi ý file, tham số chọn trong danh sách cho phép, cảnh báo danh sách bị cắt', async ({ page, request }) => {
      const tenMay = `PC-T04-${ten}-${crypto.randomBytes(3).toString('hex')}`;
      await dangNhapAdmin(page);
      await page.goto('/admin.html#may-chu');
      await page.getByRole('button', { name: 'Thêm máy chủ' }).click();
      await page.fill('#f-ten', tenMay);
      await page.getByRole('button', { name: 'Tạo máy chủ' }).click();
      const hop = page.locator('#hop-thoai');
      const thongTin = giaiMaGhep((await hop.locator('#lenh-ghep').textContent()).trim().split(' ').pop());
      await hop.getByRole('button', { name: 'Đã chép, đóng' }).click();
      const { khoa } = await (await request.post('/api/may-chu/doi-ma-ghep', { data: { maMay: thongTin.maMay, ma: thongTin.ma } })).json();
      const may = await ketNoiMayChu(`http://localhost:${CONG}`, { maMay: thongTin.maMay, khoa, games: [] });
      try {
        may.socket.on('quet:yeu-cau', () => may.socket.emit('quet:ket-qua', {
          exes: [EXE, EXE_KHAC, 'C:\\Games\\Khac\\unins000.exe'], maHoa: 'libx264', coFfmpeg: true, biCat: true,
          thamSoChoPhep: { 'supertuxkart.exe': ['--fullscreen', '--lang=vi'], 'bad.exe': ['--x=http://evil'] },
        }));
        await page.getByRole('row').filter({ hasText: tenMay }).getByRole('button', { name: 'Quản lý game' }).click();
        await expect(page.getByRole('button', { name: 'Quét lại game' })).toBeEnabled({ timeout: 10000 });
        await page.getByRole('button', { name: 'Quét lại game' }).click();
        await expect(page.getByLabel('File chạy của SuperTuxKart')).toBeVisible({ timeout: 10000 });
        await expect(page.getByText(/danh sách file.*bị cắt|quá nhiều file/i).first()).toBeVisible(); // L-5

        // Gợi ý file theo tên game, một chạm
        const nutGoiY = page.getByRole('button', { name: /Chọn gợi ý supertuxkart\.exe cho SuperTuxKart/ });
        await expect(nutGoiY).toBeVisible();
        await nutGoiY.click();
        await expect(page.getByLabel('File chạy của SuperTuxKart')).toHaveValue(EXE);

        // Tham số: chỉ tick trong danh sách cho phép, không có ô gõ tự do
        const dongGame = page.getByRole('row').filter({ has: page.getByLabel('File chạy của SuperTuxKart') });
        await dongGame.getByRole('button', { name: 'Tùy chọn' }).click();
        const hopTs = page.locator('#hop-thoai');
        await expect(hopTs.getByLabel('--fullscreen')).toBeVisible();
        await expect(hopTs.getByLabel('--lang=vi')).toBeVisible();
        await expect(hopTs.locator('textarea')).toHaveCount(0);
        expect(await axe(page), 'axe hộp tùy chọn').toEqual([]);
        await hopTs.getByLabel('--fullscreen').check();
        await hopTs.getByRole('button', { name: 'Áp dụng' }).click();
        await dongGame.getByRole('button', { name: 'Lưu' }).click();
        await expect(page.getByText('Đã gán SuperTuxKart cho máy')).toBeVisible();
        if (process.env.CHUP_ANH) await page.screenshot({ path: `${process.env.CHUP_ANH}/chi-tiet-may-t04-${ten}.png`, fullPage: true });

        // Lưu bền + file khác (Mindustry) chưa cho phép tham số nào -> giải thích, không có ô tick
        await page.reload();
        await page.getByRole('row').filter({ hasText: tenMay }).getByRole('button', { name: 'Quản lý game' }).click();
        await page.getByRole('row').filter({ has: page.getByLabel('File chạy của SuperTuxKart') }).getByRole('button', { name: 'Tùy chọn' }).click();
        await expect(page.locator('#hop-thoai').getByLabel('--fullscreen')).toBeChecked();
        await page.locator('#hop-thoai').getByRole('button', { name: 'Hủy' }).click();
        expect(await axe(page), 'axe chi tiết máy (cắt + gợi ý)').toEqual([]);
      } finally {
        may.socket.disconnect();
      }
    });
  });
}
