// TRANG CHƠI: hàng chờ (thời gian thực) -> kết nối WebRTC tới máy chủ -> chơi -> kết thúc.
//
// Luồng WebRTC (máy chủ là bên "mời" – tạo offer):
//   1. Trang này báo server "tôi vào phiên X" (socket 'phien:vao').
//   2. Server báo máy chủ -> máy chủ tạo offer (mô tả luồng video + DataChannel) -> server chuyển cho trang này.
//   3. Trang này tạo answer -> server chuyển lại máy chủ. Hai bên trao đổi ICE candidate (các đường mạng có thể nối).
//   4. Nối xong: video đi THẲNG từ máy chủ tới trình duyệt (mã hóa DTLS-SRTP), không qua server web.
//      Phím/chuột đi ngược lại qua DataChannel "input" (cũng mã hóa DTLS).
const phienId = Number(new URLSearchParams(location.search).get('phien'));
const khungTrangThai = document.getElementById('khung-trang-thai');
const khungChoi = document.getElementById('khung-choi');
const video = document.getElementById('video-game');
const lopPhu = document.getElementById('lop-phu');
const nhanKetNoi = document.getElementById('nhan-ket-noi');

let socket = null;
let phien = null;           // trạng thái phiên mới nhất từ server
let ketNoi = null;          // RTCPeerConnection
let kenhInput = null;       // DataChannel "input"
let cauHinhIce = null;
let henGioDo = null;
let lanDoTruoc = null;
let mocDongHo = null;       // { conLaiGiay, luc } để đếm ngược mượt giữa 2 lần server báo
let dangXinDieuKhien = false;

// ===== HIỂN THỊ THEO TRẠNG THÁI =====
const BUOC = ['Xếp hàng', 'Cấp máy', 'Kết nối', 'Đang chơi'];
function veTienTrinh(buocHienTai) {
  return tao('div', { className: 'tien-trinh', 'aria-hidden': 'true' },
    ...BUOC.map((ten, i) => tao('span', { className: i < buocHienTai ? 'xong' : i === buocHienTai ? 'dang' : '' }, ten)));
}

function hienKhungTrangThai(...noiDung) {
  khungChoi.hidden = true;
  khungTrangThai.replaceChildren(tao('div', { className: 'the the-cho' }, ...noiDung));
}

function veHangCho(p) {
  const nutRoi = tao('button', { type: 'button', className: 'nut nut-phu' }, 'Rời hàng chờ');
  nutRoi.addEventListener('click', () => thoat(nutRoi));
  hienKhungTrangThai(
    tao('p', { className: 'chu-phu' }, `Đang chờ máy cho ${p.tenGame}`),
    tao('p', { className: 'chu-phu nho' }, 'Vị trí của bạn'),
    tao('div', { className: 'so-thu-tu', id: 'vi-tri' }, String(p.viTri || 1)),
    tao('p', {}, p.viTri > 1 ? `Còn ${p.viTri - 1} người trước bạn. Trang tự cập nhật, không cần tải lại.` : 'Bạn là người tiếp theo. Máy rảnh là được cấp ngay.'),
    veTienTrinh(0),
    tao('p', { className: 'chu-phu nho' }, 'Chưa tính tiền khi đang chờ. Chờ quá 15 phút hệ thống tự hủy.'),
    nutRoi);
}

function veKetThuc(p) {
  DieuKhien.dung();
  dongKetNoi();
  const tieuDe = { ket_thuc: 'Phiên chơi đã kết thúc', huy: 'Đã hủy phiên', loi: 'Phiên chơi gặp sự cố' }[p.trangThai] || 'Phiên đã đóng';
  hienKhungTrangThai(
    tao('h1', {}, tieuDe),
    p.lyDoKetThuc ? tao('p', { className: 'chu-phu' }, `Lý do: ${p.lyDoKetThuc}`) : null,
    tao('ul', { className: 'danh-sach-gon' },
      tao('li', {}, tao('span', { className: 'chu-phu' }, 'Game'), tao('span', {}, p.tenGame)),
      tao('li', {}, tao('span', { className: 'chu-phu' }, 'Thời gian tính tiền'), tao('b', {}, DinhDang.thoiLuong(p.soGiayTinhTien || 0))),
      tao('li', {}, tao('span', { className: 'chu-phu' }, 'Giờ chơi còn lại'), tao('span', {}, DinhDang.thoiLuong(Math.max(0, p.soDuGiay))))),
    tao('div', { className: 'hero-nut cach-tren' },
      tao('a', { className: 'nut nut-chinh', href: `/game.html?id=${p.gameId}` }, 'Chơi lại'),
      tao('a', { className: 'nut nut-phu', href: '/tai-khoan.html' }, 'Xem lịch sử')));
  khungTrangThai.querySelector('.hero-nut').classList.add('can-giua');
  Khung.capNhatSoDu();
}

