// WebRTC phía player: vào phòng bằng mã, nhận video từ host. Người làm: Thăng
// Player KHÔNG tự tạo offer: chờ host gửi offer, rồi trả answer (xem sơ đồ ở đầu host.js).

// Giữ chế độ Sáng/Tối giống trang chủ
if (localStorage.getItem('playnow_theme') === 'light') {
  document.documentElement.classList.add('che-do-sang');
}

const videoGame = document.getElementById('video-game');
const chuChuaCoHinh = document.getElementById('chu-chua-co-hinh');
const formVaoPhong = document.getElementById('form-vao-phong');
const oMaPhong = document.getElementById('o-ma-phong');
const nutVao = document.getElementById('nut-vao');
const nutThoat = document.getElementById('nut-thoat');
const oTrangThai = document.getElementById('trang-thai');
const chuTrangThai = document.getElementById('chu-trang-thai');

const soFps = document.getElementById('so-fps');
const soDoPhanGiai = document.getElementById('so-do-phan-giai');
const soPing = document.getElementById('so-ping');
const soBitrate = document.getElementById('so-bitrate');
let mbpsThucNhan = null; // bitrate thực nhận giây vừa rồi (Mbps)
let bitrateMayChu = null; // mức bitrate máy chủ đang đặt, vd '4M'

const socket = io();

let ketNoi = null;     // kết nối WebRTC tới host
let dangOTrongPhong = false;
let henGioDoSo = null; // setInterval đo số mỗi giây
let lanDoTruoc = null; // { soKhung, thoiGian } của lần đo trước, để tính FPS
let kenhInput = null;  // DataChannel "input" do host tạo: gửi phím/chuột sang máy chủ (QD-11)
let cheDoChuot = 'tuyet-doi'; // máy chủ cho biết theo game: 'tuyet-doi' (game 2D) hoặc 'khoa' (game 3D)

// Giống host.js: LAN không cần STUN/TURN
const CAU_HINH_WEBRTC = { iceServers: [] };

function datTrangThai(noiDung, loai = '') {
  chuTrangThai.textContent = noiDung;
  oTrangThai.dataset.loai = loai;
}

// Đưa giao diện về lúc chưa vào phòng
function veTrangThaiBanDau() {
  dongKetNoi();
  dangOTrongPhong = false;
  videoGame.srcObject = null;
  chuChuaCoHinh.hidden = false;
  oMaPhong.disabled = false;
  nutVao.disabled = false;
  nutThoat.disabled = true;
  phienId = null; // phòng đóng = phiên máy chủ tự bật (nếu có) cũng xong
  khoaNutGame(false);
}

// ===== ĐO CHẤT LƯỢNG STREAM =====
// getStats() = "bảng đồng hồ" của WebRTC: trả về rất nhiều mục, mình chỉ lấy 2 loại:
//   inbound-rtp (video đang nhận): đã giải mã bao nhiêu khung hình, khung rộng/cao bao nhiêu
//   candidate-pair (đường mạng đang dùng): thời gian gói tin đi + về (RTT)
// FPS tự tính = (số khung bây giờ - số khung 1 giây trước) / số giây trôi qua.
async function doSo() {
  if (!ketNoi) return;
  const baoCao = await ketNoi.getStats();

  let video = null;
  let duongMang = null;
  let maDuongDangDung = null;
  baoCao.forEach((muc) => {
    if (muc.type === 'inbound-rtp' && muc.kind === 'video') video = muc;
    if (muc.type === 'transport' && muc.selectedCandidatePairId) maDuongDangDung = muc.selectedCandidatePairId;
  });
  // Tìm đường mạng đang dùng; trình duyệt không ghi rõ thì lấy đường đã nối thành công
  baoCao.forEach((muc) => {
    if (muc.type !== 'candidate-pair') return;
    if (muc.id === maDuongDangDung || (!maDuongDangDung && muc.nominated && muc.state === 'succeeded')) {
      duongMang = muc;
    }
  });

  if (video && video.framesDecoded !== undefined) {
    if (lanDoTruoc) {
      const soGiay = (video.timestamp - lanDoTruoc.thoiGian) / 1000;
      const fps = (video.framesDecoded - lanDoTruoc.soKhung) / soGiay;
      soFps.textContent = Math.round(fps);

      // Tình trạng mạng trong giây vừa rồi: tỉ lệ gói mất + bitrate thực nhận
      const nhan = (video.packetsReceived || 0) - lanDoTruoc.goiNhan;
      const mat = Math.max(0, (video.packetsLost || 0) - lanDoTruoc.goiMat);
      const tiLeMat = nhan + mat > 0 ? mat / (nhan + mat) : 0;
      const mbpsNhan = ((video.bytesReceived - lanDoTruoc.byteNhan) * 8) / soGiay / 1e6;
      mbpsThucNhan = mbpsNhan;
      veSoBitrate();
      const rtt = duongMang && duongMang.currentRoundTripTime !== undefined
        ? Math.round(duongMang.currentRoundTripTime * 1000)
        : null;
      guiSoDoMang(tiLeMat, rtt);
    }
    lanDoTruoc = {
      soKhung: video.framesDecoded,
      thoiGian: video.timestamp,
      goiNhan: video.packetsReceived || 0,
      goiMat: video.packetsLost || 0,
      byteNhan: video.bytesReceived || 0,
    };
    if (video.frameWidth) soDoPhanGiai.textContent = `${video.frameWidth}x${video.frameHeight}`;
  }
  if (duongMang && duongMang.currentRoundTripTime !== undefined) {
    soPing.textContent = `${Math.round(duongMang.currentRoundTripTime * 1000)} ms`; // giây -> mili-giây
  }
}

