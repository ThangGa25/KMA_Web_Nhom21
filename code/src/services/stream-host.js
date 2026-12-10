// MÁY CHỦ STREAM "THẬT" (không dùng trình duyệt) – thay host.js chạy trong Edge. Người làm: Thăng + Mây (01/12, QD-15)
//
// Ngoài kia (GeForce NOW, Xbox Cloud, CloudRetro, Sunshine) phía máy chủ là CHƯƠNG TRÌNH RIÊNG:
//   lấy hình thẳng từ card đồ họa -> nén bằng chip phần cứng -> gửi WebRTC. Mình làm y vậy:
//
//   ffmpeg: ddagrab (lấy hình từ GPU) -> h264_qsv / h264_nvenc (nén phần cứng) -> gói RTP -> UDP 127.0.0.1
//      │
//   FILE NÀY (Node + node-datachannel = WebRTC không cần trình duyệt):
//      nhận gói RTP -> chuyển vào kết nối WebRTC tới người chơi (video)
//      + DataChannel "input" nhận phím/chuột -> giao cho agent (giữ nguyên giao ước cũ)
//      + signaling qua trung tâm y như host.js cũ: tao-phong, co-nguoi-vao, offer/answer/ice
//
// Vì sao ffmpeg tự đóng gói RTP mà không để Node làm? Ít chỗ sai nhất: Node chỉ việc "chuyển hàng",
// đúng như ví dụ media-sender của libdatachannel.
const dgram = require('dgram');
const { spawn } = require('child_process');
const { io } = require('socket.io-client');
const ndc = require('node-datachannel');
const { taoBoThichUng } = require('./thich-ung-bitrate');

const SSRC = 42;          // "số hiệu" luồng video, ffmpeg và WebRTC phải khớp nhau
const PAYLOAD_TYPE = 96;  // số hiệu kiểu mã nén H.264 trong SDP, ffmpeg và WebRTC phải khớp nhau
const FPS_CHO_PHEP = [30, 60, 90];

// Kích thước gửi đi: giữ đúng TỈ LỆ của vùng quay, không quá 1920x1080, không phóng to hình nhỏ.
// Số phải CHẴN (bộ nén H.264 chia hình thành ô 2x2 điểm ảnh).
function kichThuocGui(rong, cao, rongToiDa = 1920, caoToiDa = 1080) {
  const tiLe = Math.min(1, rongToiDa / rong, caoToiDa / cao);
  const chan = (n) => Math.max(2, Math.floor(n / 2) * 2);
  return { rong: chan(rong * tiLe), cao: chan(cao * tiLe) };
}

// ===== LỆNH FFMPEG =====
// vung = { hwnd, rong, cao }: quay ĐÚNG MỘT CỬA SỔ (gfxcapture = Windows Graphics Capture, giống "Window Capture"
//   của OBS): cửa sổ khác đè lên cũng không lọt vào hình, chỉ lấy phần ruột (capture_border=0, không thanh tiêu đề).
//   resize_mode=scale_aspect: game tự đổi cỡ cửa sổ thì co lại cho vừa khung cũ, giữ tỉ lệ (bộ nén không đổi cỡ giữa chừng được).
//   Lưu ý: cửa sổ đứng yên thì Windows không gửi khung mới -> ô FPS bên người chơi tụt, đó là BÌNH THƯỜNG.
// Không có vung = quay cả màn hình 0 bằng ddagrab (chỉ dùng khi chạy thử scripts/thu-stream.js).
// capture_cursor / draw_mouse = 0: không vẽ con trỏ máy chủ – người chơi đã có con trỏ của họ (đỡ thấy 2 con trỏ).
// Mỗi bộ nén có cách đưa hình từ GPU vào khác nhau:
//   h264_qsv  (chip Intel): hình đang nằm trên card Intel (laptop Optimus vẽ màn hình bằng Intel) -> map thẳng, không chép
//   h264_nvenc (card NVIDIA): tải hình về RAM rồi đưa sang card NVIDIA (cần driver NVIDIA đủ mới)
function thamSoFfmpeg({ boNen, fps, vung, rong, cao, bitrate, cong }) {
  const nguon = vung
    ? `gfxcapture=hwnd=${vung.hwnd}:capture_cursor=0:capture_border=0:max_framerate=${fps}:resize_mode=scale_aspect`
    : `ddagrab=output_idx=0:framerate=${fps}:draw_mouse=0`;
  let boLoc;
  let nen;
  if (boNen === 'h264_nvenc') {
    boLoc = `${nguon},hwdownload,format=bgra,scale=${rong}:${cao},format=nv12`;
    nen = ['-c:v', 'h264_nvenc', '-preset', 'p1', '-tune', 'ull', '-zerolatency', '1'];
  } else {
    boLoc = `${nguon},hwmap=derive_device=qsv,format=qsv,scale_qsv=w=${rong}:h=${cao}:format=nv12`;
    nen = ['-c:v', 'h264_qsv', '-preset', 'veryfast', '-low_delay_brc', '1', '-look_ahead', '0', '-async_depth', '1'];
  }
  return [
    '-hide_banner', '-loglevel', 'warning',
    '-f', 'lavfi', '-i', boLoc, 
    ...nen,
    '-profile:v', 'baseline',   // phải KHỚP với profile-level-id=42e01f khai trong SDP (ffmpeg mặc định nén High)
    '-bf', '0',                 // không dùng khung B (khung phải chờ khung sau) -> bớt trễ
    '-g', String(fps),          // mỗi 1 giây có 1 khung đầy đủ (keyframe): mất gói thì tối đa 1 giây là hình lành lại
    '-b:v', bitrate, '-maxrate', bitrate,
    '-bsf:v', 'dump_extra=freq=keyframe', // gửi kèm "bảng thông số" SPS/PPS ở mỗi keyframe, trình duyệt mới giải mã được
    '-an',                      // chưa gửi tiếng
    '-f', 'rtp', '-payload_type', String(PAYLOAD_TYPE), '-ssrc', String(SSRC), '-pkt_size', '1200',
    `rtp://127.0.0.1:${cong}`,
  ];
}

