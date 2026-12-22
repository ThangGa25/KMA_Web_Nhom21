// PHÁT HÌNH GAME QUA WEBRTC (không cần trình duyệt) – dựa trên stream-host.js trong bản thử của sinh viên.
//
//   ffmpeg: gfxcapture (quay ĐÚNG cửa sổ game) -> nén H.264 (chip Intel / card NVIDIA / CPU) -> gói RTP -> UDP 127.0.0.1
//      │
//   FILE NÀY (Node + node-datachannel = WebRTC chạy trong Node):
//      nhận gói RTP -> chuyển vào kết nối WebRTC tới người chơi (video, mã hóa DTLS-SRTP)
//      + DataChannel "input" nhận phím/chuột -> trả cho agent.js qua onThaoTac
//
// Khác bản cũ: không tự mở Socket.IO. agent.js lo tín hiệu (offer/answer/ICE) qua trung tâm,
// file này chỉ nhận/gửi tín hiệu qua hàm guiTinHieu() mà agent.js truyền vào.
const dgram = require('dgram');
const { spawn } = require('child_process');

const SSRC = 42;          // "số hiệu" luồng video, ffmpeg và WebRTC phải khớp nhau
const PAYLOAD_TYPE = 96;  // số hiệu kiểu mã nén H.264 trong SDP
const BO_NEN_HO_TRO = ['h264_qsv', 'h264_nvenc', 'h264_amf', 'libx264'];

// node-datachannel là thư viện C++ (gói tùy chọn): chỉ nạp khi thật sự phát hình, để server trung tâm không cần nó
function napThuVienWebRtc() {
  try {
    return require('node-datachannel');
  } catch {
    throw new Error('Thiếu gói node-datachannel. Chạy: npm install node-datachannel');
  }
}

// Kích thước gửi đi: giữ TỈ LỆ cửa sổ, không quá 1920x1080, không phóng to. Số phải CHẴN (H.264 chia ô 2x2).
function kichThuocGui(rong, cao, rongToiDa = 1920, caoToiDa = 1080) {
  const tiLe = Math.min(1, rongToiDa / rong, caoToiDa / cao);
  const chan = (n) => Math.max(2, Math.floor(n / 2) * 2);
  return { rong: chan(rong * tiLe), cao: chan(cao * tiLe) };
}

// Đổi cấu hình ICE kiểu trình duyệt ({ urls, username, credential }) sang chuỗi của node-datachannel
//   "stun:host:port"  |  "turn:user:pass@host:port?transport=udp"
function doiIceServers(cauHinhIce) {
  const ds = [];
  for (const sv of (cauHinhIce && cauHinhIce.iceServers) || []) {
    for (const url of [].concat(sv.urls || [])) {
      const m = /^(stun|turns?):(.+)$/.exec(url);
      if (!m) continue;
      if (m[1] === 'stun') ds.push(url);
      else if (sv.username && sv.credential) {
        ds.push(`${m[1]}:${encodeURIComponent(sv.username)}:${encodeURIComponent(sv.credential)}@${m[2]}`);
      }
    }
  }
  return ds;
}

