// GAME DEMO "NÉ THIÊN THẠCH" – chạy trên MÁY CHỦ TRÌNH DUYỆT (may-chu.html), vẽ lên <canvas>.
// Canvas được "quay" thành luồng video (canvas.captureStream) rồi gửi qua WebRTC cho người chơi.
// Người chơi điều khiển từ xa: phím mũi tên/WASD, hoặc chuột (phi thuyền bay theo vị trí chuột). Space: chơi lại.
// Game tự viết, đơn giản, để thử độ trễ – không phải game thương mại.
function taoGameDemo(canvas) {
  const ctx = canvas.getContext('2d');
  const W = canvas.width;
  const H = canvas.height;
  const phimGiu = new Set();
  let dich = null;            // vị trí chuột người chơi (0–1), phi thuyền bay tới đó
  let thienThach = [];
  let pin = [];
  let tau;
  let diem;
  let mang;
  let ketThuc;
  let khung = 0;
  let thaoTacGanNhat = '';    // hiện ở góc để người chơi thấy phím đã tới máy chủ
  let chay = false;

  function moi() {
    tau = { x: W / 2, y: H - 110, r: 22 };
    thienThach = [];
    pin = [];
    diem = 0;
    mang = 3;
    ketThuc = false;
    dich = null;
  }

  function nhanThaoTac(tt) {
    if (!tt || typeof tt !== 'object') return;
    if (tt.type === 'key') {
      if (tt.down) phimGiu.add(tt.code);
      else phimGiu.delete(tt.code);
      if (tt.down && (tt.code === 'Space' || tt.code === 'Enter') && ketThuc) moi();
      thaoTacGanNhat = `${tt.code} ${tt.down ? '↓' : '↑'}`;
    } else if (tt.type === 'pos' && Number.isFinite(tt.x) && Number.isFinite(tt.y)) {
      dich = { x: Math.min(1, Math.max(0, tt.x)) * W, y: Math.min(1, Math.max(0, tt.y)) * H };
    } else if (tt.type === 'mouse' && tt.down) {
      if (ketThuc) moi();
      thaoTacGanNhat = `Chuột ${tt.button}`;
    } else if (tt.type === 'nha-het') {
      phimGiu.clear();
    }
  }

  function capNhat() {
    khung++;
    if (ketThuc) return;
    const tocDo = 9;
    let dx = 0;
    let dy = 0;
    if (phimGiu.has('ArrowLeft') || phimGiu.has('KeyA')) dx -= tocDo;
    if (phimGiu.has('ArrowRight') || phimGiu.has('KeyD')) dx += tocDo;
    if (phimGiu.has('ArrowUp') || phimGiu.has('KeyW')) dy -= tocDo;
    if (phimGiu.has('ArrowDown') || phimGiu.has('KeyS')) dy += tocDo;
    if (dx || dy) dich = null;
    if (dich) {
      dx = Math.max(-14, Math.min(14, (dich.x - tau.x) * 0.25));
      dy = Math.max(-14, Math.min(14, (dich.y - tau.y) * 0.25));
    }
    tau.x = Math.max(tau.r, Math.min(W - tau.r, tau.x + dx));
    tau.y = Math.max(tau.r + 60, Math.min(H - tau.r, tau.y + dy));

    const doKho = 1 + diem / 600;
    if (Math.random() < 0.045 * doKho) thienThach.push({ x: Math.random() * W, y: -40, r: 14 + Math.random() * 26, v: 3 + Math.random() * 4 * doKho, goc: 0 });
    if (Math.random() < 0.008) pin.push({ x: 40 + Math.random() * (W - 80), y: -30, v: 3 });
    thienThach.forEach((t) => { t.y += t.v; t.goc += 0.03; });
    pin.forEach((p) => { p.y += p.v; });
    thienThach = thienThach.filter((t) => {
      if (Math.hypot(t.x - tau.x, t.y - tau.y) < t.r + tau.r - 6) {
        mang--;
        if (mang <= 0) ketThuc = true;
        return false;
      }
      return t.y < H + 60;
    });
    pin = pin.filter((p) => {
      if (Math.hypot(p.x - tau.x, p.y - tau.y) < tau.r + 18) {
        diem += 100;
        return false;
      }
      return p.y < H + 40;
    });
    diem += 1;
  }

  function ve() {
    ctx.fillStyle = '#070a10';
    ctx.fillRect(0, 0, W, H);
    // Sao nền trôi
    ctx.fillStyle = '#2c3443';
    for (let i = 0; i < 80; i++) {
      const x = (i * 157) % W;
      const y = ((i * 89) + khung * (1 + (i % 3))) % H;
      ctx.fillRect(x, y, 2, 2);
    }
    // Pin năng lượng
    pin.forEach((p) => {
      ctx.fillStyle = '#ffb547';
      ctx.fillRect(p.x - 10, p.y - 16, 20, 32);
      ctx.fillStyle = '#070a10';
      ctx.fillRect(p.x - 6, p.y - 10, 12, 20);
      ctx.fillStyle = '#ffb547';
      ctx.fillRect(p.x - 6, p.y, 12, 10);
    });
    // Thiên thạch
    thienThach.forEach((t) => {
      ctx.save();
      ctx.translate(t.x, t.y);
      ctx.rotate(t.goc);
      ctx.fillStyle = '#8a6f5a';
      ctx.beginPath();
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2;
        const r = t.r * (0.8 + ((k * 37) % 5) / 20);
        ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    });
    // Phi thuyền
    ctx.fillStyle = '#3ddc97';
    ctx.beginPath();
    ctx.moveTo(tau.x, tau.y - tau.r);
    ctx.lineTo(tau.x + tau.r, tau.y + tau.r);
    ctx.lineTo(tau.x, tau.y + tau.r * 0.5);
    ctx.lineTo(tau.x - tau.r, tau.y + tau.r);
    ctx.closePath();
    ctx.fill();
    // HUD
    ctx.fillStyle = '#e9ecf1';
    ctx.font = 'bold 28px Segoe UI, Arial, sans-serif';
    ctx.fillText(`Điểm: ${diem}`, 24, 44);
    ctx.fillText(`Mạng: ${'♥'.repeat(Math.max(0, mang))}`, W - 220, 44);
    ctx.font = '18px Segoe UI, Arial, sans-serif';
    ctx.fillStyle = '#a3acb9';
    ctx.fillText(`Thao tác nhận được: ${thaoTacGanNhat || '–'}`, 24, H - 24);
    ctx.fillText(new Date().toLocaleTimeString('vi-VN'), W - 120, H - 24);
    if (ketThuc) {
      ctx.fillStyle = 'rgba(0,0,0,.6)';
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#e9ecf1';
      ctx.font = 'bold 56px Segoe UI, Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('HẾT MẠNG', W / 2, H / 2 - 10);
      ctx.font = '24px Segoe UI, Arial, sans-serif';
      ctx.fillText(`Điểm ${diem} – nhấn Space hoặc bấm chuột để chơi lại`, W / 2, H / 2 + 36);
      ctx.textAlign = 'left';
    }
  }

  // Vòng lặp 60 lần/giây. Dùng setInterval (không dùng requestAnimationFrame) vì rAF dừng khi tab bị che.
  let henGio = null;
  function batDau() {
    if (chay) return;
    chay = true;
    moi();
    henGio = setInterval(() => {
      capNhat();
      ve();
    }, 1000 / 60);
  }
  function dung() {
    chay = false;
    clearInterval(henGio);
    ctx.fillStyle = '#070a10';
    ctx.fillRect(0, 0, W, H);
  }

  moi();
  ve();
  return { batDau, dung, nhanThaoTac, choiLai: moi };
}
