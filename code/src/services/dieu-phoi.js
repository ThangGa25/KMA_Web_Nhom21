// BỘ ĐIỀU PHỐI máy chủ game: người chơi bấm Chơi -> bật game -> mở trình duyệt máy chủ tự chia sẻ cửa sổ game
// -> trả mã phòng cho người chơi. Người làm: Thăng + Mây (30/11)
//
// Ngoài kia (GeForce NOW, Xbox Cloud): bộ điều phối tìm một máy ảo có card đồ họa đang rảnh, bật game trong đó,
// chơi xong thì xóa máy ảo. Nhóm mình chỉ có MỘT máy chủ (máy chạy server này) nên mỗi lúc chỉ 1 phiên chơi.
//
// "services/" = chỗ để logic nghiệp vụ không thuộc riêng HTTP (controller gọi vào đây, không tự bật game).
// Chỉ chạy trên Windows (dùng PowerShell + taskkill).
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { spawn, execFile } = require('child_process');
const config = require('../config');
const gameModel = require('../models/phien-choi.model');
const agentInput = require('./agent-input'); // bấm phím/chuột giả vào game (QD-11)

const FILE_CAU_HINH = path.join(__dirname, '..', '..', 'may-chu-game.json');
// Hồ sơ trình duyệt RIÊNG cho máy chủ. Bắt buộc: nếu dùng chung hồ sơ với Edge bạn đang mở,
// Edge sẽ chuyển lệnh sang cửa sổ cũ và BỎ QUA cờ tự chọn cửa sổ.
const THU_MUC_HO_SO = path.join(__dirname, '..', '..', '.trinh-duyet-may-chu');

const CHO_CUA_SO_TOI_DA = 90 * 1000; // game nặng có thể mất cả phút mới hiện cửa sổ
const CHO_HOST_TOI_DA = 45 * 1000;   // trình duyệt máy chủ phải báo mã phòng trong thời gian này

// Phiên chơi hiện tại (null = máy chủ rảnh). Lưu trong RAM: tắt server là mất (giống phòng của Phúc).
// { id, ve, userId, game, tenTienTrinh, trangThai, maPhong, loi, henGio }
// trangThai: 'dang-bat-game' -> 'dang-mo-may-chu' -> 'san-sang'  (hỏng thì 'loi')
let phien = null;

function loiHttp(status, loi) {
  return Object.assign(new Error(loi), { status, loi });
}

// Đọc may-chu-game.json. Không có file = máy này không làm máy chủ game được.
function docCauHinh() {
  if (!fs.existsSync(FILE_CAU_HINH)) return null;
  return JSON.parse(fs.readFileSync(FILE_CAU_HINH, 'utf8'));
}

