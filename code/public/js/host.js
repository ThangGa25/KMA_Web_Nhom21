// WebRTC phía host: getDisplayMedia, gửi video. Người làm: Thăng
// BƯỚC 1 (30/11): chia sẻ màn hình -> xem trước -> tạo phòng lấy mã.
// BƯỚC 2 (30/11): khi có người vào thì tạo RTCPeerConnection, gửi video sang player.
//
// Thứ tự "bắt tay" WebRTC (server của Phúc chỉ chuyển tin, không đụng vào video):
//   Host: tạo offer  --offer-->  Player: nhận offer, tạo answer
//   Host: nhận answer <--answer-- Player
//   Hai bên gửi ice qua lại (địa chỉ IP/cổng có thể nối tới) -> nối thẳng -> video chạy

// Giữ chế độ Sáng/Tối giống trang chủ (main.js của Thắng lưu trong localStorage)
if (localStorage.getItem('playnow_theme') === 'light') {
  document.documentElement.classList.add('che-do-sang');
}

// Lấy các thẻ HTML cần dùng
const videoXemTruoc = document.getElementById('video-xem-truoc');
const chuChuaChiaSe = document.getElementById('chu-chua-chia-se');
const oMaPhong = document.getElementById('ma-phong');
const oTrangThai = document.getElementById('trang-thai');
const chuTrangThai = document.getElementById('chu-trang-thai');
const nutChiaSe = document.getElementById('nut-chia-se');
const nutDung = document.getElementById('nut-dung');

// "Luồng" hình ảnh màn hình đang chia sẻ (null = chưa chia sẻ)
let luongManHinh = null;

// Kết nối WebRTC tới player (null = chưa có ai). Mỗi phòng chỉ 1 player nên 1 biến là đủ.
let ketNoi = null;

// Cấu hình WebRTC. Trong mạng LAN (mức 2) hai máy thấy nhau trực tiếp nên không cần máy chủ STUN/TURN.
// Mức 2.5 (khác mạng) sẽ thêm iceServers ở đây.
const CAU_HINH_WEBRTC = { iceServers: [] };

// ===== GHIM FPS (01/12): người chơi chọn 30 / 60 / 90, gửi qua DataChannel { type: 'fps', fps } =====
// Lỗi đã gặp: chơi 1–2 phút là tụt còn 1–2 FPS. Lý do: quay màn hình mặc định coi nội dung là "chữ/slide"
// -> máy quá tải thì trình duyệt GIỮ NÉT, BỎ KHUNG HÌNH. Game thì ngược lại: thà mờ một chút còn hơn đứng hình.
// Nên "ghim" = giữ số khung hình, quá tải thì hạ độ phân giải (GeForce NOW, Parsec cũng làm vậy).
const FPS_CHO_PHEP = [30, 60, 90];
const KICH_THUOC_TOI_DA = { width: { max: 1920 }, height: { max: 1080 } };
let fpsGhim = 60;           // mặc định trước khi người chơi chọn
let nguoiGuiVideo = null;   // RTCRtpSender: "người đưa hàng" của video, chỉnh được trần FPS khi đang chạy

async function ghimFps(fps) {
  if (!FPS_CHO_PHEP.includes(fps)) return; // số lạ -> bỏ
  fpsGhim = fps;

  // 1. Bảo trình duyệt QUAY màn hình đúng số khung/giây này.
  //    applyConstraints thay TOÀN BỘ ràng buộc cũ nên phải ghi lại cả giới hạn kích thước.
  const track = luongManHinh && luongManHinh.getVideoTracks()[0];
  if (track) {
    try {
      await track.applyConstraints({ ...KICH_THUOC_TOI_DA, frameRate: { max: fps } });
    } catch (err) {
      console.warn('Không đổi được FPS quay màn hình:', err);
    }
  }

  // 2. Bảo bộ NÉN video: tối đa bấy nhiêu khung, và khi quá tải thì giữ khung hình, hạ độ phân giải.
  if (nguoiGuiVideo) {
    const thamSo = nguoiGuiVideo.getParameters(); // phải lấy ra, sửa, rồi đặt lại ngay
    if (thamSo.encodings && thamSo.encodings[0]) thamSo.encodings[0].maxFramerate = fps;
    thamSo.degradationPreference = 'maintain-framerate';
    try {
      await nguoiGuiVideo.setParameters(thamSo);
    } catch (err) {
      console.warn('Không đặt được tham số bộ nén:', err);
    }
  }
}

