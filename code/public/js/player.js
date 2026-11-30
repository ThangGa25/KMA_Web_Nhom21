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

const socket = io();

let ketNoi = null;     // kết nối WebRTC tới host
let dangOTrongPhong = false;
let henGioDoSo = null; // setInterval đo số mỗi giây
let lanDoTruoc = null; // { soKhung, thoiGian } của lần đo trước, để tính FPS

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
    }
    lanDoTruoc = { soKhung: video.framesDecoded, thoiGian: video.timestamp };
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

function dungDoSo() {
  clearInterval(henGioDoSo);
  henGioDoSo = null;
  lanDoTruoc = null;
  soFps.textContent = '–';
  soDoPhanGiai.textContent = '–';
  soPing.textContent = '–';
}

function dongKetNoi() {
  dungDoSo();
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
  veTrangThaiBanDau();
  datTrangThai('Đã thoát phòng');
});
