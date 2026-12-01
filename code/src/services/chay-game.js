// CHẠY GAME trên MỘT máy chủ game: bật game -> mở trình duyệt máy chủ tự chia sẻ cửa sổ game -> bật agent -> dọn dẹp.
// Người làm: Thăng + Mây (30/11; tách từ dieu-phoi.js khi làm nhiều máy chủ – QD-14)
//
// Ai gọi file này? src/may-chu-game.js (chương trình "npm run may-chu" chạy trên từng laptop cho mượn làm máy chủ).
// Lệnh "bật game X cho phiên Y" đến từ BỘ ĐIỀU PHỐI TRUNG TÂM (src/services/dieu-phoi.js) qua Socket.IO.
// Ngoài kia: đây là phần "agent máy chủ" chạy trong từng máy ảo GeForce NOW; bộ điều phối ở trung tâm chỉ ra lệnh.
//
// Mỗi máy chủ game chỉ 1 phiên một lúc (1 desktop Windows = 1 bộ bàn phím/chuột, xem du-an/CAU_HOI_VAN_DAP.md mục 2).
// Chỉ chạy trên Windows (PowerShell, taskkill, SendInput).
const fs = require('fs');
const path = require('path');
const { spawn, execFile } = require('child_process');
const config = require('../config');
const agentInput = require('./agent-input'); // bấm phím/chuột giả vào game (QD-11)

const FILE_CAU_HINH = path.join(__dirname, '..', '..', 'may-chu-game.json');
// Hồ sơ trình duyệt RIÊNG cho máy chủ. Bắt buộc: nếu dùng chung hồ sơ với Edge bạn đang mở,
// Edge sẽ chuyển lệnh sang cửa sổ cũ và BỎ QUA cờ tự chọn cửa sổ.
const THU_MUC_HO_SO = path.join(__dirname, '..', '..', '.trinh-duyet-may-chu');

const CHO_CUA_SO_TOI_DA = 90 * 1000; // game nặng có thể mất cả phút mới hiện cửa sổ
const CHO_HOST_TOI_DA = 45 * 1000;   // trình duyệt máy chủ phải báo mã phòng trong thời gian này

// Phiên đang chạy trên máy này (null = rảnh). { id, ve, maChay, tenTienTrinh, trangThai, henGio }
// trangThai: 'dang-bat-game' -> 'dang-mo-may-chu' -> 'san-sang'
let phien = null;

// Hàm báo trạng thái về trung tâm. may-chu-game.js gắn hàm thật vào (gửi qua Socket.IO).
let baoTrungTam = () => {};
function datHamBao(ham) {
  baoTrungTam = ham;
}

// Đọc may-chu-game.json. Không có file = máy này không có game nào.
function docCauHinh() {
  if (!fs.existsSync(FILE_CAU_HINH)) return null;
  return JSON.parse(fs.readFileSync(FILE_CAU_HINH, 'utf8'));
}

// Game máy NÀY bật được (có đường dẫn trong cấu hình + file exe có thật) -> gửi cho trung tâm lúc đăng ký
function layGameChayDuoc() {
  const cauHinh = docCauHinh();
  if (!cauHinh?.games) return [];
  return Object.entries(cauHinh.games)
    .filter(([, cg]) => cg.exe && fs.existsSync(cg.exe))
    .map(([maChay, cg]) => ({ maChay, chuot: cg.chuot === 'khoa' ? 'khoa' : 'tuyet-doi' }));
}

// Hỏi Windows: tiến trình tên X đang có cửa sổ tiêu đề gì? (chưa có cửa sổ -> chuỗi rỗng)
function timTieuDeCuaSo(tenTienTrinh) {
  const lenh =
    `Get-Process -Name '${tenTienTrinh}' -ErrorAction SilentlyContinue | ` +
    'Where-Object { $_.MainWindowTitle } | Select-Object -First 1 -ExpandProperty MainWindowTitle';
  return new Promise((xong) => {
    execFile('powershell', ['-NoProfile', '-Command', lenh], { windowsHide: true }, (err, stdout) => {
      xong(err ? '' : stdout.trim());
    });
  });
}