function veManHinhChoi(p) {
  khungTrangThai.replaceChildren();
  khungChoi.hidden = false;
  document.getElementById('ten-game-choi').textContent = p.tenGame;
  document.getElementById('goi-y-dieu-khien').textContent = p.cheDoChuot === 'khoa'
    ? 'Bấm vào hình để khóa chuột (game 3D). Nhấn Esc để nhả chuột. Phím bấm được gửi khi trang này đang mở ở phía trước.'
    : 'Di chuột và bấm trực tiếp trên hình. Bàn phím được gửi tới game khi trang này đang mở ở phía trước.';
  // Thiết bị cảm ứng (điện thoại): hiện phím ảo
  document.getElementById('phim-ao').hidden = !window.matchMedia('(pointer: coarse)').matches;
}

function hienLopPhu(chu, nut) {
  lopPhu.hidden = false;
  lopPhu.replaceChildren(tao('span', { className: 'vong-quay', 'aria-hidden': 'true' }), tao('p', {}, chu), nut || null);
  if (nut) lopPhu.firstChild.remove();
}

function datNhanKetNoi(chu, loai) {
  nhanKetNoi.textContent = chu;
  nhanKetNoi.className = `nhan ${loai}`;
}

// Nhận trạng thái mới -> vẽ đúng màn hình
function apDungPhien(p) {
  if (!p || p.id !== phienId) return;
  const truoc = phien ? phien.trangThai : null;
  phien = p;
  mocDongHo = { conLaiGiay: p.conLaiGiay, luc: Date.now() };
  if (p.trangThai === 'cho_may') return veHangCho(p);
  if (['ket_thuc', 'huy', 'loi'].includes(p.trangThai)) return veKetThuc(p);
  // dang_khoi_dong / dang_choi
  if (truoc !== 'dang_khoi_dong' && truoc !== 'dang_choi') {
    veManHinhChoi(p);
    hienLopPhu(p.trangThai === 'dang_khoi_dong' ? `Máy chủ ${p.tenMayChu || ''} đang bật game, chờ chút nhé...` : 'Đang kết nối lại...');
    xinDieuKhien();
  }
  if (p.trangThai === 'dang_choi') datNhanKetNoi('Đang chơi', 'nhan-xanh');
}

// ===== KẾT NỐI WEBRTC =====
async function xinDieuKhien() {
  if (dangXinDieuKhien) return;
  dangXinDieuKhien = true;
  try {
    // Lấy lại mỗi lần (dis)kết nối: mật khẩu TURN tạm thời có hạn (mặc định 1 giờ), gói 5 giờ sẽ vượt quá
    cauHinhIce = await Api.goi(`/api/phien/${phienId}/ice`);
    socket.emit('phien:vao', { phienId }, (traLoi) => {
      if (!traLoi.ok) hienLopPhu(traLoi.loi);
    });
  } catch (err) {
    hienLopPhu(err.message);
  } finally {
    dangXinDieuKhien = false;
  }
}

function dongKetNoi() {
  clearInterval(henGioDo);
  henGioDo = null;
  lanDoTruoc = null;
  if (kenhInput) kenhInput.close();
  kenhInput = null;
  if (ketNoi) ketNoi.close();
  ketNoi = null;
}

