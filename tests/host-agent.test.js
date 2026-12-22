// Kiểm thử phần "thuần" của agent máy chủ Windows (không cần ffmpeg, game hay card đồ họa):
// lệnh ffmpeg, đổi cấu hình ICE, kích thước hình, chặn tên tiến trình lạ (chống chèn lệnh PowerShell).
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { thamSoFfmpeg, kichThuocGui, doiIceServers } = require('../host-agent/stream');
const { tenTienTrinhHopLe } = require('../host-agent/agent');

test('kích thước gửi: giữ tỉ lệ, tối đa 1920x1080, số chẵn, không phóng to', () => {
  assert.deepEqual(kichThuocGui(2560, 1440), { rong: 1920, cao: 1080 });
  assert.deepEqual(kichThuocGui(1281, 721), { rong: 1280, cao: 720 });
  assert.deepEqual(kichThuocGui(800, 600), { rong: 800, cao: 600 });
  assert.deepEqual(kichThuocGui(3440, 1440), { rong: 1920, cao: 802 }); // màn siêu rộng
});

test('lệnh ffmpeg: quay đúng cửa sổ, profile baseline khớp SDP, đẩy RTP về 127.0.0.1', () => {
  const vung = { hwnd: 123456, rong: 1280, cao: 720 };
  for (const boNen of ['h264_qsv', 'h264_nvenc', 'libx264']) {
    const ts = thamSoFfmpeg({ boNen, fps: 60, vung, rong: 1280, cao: 720, bitrate: '8M', cong: 5000 });
    const chuoi = ts.join(' ');
    assert.match(chuoi, /gfxcapture=hwnd=123456/);
    assert.ok(ts.includes(boNen), `thiếu bộ nén ${boNen}`);
    assert.equal(ts[ts.indexOf('-profile:v') + 1], 'baseline');
    assert.equal(ts[ts.indexOf('-payload_type') + 1], '96');
    assert.equal(ts[ts.length - 1], 'rtp://127.0.0.1:5000');
  }
});

test('ICE: đổi cấu hình kiểu trình duyệt sang node-datachannel, TURN có user/mật khẩu được mã hóa URL', () => {
  const ds = doiIceServers({
    iceServers: [
      { urls: ['stun:stun.l.google.com:19302'] },
      { urls: ['turn:turn.vidu.vn:3478?transport=udp', 'turns:turn.vidu.vn:5349'], username: '1767225600:mc-1', credential: 'ab+c/d=' },
      { urls: 'turn:khong-co-mat-khau:3478' }, // thiếu user/mật khẩu -> bỏ
      { urls: 'http://la.vn' },                 // không phải STUN/TURN -> bỏ
    ],
  });
  assert.deepEqual(ds, [
    'stun:stun.l.google.com:19302',
    'turn:1767225600%3Amc-1:ab%2Bc%2Fd%3D@turn.vidu.vn:3478?transport=udp',
    'turns:1767225600%3Amc-1:ab%2Bc%2Fd%3D@turn.vidu.vn:5349',
  ]);
  assert.deepEqual(doiIceServers(null), []);
});

test('tên tiến trình game: chỉ chữ/số/cách/chấm/gạch (được ghép vào lệnh PowerShell)', () => {
  for (const ten of ['supertuxkart', 'ItTakesTwo', 'pyrogenesis', 'Game 2.exe-x']) assert.equal(tenTienTrinhHopLe(ten), true, ten);
  for (const ten of ["a'; Remove-Item C:\\ -Recurse; '", 'a$(calc)', 'a`b', '', 'x'.repeat(101), null, 5]) {
    assert.equal(tenTienTrinhHopLe(ten), false, String(ten));
  }
});
