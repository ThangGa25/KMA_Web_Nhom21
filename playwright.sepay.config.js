// E2E cổng SePay (T-01). Chạy: npx playwright test -c playwright.sepay.config.js
// Bài test tự bật MySQL tạm + server (CONG_THANH_TOAN=sepay) ngay trong tiến trình test, nên KHÔNG đụng server/CSDL của bộ E2E chính.
const { defineConfig } = require('@playwright/test');

module.exports = defineConfig({
  testDir: 'tests/e2e-sepay',
  timeout: 120_000,
  workers: 1,
  // Thư mục kết quả riêng: không đụng test-results của bộ E2E chính (có thể chạy song song)
  outputDir: require('path').join(require('os').tmpdir(), 'pw-t01-sepay'),
  reporter: [['list']],
  use: { locale: 'vi-VN', trace: 'retain-on-failure' },
});