// Game nào máy chủ NÀY bật được: có ma_chay trong CSDL + có đường dẫn trong cấu hình + file .exe có thật
function layGameChoiDuoc() {
  const cauHinh = docCauHinh();
  if (!cauHinh) return [];
  return gameModel.layGameCoMaChay().filter((g) => {
    const cg = cauHinh.games?.[g.ma_chay];
    return cg && fs.existsSync(cg.exe);
  });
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

function donDep(p) {
  clearTimeout(p.henGio);
  agentInput.tat(); // nhả hết phím rồi tắt agent TRƯỚC khi tắt game
  return tatTienTrinh(p.tenTienTrinh);
}

// Có lỗi: dọn máy, nhưng GIỮ phiên ở trạng thái 'loi' để trang người chơi đọc được lý do
function baoLoi(p, loi) {
  if (phien !== p || p.trangThai === 'loi') return;
  console.log(`[Điều phối] Phiên ${p.id} lỗi: ${loi}`);
  p.trangThai = 'loi';
  p.loi = loi;
  donDep(p);
}

// Bước 2: chờ game hiện cửa sổ, lấy tiêu đề thật (không đoán)
async function choCuaSoGame(p) {
  const batDauLuc = Date.now();
  while (Date.now() - batDauLuc < CHO_CUA_SO_TOI_DA) {
    if (phien !== p) return null; // người chơi đã hủy giữa chừng
    const tieuDe = await timTieuDeCuaSo(p.tenTienTrinh);
    if (tieuDe) return tieuDe;
    await new Promise((r) => setTimeout(r, 1500));
  }
  return null;
}

// Bước 3: mở Edge với cờ --auto-select-desktop-capture-source: getDisplayMedia() tự chọn cửa sổ có
// tiêu đề chứa chữ này, KHÔNG hiện hộp chọn. Ngoài kia máy chủ chụp thẳng từ card đồ họa (NVFBC),
// không qua trình duyệt; mình mượn trình duyệt để dùng lại toàn bộ code WebRTC đã có ở host.js.
function moTrinhDuyetMayChu(p, cauHinh, tieuDe) {
  const url = `http://localhost:${config.port}/pages/host.html?phien=${p.id}&ve=${p.ve}`;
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
  console.log(`[Điều phối] Cửa sổ game: "${tieuDe}" -> mở trình duyệt máy chủ`);

  p.trangThai = 'dang-mo-may-chu';
  p.henGio = setTimeout(() => baoLoi(p, 'Máy chủ không chia sẻ được cửa sổ game'), CHO_HOST_TOI_DA);
  await tatTienTrinh(null); // lỡ còn trình duyệt máy chủ của phiên trước -> tắt, để cờ mới có tác dụng
  moTrinhDuyetMayChu(p, cauHinh, tieuDe);
}

// ===== Các hàm controller gọi =====

// Người chơi bấm "Chơi"
function batDau(user, gameId) {
  if (phien && phien.trangThai !== 'loi') {
    if (phien.userId === user.id) return phien; // chính người đó bấm lại / F5 -> dùng lại phiên cũ
    throw loiHttp(409, 'Máy chủ đang bận, có người khác đang chơi');
  }

  const game = gameModel.layGameTheoId(gameId);
  if (!game) throw loiHttp(404, 'Không có game này');
  const cauHinh = docCauHinh();
  const cg = cauHinh?.games?.[game.ma_chay];
  if (!cg || !fs.existsSync(cg.exe)) throw loiHttp(400, 'Máy chủ chưa cài game này');
  // Tên tiến trình có cửa sổ game: mặc định = tên file exe (ItTakesTwo.exe -> ItTakesTwo).
  // Game có "trình khởi chạy" mở ra tiến trình khác thì ghi "tienTrinh" trong may-chu-game.json.
  const tenTienTrinh = cg.tienTrinh || path.parse(cg.exe).name;
  // Tên này được ghép vào lệnh PowerShell ở timTieuDeCuaSo -> chỉ cho chữ, số, cách, chấm, gạch
  if (!/^[\w .-]+$/.test(tenTienTrinh)) throw loiHttp(400, 'Tên file game có ký tự lạ');

  const p = {
    id: crypto.randomUUID(),
    // "Vé" bí mật chỉ trình duyệt máy chủ biết: dùng để vào host.html không cần đăng nhập và báo mã phòng.
    ve: crypto.randomBytes(24).toString('hex'),
    userId: user.id,
    game: { id: game.id, ten: game.ten },
    tenTienTrinh,
    // Chuột: 'tuyet-doi' (mặc định, game 2D bấm vào ô: Pikachu, PvZ) hoặc 'khoa' (game 3D xoay camera)
    cheDoChuot: cg.chuot === 'khoa' ? 'khoa' : 'tuyet-doi',
    trangThai: 'dang-bat-game',
    maPhong: null,
    loi: null,
    henGio: null,
  };
  phien = p;
  console.log(`[Điều phối] ${user.username} bắt đầu chơi ${game.ten} (phiên ${p.id})`);
  chayPhien(p, cauHinh, cg.exe).catch((err) => baoLoi(p, err.message));
  return p;
}

// Trạng thái để trang người chơi hỏi mỗi giây
function layTrangThai(id, userId) {
  if (!phien || phien.id !== id) return { trangThai: 'da-ket-thuc' };
  if (phien.userId !== userId) throw loiHttp(403, 'Không phải phiên của bạn');
  const { trangThai, maPhong, loi, game, cheDoChuot } = phien;
  return { trangThai, maPhong, loi, tenGame: game.ten, cheDoChuot };
}

function veHopLe(id, ve) {
  return Boolean(phien && phien.id === id && ve && phien.ve === ve);
}

// Trình duyệt máy chủ báo về: đã có mã phòng, hoặc chia sẻ hỏng
function nhanBaoCao(id, ve, { maPhong, loi }) {
  if (!veHopLe(id, ve)) throw loiHttp(403, 'Vé không hợp lệ');
  if (loi) return baoLoi(phien, String(loi));
  clearTimeout(phien.henGio);
  phien.trangThai = 'san-sang';
  phien.maPhong = String(maPhong);
  console.log(`[Điều phối] Phiên ${id} sẵn sàng, mã phòng ${phien.maPhong}`);
  // Game đã có cửa sổ, đã chia sẻ -> bật agent (mất ~1–2 giây để PowerShell dịch đoạn C#)
  agentInput.bat(phien.tenTienTrinh);
}

// Trình duyệt máy chủ chuyển thao tác của người chơi lên (qua input.socket.js).
// Chỉ nhận khi: đúng phiên + đúng vé + phiên đã sẵn sàng. Agent còn tự lọc phím (agent-input.js).
function nhanThaoTac(id, ve, thaoTac) {
  if (!veHopLe(id, ve) || phien.trangThai !== 'san-sang') return false;
  return agentInput.gui(thaoTac);
}

// Kết thúc: người chơi bấm Thoát, hoặc trình duyệt máy chủ báo người chơi đi luôn
function ketThuc(id, { userId, ve }) {
  if (!phien || phien.id !== id) return;
  if (phien.userId !== userId && !veHopLe(id, ve)) throw loiHttp(403, 'Không phải phiên của bạn');
  console.log(`[Điều phối] Kết thúc phiên ${id}`);
  const p = phien;
  phien = null;
  donDep(p);
}

module.exports = { layGameChoiDuoc, batDau, layTrangThai, veHopLe, nhanBaoCao, nhanThaoTac, ketThuc };
