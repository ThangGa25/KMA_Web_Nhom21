// MÁY CHỦ TRÌNH DUYỆT: kết nối namespace /may-chu bằng mã máy + khóa, chờ lệnh, phát hình qua WebRTC.
//
// Máy chủ là bên tạo OFFER: khi server báo "có người chơi vào phiên", tạo RTCPeerConnection mới:
//   - thêm luồng video (canvas game demo hoặc màn hình chia sẻ)
//   - tạo DataChannel "input" để nhận phím/chuột
//   - tạo offer -> gửi qua server -> nhận answer + ICE -> nối xong thì báo server "dang_choi" (bắt đầu tính giờ)
const form = document.getElementById('form-may-chu');
const canvas = document.getElementById('canvas-game');
const vungNhatKy = document.getElementById('nhat-ky-may');
const game = taoGameDemo(canvas);
const MA_GAME_DEMO = 'demo-ne-thien-thach';

let socket = null;
let luongHinh = null;    // MediaStream đang phát
let phien = null;        // { phienId, maChay, ice }
let ketNoi = null;       // RTCPeerConnection tới người chơi
let soThaoTac = 0;

function ghiLog(chu) {
  const dong = `[${new Date().toLocaleTimeString('vi-VN')}] ${chu}\n`;
  vungNhatKy.append(dong);
  vungNhatKy.scrollTop = vungNhatKy.scrollHeight;
}

function dat(id, chu, loai) {
  const o = document.getElementById(id);
  o.textContent = chu;
  if (loai) o.className = `nhan ${loai}`;
}

form.nguon.forEach((r) => r.addEventListener('change', () => {
  document.getElementById('truong-ma-game').hidden = form.nguon.value !== 'man-hinh';
}));

// Lấy luồng hình theo nguồn đã chọn
async function layLuongHinh() {
  if (form.nguon.value === 'man-hinh') {
    const luong = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: 60 }, audio: false });
    const xem = document.getElementById('xem-truoc');
    const v = tao('video', { autoplay: true, muted: true, playsinline: true });
    v.srcObject = luong;
    xem.replaceChildren(v);
    luong.getVideoTracks()[0].addEventListener('ended', () => ghiLog('Đã dừng chia sẻ màn hình'));
    return luong;
  }
  return canvas.captureStream(60);
}

function dongKetNoi() {
  if (ketNoi) ketNoi.close();
  ketNoi = null;
  dat('tt-nguoi-choi', '–');
}

async function taoOffer() {
  dongKetNoi();
  if (!phien) return;
  const pc = new RTCPeerConnection({ iceServers: phien.ice ? phien.ice.iceServers : [] });
  ketNoi = pc;
  luongHinh.getTracks().forEach((track) => pc.addTrack(track, luongHinh));
  // Ưu tiên độ mượt (giữ FPS) hơn độ nét khi mạng yếu – hợp với game
  pc.getSenders().forEach((s) => {
    if (s.track && s.track.kind === 'video') s.track.contentHint = 'motion';
  });
  const kenh = pc.createDataChannel('input', { ordered: true });
  kenh.addEventListener('message', (m) => {
    let tt;
    try {
      tt = JSON.parse(m.data);
    } catch {
      return;
    }
    if (tt.type === 'ping') {
      kenh.send(JSON.stringify({ type: 'pong', t: tt.t }));
      return;
    }
    soThaoTac++;
    document.getElementById('tt-thao-tac').textContent = soThaoTac;
    game.nhanThaoTac(tt);
  });
  pc.addEventListener('icecandidate', (e) => {
    if (e.candidate) socket.emit('tin-hieu', { phienId: phien.phienId, loai: 'ice', duLieu: e.candidate.toJSON() });
  });
  pc.addEventListener('connectionstatechange', () => {
    if (ketNoi !== pc) return;
    ghiLog(`WebRTC: ${pc.connectionState}`);
    if (pc.connectionState === 'connected') {
      dat('tt-nguoi-choi', 'Đang kết nối trực tiếp', 'nhan-xanh');
      socket.emit('phien:trang-thai', { phienId: phien.phienId, trangThai: 'dang_choi' });
    }
  });
  const offer = await pc.createOffer();
  await pc.setLocalDescription(offer);
  socket.emit('tin-hieu', { phienId: phien.phienId, loai: 'offer', duLieu: { type: pc.localDescription.type, sdp: pc.localDescription.sdp } });
  ghiLog('Đã gửi offer cho người chơi');
}