async function nhanOffer(sdp) {
  dongKetNoi();
  const pc = new RTCPeerConnection({ iceServers: cauHinhIce ? cauHinhIce.iceServers : [] });
  ketNoi = pc;
  pc.addEventListener('track', (e) => {
    video.srcObject = e.streams[0] || new MediaStream([e.track]);
    video.play().catch(() => {});
  });
  pc.addEventListener('datachannel', (e) => {
    if (e.channel.label !== 'input') return;
    kenhInput = e.channel;
    kenhInput.addEventListener('open', () => {
      DieuKhien.batDau({ video, gui: guiThaoTac, cheDoChuot: phien.cheDoChuot, vungPhimAo: document.getElementById('phim-ao') });
    });
    kenhInput.addEventListener('message', (m) => {
      try {
        const tin = JSON.parse(m.data);
        if (tin.type === 'pong') document.getElementById('so-tre-phim').textContent = `${Math.round((performance.now() - tin.t) / 2)} ms`;
      } catch { /* bỏ qua tin hỏng */ }
    });
    kenhInput.addEventListener('close', () => DieuKhien.dung());
  });
  pc.addEventListener('icecandidate', (e) => {
    if (e.candidate) socket.emit('tin-hieu', { phienId, loai: 'ice', duLieu: e.candidate.toJSON() });
  });
  pc.addEventListener('connectionstatechange', () => {
    if (ketNoi !== pc) return;
    const tt = pc.connectionState;
    if (tt === 'connected') {
      lopPhu.hidden = true;
      datNhanKetNoi('Đang chơi', 'nhan-xanh');
      if (!henGioDo) henGioDo = setInterval(doThongSo, 1000);
    } else if (tt === 'disconnected') {
      datNhanKetNoi('Mạng chập chờn', 'nhan-vang');
      hienLopPhu('Mạng chập chờn, đang thử nối lại...');
    } else if (tt === 'failed') {
      datNhanKetNoi('Mất kết nối', 'nhan-do');
      const nut = tao('button', { type: 'button', className: 'nut nut-chinh', onclick: xinDieuKhien }, 'Kết nối lại');
      hienLopPhu('Không nối được tới máy chủ (mạng hoặc tường lửa chặn). Thử kết nối lại.', nut);
    }
  });
  await pc.setRemoteDescription(sdp);
  const answer = await pc.createAnswer();
  await pc.setLocalDescription(answer);
  socket.emit('tin-hieu', { phienId, loai: 'answer', duLieu: { type: pc.localDescription.type, sdp: pc.localDescription.sdp } });
}

function guiThaoTac(thaoTac) {
  if (kenhInput && kenhInput.readyState === 'open') kenhInput.send(JSON.stringify(thaoTac));
}

// Đo FPS, độ phân giải, RTT từ getStats(); gửi ping qua DataChannel để đo trễ điều khiển
async function doThongSo() {
  if (!ketNoi) return;
  const baoCao = await ketNoi.getStats();
  let videoIn = null;
  let capDangDung = null;
  baoCao.forEach((m) => {
    if (m.type === 'inbound-rtp' && m.kind === 'video') videoIn = m;
    if (m.type === 'candidate-pair' && m.state === 'succeeded' && m.nominated) capDangDung = m;
  });
  if (videoIn && videoIn.framesDecoded !== undefined) {
    if (lanDoTruoc) {
      const fps = (videoIn.framesDecoded - lanDoTruoc.soKhung) / ((videoIn.timestamp - lanDoTruoc.luc) / 1000);
      document.getElementById('so-fps').textContent = Math.max(0, Math.round(fps));
    }
    lanDoTruoc = { soKhung: videoIn.framesDecoded, luc: videoIn.timestamp };
    if (videoIn.frameWidth) document.getElementById('so-phan-giai').textContent = `${videoIn.frameWidth}×${videoIn.frameHeight}`;
  }
  if (capDangDung && capDangDung.currentRoundTripTime !== undefined) {
    document.getElementById('so-rtt').textContent = `${Math.round(capDangDung.currentRoundTripTime * 1000)} ms`;
  }
  guiThaoTac({ type: 'ping', t: performance.now() });
}