function batDauDoSo() {
  dungDoSo();
  henGioDoSo = setInterval(doSo, 1000);
}

// Gửi số đo mạng cho máy chủ mỗi giây: máy chủ dùng để tự tăng/giảm bitrate (thich-ung-bitrate.js).
// Đi chung DataChannel "input" nhưng type:'mang' nên máy chủ không coi là phím.
function guiSoDoMang(mat, rtt) {
  if (kenhInput && kenhInput.readyState === 'open') {
    kenhInput.send(JSON.stringify({ type: 'mang', mat, rtt }));
  }
}

// Ô "Bitrate": thực nhận / mức máy chủ đang đặt
function veSoBitrate() {
  if (mbpsThucNhan === null) return;
  const dat = bitrateMayChu ? ` / ${bitrateMayChu}` : '';
  soBitrate.textContent = `${mbpsThucNhan.toFixed(1)} Mbps${dat}`;
}

function dungDoSo() {
  clearInterval(henGioDoSo);
  henGioDoSo = null;
  lanDoTruoc = null;
  mbpsThucNhan = null;
  bitrateMayChu = null;
  soBitrate.textContent = '–';
  soFps.textContent = '–';
  soDoPhanGiai.textContent = '–';
  soPing.textContent = '–';
}

function dongKetNoi() {
  dungDoSo();
  nhaHetPhim();
  kenhInput = null;
  capNhatChuDieuKhien();
  if (ketNoi) {
    ketNoi.close();
    ketNoi = null;
  }
}

// 1. Gửi mã phòng (giao ước: { maPhong } -> { ok } hoặc { ok: false, loi })
formVaoPhong.addEventListener('submit', (e) => {
  e.preventDefault(); // không cho form tải lại trang
  const maPhong = oMaPhong.value.trim().toUpperCase();

  datTrangThai('Đang vào phòng...', 'cho');
  socket.emit('vao-phong', { maPhong }, (ketQua) => {
    if (!ketQua.ok) {
      datTrangThai(ketQua.loi, 'loi'); // "Sai mã phòng" hoặc "Phòng đã đủ người"
      return;
    }
    dangOTrongPhong = true;
    oMaPhong.disabled = true;
    nutVao.disabled = true;
    nutThoat.disabled = false;
    datTrangThai('Đã vào phòng, chờ máy chủ gửi hình...', 'cho');
  });
});