// Tắt game + trình duyệt máy chủ. /F = ép tắt (game chưa lưu thì mất tiến trình chơi, giống máy ảo bị xóa)
function tatTienTrinh(tenTienTrinh) {
  const an = { windowsHide: true };
  if (tenTienTrinh) execFile('taskkill', ['/IM', `${tenTienTrinh}.exe`, '/T', '/F'], an, () => {});
  // Tìm đúng các tiến trình Edge dùng hồ sơ máy chủ (không đụng Edge bạn đang dùng)
  const lenh =
    "Get-CimInstance Win32_Process -Filter \"Name='msedge.exe'\" | " +
    "Where-Object { $_.CommandLine -like '*trinh-duyet-may-chu*' } | " +
    'ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }';
  return new Promise((xong) => execFile('powershell', ['-NoProfile', '-Command', lenh], an, () => xong()));
}

function capNhat(p, trangThai, them = {}) {
  p.trangThai = trangThai;
  baoTrungTam({ phienId: p.id, trangThai, ...them });
}

// Dọn máy, trả máy về trạng thái rảnh
function donDep(p) {
  clearTimeout(p.henGio);
  agentInput.tat(); // nhả hết phím rồi tắt agent TRƯỚC khi tắt game
  if (phien === p) phien = null;
  return tatTienTrinh(p.tenTienTrinh);
}

// Có lỗi: báo trung tâm lý do (để trang người chơi hiện ra) rồi dọn máy
function baoLoi(p, loi) {
  if (phien !== p) return;
  console.log(`[Máy chủ game] Phiên ${p.id} lỗi: ${loi}`);
  capNhat(p, 'loi', { loi });
  donDep(p);
}

// Bước 2: chờ game hiện cửa sổ, lấy tiêu đề thật (không đoán)
async function choCuaSoGame(p) {
  const batDauLuc = Date.now();
  while (Date.now() - batDauLuc < CHO_CUA_SO_TOI_DA) {
    if (phien !== p) return null; // phiên bị hủy giữa chừng
    const tieuDe = await timTieuDeCuaSo(p.tenTienTrinh);
    if (tieuDe) return tieuDe;
    await new Promise((r) => setTimeout(r, 1500));
  }
  return null;
}

// Bước 3: mở Edge với cờ --auto-select-desktop-capture-source: getDisplayMedia() tự chọn cửa sổ có
// tiêu đề chứa chữ này, KHÔNG hiện hộp chọn.
// Trang host mở ở LOCALHOST của chính máy này: getDisplayMedia chỉ chạy trên localhost/https (mở bằng IP là bị chặn).
// Trang đó tự nối signaling về trung tâm (tham số trungTam) và gửi phím/chuột về máy này (localhost).
function moTrinhDuyetMayChu(p, cauHinh, tieuDe) {
  const thamSoUrl = new URLSearchParams({ phien: p.id, ve: p.ve, trungTam: config.trungTam });
  const url = `http://localhost:${config.mayChuPort}/pages/host.html?${thamSoUrl}`;
  const thamSo = [
    `--user-data-dir=${THU_MUC_HO_SO}`,
    '--no-first-run',
    '--no-default-browser-check',
    `--auto-select-desktop-capture-source=${tieuDe}`,
    // Cửa sổ máy chủ bị che/thu nhỏ thì trình duyệt hay "ngủ" cho đỡ tốn pin -> tắt mấy chế độ đó
    '--disable-backgrounding-occluded-windows',
    '--disable-renderer-backgrounding',
    '--disable-background-timer-throttling',
    '--window-size=900,650',
    '--new-window',
    url,
  ];
  // spawn với mảng tham số (không qua shell) -> tiêu đề cửa sổ có ký tự lạ cũng không thành lệnh
  spawn(cauHinh.trinhDuyet, thamSo, { detached: true, stdio: 'ignore' }).unref();
}

async function chayPhien(p, cauHinh, duongDanExe) {
  // Bước 1: bật game. cwd = thư mục chứa exe (nhiều game tìm file dữ liệu ngay cạnh nó)
  const game = spawn(duongDanExe, [], { cwd: path.dirname(duongDanExe), detached: true, stdio: 'ignore' });
  game.on('error', (err) => baoLoi(p, `Không bật được game: ${err.message}`));
  game.unref();

  const tieuDe = await choCuaSoGame(p);
  if (phien !== p) return;
  if (!tieuDe) return baoLoi(p, 'Game không hiện cửa sổ sau 90 giây');
  console.log(`[Máy chủ game] Cửa sổ game: "${tieuDe}" -> mở trình duyệt máy chủ`);

  capNhat(p, 'dang-mo-may-chu');
  p.henGio = setTimeout(() => baoLoi(p, 'Máy chủ không chia sẻ được cửa sổ game'), CHO_HOST_TOI_DA);
  await tatTienTrinh(null); // lỡ còn trình duyệt máy chủ của phiên trước -> tắt, để cờ mới có tác dụng
  moTrinhDuyetMayChu(p, cauHinh, tieuDe);
}

