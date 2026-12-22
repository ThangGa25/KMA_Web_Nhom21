// TRANG TÀI KHOẢN: số dư, thống kê, lịch sử (3 tab, phân trang), sửa hồ sơ, đổi mật khẩu
const vungBang = document.getElementById('bang-lich-su');
const vungPhanTrang = document.getElementById('phan-trang-lich-su');
const SO_DONG = 10;

const NHAN_PHIEN = {
  cho_may: ['Đang chờ máy', 'nhan-vang'], dang_khoi_dong: ['Đang khởi động', 'nhan-lam'], dang_choi: ['Đang chơi', 'nhan-xanh'],
  ket_thuc: ['Đã kết thúc', 'nhan-xam'], huy: ['Đã hủy', 'nhan-xam'], loi: ['Lỗi', 'nhan-do'],
};
const NHAN_DON = {
  cho_thanh_toan: ['Chờ thanh toán', 'nhan-vang'], da_thanh_toan: ['Đã thanh toán', 'nhan-xanh'],
  that_bai: ['Thất bại', 'nhan-do'], het_han: ['Hết hạn', 'nhan-xam'],
};
const nhan = (bang, ma) => tao('span', { className: `nhan ${(bang[ma] || ['', 'nhan-xam'])[1]}` }, (bang[ma] || [ma])[0]);

// Mỗi tab: đường dẫn API, tên mảng trong kết quả, các cột
const CAC_TAB = {
  phien: {
    api: '/api/toi/phien', mang: 'phien', rong: 'Bạn chưa chơi phiên nào',
    cot: ['Game', 'Bắt đầu', 'Thời lượng', 'Trạng thái'],
    dong: (p) => [p.ten_game, DinhDang.ngayGio(p.bat_dau_luc || p.vao_hang_luc), p.so_giay_tinh_tien ? DinhDang.thoiLuong(p.so_giay_tinh_tien) : '–',
      tao('span', { title: p.ly_do_ket_thuc || '' }, nhan(NHAN_PHIEN, p.trang_thai))],
  },
  'so-cai': {
    api: '/api/toi/so-cai', mang: 'soCai', rong: 'Chưa có giao dịch giờ chơi',
    cot: ['Thời gian', 'Nội dung', 'Thay đổi', 'Số dư sau'],
    dong: (d) => [DinhDang.ngayGio(d.tao_luc), d.ghi_chu,
      tao('span', { className: d.so_giay > 0 ? 'nhan nhan-xanh' : 'nhan nhan-xam' }, `${d.so_giay > 0 ? '+' : '−'}${DinhDang.thoiLuong(Math.abs(d.so_giay))}`),
      DinhDang.thoiLuong(d.so_du_sau)],
  },
  'don-hang': {
    api: '/api/toi/don-hang', mang: 'donHang', rong: 'Bạn chưa mua gói nào',
    cot: ['Mã đơn', 'Gói', 'Số tiền', 'Thời gian', 'Trạng thái'],
    // Tiền đã về nhưng admin cần kiểm tra: hiện "Đang chờ kiểm tra" thay vì "Chờ thanh toán" / "Hết hạn" (người trả không bị hiểu là chưa trả)
    dong: (d) => [d.ma_don, d.ten_goi, DinhDang.tien(d.so_tien), DinhDang.ngayGio(d.tao_luc),
      d.canXemXet && d.trang_thai !== 'da_thanh_toan'
        ? tao('div', {}, tao('span', { className: 'nhan nhan-vang' }, 'Đang chờ kiểm tra'), tao('div', { className: 'nho chu-phu' }, 'Quản trị viên sẽ cộng giờ sau khi đối chiếu'))
        : nhan(NHAN_DON, d.trang_thai)],
  },
};

let tabHienTai = 'phien';
let trang = 1;

async function taiBang() {
  const tab = CAC_TAB[tabHienTai];
  Khung.dangTai(vungBang);
  vungPhanTrang.replaceChildren();
  try {
    const kq = await Api.goi(`${tab.api}?trang=${trang}&soDong=${SO_DONG}`);
    const ds = kq[tab.mang];
    if (!ds.length) {
      const hanhDong = tabHienTai === 'don-hang' ? tao('a', { className: 'nut nut-phu', href: '/goi-gio.html' }, 'Xem gói giờ')
        : tao('a', { className: 'nut nut-phu', href: '/thu-vien.html' }, 'Chọn game');
      return Khung.rong(vungBang, tab.rong, null, hanhDong);
    }
    vungBang.replaceChildren(tao('div', { className: 'bang-cuon', tabindex: '0', role: 'region', 'aria-label': 'Bảng lịch sử' }, tao('table', {},
      tao('thead', {}, tao('tr', {}, ...tab.cot.map((c) => tao('th', { scope: 'col' }, c)))),
      tao('tbody', {}, ...ds.map((d) => tao('tr', {}, ...tab.dong(d).map((o) => tao('td', {}, o))))))));
    const soTrang = Math.ceil(kq.tong / SO_DONG);
    if (soTrang > 1) {
      vungPhanTrang.replaceChildren(
        tao('button', { type: 'button', className: 'nut nut-phu nut-nho', disabled: trang <= 1, onclick: () => { trang--; taiBang(); } }, 'Trước'),
        tao('span', {}, `${trang}/${soTrang}`),
        tao('button', { type: 'button', className: 'nut nut-phu nut-nho', disabled: trang >= soTrang, onclick: () => { trang++; taiBang(); } }, 'Sau'));
    }
  } catch (err) {
    Khung.loi(vungBang, err.message, taiBang);
  }
}