// ===== LỆNH FFMPEG =====
// gfxcapture = Windows Graphics Capture (giống "Window Capture" của OBS, cần ffmpeg 8.0+):
//   cửa sổ khác đè lên cũng không lọt vào hình; chỉ lấy phần ruột (không thanh tiêu đề); không vẽ con trỏ máy chủ.
// Bộ nén:
//   h264_qsv   (chip Intel)    – hình trên GPU map thẳng sang bộ nén, nhanh nhất trên laptop
//   h264_nvenc (card NVIDIA)   – tải hình về RAM rồi đưa sang card NVIDIA
//   libx264    (CPU, máy nào cũng có) – chậm hơn, dùng khi không có nén phần cứng
function thamSoFfmpeg({ boNen, fps, vung, rong, cao, bitrate, cong }) {
  const nguon = `gfxcapture=hwnd=${vung.hwnd}:capture_cursor=0:capture_border=0:max_framerate=${fps}:resize_mode=scale_aspect`;
  let boLoc;
  let nen;
  if (boNen === 'h264_qsv') {
    boLoc = `${nguon},hwmap=derive_device=qsv,format=qsv,scale_qsv=w=${rong}:h=${cao}:format=nv12`;
    nen = ['-c:v', 'h264_qsv', '-preset', 'veryfast', '-low_delay_brc', '1', '-look_ahead', '0', '-async_depth', '1'];
  } else if (boNen === 'h264_nvenc') {
    boLoc = `${nguon},hwdownload,format=bgra,scale=${rong}:${cao},format=nv12`;
    nen = ['-c:v', 'h264_nvenc', '-preset', 'p1', '-tune', 'ull', '-zerolatency', '1'];
  } else if (boNen === 'h264_amf') {
    // Card AMD: giống NVIDIA (tải hình về RAM rồi đưa sang bộ nén AMF)
    boLoc = `${nguon},hwdownload,format=bgra,scale=${rong}:${cao},format=nv12`;
    nen = ['-c:v', 'h264_amf', '-usage', 'ultralowlatency', '-quality', 'speed'];
  } else {
    boLoc = `${nguon},hwdownload,format=bgra,scale=${rong}:${cao},format=yuv420p`;
    nen = ['-c:v', 'libx264', '-preset', 'ultrafast', '-tune', 'zerolatency'];
  }
  return [
    '-hide_banner', '-loglevel', 'warning',
    '-f', 'lavfi', '-i', boLoc,
    ...nen,
    '-profile:v', 'baseline',   // KHỚP profile-level-id=42e01f khai trong SDP
    '-bf', '0',                 // không dùng khung B -> bớt trễ
    '-g', String(fps),          // mỗi giây 1 keyframe: mất gói thì tối đa 1 giây hình lành lại
    '-b:v', bitrate, '-maxrate', bitrate, '-bufsize', bitrate, // bufsize = 1 giây dữ liệu: giữ tốc độ ổn định, ít trễ
    '-bsf:v', 'dump_extra=freq=keyframe', // gửi kèm SPS/PPS ở mỗi keyframe để trình duyệt giải mã được
    '-an',
    '-f', 'rtp', '-payload_type', String(PAYLOAD_TYPE), '-ssrc', String(SSRC), '-pkt_size', '1200',
    `rtp://127.0.0.1:${cong}`,
  ];
}

