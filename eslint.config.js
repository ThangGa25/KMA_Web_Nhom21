// Kiểm tra lỗi code tự động (npm run lint): biến chưa khai báo, biến thừa, so sánh lỏng ==...
const globals = require('globals');

module.exports = [
  { ignores: ['node_modules/**', 'docs/**', '.agents/**', '.claude/**', '.github/**', 'uploads/**', 'playwright-report/**', 'test-results/**'] },
  {
    files: ['src/**/*.js', 'scripts/**/*.js', 'tests/**/*.js', 'host-agent/**/*.js', '*.config.js'],
    languageOptions: { ecmaVersion: 2023, sourceType: 'commonjs', globals: { ...globals.node } },
    rules: {
      'no-unused-vars': ['error', { argsIgnorePattern: '^_', caughtErrors: 'none' }],
      'no-undef': 'error',
      eqeqeq: ['error', 'always'],
      'prefer-const': 'error',
      'no-var': 'error',
    },
  },
  {
    // Trình duyệt: các file nạp bằng <script> dùng chung biến toàn cục (Api, Khung, tao...)
    files: ['public/js/**/*.js'],
    languageOptions: {
      ecmaVersion: 2023,
      sourceType: 'script',
      globals: {
        ...globals.browser, io: 'readonly', Api: 'writable', Khung: 'writable', DinhDang: 'writable', tao: 'writable',
        taoTheGame: 'writable', taoKhungXuongGame: 'writable', nhanTinhTrangMay: 'writable', DieuKhien: 'writable',
        taoGameDemo: 'writable', Admin: 'writable', NHAN_PHIEN_ADMIN: 'writable',
      },
    },
    rules: {
      'no-unused-vars': ['error', { vars: 'local', argsIgnorePattern: '^_', caughtErrors: 'none' }],
      'no-undef': 'error',
      eqeqeq: ['error', 'always'],
      'prefer-const': 'error',
      'no-var': 'error',
    },
  },
];
