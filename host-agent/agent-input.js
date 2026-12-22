// AGENT ĐIỀU KHIỂN: nhận thao tác của người chơi -> kiểm tra -> bảo Windows bấm phím/chuột giả.
// (Giữ lại từ bản thử của nhóm sinh viên – phần này đã chạy tốt, chỉ đổi đường dẫn file .ps1.)
//
// Đường đi của 1 phím bấm:
//   public/js/dieu-khien.js (bắt phím) --DataChannel "input"--> stream.js (Node trên máy chủ) --> agent.js (đúng phiên?)
//   --> FILE NÀY (đúng phím được phép?) --stdin--> host-agent/agent-input.ps1 --> SendInput
//
// Vì sao tách 2 lớp? File này (JS) lo phần "được phép hay không", có test tự động (tests/agent-input.test.js).
// File .ps1 chỉ lo bấm, chạy ở TIẾN TRÌNH RIÊNG: nó có lỗi thì server vẫn sống.
// Ngoài kia (Sunshine – máy chủ stream game mã nguồn mở) cũng gọi SendInput như vậy cho phím/chuột trên Windows.
const path = require('path');
const { spawn } = require('child_process');

// ===== BẢNG PHÍM: e.code (phím vật lý trên trình duyệt) -> [scan code, phím mở rộng?] =====
// Scan code = số mà bàn phím thật gửi cho máy tính. Game (nhất là Unreal, DirectInput) đọc số này.
// Phím "mở rộng" (mũi tên, Home, Delete...) có thêm tiền tố E0 nên phải đánh dấu riêng.
// Phím KHÔNG có trong bảng = không gửi. Cố ý bỏ: phím Windows (Meta), Menu, PrintScreen, Pause.
const BANG_PHIM = {
  Escape: [0x01], Backspace: [0x0e], Tab: [0x0f], Enter: [0x1c], Space: [0x39], CapsLock: [0x3a],
  ShiftLeft: [0x2a], ShiftRight: [0x36], ControlLeft: [0x1d], ControlRight: [0x1d, true],
  AltLeft: [0x38], AltRight: [0x38, true],
  Minus: [0x0c], Equal: [0x0d], BracketLeft: [0x1a], BracketRight: [0x1b], Semicolon: [0x27],
  Quote: [0x28], Backquote: [0x29], Backslash: [0x2b], Comma: [0x33], Period: [0x34], Slash: [0x35],
  ArrowUp: [0x48, true], ArrowDown: [0x50, true], ArrowLeft: [0x4b, true], ArrowRight: [0x4d, true],
  Insert: [0x52, true], Delete: [0x53, true], Home: [0x47, true], End: [0x4f, true],
  PageUp: [0x49, true], PageDown: [0x51, true],
  NumLock: [0x45], NumpadDivide: [0x35, true], NumpadMultiply: [0x37], NumpadSubtract: [0x4a],
  NumpadAdd: [0x4e], NumpadEnter: [0x1c, true], NumpadDecimal: [0x53],
  Numpad0: [0x52], Numpad1: [0x4f], Numpad2: [0x50], Numpad3: [0x51], Numpad4: [0x4b],
  Numpad5: [0x4c], Numpad6: [0x4d], Numpad7: [0x47], Numpad8: [0x48], Numpad9: [0x49],
};
// Chữ cái: theo hàng phím QWERTY, scan code tăng dần trong mỗi hàng
[['QWERTYUIOP', 0x10], ['ASDFGHJKL', 0x1e], ['ZXCVBNM', 0x2c]].forEach(([hang, batDau]) => {
  [...hang].forEach((chu, i) => { BANG_PHIM[`Key${chu}`] = [batDau + i]; });
});
// Số hàng trên: 1..9 là 0x02..0x0A, số 0 là 0x0B
for (let so = 1; so <= 9; so++) BANG_PHIM[`Digit${so}`] = [0x01 + so];
BANG_PHIM.Digit0 = [0x0b];
// F1..F10 liền nhau (0x3B..0x44); F11, F12 nằm riêng
for (let so = 1; so <= 10; so++) BANG_PHIM[`F${so}`] = [0x3a + so];
BANG_PHIM.F11 = [0x57];
BANG_PHIM.F12 = [0x58];

// ===== TỔ HỢP BỊ CHẶN: thoát khỏi game / chiếm máy chủ =====
// Alt+Tab (đổi cửa sổ), Alt+F4 (tắt cửa sổ), Alt+Esc, Alt+Space (menu cửa sổ), Ctrl+Esc (mở Start).
// Ctrl+Alt+Del thì Windows không cho phần mềm giả lập, khỏi lo.
const BI_CHAN_KHI_GIU_ALT = new Set(['Tab', 'F4', 'Escape', 'Space']);
const BI_CHAN_KHI_GIU_CTRL = new Set(['Escape']);

function soNguyenTrongKhoang(gt, min, max) {
  return Number.isInteger(gt) && gt >= min && gt <= max;
}