// Tạo bộ phát hình cho 1 phiên.
//   tuyChon: { ffmpeg, boNen, fps, bitrate, vung: { hwnd, rong, cao }, ice: cấu hình ICE từ trung tâm,
//              guiTinHieu(loai, duLieu), onThaoTac(tt), onKetNoi(), onLoi(chu) }
// Trả về { taoOffer(), nhanTinHieu(loai, duLieu), dongNguoiChoi(), dung() }
function taoBoPhatHinh(tuyChon) {
  const ndc = napThuVienWebRtc();
  const {
    ffmpeg = 'ffmpeg', vung, ice, bitrate = '15M',
    guiTinHieu, onThaoTac = () => {}, onKetNoi = () => {}, onLoi = () => {},
  } = tuyChon;
  const boNen = BO_NEN_HO_TRO.includes(tuyChon.boNen) ? tuyChon.boNen : 'libx264';
  const fps = [30, 60].includes(tuyChon.fps) ? tuyChon.fps : 60;
  const { rong, cao } = kichThuocGui(vung.rong, vung.cao);

  let ketNoi = null;
  let trackVideo = null;
  let tienTrinhFfmpeg = null;
  let daDung = false;

  // 1. Ổ nhận gói RTP từ ffmpeg – chỉ nghe 127.0.0.1. Bộ đệm 8 MB: keyframe 1080p ~150 gói bắn cùng lúc,
  //    bộ đệm mặc định của Windows tràn -> rơi gói ngay trên máy (lỗi nhóm sinh viên đã gặp).
  const oNhan = dgram.createSocket({ type: 'udp4', recvBufferSize: 8 * 1024 * 1024 });
  oNhan.on('message', (goi) => {
    if (trackVideo && trackVideo.isOpen()) trackVideo.sendMessageBinary(goi);
  });

  function batFfmpeg() {
    tatFfmpeg();
    if (daDung) return;
    const { port } = oNhan.address();
    const t = spawn(ffmpeg, thamSoFfmpeg({ boNen, fps, vung, rong, cao, bitrate, cong: port }),
      { windowsHide: true, stdio: ['ignore', 'ignore', 'pipe'] });
    tienTrinhFfmpeg = t;
    t.stderr.setEncoding('utf8');
    t.stderr.on('data', (chu) => console.error(`[ffmpeg] ${chu.trim()}`));
    t.on('error', (err) => onLoi(`Không chạy được ffmpeg (${ffmpeg}): ${err.message}`));
    t.on('exit', (ma) => {
      if (tienTrinhFfmpeg !== t) return; // bị tắt có chủ ý
      tienTrinhFfmpeg = null;
      if (!daDung) onLoi(`ffmpeg đã dừng (mã ${ma})`);
    });
    console.log(`[Stream] ffmpeg ${boNen} ${rong}x${cao} ${fps}fps ${bitrate} -> RTP cổng ${port}`);
  }

  function tatFfmpeg() {
    if (!tienTrinhFfmpeg) return;
    const t = tienTrinhFfmpeg;
    tienTrinhFfmpeg = null;
    t.kill();
  }

  function dongNguoiChoi() {
    onThaoTac({ type: 'nha-het' });
    tatFfmpeg(); // không ai xem thì khỏi nén hình (đỡ CPU); người chơi vào lại -> trackVideo.onOpen bật lại
    if (ketNoi) ketNoi.close();
    ketNoi = null;
    trackVideo = null;
  }

  // 2. Người chơi vào (hoặc vào lại): tạo kết nối mới, máy chủ là bên tạo offer
  function taoOffer() {
    dongNguoiChoi();
    const pc = new ndc.PeerConnection('may-chu-game', { iceServers: doiIceServers(ice) });
    ketNoi = pc;

    // ⚠ Đăng ký hàm nghe NGAY SAU KHI TẠO: createDataChannel tự khởi động thương lượng, đăng ký muộn là lỡ sự kiện.
    // Gom XONG địa chỉ rồi gửi offer kèm đủ địa chỉ bên trong (trình duyệt không nhận dạng "a=candidate" gửi lẻ của libdatachannel).
    pc.onGatheringStateChange((trangThai) => {
      if (trangThai !== 'complete' || ketNoi !== pc) return;
      const { type, sdp } = pc.localDescription();
      guiTinHieu('offer', { type, sdp });
    });
    pc.onStateChange((trangThai) => {
      console.log(`[Stream] WebRTC: ${trangThai}`);
      if (trangThai === 'connected' && ketNoi === pc) onKetNoi();
    });

    const video = new ndc.Video('video', 'SendOnly');
    video.addH264Codec(PAYLOAD_TYPE, 'profile-level-id=42e01f;packetization-mode=1;level-asymmetry-allowed=1');
    video.addSSRC(SSRC, 'game', 'luong-game', 'video-game');
    trackVideo = pc.addTrack(video);
    trackVideo.setMediaHandler(new ndc.RtcpNackResponder(512)); // trình duyệt báo mất gói -> gửi lại
    // Windows chỉ gửi khung khi cửa sổ thay đổi: người vào sau có thể không nhận keyframe nào -> màn đen.
    // Đường video vừa mở -> bật lại ffmpeg, khung đầu tiên luôn là keyframe.
    trackVideo.onOpen(() => { if (ketNoi === pc) batFfmpeg(); });

    const kenh = pc.createDataChannel('input', { ordered: true });
    kenh.onMessage((tin) => {
      let tt;
      try {
        tt = JSON.parse(tin.toString());
      } catch {
        return;
      }
      if (tt && tt.type === 'ping') return kenh.sendMessage(JSON.stringify({ type: 'pong', t: tt.t }));
      onThaoTac(tt);
    });
    kenh.onClosed(() => onThaoTac({ type: 'nha-het' }));

    pc.setLocalDescription(); // tạo offer + gom địa chỉ
  }

  // 3. Answer / ICE từ người chơi. Thư viện C++ "ném" lỗi -> phải bắt, không thì cả agent sập vì 1 tin hỏng.
  function nhanTinHieu(loai, duLieu) {
    if (!ketNoi || !duLieu) return;
    try {
      if (loai === 'answer') ketNoi.setRemoteDescription(duLieu.sdp, duLieu.type);
      else if (loai === 'ice' && duLieu.candidate) ketNoi.addRemoteCandidate(duLieu.candidate, duLieu.sdpMid || 'video');
    } catch (err) {
      console.warn(`[Stream] Bỏ qua tín hiệu ${loai} lỗi: ${err.message}`);
    }
  }

  function dung() {
    if (daDung) return;
    daDung = true;
    dongNguoiChoi();
    tatFfmpeg();
    oNhan.close();
  }

  oNhan.bind(0, '127.0.0.1'); // cổng 0 = Windows tự chọn cổng trống; ffmpeg bật khi đường video mở

  return { taoOffer, nhanTinHieu, dongNguoiChoi, dung };
}

module.exports = { taoBoPhatHinh, thamSoFfmpeg, kichThuocGui, doiIceServers, BO_NEN_HO_TRO };
