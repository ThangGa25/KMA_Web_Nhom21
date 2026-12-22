// BẢNG GIÁ + MUA GÓI: bấm Mua -> server tạo đơn -> chuyển sang trang thanh toán (cổng mô phỏng: link có chữ ký; sepay: trang mã QR)
const luoiGoi = document.getElementById('luoi-goi');

async function mua(goi, nut) {
  if (!Api.layNguoiDung()) {
    location.href = `/dang-nhap.html?tiep=${encodeURIComponent('/goi-gio.html')}`;
    return;
  }
  try {
    const don = await Khung.khiBam(nut, () => Api.goi('/api/thanh-toan/tao-don', { phuongThuc: 'POST', duLieu: { goiId: goi.id } }), 'Đang tạo đơn...');
    location.href = don.urlThanhToan;
  } catch (err) {
    Khung.thongBao(err.message, 'loi');
  }
}

async function taiGoi() {
  Khung.dangTai(luoiGoi);
  try {
    const { goiGio, congThanhToan } = await Api.goi('/api/goi-gio');
    // Chỉ hiện nhãn "mô phỏng" khi đúng là cổng mô phỏng; cổng sepay = chuyển khoản thật
    document.getElementById('ghi-chu-mo-phong').hidden = congThanhToan === 'sepay';
    if (!goiGio.length) return Khung.rong(luoiGoi, 'Chưa có gói giờ nào đang bán', 'Vui lòng quay lại sau.');
    luoiGoi.replaceChildren(...goiGio.map((g) => {
      const nut = tao('button', { type: 'button', className: g.noiBat ? 'nut nut-chinh nut-rong' : 'nut nut-phu nut-rong' }, `Mua ${g.ten}`);
      nut.addEventListener('click', () => mua(g, nut));
      return tao('div', { className: g.noiBat ? 'the-goi noi-bat' : 'the-goi' },
        g.noiBat ? tao('span', { className: 'nhan nhan-xanh the-goi-nhan' }, 'Phổ biến nhất') : null,
        tao('h2', {}, g.ten),
        tao('div', { className: 'the-goi-gia' }, DinhDang.tien(g.giaVnd)),
        tao('div', { className: 'the-goi-gio' }, `${DinhDang.thoiLuong(g.soPhut * 60)} chơi · ${DinhDang.tien(Math.round(g.giaVnd / (g.soPhut / 60)))}/giờ`),
        tao('p', {}, g.moTa),
        nut);
    }));
  } catch (err) {
    Khung.loi(luoiGoi, err.message, taiGoi);
  }
}

(async () => {
  await Api.damBaoDangNhap();
  Khung.veMenu('goi-gio');
  if (new URLSearchParams(location.search).get('moi')) document.getElementById('chao-moi').hidden = false;
  taiGoi();
})();
