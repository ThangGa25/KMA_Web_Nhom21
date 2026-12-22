// Cấu hình kiểm thử E2E (Playwright). Chạy: npm run test:e2e
// Cần MySQL đang chạy (npm run db:local) – Playwright tự bật server nếu cổng 3000 còn trống.
require('dotenv').config();
const { defineConfig } = require('@playwright/test');

const CONG = process.env.PORT || 3000;

module.exports = defineConfig({
  testDir: 'tests/e2e',
  timeout: 90_000,
  workers: 1, // các bài dùng chung 1 máy chủ demo => chạy tuần tự
  reporter: [['list']],
  use: {
    baseURL: `http://localhost:${CONG}`,
    locale: 'vi-VN',
    trace: 'retain-on-failure',
    launchOptions: {
      // Cho 2 tab trên cùng máy thấy địa chỉ IP thật của nhau (không ẩn sau mDNS) để WebRTC nối được
      args: ['--disable-features=WebRtcHideLocalIpsWithMdns', '--autoplay-policy=no-user-gesture-required'],
    },
  },
  webServer: {
    command: 'node src/server.js',
    url: `http://localhost:${CONG}/api/suc-khoe`,
    reuseExistingServer: true,
    // Bộ E2E đăng nhập ~15 lần từ cùng 1 IP: nới giới hạn đăng nhập riêng cho server kiểm thử
    env: { ...process.env, RATE_LIMIT_LOGIN: '1000' },
    timeout: 60_000,
  },
});
