// CHẠY GAME trên MỘT máy chủ game: bật game -> tìm cửa sổ game -> bật máy chủ stream (ffmpeg + WebRTC, QD-15)
// chỉ quay đúng cửa sổ đó -> bật agent -> dọn dẹp.
// Người làm: Thăng + Mây (30/11; tách từ dieu-phoi.js khi làm nhiều máy chủ – QD-14; 01/12 thay Edge bằng stream-host – QD-15)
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
const { taoMayChuStream } = require('./stream-host'); // ffmpeg + WebRTC, thay Edge (QD-15)

const FILE_CAU_HINH = path.join(__dirname, '..', '..', 'may-chu-game.json');
const FILE_VI_TRI = path.join(__dirname, '..', '..', 'scripts', 'vi-tri-cua-so.ps1');

const CHO_CUA_SO_TOI_DA = 90 * 1000; // game nặng có thể mất cả phút mới hiện cửa sổ
const CHO_ON_DINH = 3000;            // cửa sổ vừa hiện thường còn tự đổi cỡ/đổi chỗ -> chờ chút rồi mới đo vùng quay
const CHO_PHONG_TOI_DA = 20 * 1000;  // máy chủ stream phải có mã phòng trong thời gian này
const CHO_NGUOI_VAO = 60 * 1000;     // có phòng mà 60 giây không ai vào (người chơi tắt trang) -> tắt game, nhường máy
const CHO_QUAY_LAI = 30 * 1000;      // người chơi rời (F5, rớt mạng) -> 30 giây không quay lại thì kết thúc

// Phiên đang chạy trên máy này (null = rảnh). { id, ve, maChay, tenTienTrinh, trangThai, henGio, stream }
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

// Tắt game. /F = ép tắt (game chưa lưu thì mất tiến trình chơi, giống máy ảo bị xóa)
function tatGame(tenTienTrinh) {
  execFile('taskkill', ['/IM', `${tenTienTrinh}.exe`, '/T', '/F'], { windowsHide: true }, () => {});
}

// ===== CỬA SỔ CẦN QUAY =====
// Hỏi Windows (scripts/vi-tri-cua-so.ps1) -> { hwnd, rong, cao } (mã số cửa sổ + kích thước phần ruột)
function layCuaSoGame(tenTienTrinh) {
  return new Promise((xong) => {
    execFile('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', FILE_VI_TRI, '-TienTrinh', tenTienTrinh],
      { windowsHide: true }, (err, stdout) => {
        try {
          xong(JSON.parse(stdout.trim()));
        } catch {
          xong({ loi: err ? err.message : 'Không đọc được thông tin cửa sổ game' });
        }
      });
  });
}

// Đường dẫn ffmpeg: ghi "ffmpeg" trong may-chu-game.json, bỏ trống = gọi "ffmpeg" (phải có trong PATH)
function duongDanFfmpeg() {
  return docCauHinh()?.ffmpeg || 'ffmpeg';
}

// Lúc máy chủ game khởi động: ffmpeg có chạy được không, có gfxcapture (quay theo cửa sổ, cần ffmpeg 8.0+) không.
// Trả chuỗi lỗi, hoặc null nếu ổn.
function kiemTraFfmpeg() {
  return new Promise((xong) => {
    execFile(duongDanFfmpeg(), ['-hide_banner', '-filters'], { windowsHide: true, timeout: 15000 }, (err, stdout) => {
      if (err && !stdout) return xong(`Không chạy được ffmpeg (${duongDanFfmpeg()}): ${err.message}`);
      if (!/\bgfxcapture\b/.test(stdout)) return xong('ffmpeg quá cũ: thiếu gfxcapture (cần bản 8.0 trở lên, cài: winget install Gyan.FFmpeg)');
      xong(null);
    });
  });
}

function capNhat(p, trangThai, them = {}) {
  p.trangThai = trangThai;
  baoTrungTam({ phienId: p.id, trangThai, ...them });
}

// Dọn máy, trả máy về trạng thái rảnh
function donDep(p) {
  clearTimeout(p.henGio);
  agentInput.tat(); // nhả hết phím rồi tắt agent TRƯỚC khi tắt game
  if (p.stream) p.stream.dung(); // tắt ffmpeg + đóng WebRTC + đóng phòng
  p.stream = null;
  if (phien === p) phien = null;
  tatGame(p.tenTienTrinh);
}