function chonTab(ten) {
  tabHienTai = CAC_TAB[ten] ? ten : 'phien';
  trang = 1;
  document.querySelectorAll('[role=tab]').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.tab === tabHienTai)));
  taiBang();
}
document.querySelectorAll('[role=tab]').forEach((b) => b.addEventListener('click', () => chonTab(b.dataset.tab)));

async function taiThongKe() {
  try {
    const tk = await Api.goi('/api/toi/thong-ke');
    document.getElementById('so-du').textContent = DinhDang.thoiLuong(tk.soDuGiay);
    document.getElementById('tong-gio').textContent = DinhDang.thoiLuong(tk.tongGiayDaChoi);
    document.getElementById('so-phien').textContent = tk.soPhien;
    document.getElementById('game-top').textContent = tk.topGame[0] ? tk.topGame[0].ten : 'Chưa có';
    // Biểu đồ cột 7 ngày: chiều cao cột = tỉ lệ so với ngày chơi nhiều nhất
    const theoNgay = new Map(tk.theoNgay.map((d) => [d.ngay, d.tongGiay]));
    const cacNgay = Array.from({ length: 7 }, (_, i) => {
      const d = new Date(Date.now() + 7 * 3600000 - (6 - i) * 86400000);
      return d.toISOString().slice(0, 10);
    });
    const lonNhat = Math.max(1, ...cacNgay.map((n) => theoNgay.get(n) || 0));
    document.getElementById('bieu-do').replaceChildren(...cacNgay.map((n) => {
      const giay = theoNgay.get(n) || 0;
      const cot = tao('i', { title: `${n}: ${DinhDang.thoiLuong(giay)}` });
      cot.style.height = `${Math.round((giay / lonNhat) * 100)}%`;
      return tao('div', {}, cot, tao('small', {}, `${n.slice(8)}/${n.slice(5, 7)}`));
    }));
  } catch (err) {
    Khung.thongBao(`Không tải được thống kê: ${err.message}`, 'loi');
  }
}

async function taiPhienDangMo() {
  const { phien } = await Api.goi('/api/phien/hien-tai').catch(() => ({ phien: null }));
  const o = document.getElementById('phien-dang-mo');
  if (!phien) return;
  o.hidden = false;
  o.replaceChildren(tao('div', { className: 'the-tieu-de' },
    tao('div', {}, tao('h2', {}, `Phiên đang mở: ${phien.tenGame}`), nhan(NHAN_PHIEN, phien.trangThai)),
    tao('a', { className: 'nut nut-chinh', href: `/choi.html?phien=${phien.id}` }, 'Mở trang chơi')));
  o.classList.add('cach-tren');
}

document.getElementById('form-ho-so').addEventListener('submit', async (e) => {
  e.preventDefault();
  const form = e.target;
  try {
    await Khung.khiBam(form.querySelector('button'), () => Api.goi('/api/auth/toi', { phuongThuc: 'PUT', duLieu: { hoTen: form.hoTen.value } }));
    const nd = Api.layNguoiDung();
    Api.luuDangNhap({ accessToken: Api.layToken(), nguoiDung: { ...nd, hoTen: form.hoTen.value.trim() } });
    Khung.baoLoiForm(form, '');
    Khung.thongBao('Đã lưu hồ sơ', 'ok');
    Khung.veMenu('tai-khoan');
  } catch (err) {
    Khung.baoLoiForm(form, err.message);
  }
});

document.getElementById('form-mat-khau').addEventListener('submit', async (e) => {
  e.preventDefault();
  const form = e.target;
  try {
    await Khung.khiBam(form.querySelector('button'), () => Api.goi('/api/auth/doi-mat-khau', {
      phuongThuc: 'POST', duLieu: { matKhauCu: form.matKhauCu.value, matKhauMoi: form.matKhauMoi.value },
    }));
    form.reset();
    Khung.baoLoiForm(form, '');
    Khung.thongBao('Đã đổi mật khẩu. Các thiết bị khác đã bị đăng xuất.', 'ok');
  } catch (err) {
    Khung.baoLoiForm(form, err.message);
  }
});

(async () => {
  const nd = await Khung.canDangNhap();
  if (!nd) return;
  Khung.veMenu('tai-khoan');
  document.getElementById('loi-chao').textContent = `Xin chào, ${nd.hoTen}`;
  document.getElementById('email-toi').textContent = nd.email;
  document.getElementById('ho-ten').value = nd.hoTen;
  taiThongKe();
  taiPhienDangMo();
  chonTab(location.hash === '#don-hang' ? 'don-hang' : 'phien');
})();
