// AGENT MÁY CHỦ GAME (chạy trên từng PC Windows có cài game)
//
// Cài lần đầu: admin thêm máy ở web (Quản trị > Máy chủ) -> chép lệnh hiện ra:
//   npm run host-agent -- --ghep <mã ghép>        (chỉ cần 1 lần; sau đó chạy: npm run host-agent)
// Admin chọn game nào chạy bằng file nào ngay trên web; không còn file JSON phải sửa tay.
//
// Việc của agent:
//   1. Kết nối trung tâm (namespace /may-chu) bằng mã máy + khóa trong mã ghép.
//   2. Quét game trên PC (quet-game.js) và gửi danh sách .exe lên trung tâm (lúc kết nối + khi admin bấm "Quét lại").
//   3. Trung tâm cấp phiên ("phien:bat-dau") -> agent TỰ KIỂM TRA lệnh (an-toan-lenh.js) -> bật game -> chờ cửa sổ -> phát hình.
//   4. Người chơi vào ("tin-hieu:nguoi-choi-vao") -> tạo offer WebRTC, trao đổi answer/ICE qua trung tâm.
//   5. Nối xong -> báo "dang_choi" (trung tâm bắt đầu tính giờ). Phím/chuột -> agent-input.js -> SendInput.
//   6. "phien:ket-thuc" -> nhả phím, tắt ffmpeg, tắt game, máy rảnh lại.
//
// Chỉ chạy trên Windows (PowerShell, taskkill, SendInput, Windows Graphics Capture).
// Muốn thử mà không có PC Windows? Mở trang /may-chu.html (máy chủ ngay trong trình duyệt, game demo).
require('dotenv').config({ quiet: true });
const fs = require('fs');
const path = require('path');
const { spawn, execFile } = require('child_process');
const { io } = require('socket.io-client');
const agentInput = require('./agent-input');
const { taoBoPhatHinh } = require('./stream');
const ghep = require('./ghep');
const { quetGame, chiaPhan, docThuVienSteam, thuMucGocMacDinh } = require('./quet-game');
const ketNoi = require('./ket-noi');
const anToan = require('./an-toan-lenh');
const maHoaModule = require('./ma-hoa');

const { tenTienTrinhHopLe } = anToan;
const FILE_VI_TRI = path.join(__dirname, 'vi-tri-cua-so.ps1');
const FILE_CAU_HINH = process.env.CAU_HINH_MAY_FILE || ghep.TEP_MAC_DINH;
const CHO_CUA_SO_TOI_DA = 90 * 1000; // game nặng có thể mất cả phút mới hiện cửa sổ
const CHO_ON_DINH = 3000;            // cửa sổ vừa hiện thường còn tự đổi cỡ -> chờ chút rồi mới đo

// ----- Làm việc với Windows -----
function chayPowerShell(thamSo) {
  return new Promise((xong) => {
    execFile('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', ...thamSo], { windowsHide: true, timeout: 20000 },
      (err, stdout) => xong(err ? '' : stdout.trim()));
  });
}

// Thư mục cài Steam từ registry (nếu có); không tìm được thì thôi, vẫn có đường dẫn mặc định
async function timThuMucSteam() {
  const ra = await chayPowerShell(['-Command', "(Get-ItemProperty 'HKCU:\\Software\\Valve\\Steam' -ErrorAction SilentlyContinue).SteamPath"]);
  return ra ? ra.replace(/\//g, '\\') : null;
}

// Game đã có cửa sổ chưa? Dò bằng MÃ SỐ CỬA SỔ (MainWindowHandle), không bằng tiêu đề: có game để tiêu đề trống
// (chạy thử thật với cửa sổ HTA đã gặp đúng trường hợp này). Trả "tiêu đề (hwnd)" hoặc chuỗi rỗng nếu chưa có.
const timTieuDeCuaSo = (ten) => chayPowerShell(['-Command',
  `Get-Process -Name '${ten}' -ErrorAction SilentlyContinue | Where-Object { $_.MainWindowHandle -ne 0 } | Select-Object -First 1 | ForEach-Object { "$($_.MainWindowTitle) (hwnd $($_.MainWindowHandle))" }`]);

async function layCuaSoGame(ten) {
  const ra = await chayPowerShell(['-File', FILE_VI_TRI, '-TienTrinh', ten]);
  try {
    return JSON.parse(ra);
  } catch {
    return { loi: 'Không đọc được thông tin cửa sổ game' };
  }
}

// Tắt game khi hết phiên (SEC M1): (1) tắt cả CÂY tiến trình của PID đã bật; (2) game bật launcher rồi tách ra thì chỉ tắt tiến trình
// cùng tên mà ĐƯỜNG DẪN FILE nằm trong thư mục game. Không bao giờ tắt theo tên suông (tên "node"/"explorer" sẽ tắt cả agent).
// Tên + thư mục truyền qua biến môi trường để không ghép vào chuỗi lệnh PowerShell.
function tatGame(p) {
  if (p.pid) execFile('taskkill', ['/PID', String(p.pid), '/T', '/F'], { windowsHide: true }, () => {});
  if (!p.tenTienTrinh || !p.thuMucGame) return;
  execFile('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command',
    "Get-Process -Name $env:CG_TEN -ErrorAction SilentlyContinue | Where-Object { $_.Path -and $_.Path.StartsWith($env:CG_THUMUC + '\\', [StringComparison]::OrdinalIgnoreCase) } | Stop-Process -Force -ErrorAction SilentlyContinue"],
  { windowsHide: true, timeout: 20000, env: { ...process.env, CG_TEN: p.tenTienTrinh, CG_THUMUC: p.thuMucGame } }, () => {});
}