// ===== CHẾ ĐỘ TỰ ĐỘNG (30/11; mức 2 – nhiều máy chủ game, QD-14) =====
// Người chơi bấm "Chơi" -> bộ điều phối TRUNG TÂM chọn một máy chủ game -> máy đó bật game rồi tự mở trang này
// ở localhost CỦA NÓ, kèm ?phien=...&ve=...&trungTam=... trong một Edge riêng có cờ tự chọn cửa sổ game.
// Không có phien + ve = chế độ tay như cũ (người đăng nhập ở trung tâm tự bấm Chia sẻ).
const thamSoUrl = new URLSearchParams(location.search);
const PHIEN = thamSoUrl.get('phien');
const VE = thamSoUrl.get('ve'); // "vé" bí mật, chứng minh với máy chủ game mình là trình duyệt máy chủ thật
const tuDong = Boolean(PHIEN && VE);
const TRUNG_TAM = thamSoUrl.get('trungTam'); // vd http://192.168.1.119:3000
let henGioKetThuc = null; // người chơi rời mà không quay lại sau 30 giây -> kết thúc phiên, tắt game

// Kết nối Socket.IO (hàm io() có sẵn nhờ file /socket.io/socket.io.js). Chế độ tự động có HAI kết nối:
//   socket       -> MÁY TRUNG TÂM: signaling (tao-phong, offer/answer/ice) – nơi người chơi cũng kết nối tới
//   socketMayChu -> MÁY CHỦ GAME (chính máy này, localhost): gửi phím/chuột cho agent, kèm vé
// Chế độ tay: chỉ 1 kết nối tới chính trang đang mở (trung tâm).
const socket = tuDong && TRUNG_TAM ? io(TRUNG_TAM) : io();
const socketMayChu = tuDong ? io({ auth: { phien: PHIEN, ve: VE } }) : null;

// Thao tác người chơi gửi tới qua DataChannel -> chuyển cho agent trên máy này.
// Chế độ tay KHÔNG có agent: ai đó điều khiển máy mình mà không có phiên là nguy hiểm.
function chuyenThaoTac(thaoTac) {
  if (socketMayChu) socketMayChu.emit('thao-tac', thaoTac);
}