function ketThucPhien(lyDo) {
  dongKetNoi();
  game.dung();
  if (phien) ghiLog(`Phiên #${phien.phienId} kết thúc${lyDo ? `: ${lyDo}` : ''}`);
  phien = null;
  dat('tt-phien', 'Rảnh – chờ người chơi');
}

function ketNoiTrungTam(maMay, khoa, cacMaGame) {
  socket = io('/may-chu', { auth: { maMay, khoa, games: cacMaGame }, transports: ['websocket', 'polling'] });
  socket.on('connect_error', (err) => {
    dat('tt-may', 'Lỗi kết nối', 'nhan-do');
    ghiLog(`Không kết nối được: ${err.message}`);
    if (/khóa/i.test(err.message)) socket.disconnect(); // sai khóa thì đừng thử lại liên tục
  });
  socket.on('chao', ({ ten, soGame }) => {
    dat('tt-may', `Online: ${ten}`, 'nhan-xanh');
    dat('tt-phien', 'Rảnh – chờ người chơi');
    ghiLog(`Đã kết nối trung tâm với tên "${ten}", khai báo ${soGame} game`);
  });
  socket.on('disconnect', (lyDo) => {
    dat('tt-may', 'Mất kết nối', 'nhan-vang');
    ghiLog(`Mất kết nối trung tâm (${lyDo})`);
    ketThucPhien('mất kết nối trung tâm');
  });
  socket.on('phien:bat-dau', (lenh) => {
    phien = lenh;
    ghiLog(`Nhận phiên #${lenh.phienId}: ${lenh.tenGame}`);
    dat('tt-phien', `#${lenh.phienId} – ${lenh.tenGame}`);
    if (lenh.maChay === MA_GAME_DEMO && form.nguon.value === 'demo') game.batDau();
  });
  socket.on('tin-hieu:nguoi-choi-vao', ({ phienId }) => {
    if (!phien || phien.phienId !== phienId) return;
    ghiLog('Người chơi vào, tạo kết nối WebRTC');
    taoOffer().catch((err) => {
      ghiLog(`Lỗi tạo offer: ${err.message}`);
      socket.emit('phien:trang-thai', { phienId, trangThai: 'loi', loi: err.message });
    });
  });
  socket.on('tin-hieu:nguoi-choi-roi', () => {
    ghiLog('Người chơi rời (có 60 giây để quay lại)');
    dongKetNoi();
    game.nhanThaoTac({ type: 'nha-het' });
  });
  socket.on('tin-hieu', async ({ phienId, loai, duLieu }) => {
    if (!ketNoi || !phien || phien.phienId !== phienId) return;
    try {
      if (loai === 'answer') await ketNoi.setRemoteDescription(duLieu);
      else if (loai === 'ice') await ketNoi.addIceCandidate(duLieu);
    } catch (err) {
      ghiLog(`Bỏ qua tín hiệu lỗi: ${err.message}`);
    }
  });
  socket.on('phien:ket-thuc', ({ phienId, lyDo }) => {
    if (phien && phien.phienId === phienId) ketThucPhien(lyDo);
  });
}

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  const maMay = Number(form.maMay.value);
  const khoa = form.khoa.value.trim();
  if (!Number.isInteger(maMay) || maMay < 1 || !khoa) return Khung.baoLoiForm(form, 'Nhập mã máy (số) và khóa bí mật');
  Khung.baoLoiForm(form, '');
  try {
    luongHinh = await layLuongHinh();
  } catch (err) {
    return Khung.baoLoiForm(form, `Không lấy được hình: ${err.message}`);
  }
  const cacMaGame = form.nguon.value === 'demo'
    ? [MA_GAME_DEMO]
    : form.maGame.value.split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
  ketNoiTrungTam(maMay, khoa, cacMaGame);
  document.getElementById('nut-ket-noi').hidden = true;
  document.getElementById('nut-ngat').hidden = false;
  form.querySelectorAll('input').forEach((i) => { i.disabled = true; });
});

document.getElementById('nut-ngat').addEventListener('click', () => {
  if (socket) socket.disconnect();
  socket = null;
  if (luongHinh && form.nguon.value === 'man-hinh') luongHinh.getTracks().forEach((t) => t.stop());
  document.getElementById('nut-ket-noi').hidden = false;
  document.getElementById('nut-ngat').hidden = true;
  form.querySelectorAll('input').forEach((i) => { i.disabled = false; });
  dat('tt-may', 'Chưa kết nối', 'nhan-xam');
});