const ngu = (ms) => new Promise((r) => setTimeout(r, ms));

// ----- Trạng thái của agent -----
let phien = null; // { phienId, tenTienTrinh, ice, maHoa, phat, sanSang, nguoiChoiDangCho } – mỗi máy 1 phiên
let socket = null;
let ffmpeg = null;
let boNen = null;
let thuMucGoc = [];
let thamSoChoPhep = {}; // { "ten-file.exe": ["--co", ...] } từ cau-hinh-may.json trên PC
let quetMoiNhat = { exes: [], biCat: false };

function baoTrangThai(p, trangThai, loi) {
  if (socket) socket.emit('phien:trang-thai', { phienId: p.phienId, trangThai, loi });
}

function donDep(p) {
  agentInput.tat(); // nhả hết phím rồi tắt agent TRƯỚC khi tắt game
  if (p.phat) p.phat.dung();
  p.phat = null;
  if (phien === p) phien = null;
  tatGame(p);
}

function baoLoi(p, loi) {
  if (phien !== p) return;
  console.error(`[Agent] Phiên #${p.phienId} lỗi: ${loi}`);
  baoTrangThai(p, 'loi', loi);
  donDep(p);
}

// Quét game rồi gửi trung tâm. Đang có phiên thì không quét (quét đồng bộ, có thể làm giật luồng hình).
function quetVaBao() {
  if (phien) return console.log('[Agent] Đang có phiên chơi, bỏ qua yêu cầu quét lại');
  quetMoiNhat = quetGame({ goc: thuMucGoc });
  console.log(`[Agent] Quét game: ${quetMoiNhat.exes.length} file .exe${quetMoiNhat.biCat ? ' (đã cắt ở giới hạn)' : ''}`);
  if (!socket) return;
  // biCat: danh sách bị cắt ở giới hạn -> trung tâm báo admin "danh sách chưa đủ" (RV L-5); thamSoChoPhep chỉ cần gửi 1 lần (phần đầu)
  chiaPhan(quetMoiNhat.exes).forEach((phan, i) => {
    socket.emit('quet:ket-qua', {
      exes: phan, tiepTuc: i > 0, maHoa: boNen, coFfmpeg: Boolean(ffmpeg), biCat: quetMoiNhat.biCat, ...(i === 0 ? { thamSoChoPhep } : {}),
    });
  });
}