// 2. Host gửi offer -> tạo kết nối, trả answer
socket.on('offer', async ({ sdp }) => {
  dongKetNoi();
  ketNoi = new RTCPeerConnection(CAU_HINH_WEBRTC);

  // Khi hình từ host tới nơi -> gắn vào thẻ <video>
  ketNoi.addEventListener('track', (e) => {
    videoGame.srcObject = e.streams[0];
    chuChuaCoHinh.hidden = true;
  });

  // Host tạo kênh "input" -> phía player nhận được ở sự kiện 'datachannel' (QD-11)
  ketNoi.addEventListener('datachannel', (e) => {
    if (e.channel.label !== 'input') return;
    kenhInput = e.channel;
    kenhInput.addEventListener('open', capNhatChuDieuKhien);
    kenhInput.addEventListener('open', guiFps); // vừa nối xong -> báo máy chủ FPS đã chọn
    kenhInput.addEventListener('close', capNhatChuDieuKhien);
    // Máy chủ báo mức bitrate vừa đổi (tự thích ứng theo mạng) -> hiện lên ô Bitrate
    kenhInput.addEventListener('message', (m) => {
      try {
        const tin = JSON.parse(m.data);
        if (tin.type === 'chat-luong') {
          bitrateMayChu = tin.bitrate;
          veSoBitrate();
        }
      } catch { /* tin lạ thì bỏ qua */ }
    });
  });

  // Gửi đường đi ICE của mình cho host
  ketNoi.addEventListener('icecandidate', (e) => {
    if (e.candidate) socket.emit('ice', { candidate: e.candidate });
  });

  ketNoi.addEventListener('connectionstatechange', () => {
    if (!ketNoi) return;
    const trangThai = ketNoi.connectionState;
    if (trangThai === 'connected') {
      datTrangThai('Đang xem màn hình máy chủ', 'ok');
      if (!henGioDoSo) batDauDoSo();
    }
    // disconnected = rớt mạng tạm thời, WebRTC tự thử nối lại vài giây; không được thì thành failed
    if (trangThai === 'disconnected') datTrangThai('Mạng chập chờn, đang chờ kết nối lại...', 'cho');
    if (trangThai === 'failed') datTrangThai('Kết nối video thất bại (kiểm tra mạng/tường lửa)', 'loi');
  });

  await ketNoi.setRemoteDescription(sdp);    // ghi nhận offer của host
  const answer = await ketNoi.createAnswer(); // soạn câu trả lời
  await ketNoi.setLocalDescription(answer);
  socket.emit('answer', { sdp: ketNoi.localDescription });
});

// 3. Nhận đường đi ICE của host
socket.on('ice', async ({ candidate }) => {
  if (!ketNoi) return;
  try {
    await ketNoi.addIceCandidate(candidate);
  } catch (err) {
    console.warn('Bỏ qua ICE lỗi:', err);
  }
});

// 4. Host dừng chia sẻ / tắt tab -> server báo roi-phong, phòng đã bị xóa
socket.on('roi-phong', () => {
  veTrangThaiBanDau();
  datTrangThai('Máy chủ đã đóng phòng', 'loi');
});

socket.on('disconnect', () => {
  if (dangOTrongPhong) {
    veTrangThaiBanDau();
    datTrangThai('Mất kết nối server', 'loi');
  }
});

// 5. Tự bấm Thoát phòng
nutThoat.addEventListener('click', () => {
  socket.emit('roi-phong'); // server trả ghế trống, báo host
  // Phòng do máy chủ tự bật -> báo kết thúc để tắt game, nhường máy cho người khác
  if (phienId) fetch(`/api/phien-choi/${phienId}/ket-thuc`, { method: 'POST' }).catch(() => {});
  veTrangThaiBanDau();
  datTrangThai('Đã thoát phòng');
});

// ===== GHIM FPS 30 / 60 / 90 (01/12) =====
// Bấm nút -> gửi { type: 'fps', fps } qua DataChannel "input" -> host.js tự chỉnh (không qua agent).
// Nhớ lựa chọn trong localStorage để lần sau vào phòng khỏi chọn lại.
// Phòng nhập mã tay cũng dùng được (chỉnh hình không nguy hiểm như bấm phím hộ).
const chonFps = document.getElementById('chon-fps');
let fpsDaChon = Number(localStorage.getItem('playnow_fps')) || 60;

function veNutFps() {
  chonFps.querySelectorAll('button').forEach((nut) => {
    nut.classList.toggle('dang-chon', Number(nut.dataset.fps) === fpsDaChon);
  });
}

function guiFps() {
  if (kenhInput && kenhInput.readyState === 'open') {
    kenhInput.send(JSON.stringify({ type: 'fps', fps: fpsDaChon }));
  }
}