// ===== Các hàm may-chu-game.js gọi =====

// Trung tâm ra lệnh bật game. Lỗi thì NÉM lỗi (may-chu-game.js trả lời trung tâm ngay lý do).
function batDau({ phienId, ve, maChay }) {
  if (phien) throw new Error('Máy chủ game này đang bận');
  if (typeof phienId !== 'string' || typeof ve !== 'string') throw new Error('Lệnh thiếu phiên/vé');
  const cauHinh = docCauHinh();
  const cg = cauHinh?.games?.[maChay];
  if (!cg || !fs.existsSync(cg.exe)) throw new Error('Máy chủ game này chưa cài game đó');
  // Tên tiến trình có cửa sổ game: mặc định = tên file exe (ItTakesTwo.exe -> ItTakesTwo).
  // Game có "trình khởi chạy" mở ra tiến trình khác thì ghi "tienTrinh" trong may-chu-game.json.
  const tenTienTrinh = cg.tienTrinh || path.parse(cg.exe).name;
  // Tên này được ghép vào lệnh PowerShell ở timTieuDeCuaSo -> chỉ cho chữ, số, cách, chấm, gạch
  if (!/^[\w .-]+$/.test(tenTienTrinh)) throw new Error('Tên file game có ký tự lạ');

  const p = { id: phienId, ve, maChay, tenTienTrinh, trangThai: 'dang-bat-game', henGio: null };
  phien = p;
  console.log(`[Máy chủ game] Bật ${maChay} cho phiên ${phienId}`);
  chayPhien(p, cauHinh, cg.exe).catch((err) => baoLoi(p, err.message));
}

function veHopLe(id, ve) {
  return Boolean(phien && phien.id === id && ve && phien.ve === ve);
}

// Trình duyệt máy chủ (host.html trên localhost) báo về: đã có mã phòng, hoặc chia sẻ hỏng
function nhanBaoCao(id, ve, { maPhong, loi }) {
  if (!veHopLe(id, ve)) return false;
  if (loi) {
    baoLoi(phien, String(loi));
    return true;
  }
  clearTimeout(phien.henGio);
  capNhat(phien, 'san-sang', { maPhong: String(maPhong) });
  console.log(`[Máy chủ game] Phiên ${id} sẵn sàng, mã phòng ${maPhong}`);
  // Game đã có cửa sổ, đã chia sẻ -> bật agent (mất ~1–2 giây để PowerShell dịch đoạn C#)
  agentInput.bat(phien.tenTienTrinh);
  return true;
}

// Phím/chuột từ trình duyệt máy chủ (input.socket.js). Đúng phiên + vé + đã sẵn sàng mới chuyển cho agent.
function nhanThaoTac(id, ve, thaoTac) {
  if (!veHopLe(id, ve) || phien.trangThai !== 'san-sang') return false;
  return agentInput.gui(thaoTac);
}

// Kết thúc phiên.
//   - Trung tâm ra lệnh (người chơi bấm Thoát): { tuTrungTam: true }
//   - Trình duyệt máy chủ báo (người chơi đi mất 30 giây): { ve } -> báo ngược lại cho trung tâm biết máy đã rảnh
function ketThuc(id, { ve, tuTrungTam = false } = {}) {
  if (!phien || phien.id !== id) return false;
  if (!tuTrungTam && !veHopLe(id, ve)) return false;
  console.log(`[Máy chủ game] Kết thúc phiên ${id}`);
  const p = phien;
  if (!tuTrungTam) capNhat(p, 'da-ket-thuc');
  donDep(p);
  return true;
}

// Mất kết nối trung tâm: không ai điều phối phiên này nữa -> tắt game cho sạch máy
function huyKhiMatTrungTam() {
  if (phien) {
    console.log('[Máy chủ game] Mất kết nối trung tâm -> dọn phiên đang chạy');
    donDep(phien);
  }
}

module.exports = {
  datHamBao, layGameChayDuoc, batDau, veHopLe, nhanBaoCao, nhanThaoTac, ketThuc, huyKhiMatTrungTam,
};