// Báo cho máy chủ game (đường dẫn tương đối = chính máy này): 'bao-cao' (mã phòng / lỗi) hoặc 'ket-thuc'.
// Máy chủ game tự chuyển tiếp lên trung tâm.
function baoDieuPhoi(viec, duLieu = {}) {
  if (!tuDong) return;
  fetch(`/api/phien-choi/${PHIEN}/${viec}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ve: VE, ...duLieu }),
  }).catch(() => {});
}

// Đổi chữ trạng thái + màu chấm tròn ('cho' = vàng, 'ok' = xanh, 'loi' = đỏ, '' = xám)
function datTrangThai(noiDung, loai = '') {
  chuTrangThai.textContent = noiDung;
  oTrangThai.dataset.loai = loai;
}

// Khi bấm "Chia sẻ màn hình" (chế độ tay) hoặc ngay lúc mở trang (chế độ tự động)
async function batDauChiaSe() {
  try {
    // 1. Xin trình duyệt quyền chia sẻ màn hình. Trình duyệt tự hiện hộp chọn
    //    (cả màn hình / một cửa sổ / một tab). Người dùng bấm Hủy -> nhảy xuống catch.
    luongManHinh = await navigator.mediaDevices.getDisplayMedia({
      // Tối đa 60 khung hình/giây; giới hạn 1920x1080 vì màn hình độ phân giải cao (vd 2880x1800)
      // làm máy nén video nặng mà mạng gửi không kịp -> giật. Máy yếu thì trình duyệt tự giảm tiếp.
      // Xin tối đa 90 để người chơi chọn được 90; ghimFps() hạ xuống số người chơi chọn.
      video: { frameRate: { max: 90 }, ...KICH_THUOC_TOI_DA },
      audio: false, // chưa gửi tiếng
    });
    // Gợi ý cho trình duyệt: đây là hình CHUYỂN ĐỘNG (game), không phải slide -> ưu tiên giữ FPS
    luongManHinh.getVideoTracks()[0].contentHint = 'motion';
    await ghimFps(fpsGhim);
  } catch (err) {
    datTrangThai('Bạn đã hủy hoặc trình duyệt không cho chia sẻ', 'loi');
    baoDieuPhoi('bao-cao', { loi: 'Trình duyệt máy chủ không chia sẻ được cửa sổ game' });
    return;
  }

  // 2. Hiện màn hình lên thẻ <video> để host tự xem trước
  videoXemTruoc.srcObject = luongManHinh;
  chuChuaChiaSe.hidden = true;
  nutChiaSe.disabled = true;
  nutDung.disabled = false;

  // Người dùng bấm "Dừng chia sẻ" trên thanh của trình duyệt -> coi như bấm nút Dừng
  luongManHinh.getVideoTracks()[0].addEventListener('ended', dungChiaSe);

  // 3. Xin server tạo phòng (giao ước: gửi {} -> nhận { maPhong })
  datTrangThai('Đang tạo phòng...', 'cho');
  socket.emit('tao-phong', {}, (ketQua) => {
    oMaPhong.textContent = ketQua.maPhong;
    datTrangThai('Đang chờ người chơi vào phòng', 'cho');
    baoDieuPhoi('bao-cao', { maPhong: ketQua.maPhong }); // tự động: người chơi nhận mã này, khỏi gõ tay
    // Tự động: người chơi đã tắt trang trước khi kịp vào -> 60 giây không ai vào thì tắt game, nhường máy
    if (tuDong) henGioKetThuc = setTimeout(() => baoDieuPhoi('ket-thuc'), 60 * 1000);
  });
}

nutChiaSe.addEventListener('click', batDauChiaSe);

// Server báo có người chơi vừa nhập đúng mã (giao ước: { playerId })
socket.on('co-nguoi-vao', async () => {
  if (!luongManHinh) return; // phòng chỉ tồn tại khi đang chia sẻ, nhưng cứ kiểm tra cho chắc
  clearTimeout(henGioKetThuc); // người chơi quay lại kịp -> không tắt game nữa
  dongKetNoi(); // lỡ còn kết nối cũ của người chơi trước thì đóng đi

  datTrangThai('Có người vào, đang kết nối video...', 'cho');
  ketNoi = new RTCPeerConnection(CAU_HINH_WEBRTC);

  // 1. Gắn hình màn hình vào kết nối (giống bỏ hàng lên xe trước khi chạy)
  luongManHinh.getTracks().forEach((track) => {
    const nguoiGui = ketNoi.addTrack(track, luongManHinh);
    if (track.kind === 'video') nguoiGuiVideo = nguoiGui;
  });
  ghimFps(fpsGhim); // kết nối mới -> đặt lại trần FPS cho bộ nén mới

  // 2. Mỗi khi trình duyệt tìm ra một đường đi (ICE) thì gửi cho player qua server
  ketNoi.addEventListener('icecandidate', (e) => {
    if (e.candidate) socket.emit('ice', { candidate: e.candidate });
  });

  // 3. Theo dõi trạng thái kết nối để báo lên giao diện
  ketNoi.addEventListener('connectionstatechange', () => {
    if (!ketNoi) return;
    const trangThai = ketNoi.connectionState;
    if (trangThai === 'connected') datTrangThai('Đang stream cho người chơi', 'ok');
    // disconnected = rớt mạng tạm thời, WebRTC tự thử nối lại; không được thì thành failed
    if (trangThai === 'disconnected') datTrangThai('Mạng chập chờn, đang chờ người chơi kết nối lại...', 'cho');
    if (trangThai === 'failed') datTrangThai('Kết nối video thất bại (kiểm tra mạng/tường lửa)', 'loi');
  });

  // 3b. Kênh dữ liệu "input" để nhận phím/chuột (QD-11). Phải tạo TRƯỚC createOffer để có trong offer.
  //     ordered (đúng thứ tự) + mặc định gửi lại khi mất gói: mất tin "nhả phím W" là nhân vật chạy mãi.
  const kenhInput = ketNoi.createDataChannel('input', { ordered: true });
  kenhInput.addEventListener('message', (e) => {
    let thaoTac;
    try {
      thaoTac = JSON.parse(e.data);
    } catch {
      return; // không phải JSON -> bỏ
    }
    // Tin chọn FPS là việc của host (trình duyệt), không gửi cho agent bấm phím
    if (thaoTac && thaoTac.type === 'fps') {
      ghimFps(Number(thaoTac.fps));
      return;
    }
    chuyenThaoTac(thaoTac);
  });
  kenhInput.addEventListener('close', () => chuyenThaoTac({ type: 'nha-het' }));

  // 4. Tạo offer (bản mô tả: tôi gửi video loại gì, mã hóa ra sao) và gửi cho player
  const offer = await ketNoi.createOffer();
  await ketNoi.setLocalDescription(offer);
  socket.emit('offer', { sdp: ketNoi.localDescription });
});

// Player trả lời offer (giao ước: { sdp })
socket.on('answer', async ({ sdp }) => {
  if (!ketNoi) return;
  await ketNoi.setRemoteDescription(sdp);
});

// Player gửi đường đi ICE của họ (giao ước: { candidate })
socket.on('ice', async ({ candidate }) => {
  if (!ketNoi) return;
  try {
    await ketNoi.addIceCandidate(candidate);
  } catch (err) {
    console.warn('Bỏ qua ICE lỗi:', err);
  }
});

// Server báo người chơi đã rời phòng (phòng vẫn mở, chờ người mới)
socket.on('roi-phong', () => {
  dongKetNoi();
  datTrangThai('Người chơi đã rời. Đang chờ người mới', 'cho');
  // Tự động: phòng là của riêng người chơi đó. Họ lỡ F5 thì có 30 giây quay lại, quá thì kết thúc phiên.
  // (Ngoài kia cũng vậy: rớt mạng vài phút GeForce NOW mới xóa máy ảo của bạn.)
  if (tuDong) {
    clearTimeout(henGioKetThuc);
    henGioKetThuc = setTimeout(() => baoDieuPhoi('ket-thuc'), 30 * 1000);
  }
});

// Đóng kết nối WebRTC hiện tại (nếu có)
function dongKetNoi() {
  chuyenThaoTac({ type: 'nha-het' }); // người chơi đi rồi thì không phím nào được giữ nữa
  if (ketNoi) {
    ketNoi.close();
    ketNoi = null;
  }
  nguoiGuiVideo = null;
}

// Mất kết nối tới server (tắt server, rớt mạng) -> phòng trên server cũng bị xóa
socket.on('disconnect', () => {
  if (luongManHinh) {
    datTrangThai('Mất kết nối server. Bấm Dừng rồi chia sẻ lại', 'loi');
  }
});

// Dừng chia sẻ: tắt màn hình, báo server đóng phòng, đưa giao diện về ban đầu
function dungChiaSe() {
  if (!luongManHinh) return; // đã dừng rồi thì thôi (tránh chạy 2 lần)

  dongKetNoi(); // ngắt video tới player
  luongManHinh.getTracks().forEach((track) => track.stop()); // tắt hẳn việc quay màn hình
  luongManHinh = null;
  videoXemTruoc.srcObject = null;

  socket.emit('roi-phong'); // server xóa phòng và báo cho player (nếu có)

  oMaPhong.textContent = '––––––';
  chuChuaChiaSe.hidden = false;
  nutChiaSe.disabled = false;
  nutDung.disabled = true;
  datTrangThai('Đã dừng chia sẻ');
  baoDieuPhoi('ket-thuc'); // tự động: cửa sổ game bị đóng (hình tự dừng) hoặc bấm Dừng -> dọn phiên
}

nutDung.addEventListener('click', dungChiaSe);

// Chế độ tự động: không chờ ai bấm, chia sẻ luôn
if (tuDong) {
  nutChiaSe.hidden = true;
  datTrangThai('Máy chủ tự động: đang chia sẻ cửa sổ game...', 'cho');
  batDauChiaSe();
}