// Đổi MỘT thao tác (giao ước DataChannel ở du-an/CHIA_VIEC.md mục 4) thành MỘT dòng lệnh cho agent.
// Trả null = bỏ (sai dạng, phím không cho phép, tổ hợp bị chặn).
// dangGiu: Set các e.code đang giữ, để biết Alt/Ctrl có đang được giữ không.
// Hàm "thuần" (không đụng gì bên ngoài) nên test được dễ.
function chuyenThanhLenh(tt, dangGiu) {
  if (!tt || typeof tt !== 'object') return null;

  switch (tt.type) {
    case 'key': {
      const phim = BANG_PHIM[tt.code];
      if (!phim || typeof tt.down !== 'boolean') return null;
      if (tt.down) {
        const giuAlt = dangGiu.has('AltLeft') || dangGiu.has('AltRight');
        const giuCtrl = dangGiu.has('ControlLeft') || dangGiu.has('ControlRight');
        if (giuAlt && BI_CHAN_KHI_GIU_ALT.has(tt.code)) return null;
        if (giuCtrl && BI_CHAN_KHI_GIU_CTRL.has(tt.code)) return null;
        dangGiu.add(tt.code);
      } else {
        dangGiu.delete(tt.code);
      }
      const [scan, moRong] = phim;
      return `k ${scan} ${moRong ? 1 : 0} ${tt.down ? 1 : 0}`;
    }
    case 'mouse':
      if (!soNguyenTrongKhoang(tt.button, 0, 2) || typeof tt.down !== 'boolean') return null;
      return `b ${tt.button} ${tt.down ? 1 : 0}`;
    case 'move':
      // Giới hạn mỗi lần dịch tối đa 1000 điểm ảnh: chặn số rác làm chuột bay loạn
      if (!soNguyenTrongKhoang(tt.dx, -1000, 1000) || !soNguyenTrongKhoang(tt.dy, -1000, 1000)) return null;
      return `m ${tt.dx} ${tt.dy}`;
    case 'pos': {
      const { x, y } = tt;
      if (typeof x !== 'number' || typeof y !== 'number' || !(x >= 0 && x <= 1 && y >= 0 && y <= 1)) return null;
      return `p ${x.toFixed(4)} ${y.toFixed(4)}`;
    }
    case 'wheel':
      if (typeof tt.dy !== 'number' || tt.dy === 0) return null;
      // Trình duyệt: lăn xuống = dy dương. Windows: lăn xuống = số âm. Mỗi lần gửi đúng 1 nấc (120).
      return `w ${tt.dy > 0 ? -120 : 120}`;
    case 'nha-het':
      dangGiu.clear();
      return 'nha';
    default:
      return null;
  }
}

// ===== TIẾN TRÌNH AGENT (mỗi lúc 1 cái, vì máy chủ chỉ có 1 phiên chơi) =====
const FILE_AGENT = path.join(__dirname, 'agent-input.ps1');
let agent = null; // { tienTrinh, dangGiu }

function bat(tenTienTrinh) {
  // SendInput là API của Windows: máy khác không có -> báo lỗi rõ ràng thay vì im lặng không bấm được
  if (process.platform !== 'win32') throw new Error('Agent điều khiển chỉ chạy trên Windows');
  tat();
  const tienTrinh = spawn(
    'powershell',
    ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', FILE_AGENT, '-TienTrinh', tenTienTrinh],
    { windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] }
  );
  const banThan = { tienTrinh, dangGiu: new Set() };
  agent = banThan;

  tienTrinh.stdout.setEncoding('utf8');
  tienTrinh.stdout.on('data', (chu) => console.log(`[Agent] ${chu.trim()}`));
  tienTrinh.stderr.setEncoding('utf8');
  tienTrinh.stderr.on('data', (chu) => console.error(`[Agent lỗi] ${chu.trim()}`));
  tienTrinh.stdin.on('error', () => {}); // agent đã tắt mà vẫn còn lệnh đang ghi -> bỏ qua
  tienTrinh.on('exit', (ma) => {
    console.log(`[Agent] đã tắt (mã ${ma})`);
    if (agent === banThan) agent = null;
  });
  console.log(`[Agent] bật cho tiến trình game "${tenTienTrinh}"`);
}

// Trả true nếu đã gửi lệnh cho agent
function gui(tt) {
  if (!agent) return false;
  const lenh = chuyenThanhLenh(tt, agent.dangGiu);
  if (!lenh) return false;
  agent.tienTrinh.stdin.write(`${lenh}\n`);
  return true;
}

// Hết phiên: nhả hết phím rồi đóng stdin (agent tự thoát). 2 giây chưa thoát thì ép tắt.
function tat() {
  if (!agent) return;
  const { tienTrinh } = agent;
  agent = null;
  tienTrinh.stdin.end('nha\n');
  setTimeout(() => tienTrinh.kill(), 2000).unref();
}

module.exports = { BANG_PHIM, chuyenThanhLenh, bat, gui, tat, FILE_AGENT };