chonFps.addEventListener('click', (e) => {
  const nut = e.target.closest('button[data-fps]');
  if (!nut) return;
  fpsDaChon = Number(nut.dataset.fps);
  localStorage.setItem('playnow_fps', fpsDaChon);
  veNutFps();
  guiFps(); // chưa vào phòng thì thôi, lúc kênh mở sẽ tự gửi
});
veNutFps();

// ===== CHỌN GAME, MÁY CHỦ TỰ BẬT (30/11) =====
// Bấm game -> POST /api/phien-choi -> bộ điều phối bật game + mở trình duyệt máy chủ
// -> trang này hỏi trạng thái mỗi giây -> có mã phòng thì tự điền và tự bấm "Vào phòng".
// Hỏi mỗi giây (polling) cho dễ hiểu; ngoài kia hay để server tự báo qua socket (push), đỡ tốn yêu cầu.
const dsGame = document.getElementById('ds-game-choi');
let phienId = null;   // id phiên chơi máy chủ tự bật (null = không có)
let henGioHoi = null;

const CHU_TRANG_THAI_PHIEN = {
  'dang-bat-game': 'Máy chủ đang bật game (có thể mất cả phút)...',
  'dang-mo-may-chu': 'Game đã mở, máy chủ đang chia sẻ hình...',
};

function khoaNutGame(khoa) {
  dsGame.querySelectorAll('button').forEach((nut) => { nut.disabled = khoa; });
}

async function taiDanhSachGame() {
  const res = await fetch('/api/phien-choi/games');
  if (!res.ok) return;
  const { games } = await res.json();
  if (!games.length) {
    dsGame.innerHTML = '<p class="host-goi-y">Chưa có máy chủ game nào kết nối (máy chủ chạy <b>npm run may-chu</b>).</p>';
    return;
  }
  dsGame.replaceChildren(
    ...games.map((game) => {
      const nut = document.createElement('button');
      nut.type = 'button';
      nut.className = 'nut nut-vien host-nut';
      // textContent (không innerHTML): tên game có ký tự lạ cũng không thành code
      nut.textContent = `▶ ${game.ten} · ${game.soMayRanh}/${game.soMay} máy rảnh`;
      if (!game.soMayRanh) nut.title = 'Các máy chủ có game này đều đang có người chơi';
      nut.addEventListener('click', () => choiGame(game.id));
      return nut;
    })
  );
}

async function choiGame(gameId) {
  if (dangOTrongPhong) return;
  khoaNutGame(true);
  datTrangThai('Đang xin máy chủ...', 'cho');
  const res = await fetch('/api/phien-choi', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ gameId }),
  });
  const ketQua = await res.json();
  if (!ketQua.ok) {
    datTrangThai(ketQua.loi, 'loi'); // vd "Máy chủ đang bận, có người khác đang chơi"
    khoaNutGame(false);
    return;
  }
  phienId = ketQua.phienId;
  hoiTrangThai();
}

async function hoiTrangThai() {
  clearTimeout(henGioHoi);
  if (!phienId) return;
  let ketQua;
  try {
    ketQua = await (await fetch(`/api/phien-choi/${phienId}`)).json();
  } catch {
    ketQua = { ok: false, loi: 'Mất kết nối server' };
  }

  if (ketQua.trangThai === 'san-sang') {
    cheDoChuot = ketQua.cheDoChuot === 'khoa' ? 'khoa' : 'tuyet-doi';
    oMaPhong.value = ketQua.maPhong;
    formVaoPhong.requestSubmit(); // như tự bấm nút "Vào phòng" -> chạy đúng đoạn code nhập mã ở trên
    return;
  }
  if (!ketQua.ok || ketQua.trangThai === 'loi' || ketQua.trangThai === 'da-ket-thuc') {
    datTrangThai(ketQua.loi || 'Phiên chơi đã kết thúc', 'loi');
    phienId = null;
    khoaNutGame(false);
    return;
  }
  const oMay = ketQua.tenMayChu ? ` [máy ${ketQua.tenMayChu}]` : '';
  datTrangThai((CHU_TRANG_THAI_PHIEN[ketQua.trangThai] || 'Đang chuẩn bị...') + oMay, 'cho');
  henGioHoi = setTimeout(hoiTrangThai, 1000);
}