// Hẹn giờ kết thúc phiên (người chơi không vào / không quay lại)
function henKetThuc(p, miliGiay, lyDo) {
  clearTimeout(p.henGio);
  p.henGio = setTimeout(() => {
    if (phien !== p) return;
    console.log(`[Máy chủ game] Phiên ${p.id}: ${lyDo} -> kết thúc`);
    capNhat(p, 'da-ket-thuc');
    donDep(p);
  }, miliGiay);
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

// Bước 3: đo vùng cửa sổ game rồi bật máy chủ stream chỉ quay đúng vùng đó
async function batStream(p, cauHinh) {
  await new Promise((r) => setTimeout(r, CHO_ON_DINH));
  if (phien !== p) return;
  const vung = await layCuaSoGame(p.tenTienTrinh);
  if (phien !== p) return;
  if (vung.loi) return baoLoi(p, vung.loi);
  if (!vung.rong || !vung.cao) return baoLoi(p, 'Cửa sổ game có kích thước 0 (đang thu nhỏ?)');
  console.log(`[Máy chủ game] Quay cửa sổ ${vung.hwnd}, phần ruột ${vung.rong}x${vung.cao}`);

  p.henGio = setTimeout(() => baoLoi(p, 'Máy chủ stream không tạo được phòng'), CHO_PHONG_TOI_DA);
  p.stream = taoMayChuStream({
    trungTam: config.trungTam,
    ffmpeg: duongDanFfmpeg(),
    boNen: cauHinh.boNen || 'h264_qsv',
    bitrate: cauHinh.bitrate || '15M', // mức TỐI ĐA; mạng yếu thì tự hạ xuống
    thichUng: cauHinh.thichUngMang !== false, // đặt "thichUngMang": false trong may-chu-game.json để cố định bitrate
    vung,
    onMaPhong: (maPhong) => {
      if (phien !== p) return;
      capNhat(p, 'san-sang', { maPhong });
      console.log(`[Máy chủ game] Phiên ${p.id} sẵn sàng, mã phòng ${maPhong}`);
      // Đã có phòng -> bật agent (mất ~1–2 giây để PowerShell dịch đoạn C#)
      agentInput.bat(p.tenTienTrinh);
      henKetThuc(p, CHO_NGUOI_VAO, 'không ai vào phòng sau 60 giây');
    },
    onNguoiVao: () => clearTimeout(p.henGio), // người chơi (quay lại) kịp -> không tắt nữa
    onNguoiRoi: () => henKetThuc(p, CHO_QUAY_LAI, 'người chơi rời quá 30 giây'),
    // Phím/chuột đi THẲNG từ DataChannel vào agent (cùng 1 chương trình Node, không qua socket/vé nữa)
    onThaoTac: (thaoTac) => { if (phien === p && p.trangThai === 'san-sang') agentInput.gui(thaoTac); },
    onTrangThai: (chu) => console.log(`[Máy chủ game] ${chu}`),
    onLoi: (chu) => baoLoi(p, chu),
  });
}

async function chayPhien(p, cauHinh, duongDanExe) {
  // Bước 1: bật game. cwd = thư mục chứa exe (nhiều game tìm file dữ liệu ngay cạnh nó)
  const game = spawn(duongDanExe, [], { cwd: path.dirname(duongDanExe), detached: true, stdio: 'ignore' });
  game.on('error', (err) => baoLoi(p, `Không bật được game: ${err.message}`));
  game.unref();

  // Bước 2: chờ cửa sổ game
  const tieuDe = await choCuaSoGame(p);
  if (phien !== p) return;
  if (!tieuDe) return baoLoi(p, 'Game không hiện cửa sổ sau 90 giây');
  console.log(`[Máy chủ game] Cửa sổ game: "${tieuDe}" -> bật máy chủ stream`);

  capNhat(p, 'dang-mo-may-chu');
  await batStream(p, cauHinh);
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

  const p = { id: phienId, ve, maChay, tenTienTrinh, trangThai: 'dang-bat-game', henGio: null, stream: null };
  phien = p;
  console.log(`[Máy chủ game] Bật ${maChay} cho phiên ${phienId}`);
  chayPhien(p, cauHinh, cg.exe).catch((err) => baoLoi(p, err.message));
}

// Kết thúc phiên theo lệnh trung tâm (người chơi bấm Thoát). Người chơi bỏ đi thì henKetThuc ở trên tự lo.
function ketThuc(id) {
  if (!phien || phien.id !== id) return false;
  console.log(`[Máy chủ game] Kết thúc phiên ${id}`);
  donDep(phien);
  return true;
}

// Mất kết nối trung tâm: không ai điều phối phiên này nữa -> tắt game cho sạch máy
function huyKhiMatTrungTam() {
  if (phien) {
    console.log('[Máy chủ game] Mất kết nối trung tâm -> dọn phiên đang chạy');
    donDep(phien);
  }
}

module.exports = { datHamBao, layGameChayDuoc, batDau, ketThuc, huyKhiMatTrungTam, kiemTraFfmpeg };