// Đồng hồ giờ chơi còn lại (đếm lùi giữa các lần server báo)
setInterval(() => {
  if (!phien || phien.trangThai !== 'dang_choi' || !mocDongHo) return;
  const conLai = mocDongHo.conLaiGiay - (Date.now() - mocDongHo.luc) / 1000;
  const o = document.getElementById('con-lai');
  o.textContent = DinhDang.dongHo(conLai);
  o.parentElement.classList.toggle('sap-het', conLai <= 300);
}, 1000);

// ===== THOÁT =====
async function thoat(nut) {
  try {
    const { phien: p } = await Khung.khiBam(nut, () => Api.goi(`/api/phien/${phienId}/ket-thuc`, { phuongThuc: 'POST' }), 'Đang thoát...');
    apDungPhien(p);
  } catch (err) {
    Khung.thongBao(err.message, 'loi');
  }
}
document.getElementById('nut-thoat').addEventListener('click', (e) => {
  if (confirm('Thoát game? Thời gian chơi sẽ được tính đến lúc này.')) thoat(e.currentTarget);
});
document.getElementById('nut-toan-man-hinh').addEventListener('click', () => {
  const man = document.getElementById('man-hinh');
  if (document.fullscreenElement) document.exitFullscreen();
  else man.requestFullscreen().catch(() => Khung.thongBao('Trình duyệt không cho bật toàn màn hình', 'loi'));
});

// ===== SOCKET.IO =====
function ketNoiSocket() {
  // auth là HÀM: mỗi lần (kết nối lại) lấy token mới nhất
  socket = io({ auth: (cb) => cb({ token: Api.layToken() }), transports: ['websocket', 'polling'] });
  socket.on('connect_error', async (err) => {
    // Token hết hạn -> làm mới rồi thử lại
    if (/đăng nhập|hết hạn/i.test(err.message) && (await Api.lamMoiToken())) socket.connect();
  });
  socket.on('connect', async () => {
    // Kết nối lại (rớt mạng) -> lấy lại trạng thái + xin điều khiển lại
    try {
      const { phien: p } = await Api.goi(`/api/phien/${phienId}`);
      if (phien && ['dang_khoi_dong', 'dang_choi'].includes(p.trangThai)) {
        phien = p;
        xinDieuKhien();
      } else {
        apDungPhien(p);
      }
    } catch (err) {
      hienKhungTrangThai(tao('p', {}, err.message));
    }
  });
  socket.on('phien:cap-nhat', apDungPhien);
  socket.on('phien:sap-het-gio', ({ conLaiGiay }) => {
    Khung.thongBao(`Sắp hết giờ chơi: còn ${DinhDang.thoiLuong(conLaiGiay)}. Mua thêm gói để chơi tiếp.`, 'loi');
  });
  socket.on('phien:bi-thay-the', () => {
    DieuKhien.dung();
    dongKetNoi();
    const nut = tao('button', { type: 'button', className: 'nut nut-chinh', onclick: xinDieuKhien }, 'Điều khiển tại tab này');
    hienLopPhu('Phiên chơi đang được mở ở tab hoặc thiết bị khác.', nut);
  });
  socket.on('tin-hieu', async ({ phienId: id, loai, duLieu }) => {
    if (id !== phienId) return;
    try {
      if (loai === 'offer') await nhanOffer(duLieu);
      else if (loai === 'ice' && ketNoi) await ketNoi.addIceCandidate(duLieu);
    } catch (err) {
      console.warn('Bỏ qua tín hiệu lỗi:', err.message);
    }
  });
  socket.on('disconnect', () => datNhanKetNoi('Mất kết nối máy chủ web', 'nhan-vang'));
}

(async () => {
  const nd = await Khung.canDangNhap();
  if (!nd) return;
  Khung.veMenu('');
  if (!phienId) {
    hienKhungTrangThai(tao('p', {}, 'Bạn chưa có phiên chơi nào đang mở. Hãy chọn một game trong thư viện để bắt đầu.'), tao('a', { className: 'nut nut-chinh', href: '/thu-vien.html' }, 'Chọn game'));
    return;
  }
  hienKhungTrangThai(tao('span', { className: 'vong-quay' }), tao('p', {}, 'Đang tải phiên chơi...'));
  ketNoiSocket();
})();
