const test = require('node:test');
const assert = require('node:assert');
const { taoBoThichUng, docMbps, taoDanhSachBac } = require('../src/services/thich-ung-bitrate');

const TOT = { mat: 0, rtt: 20 };
const XAU = { mat: 0.08, rtt: 50 };

function napNhieu(bo, mau, soLan) {
  let kq = null;
  for (let i = 0; i < soLan; i++) kq = bo.nap(mau) || kq;
  return kq;
}

test('docMbps hiểu 15M, 800k, và từ chối rác', () => {
  assert.strictEqual(docMbps('15M'), 15);
  assert.strictEqual(docMbps('800k'), 0.8);
  assert.strictEqual(docMbps('abc'), null);
});

test('danh sách bậc luôn kết thúc ở trần cấu hình', () => {
  assert.deepStrictEqual(taoDanhSachBac('15M'), [1, 2, 4, 8, 15]);
  assert.deepStrictEqual(taoDanhSachBac('6M'), [1, 2, 4, 6]);
});

test('bắt đầu ở mức tối đa; mạng tốt thì giữ nguyên', () => {
  const bo = taoBoThichUng('15M');
  assert.strictEqual(bo.bitrate(), '15M');
  assert.strictEqual(napNhieu(bo, TOT, 60), null);
  assert.strictEqual(bo.bitrate(), '15M');
});

test('1 giây xấu đơn lẻ không hạ; 2 giây xấu liên tiếp thì hạ 1 mức', () => {
  const bo = taoBoThichUng('15M');
  assert.strictEqual(bo.nap(XAU), null);
  bo.nap(TOT);
  assert.strictEqual(bo.nap(XAU), null); // xấu bị ngắt quãng -> đếm lại
  assert.strictEqual(bo.nap(XAU), '8M');
});

test('mất gói rất nặng hạ 2 mức ngay', () => {
  const bo = taoBoThichUng('15M');
  assert.strictEqual(bo.nap({ mat: 0.3, rtt: 50 }), '4M');
});

test('ping cao (không mất gói) cũng bị coi là xấu', () => {
  const bo = taoBoThichUng('15M');
  bo.nap({ mat: 0, rtt: 800 });
  assert.strictEqual(bo.nap({ mat: 0, rtt: 800 }), '8M');
});

test('không hạ dưới mức thấp nhất', () => {
  const bo = taoBoThichUng('15M');
  napNhieu(bo, { mat: 0.5, rtt: 900 }, 100);
  assert.strictEqual(bo.bitrate(), '1M');
  assert.strictEqual(bo.nap({ mat: 0.5, rtt: 900 }), null);
});

test('sau khi đổi bitrate bỏ qua 5 giây số đo', () => {
  const bo = taoBoThichUng('15M');
  bo.nap({ mat: 0.3 });
  for (let i = 0; i < 5; i++) assert.strictEqual(bo.nap({ mat: 0.5 }), null);
});

test('mạng hồi phục thì tăng từng mức, chậm (sau 15 giây tốt)', () => {
  const bo = taoBoThichUng('15M');
  bo.nap({ mat: 0.3 }); // 15M -> 4M
  assert.strictEqual(bo.bitrate(), '4M');
  const mau = [];
  for (let i = 0; i < 5 + 14; i++) mau.push(bo.nap(TOT)); // 5 nghỉ + 14 tốt
  assert.ok(mau.every((x) => x === null));
  assert.strictEqual(bo.nap(TOT), '8M'); // tốt đủ 15 giây
});

test('tăng hố (vừa tăng đã phải hạ) thì lần tăng sau chờ lâu gấp đôi', () => {
  const bo = taoBoThichUng('15M');
  bo.nap({ mat: 0.3 }); // -> 4M
  napNhieu(bo, TOT, 5 + 15); // -> 8M
  assert.strictEqual(bo.bitrate(), '8M');
  napNhieu(bo, XAU, 7); // nghỉ 5 + xấu 2 -> hạ lại 4M
  assert.strictEqual(bo.bitrate(), '4M');
  // 5 giây nghỉ + 29 giây tốt vẫn chưa tăng (cần 30)
  const mau = [];
  for (let i = 0; i < 5 + 29; i++) mau.push(bo.nap(TOT));
  assert.ok(mau.every((x) => x === null));
  assert.strictEqual(bo.nap(TOT), '8M');
});
