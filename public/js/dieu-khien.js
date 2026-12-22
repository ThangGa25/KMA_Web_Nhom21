// BẮT BÀN PHÍM / CHUỘT / CẢM ỨNG trên trang chơi -> gửi sang máy chủ qua DataChannel "input".
// (Giữ ý tưởng từ bản thử của nhóm: player.js, QD-11)
//
// Giao ước tin nhắn (docs/kien-truc/API_CONTRACT.md):
//   { type: 'key', code: 'KeyW', down: true }     phím VẬT LÝ (e.code), không đổi theo bộ gõ tiếng Việt
//   { type: 'mouse', button: 0|1|2, down }          nút chuột
//   { type: 'move', dx, dy }                        chuột TƯƠNG ĐỐI (game 3D, khi khóa chuột)
//   { type: 'pos', x, y }                           chuột TUYỆT ĐỐI, tỉ lệ 0–1 trên hình (game 2D)
//   { type: 'wheel', dy }  { type: 'nha-het' }      lăn chuột / nhả hết phím đang giữ
//
// 2 chế độ chuột (theo từng game, admin cài):
//   'tuyet_doi': gửi vị trí -> game bấm vào ô (chiến thuật, thẻ bài)
//   'khoa'     : khóa con trỏ vào khung hình (Pointer Lock), gửi độ dịch -> game 3D xoay camera
const DieuKhien = (() => {
  let video = null;
  let gui = () => {};
  let cheDoChuot = 'tuyet_doi';
  let dangBat = false;
  const phimDangGiu = new Set();
  const nutDangGiu = new Set();
  let viTriCho = null;
  let dichCho = { dx: 0, dy: 0 };
  let daHenKhung = false;

  function nhaHet() {
    phimDangGiu.clear();
    nutDangGiu.clear();
    if (dangBat) gui({ type: 'nha-het' });
  }

  // Video hiện kiểu "contain" -> có viền đen. Đổi tọa độ chuột ra tỉ lệ 0–1 trên HÌNH THẬT.
  function viTriTiLe(e) {
    const khung = video.getBoundingClientRect();
    const rong = video.videoWidth;
    const cao = video.videoHeight;
    if (!rong || !cao) return null;
    const tiLe = Math.min(khung.width / rong, khung.height / cao);
    const w = rong * tiLe;
    const h = cao * tiLe;
    const x = (e.clientX - (khung.left + (khung.width - w) / 2)) / w;
    const y = (e.clientY - (khung.top + (khung.height - h) / 2)) / h;
    if (x < 0 || x > 1 || y < 0 || y > 1) return null;
    return { x: Math.round(x * 10000) / 10000, y: Math.round(y * 10000) / 10000 };
  }

  // Chuột di rất nhiều lần/giây -> gom lại, mỗi khung hình (~60 lần/giây) gửi 1 lần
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
      dichCho = { dx: dichCho.dx - dx, dy: dichCho.dy - dy };
    });
  }

  function xuLyPhim(e, xuong) {
    if (!dangBat) return;
    if (e.target.closest && e.target.closest('input, textarea, select')) return;
    // Esc khi đang khóa chuột: để trình duyệt nhả chuột, không gửi
    if (e.code === 'Escape' && document.pointerLockElement) return;
    e.preventDefault(); // Space/mũi tên không cuộn trang, F5 không tải lại giữa trận
    if (xuong) {
      if (e.repeat) return; // giữ phím lâu: máy chủ chỉ cần biết "đang giữ"
      phimDangGiu.add(e.code);
    } else if (!phimDangGiu.delete(e.code)) {
      return;
    }
    gui({ type: 'key', code: e.code, down: xuong });
  }

  function khiBamChuot(e) {
    if (!dangBat || e.button > 2) return;
    e.preventDefault();
    video.focus();
    if (cheDoChuot === 'khoa' && document.pointerLockElement !== video) {
      video.requestPointerLock(); // lần bấm đầu chỉ để khóa chuột
      return;
    }
    if (cheDoChuot === 'tuyet_doi') {
      const viTri = viTriTiLe(e);
      if (!viTri) return;
      gui({ type: 'pos', ...viTri });
    }
    nutDangGiu.add(e.button);
    gui({ type: 'mouse', button: e.button, down: true });
  }

  function khiNhaChuot(e) {
    if (!nutDangGiu.delete(e.button)) return;
    if (cheDoChuot === 'tuyet_doi') {
      const viTri = viTriTiLe(e);
      if (viTri) gui({ type: 'pos', ...viTri });
    }
    gui({ type: 'mouse', button: e.button, down: false });
  }

  function khiDiChuot(e) {
    if (!dangBat) return;
    if (cheDoChuot === 'khoa') {
      if (document.pointerLockElement !== video) return;
      dichCho.dx += e.movementX;
      dichCho.dy += e.movementY;
    } else {
      if (e.target !== video && !nutDangGiu.size) return;
      const viTri = viTriTiLe(e);
      if (!viTri) return;
      viTriCho = viTri;
    }
    henGuiChuot();
  }

  function khiLan(e) {
    if (!dangBat) return;
    e.preventDefault();
    gui({ type: 'wheel', dy: e.deltaY });
  }

  // Phím ảo trên màn hình cảm ứng: chạm = nhấn, nhấc tay = nhả
  function ganPhimAo(vung) {
    vung.querySelectorAll('button[data-code]').forEach((nut) => {
      const code = nut.dataset.code;
      const nhan = (xuong) => (e) => {
        e.preventDefault();
        if (!dangBat) return;
        nut.classList.toggle('dang-giu', xuong);
        if (xuong === phimDangGiu.has(code)) return;
        if (xuong) phimDangGiu.add(code);
        else phimDangGiu.delete(code);
        gui({ type: 'key', code, down: xuong });
      };
      nut.addEventListener('pointerdown', nhan(true));
      nut.addEventListener('pointerup', nhan(false));
      nut.addEventListener('pointercancel', nhan(false));
      nut.addEventListener('pointerleave', nhan(false));
    });
  }

  let daGan = false;
  function ganSuKien() {
    if (daGan) return;
    daGan = true;
    document.addEventListener('keydown', (e) => xuLyPhim(e, true));
    document.addEventListener('keyup', (e) => xuLyPhim(e, false));
    video.addEventListener('mousedown', khiBamChuot);
    window.addEventListener('mouseup', khiNhaChuot);
    document.addEventListener('mousemove', khiDiChuot);
    video.addEventListener('wheel', khiLan, { passive: false });
    video.addEventListener('contextmenu', (e) => { if (dangBat) e.preventDefault(); });
    // Người chơi Alt+Tab / chuyển tab -> nhả hết, nếu không phím W sẽ "kẹt" ở máy chủ
    window.addEventListener('blur', nhaHet);
    document.addEventListener('visibilitychange', () => { if (document.hidden) nhaHet(); });
  }

  return {
    // tuyChon: { video, gui(thaoTac), cheDoChuot, vungPhimAo }
    batDau(tuyChon) {
      video = tuyChon.video;
      gui = tuyChon.gui;
      cheDoChuot = tuyChon.cheDoChuot === 'khoa' ? 'khoa' : 'tuyet_doi';
      ganSuKien();
      if (tuyChon.vungPhimAo && !tuyChon.vungPhimAo.dataset.daGan) {
        tuyChon.vungPhimAo.dataset.daGan = '1';
        ganPhimAo(tuyChon.vungPhimAo);
      }
      dangBat = true;
    },
    dung() {
      nhaHet();
      dangBat = false;
      if (document.pointerLockElement) document.exitPointerLock();
    },
    nhaHet,
    cheDo: () => cheDoChuot,
  };
})();