// Game đã bật (kiểm tra xong ở handler) -> chờ cửa sổ -> đo -> phát hình
async function chayPhien(p) {
  const batDau = Date.now();
  let tieuDe = '';
  while (!tieuDe && Date.now() - batDau < CHO_CUA_SO_TOI_DA) {
    if (phien !== p) return;
    tieuDe = await timTieuDeCuaSo(p.tenTienTrinh);
    if (!tieuDe) await ngu(1500);
  }
  if (phien !== p) return;
  if (!tieuDe) return baoLoi(p, 'Game không hiện cửa sổ sau 90 giây');

  await ngu(CHO_ON_DINH);
  if (phien !== p) return;
  const vung = await layCuaSoGame(p.tenTienTrinh);
  if (phien !== p) return;
  if (vung.loi) return baoLoi(p, vung.loi);
  if (!vung.rong || !vung.cao) return baoLoi(p, 'Cửa sổ game có kích thước 0 (đang thu nhỏ?)');
  console.log(`[Agent] Cửa sổ "${tieuDe}" ${vung.rong}x${vung.cao} -> sẵn sàng phát hình`);

  p.phat = taoBoPhatHinh({
    ffmpeg,
    boNen,
    bitrate: p.maHoa.bitrate,
    fps: p.maHoa.fps,
    vung,
    ice: p.ice,
    guiTinHieu: (loai, duLieu) => socket.emit('tin-hieu', { phienId: p.phienId, loai, duLieu }),
    onKetNoi: () => baoTrangThai(p, 'dang_choi'),
    // Phím/chuột chỉ tới agent khi đúng phiên đang chạy
    onThaoTac: (tt) => { if (phien === p) agentInput.gui(tt); },
    onLoi: (chu) => baoLoi(p, chu),
  });
  agentInput.bat(p.tenTienTrinh);
  p.sanSang = true;
  // Người chơi đã vào trang trong lúc game đang bật -> tạo offer luôn
  if (p.nguoiChoiDangCho) p.phat.taoOffer();
}

function xuLyBatDau(lenh) {
  const p = { phienId: lenh.phienId, ice: lenh.ice, maHoa: anToan.doiMaHoa(lenh.maHoa), phat: null, sanSang: false, nguoiChoiDangCho: false };
  if (phien) return baoTrangThai(p, 'loi', 'Máy chủ đang bận phiên khác');
  if (!ffmpeg || !boNen) return baoTrangThai(p, 'loi', 'Máy chủ chưa có ffmpeg hoặc bộ nén hình dùng được');
  // Agent không tin lệnh: đường dẫn phải nằm trong kết quả quét + thư mục gốc cho phép (ADR-15)
  const kq = anToan.khoiChayGame(lenh, { quet: quetMoiNhat.exes, goc: thuMucGoc, tonTai: fs.existsSync, thamSoChoPhep }, spawn);
  if (!kq.ok) {
    console.error(`[Agent] Từ chối lệnh bật game của phiên #${p.phienId}: ${kq.loi}`);
    return baoTrangThai(p, 'loi', kq.loi);
  }
  p.tenTienTrinh = kq.tienTrinh;
  p.thuMucGame = kq.thuMucGame;
  p.pid = kq.tienTrinhCon.pid;
  phien = p;
  kq.tienTrinhCon.on('error', (err) => baoLoi(p, `Không bật được game: ${err.message}`));
  kq.tienTrinhCon.unref();
  console.log(`[Agent] Phiên #${p.phienId}: bật ${lenh.tenGame || 'game'}`);
  chayPhien(p).catch((err) => baoLoi(p, err.message));
}