// Trang game của Thắng chỉ cần đặt nút Chơi dẫn tới /pages/player.html?game=<id> là tự chạy
taiDanhSachGame().then(() => {
  const gameTuUrl = Number(new URLSearchParams(location.search).get('game'));
  if (gameTuUrl) choiGame(gameTuUrl);
});

// Số máy rảnh thay đổi khi người khác vào/ra -> lúc chưa chơi thì cứ 5 giây làm mới danh sách 1 lần
setInterval(() => {
  if (!phienId && !dangOTrongPhong) taiDanhSachGame().catch(() => {});
}, 5000);

// ===== ĐIỀU KHIỂN: GỬI PHÍM + CHUỘT SANG MÁY CHỦ (QD-11, 30/11) =====
// Bắt phím/chuột trên trang này -> gửi qua DataChannel "input" (giao ước ở du-an/CHIA_VIEC.md mục 4)
// -> host.js chuyển lên server -> agent bấm giả vào game.
// Chỉ khi chơi game máy chủ tự bật (có phienId): phòng nhập mã tay không có agent.
//
// 2 chế độ chuột (máy chủ báo theo từng game):
//   'tuyet-doi': gửi VỊ TRÍ (x, y tỉ lệ 0–1 trên hình) -> game 2D bấm vào ô (Pikachu, PvZ, Flappy Bird)
//   'khoa'     : khóa con trỏ vào khung hình (Pointer Lock), gửi ĐỘ DỊCH dx, dy -> game 3D xoay camera
const chuDieuKhien = document.getElementById('chu-dieu-khien');
const phimDangGiu = new Set(); // e.code đang giữ -> mất tập trung thì biết đường nhả
const nutDangGiu = new Set();  // nút chuột đang giữ
let viTriCho = null;           // vị trí chuột mới nhất chưa gửi
let dichCho = { dx: 0, dy: 0 }; // độ dịch cộng dồn chưa gửi
let daHenKhung = false;

function dieuKhienDuoc() {
  return Boolean(phienId && kenhInput && kenhInput.readyState === 'open');
}

function gui(thaoTac) {
  if (dieuKhienDuoc()) kenhInput.send(JSON.stringify(thaoTac));
}

function capNhatChuDieuKhien() {
  if (!dieuKhienDuoc()) chuDieuKhien.textContent = 'Chỉ có khi chơi game máy chủ tự bật';
  else if (cheDoChuot === 'tuyet-doi') chuDieuKhien.textContent = '🎮 Đang bật: di chuột, bấm trên hình và gõ phím là game nhận';
  else if (document.pointerLockElement === videoGame) chuDieuKhien.textContent = '🎮 Đang khóa chuột. Bấm Esc để nhả';
  else chuDieuKhien.textContent = '🎮 Đang bật: bấm vào hình để khóa chuột (game 3D)';
}

// Người chơi Alt+Tab, chuyển tab, rời phòng -> nhả hết, nếu không phím W sẽ "kẹt" ở máy chủ
function nhaHetPhim() {
  phimDangGiu.clear();
  nutDangGiu.clear();
  gui({ type: 'nha-het' });
}

// Video hiện kiểu object-fit: contain -> có thể có viền đen 2 bên hoặc trên dưới.
// Tính khung HÌNH THẬT bên trong thẻ <video> để đổi vị trí chuột ra tỉ lệ 0–1 cho đúng.
function viTriTiLe(e) {
  const khung = videoGame.getBoundingClientRect();
  const { videoWidth: rong, videoHeight: cao } = videoGame;
  if (!rong || !cao) return null;
  const tiLe = Math.min(khung.width / rong, khung.height / cao);
  const w = rong * tiLe;
  const h = cao * tiLe;
  const x = (e.clientX - (khung.left + (khung.width - w) / 2)) / w;
  const y = (e.clientY - (khung.top + (khung.height - h) / 2)) / h;
  if (x < 0 || x > 1 || y < 0 || y > 1) return null; // bấm vào viền đen -> bỏ
  return { x, y };
}