// Tạo máy chủ stream.
//   tuyChon: { trungTam, ffmpeg, boNen, fps, vung, bitrate,
//              onMaPhong(maPhong), onNguoiVao(), onNguoiRoi(), onThaoTac(thaoTac), onTrangThai(chu), onLoi(chu) }
// Trả về { dung() }.
function taoMayChuStream(tuyChon) {
  const {
    trungTam, ffmpeg = 'ffmpeg', boNen = 'h264_qsv', vung = null, bitrate: bitrateTran = '15M',
    thichUng: batThichUng = true, // true = tự đổi bitrate theo mạng người chơi (bitrateTran là mức tối đa)
    onMaPhong = () => {}, onNguoiVao = () => {}, onNguoiRoi = () => {},
    onThaoTac = () => {}, onTrangThai = () => {}, onLoi = () => {},
  } = tuyChon;
  const { rong, cao } = vung ? kichThuocGui(vung.rong, vung.cao) : { rong: 1920, cao: 1080 };
  let fps = FPS_CHO_PHEP.includes(tuyChon.fps) ? tuyChon.fps : 60;

  let ketNoi = null;   // PeerConnection tới người chơi
  let trackVideo = null;
  let kenhInput = null;
  let tienTrinhFfmpeg = null;
  let daDung = false;

  // Bitrate hiện tại + bộ thích ứng. Mỗi người chơi mới vào thì làm lại từ mức tối đa.
  let bitrate = bitrateTran;
  let bitrateDangChay = null; // bitrate mà ffmpeg đang chạy thật
  let thichUng = null;

  // ----- 1. Ổ nhận gói RTP từ ffmpeg (UDP, chỉ nghe ở 127.0.0.1: máy khác không bắn gói vào được) -----
  // Bộ đệm nhận 8 MB: mỗi keyframe 1080p là ~150 gói bắn ra cùng lúc, bộ đệm mặc định của Windows (vài chục KB)
  // tràn -> rơi gói ngay trên chính máy -> trình duyệt không ghép được khung nào (lỗi gặp khi thử 01/12)
  const oNhan = dgram.createSocket({ type: 'udp4', recvBufferSize: 8 * 1024 * 1024 });
  let demNhan = 0;
  let demGui = 0;
  oNhan.on('message', (goi) => {
    demNhan++;
    // Có người chơi + đường video đã mở thì chuyển gói đi, chưa thì bỏ (video trực tiếp, không cần lưu)
    if (trackVideo && trackVideo.isOpen() && trackVideo.sendMessageBinary(goi)) demGui++;
  });
  // Gỡ lỗi: đặt biến môi trường DEBUG_STREAM=1 thì cứ 5 giây in số gói nhận từ ffmpeg / đã gửi cho người chơi
  if (process.env.DEBUG_STREAM) {
    setInterval(() => {
      console.log(`[Stream] 5 giây: nhận ${demNhan} gói từ ffmpeg, gửi ${demGui} gói`);
      demNhan = 0;
      demGui = 0;
    }, 5000).unref();
  }

  function batFfmpeg() {
    tatFfmpeg();
    bitrateDangChay = bitrate;
    const { port } = oNhan.address();
    const thamSo = thamSoFfmpeg({ boNen, fps, vung, rong, cao, bitrate, cong: port });
    const tienTrinh = spawn(ffmpeg, thamSo, { windowsHide: true, stdio: ['ignore', 'ignore', 'pipe'] });
    tienTrinhFfmpeg = tienTrinh;
    tienTrinh.stderr.setEncoding('utf8');
    tienTrinh.stderr.on('data', (chu) => console.error(`[ffmpeg] ${chu.trim()}`));
    tienTrinh.on('error', (err) => onLoi(`Không chạy được ffmpeg (${ffmpeg}): ${err.message}`));
    tienTrinh.on('exit', (ma) => {
      if (tienTrinhFfmpeg !== tienTrinh) return; // bị tắt có chủ ý (đổi FPS) -> không báo
      tienTrinhFfmpeg = null;
      if (!daDung) onLoi(`ffmpeg đã dừng (mã ${ma}) – xem dòng [ffmpeg] ở trên`);
    });
    console.log(`[Stream] ffmpeg ${boNen} ${rong}x${cao} ${fps}fps ${bitrate} -> RTP cổng ${port}`);
  }

  function tatFfmpeg() {
    if (!tienTrinhFfmpeg) return;
    const t = tienTrinhFfmpeg;
    tienTrinhFfmpeg = null;
    t.kill();
  }

  // Người chơi chọn FPS khác -> chạy lại ffmpeg với số mới (mất hình khoảng 1 giây).
  function doiFps(fpsMoi) {
    if (!FPS_CHO_PHEP.includes(fpsMoi) || fpsMoi === fps) return;
    fps = fpsMoi;
    batFfmpeg();
  }

  // Người chơi gửi số đo mạng mỗi giây { type:'mang', mat, rtt } -> bộ thích ứng quyết định -> đổi bitrate.
  // ffmpeg (bộ nén phần cứng) không đổi bitrate khi đang chạy được -> chạy lại (mất hình ~1 giây, có keyframe ngay).
  function xuLySoDoMang(tin) {
    if (!thichUng) return;
    const mat = Number(tin.mat);
    if (!Number.isFinite(mat)) return;
    const rtt = Number.isFinite(Number(tin.rtt)) && tin.rtt !== null ? Number(tin.rtt) : null;
    const moi = thichUng.nap({ mat: Math.max(0, Math.min(1, mat)), rtt });
    if (!moi) return;
    console.log(`[Stream] Mạng người chơi: mất ${(mat * 100).toFixed(1)}%, ping ${rtt ?? '?'} ms -> bitrate ${bitrate} -> ${moi}`);
    bitrate = moi;
    batFfmpeg();
    baoChatLuong();
  }

  // Báo người chơi mức bitrate đang dùng để họ hiện lên giao diện
  function baoChatLuong() {
    if (kenhInput && kenhInput.isOpen()) {
      kenhInput.sendMessage(JSON.stringify({ type: 'chat-luong', bitrate, tran: bitrateTran }));
    }
  }

  // ----- 2. Signaling qua máy trung tâm, giống hệt host.js cũ -----
  const socket = io(trungTam);

  socket.on('connect', () => {
    socket.emit('tao-phong', {}, ({ maPhong }) => {
      console.log(`[Stream] Mã phòng: ${maPhong}`);
      onMaPhong(maPhong);
    });
  });

  socket.on('co-nguoi-vao', () => {
    dongKetNoi();
    onTrangThai('Có người vào, đang kết nối video...');
    const pc = new ndc.PeerConnection('may-chu-game', { iceServers: [] }); // LAN: không cần STUN/TURN
    ketNoi = pc;
    thichUng = batThichUng ? taoBoThichUng(bitrateTran) : null;
    bitrate = bitrateTran;
    onNguoiVao();

    // ⚠ Đăng ký các hàm nghe NGAY SAU KHI TẠO, trước addTrack/createDataChannel.
    // createDataChannel tự khởi động thương lượng; đăng ký muộn là lỡ mất sự kiện (bẫy Mây gặp 01/12).
    //
    // Chờ gom XONG địa chỉ (ICE) rồi gửi offer kèm đủ địa chỉ bên trong, khỏi gửi lẻ từng cái
    // (trong LAN gom chỉ mất vài mili-giây; gửi lẻ thì libdatachannel ghi "a=candidate:..." trình duyệt không nhận).
    pc.onGatheringStateChange((trangThai) => {
      if (trangThai !== 'complete' || ketNoi !== pc) return;
      const { type, sdp } = pc.localDescription();
      socket.emit('offer', { sdp: { type, sdp } });
    });
    pc.onStateChange((trangThai) => {
      console.log(`[Stream] WebRTC: ${trangThai}`);
      if (trangThai === 'connected') onTrangThai('Đang stream cho người chơi');
    });

    // Video: hướng "chỉ gửi", mã H.264. Chuỗi profile phải giống kiểu ffmpeg nén ra để trình duyệt chịu nhận.
    const video = new ndc.Video('video', 'SendOnly');
    video.addH264Codec(PAYLOAD_TYPE, 'profile-level-id=42e01f;packetization-mode=1;level-asymmetry-allowed=1');
    video.addSSRC(SSRC, 'game', 'luong-game', 'video-game');
    trackVideo = pc.addTrack(video);
    // Trình duyệt báo mất gói (NACK) -> gửi lại từ kho 512 gói gần nhất. Wi-Fi hay rơi gói nên cần cái này.
    trackVideo.setMediaHandler(new ndc.RtcpNackResponder(512));
    // Quay theo cửa sổ: Windows CHỈ gửi khung khi cửa sổ thay đổi. Game đứng yên (màn hình chờ Pikachu) thì
    // người chơi vào sau sẽ không có khung nào -> màn đen (lỗi gặp khi thử 01/12).
    // Nên: đường video vừa mở -> bật lại ffmpeg. Khung đầu tiên của ffmpeg mới luôn là keyframe (hình đầy đủ)
    // và Windows luôn gửi ngay 1 khung lúc bắt đầu quay -> người chơi có hình ngay.
    trackVideo.onOpen(() => {
      // Bật lại nếu quay theo cửa sổ (cần keyframe) hoặc ffmpeg đang chạy bitrate cũ của người chơi trước
      if (ketNoi === pc && (vung || bitrateDangChay !== bitrate)) batFfmpeg();
    });

    // DataChannel "input": giữ đúng giao ước cũ (du-an/CHIA_VIEC.md mục 4)
    kenhInput = pc.createDataChannel('input', { ordered: true });
    kenhInput.onMessage((tin) => {
      let thaoTac;
      try {
        thaoTac = JSON.parse(tin.toString());
      } catch {
        return;
      }
      if (thaoTac && thaoTac.type === 'fps') return doiFps(Number(thaoTac.fps));
      if (thaoTac && thaoTac.type === 'mang') return xuLySoDoMang(thaoTac); // số đo mạng, không phải phím -> không giao cho agent
      onThaoTac(thaoTac);
    });
    kenhInput.onOpen(baoChatLuong);
    kenhInput.onClosed(() => onThaoTac({ type: 'nha-het' }));

    pc.setLocalDescription(); // tạo offer + gom địa chỉ -> gom xong thì onGatheringStateChange ở trên gửi đi
  });

  socket.on('answer', ({ sdp }) => {
    if (!ketNoi || !sdp) return;
    // Thư viện C++ báo lỗi bằng cách "ném" (throw) -> phải bắt, không thì cả máy chủ stream sập vì 1 tin hỏng
    try {
      ketNoi.setRemoteDescription(sdp.sdp, sdp.type);
    } catch (err) {
      console.warn('[Stream] Answer lỗi:', err.message);
      onTrangThai('Người chơi gửi answer lỗi');
    }
  });

  socket.on('ice', ({ candidate }) => {
    if (!ketNoi || !candidate || !candidate.candidate) return;
    try {
      ketNoi.addRemoteCandidate(candidate.candidate, candidate.sdpMid || 'video');
    } catch (err) {
      console.warn('[Stream] Bỏ qua ICE lỗi:', err.message);
    }
  });

  socket.on('roi-phong', () => {
    dongKetNoi();
    onTrangThai('Người chơi đã rời');
    onNguoiRoi();
  });

  function dongKetNoi() {
    onThaoTac({ type: 'nha-het' });
    if (ketNoi) ketNoi.close();
    ketNoi = null;
    trackVideo = null;
    kenhInput = null;
  }

  function dung() {
    if (daDung) return;
    daDung = true;
    dongKetNoi();
    tatFfmpeg();
    socket.emit('roi-phong');
    socket.close();
    oNhan.close();
  }

  // Cổng 0 = để Windows tự chọn cổng trống, rồi mới bật ffmpeg bắn vào cổng đó
  oNhan.bind(0, '127.0.0.1', batFfmpeg);

  return { dung };
}

module.exports = { taoMayChuStream, thamSoFfmpeg, kichThuocGui, FPS_CHO_PHEP };