// ----- Kết nối trung tâm -----
async function khoiDong() {
  let cauHinh;
  try {
    cauHinh = await ghep.docCauHinhKetNoi({ argv: process.argv.slice(2), env: process.env, tepCauHinh: FILE_CAU_HINH });
  } catch (err) {
    if (!(err instanceof ghep.LoiGhep)) throw err;
    console.error(err.message);
    process.exit(1);
  }
  if (process.argv.includes('--ghep')) console.log(`[Agent] Đã ghép với trung tâm ${cauHinh.trungTam} (máy #${cauHinh.maMay}). Lần sau chỉ cần: npm run host-agent`);

  // Thư mục quét game: mặc định hoặc "thuMucGame" trong cau-hinh-may.json (tùy chọn)
  let cauHinhRieng = {};
  try { cauHinhRieng = JSON.parse(fs.readFileSync(FILE_CAU_HINH, 'utf8')) || {}; } catch { /* không có thì dùng mặc định */ }
  const rieng = cauHinhRieng.thuMucGame;
  // Tham số chạy game cho phép theo từng file, do CHỦ PC khai ở đây (mặc định rỗng = game chạy không tham số). Web chỉ chọn trong danh sách này.
  thamSoChoPhep = anToan.docThamSoChoPhep(cauHinhRieng.thamSoChoPhep);
  if (Array.isArray(rieng) && rieng.length) {
    thuMucGoc = rieng.filter((x) => typeof x === 'string');
  } else {
    const thuMucSteam = await timThuMucSteam();
    thuMucGoc = thuMucGocMacDinh(process.env, { thuMucSteam, thuVienSteam: thuMucSteam ? docThuVienSteam(thuMucSteam) : [] });
  }
  console.log(`[Agent] Thư mục quét game: ${thuMucGoc.join(' ; ')}`);

  ffmpeg = await maHoaModule.timFfmpeg();
  if (ffmpeg) boNen = await maHoaModule.chonBoMaHoa({ ffmpeg });
  console.log(ffmpeg ? `[Agent] ffmpeg: ${ffmpeg}, bộ nén: ${boNen || '(không có bộ nén nào chạy được)'}` : '[Agent] Chưa tìm thấy ffmpeg (cài: winget install Gyan.FFmpeg). Máy vẫn kết nối nhưng chưa phát hình được.');

  socket = io(`${cauHinh.trungTam}/may-chu`, { auth: ghep.taoAuth(cauHinh), transports: ['websocket', 'polling'] });

  // Lỗi do middleware của server (sai khóa, bị chặn...) thì socket.io KHÔNG tự nối lại -> tự thử lại với thời gian chờ tăng dần.
  // Chỉ mã lỗi SAI_KHOA mới thoát (khóa sai thử lại vô ích); không dò chữ trong câu thông báo (SEC M3).
  let lanThuLai = 0;
  socket.on('connect', () => { lanThuLai = 0; });
  socket.on('connect_error', (err) => {
    console.error(`[Agent] Không kết nối được trung tâm: ${err.message}`);
    if (ketNoi.phanLoaiLoi(err).thoat) {
      console.error('[Agent] Khóa của máy không còn đúng. Vào Quản trị > Máy chủ > Cấp lại khóa rồi ghép lại bằng --ghep.');
      process.exit(1);
    }
    lanThuLai++;
    const cho = ketNoi.thoiGianCho(lanThuLai);
    console.log(`[Agent] Thử lại sau ${Math.round(cho / 1000)} giây`);
    setTimeout(() => { if (!socket.connected) socket.connect(); }, cho);
  });
  socket.on('chao', ({ ten }) => {
    console.log(`[Agent] Online với tên "${ten}"`);
    quetVaBao();
  });
  socket.on('quet:yeu-cau', quetVaBao);
  socket.on('disconnect', (lyDo) => {
    console.warn(`[Agent] Mất kết nối trung tâm (${lyDo})`);
    // Không còn ai điều phối phiên -> tắt game cho sạch máy (trung tâm cũng tự kết thúc phiên phía nó)
    if (phien) donDep(phien);
  });

  socket.on('phien:bat-dau', xuLyBatDau);

  socket.on('tin-hieu:nguoi-choi-vao', ({ phienId }) => {
    if (!phien || phien.phienId !== phienId) return;
    console.log(`[Agent] Người chơi vào phiên #${phienId}`);
    if (phien.sanSang) phien.phat.taoOffer();
    else phien.nguoiChoiDangCho = true; // game chưa lên -> tạo offer khi sẵn sàng
  });

  socket.on('tin-hieu:nguoi-choi-roi', () => {
    if (!phien) return;
    console.log('[Agent] Người chơi rời (trung tâm chờ 60 giây để quay lại)');
    phien.nguoiChoiDangCho = false;
    if (phien.phat) phien.phat.dongNguoiChoi();
  });

  socket.on('tin-hieu', ({ phienId, loai, duLieu }) => {
    if (phien && phien.phienId === phienId && phien.phat) phien.phat.nhanTinHieu(loai, duLieu);
  });

  socket.on('phien:ket-thuc', ({ phienId, lyDo }) => {
    if (!phien || phien.phienId !== phienId) return;
    console.log(`[Agent] Phiên #${phienId} kết thúc${lyDo ? `: ${lyDo}` : ''}`);
    donDep(phien);
  });

  const tat = () => {
    if (phien) donDep(phien);
    socket.close();
    setTimeout(() => process.exit(0), 500);
  };
  process.on('SIGINT', tat);
  process.on('SIGTERM', tat);
}

if (require.main === module) {
  khoiDong().catch((err) => {
    console.error(`[Agent] Lỗi khởi động: ${err.message}`);
    process.exit(1);
  });
}

module.exports = { tenTienTrinhHopLe };
