// CHI TIẾT GAME + nút "Chơi ngay"
const noiDung = document.getElementById('noi-dung');
const gameId = Number(new URLSearchParams(location.search).get('id'));

function veHopChoi(game, nguoiDung, soDuGiay, phienDangCo) {
  const hop = tao('div', { className: 'hop-choi' });
  if (!nguoiDung) {
    hop.append(tao('a', { className: 'nut nut-chinh nut-lon', href: `/dang-nhap.html?tiep=${encodeURIComponent(location.pathname + location.search)}` }, 'Đăng nhập để chơi'));
    return hop;
  }
  if (phienDangCo) {
    hop.append(tao('a', { className: 'nut nut-chinh nut-lon', href: `/choi.html?phien=${phienDangCo.id}` }, 'Quay lại phiên đang mở'),
      tao('span', { className: 'chu-phu' }, `Bạn đang có phiên ${phienDangCo.tenGame}. Mỗi tài khoản chỉ 1 phiên một lúc.`));
    return hop;
  }
  if (soDuGiay < 60) {
    hop.append(tao('a', { className: 'nut nut-chinh nut-lon', href: '/goi-gio.html' }, 'Mua giờ chơi'),
      tao('span', { className: 'chu-phu' }, 'Bạn đã hết giờ chơi.'));
    return hop;
  }
  const nutChoi = tao('button', { type: 'button', className: 'nut nut-chinh nut-lon' }, game.soMayRanh > 0 ? 'Chơi ngay' : 'Vào hàng chờ');
  let chuGhiChu = `Còn ${DinhDang.thoiLuong(soDuGiay)} giờ chơi. Tính tiền từ lúc hình hiện lên.`;
  if (game.soMayRanh <= 0) {
    chuGhiChu = game.soMayOnline > 0
      ? `Hết máy rảnh (${game.dangCho} người đang chờ). Bạn sẽ được cấp máy theo thứ tự.`
      : 'Hiện chưa có máy chủ nào online cho game này. Bạn vẫn có thể xếp hàng, có máy là được cấp ngay.';
  }
  const ghiChu = tao('span', { className: 'chu-phu' }, chuGhiChu);
  nutChoi.addEventListener('click', async () => {
    try {
      const { phien } = await Khung.khiBam(nutChoi, () => Api.goi('/api/phien', { phuongThuc: 'POST', duLieu: { gameId: game.id } }), 'Đang xin máy...');
      location.href = `/choi.html?phien=${phien.id}`;
    } catch (err) {
      Khung.thongBao(err.message, 'loi');
    }
  });
  hop.append(nutChoi, ghiChu);
  return hop;
}

async function taiGame() {
  if (!gameId) {
    Khung.rong(noiDung, 'Không tìm thấy game', null, tao('a', { className: 'nut nut-phu', href: '/thu-vien.html' }, 'Về thư viện'));
    return;
  }
  Khung.dangTai(noiDung);
  try {
    const { game } = await Api.goi(`/api/games/${gameId}`);
    document.title = `${game.ten} – Cloud Gaming`;
    const nguoiDung = Api.layNguoiDung();
    let soDuGiay = 0;
    let phienDangCo = null;
    if (nguoiDung) {
      const [toi, hienTai] = await Promise.all([Api.goi('/api/auth/toi'), Api.goi('/api/phien/hien-tai')]);
      soDuGiay = toi.nguoiDung.soDuGiay;
      phienDangCo = hienTai.phien;
    }
    const thongSo = (ten, giaTri) => tao('div', {}, tao('dt', {}, ten), tao('dd', {}, giaTri));
    noiDung.replaceChildren(
      tao('div', { className: 'chi-tiet-luoi' },
        tao('div', { className: 'chi-tiet-anh' }, game.anhBia ? tao('img', { src: game.anhBia, alt: `Ảnh bìa ${game.ten}` }) : null),
        tao('div', {},
          tao('p', {}, nhanTinhTrangMay(game)),
          tao('h1', {}, game.ten),
          tao('p', { className: 'chu-phu' }, `${game.theLoai} · ${game.nhaPhatHanh || 'Không rõ'}${game.namPhatHanh ? ` · ${game.namPhatHanh}` : ''}`),
          tao('p', {}, game.moTa),
          tao('dl', { className: 'thong-so' },
            thongSo('Máy chủ có game', `${game.soMayCai} máy`),
            thongSo('Đang online / rảnh', `${game.soMayOnline} / ${game.soMayRanh}`),
            thongSo('Người đang chờ', String(game.dangCho)),
            thongSo('Điều khiển', game.cheDoChuot === 'khoa' ? 'Khóa chuột (game 3D)' : 'Chuột theo vị trí'),
            game.cauHinhGoiY ? thongSo('Cấu hình máy chủ', game.cauHinhGoiY) : null),
          veHopChoi(game, nguoiDung, soDuGiay, phienDangCo),
          tao('a', { className: 'duong-dan-tro-lai', href: '/thu-vien.html' }, '← Về thư viện'))));
  } catch (err) {
    if (err.status === 404) Khung.rong(noiDung, 'Không tìm thấy game', 'Game có thể đã bị ẩn.', tao('a', { className: 'nut nut-phu', href: '/thu-vien.html' }, 'Về thư viện'));
    else Khung.loi(noiDung, err.message, taiGame);
  }
}

(async () => {
  await Api.damBaoDangNhap();
  Khung.veMenu('thu-vien');
  taiGame();
})();