// Chuột di rất nhiều lần mỗi giây -> gom lại, mỗi khung hình (~60 lần/giây) gửi 1 lần cho đỡ nghẽn
function henGuiChuot() {
  if (daHenKhung) return;
  daHenKhung = true;
  requestAnimationFrame(() => {
    daHenKhung = false;
    if (viTriCho) {
      gui({ type: 'pos', ...viTriCho });
      viTriCho = null;
    }
    const dx = Math.max(-1000, Math.min(1000, Math.round(dichCho.dx)));
    const dy = Math.max(-1000, Math.min(1000, Math.round(dichCho.dy)));
    if (dx || dy) gui({ type: 'move', dx, dy });
    dichCho = { dx: dichCho.dx - dx, dy: dichCho.dy - dy }; // giữ phần lẻ cho lần sau
  });
}

// --- Bàn phím ---
function xuLyPhim(e, xuong) {
  if (!dieuKhienDuoc()) return;
  if (e.target.closest?.('input, textarea')) return; // đang gõ vào ô nhập thì không gửi
  e.preventDefault(); // Space/mũi tên không cuộn trang, F5 không tải lại trang giữa trận
  if (xuong) {
    if (e.repeat) return; // giữ phím lâu thì trình duyệt lặp keydown; máy chủ chỉ cần biết "đang giữ"
    phimDangGiu.add(e.code);
  } else if (!phimDangGiu.delete(e.code)) {
    return; // nhả phím chưa từng gửi xuống (vd phím bấm trước khi vào phòng)
  }
  gui({ type: 'key', code: e.code, down: xuong }); // code = phím VẬT LÝ, không đổi theo Unikey
}
document.addEventListener('keydown', (e) => xuLyPhim(e, true));
document.addEventListener('keyup', (e) => xuLyPhim(e, false));

// --- Chuột ---
videoGame.addEventListener('mousedown', (e) => {
  if (!dieuKhienDuoc() || e.button > 2) return;
  e.preventDefault();
  if (cheDoChuot === 'khoa' && document.pointerLockElement !== videoGame) {
    videoGame.requestPointerLock(); // lần bấm đầu chỉ để khóa chuột, không gửi
    return;
  }
  if (cheDoChuot === 'tuyet-doi') {
    const viTri = viTriTiLe(e);
    if (!viTri) return;
    gui({ type: 'pos', ...viTri }); // đặt chuột đúng chỗ TRƯỚC khi bấm
  }
  nutDangGiu.add(e.button);
  gui({ type: 'mouse', button: e.button, down: true });
});

// Nghe ở window (không chỉ video): bấm giữ rồi kéo ra ngoài hình mới thả vẫn nhả được
window.addEventListener('mouseup', (e) => {
  if (!nutDangGiu.delete(e.button)) return;
  if (cheDoChuot === 'tuyet-doi') {
    const viTri = viTriTiLe(e);
    if (viTri) gui({ type: 'pos', ...viTri });
  }
  gui({ type: 'mouse', button: e.button, down: false });
});

document.addEventListener('mousemove', (e) => {
  if (!dieuKhienDuoc()) return;
  if (cheDoChuot === 'khoa') {
    if (document.pointerLockElement !== videoGame) return;
    dichCho.dx += e.movementX;
    dichCho.dy += e.movementY;
  } else {
    if (e.target !== videoGame && !nutDangGiu.size) return; // chuột ngoài hình, không kéo thả -> bỏ
    const viTri = viTriTiLe(e);
    if (!viTri) return;
    viTriCho = viTri;
  }
  henGuiChuot();
});

// passive: false thì mới chặn được trang bị cuộn khi lăn chuột trên hình
videoGame.addEventListener('wheel', (e) => {
  if (!dieuKhienDuoc()) return;
  e.preventDefault();
  gui({ type: 'wheel', dy: e.deltaY });
}, { passive: false });

videoGame.addEventListener('contextmenu', (e) => {
  if (dieuKhienDuoc()) e.preventDefault(); // chuột phải dành cho game, không hiện menu trình duyệt
});

document.addEventListener('pointerlockchange', capNhatChuDieuKhien);
window.addEventListener('blur', () => { if (dieuKhienDuoc()) nhaHetPhim(); });
document.addEventListener('visibilitychange', () => { if (document.hidden && dieuKhienDuoc()) nhaHetPhim(); });
