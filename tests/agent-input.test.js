// Kiểm thử agent điều khiển (QD-11). Người làm: Thăng + Mây (30/11)
// Chạy: npm test. KHÔNG bấm phím thật lên máy: ca cuối chỉ bật agent cho một tiến trình không tồn tại.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('child_process');
const { BANG_PHIM, chuyenThanhLenh, FILE_AGENT, bat } = require('../host-agent/agent-input');

const lenh = (tt, dangGiu = new Set()) => chuyenThanhLenh(tt, dangGiu);

test('bảng phím: scan code đúng với bàn phím thật', () => {
  assert.deepEqual(BANG_PHIM.KeyW, [0x11]);
  assert.deepEqual(BANG_PHIM.KeyA, [0x1e]);
  assert.deepEqual(BANG_PHIM.KeyM, [0x32]);
  assert.deepEqual(BANG_PHIM.Digit1, [0x02]);
  assert.deepEqual(BANG_PHIM.Digit0, [0x0b]);
  assert.deepEqual(BANG_PHIM.F10, [0x44]);
  assert.deepEqual(BANG_PHIM.ArrowUp, [0x48, true]); // mũi tên là phím mở rộng
});

test('phím thường: W xuống/lên ra đúng lệnh, mũi tên có cờ mở rộng', () => {
  assert.equal(lenh({ type: 'key', code: 'KeyW', down: true }), 'k 17 0 1');
  assert.equal(lenh({ type: 'key', code: 'KeyW', down: false }), 'k 17 0 0');
  assert.equal(lenh({ type: 'key', code: 'ArrowLeft', down: true }), 'k 75 1 1');
});

test('chặn: phím Windows, phím lạ, sai dạng', () => {
  assert.equal(lenh({ type: 'key', code: 'MetaLeft', down: true }), null);
  assert.equal(lenh({ type: 'key', code: 'MetaRight', down: true }), null);
  assert.equal(lenh({ type: 'key', code: 'PhimBia', down: true }), null);
  assert.equal(lenh({ type: 'key', code: 'KeyW', down: 'co' }), null);
  assert.equal(lenh({ type: 'lenh-la' }), null);
  assert.equal(lenh(null), null);
  assert.equal(lenh('k 17 0 1'), null); // chuỗi lệnh thô không được đi thẳng tới agent
});

test('chặn tổ hợp thoát game: Alt+Tab, Alt+F4, Ctrl+Esc; nhả Alt rồi thì Tab lại được', () => {
  const dangGiu = new Set();
  assert.ok(lenh({ type: 'key', code: 'AltLeft', down: true }, dangGiu));
  assert.equal(lenh({ type: 'key', code: 'Tab', down: true }, dangGiu), null);
  assert.equal(lenh({ type: 'key', code: 'F4', down: true }, dangGiu), null);
  lenh({ type: 'key', code: 'AltLeft', down: false }, dangGiu);
  assert.equal(lenh({ type: 'key', code: 'Tab', down: true }, dangGiu), 'k 15 0 1');

  const giuCtrl = new Set();
  lenh({ type: 'key', code: 'ControlRight', down: true }, giuCtrl);
  assert.equal(lenh({ type: 'key', code: 'Escape', down: true }, giuCtrl), null);
});

test('chuột: nút, độ dịch, vị trí, lăn; số rác bị chặn', () => {
  assert.equal(lenh({ type: 'mouse', button: 0, down: true }), 'b 0 1');
  assert.equal(lenh({ type: 'mouse', button: 7, down: true }), null);
  assert.equal(lenh({ type: 'move', dx: 5, dy: -3 }), 'm 5 -3');
  assert.equal(lenh({ type: 'move', dx: 99999, dy: 0 }), null);
  assert.equal(lenh({ type: 'move', dx: 1.5, dy: 0 }), null);
  assert.equal(lenh({ type: 'pos', x: 0.5, y: 0.25 }), 'p 0.5000 0.2500');
  assert.equal(lenh({ type: 'pos', x: 1.2, y: 0 }), null);
  assert.equal(lenh({ type: 'pos', x: '0.5; rm', y: 0 }), null);
  assert.equal(lenh({ type: 'wheel', dy: 100 }), 'w -120'); // lăn xuống
  assert.equal(lenh({ type: 'wheel', dy: -3 }), 'w 120');
});

test('nha-het: xóa danh sách phím đang giữ', () => {
  const dangGiu = new Set();
  lenh({ type: 'key', code: 'AltLeft', down: true }, dangGiu);
  assert.equal(lenh({ type: 'nha-het' }, dangGiu), 'nha');
  assert.equal(dangGiu.size, 0);
  assert.equal(lenh({ type: 'key', code: 'Tab', down: true }, dangGiu), 'k 15 0 1'); // Alt đã nhả
});

// Ca này bật agent PowerShell THẬT để chắc đoạn C# dịch được và vòng đọc lệnh chạy.
// Tiến trình đích không tồn tại -> lệnh phím bị bỏ (không có cửa sổ game) -> máy không bị bấm gì.
test('agent PowerShell: dịch được C#, trả lời ping, không thấy game thì không bấm', { timeout: 30000 }, async () => {
  if (process.platform !== 'win32') {
    // Máy không phải Windows: agent phải từ chối bật (không có SendInput), không được im lặng
    assert.throws(() => bat('khong-co-game-nay-123'), /chỉ chạy trên Windows/);
    return;
  }
  const agent = spawn('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', FILE_AGENT, '-TienTrinh', 'khong-co-game-nay-123'], {
    windowsHide: true,
  });
  let ra = '';
  agent.stdout.setEncoding('utf8');
  agent.stdout.on('data', (chu) => { ra += chu; });
  agent.stderr.setEncoding('utf8');
  agent.stderr.on('data', (chu) => { ra += chu; });

  agent.stdin.write('ping\ntim\nk 17 0 1\nk 17 0 0\n');
  agent.stdin.end();
  const ma = await new Promise((xong) => agent.on('exit', xong));

  assert.equal(ma, 0, `agent thoát lỗi:\n${ra}`);
  assert.match(ra, /san-sang/);
  assert.match(ra, /pong/);
  assert.match(ra, /khong-cua-so/);
  assert.doesNotMatch(ra, /loi/);
});
