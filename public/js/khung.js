// KHUNG TRANG DÙNG CHUNG: thanh menu trên cùng (theo trạng thái đăng nhập), thông báo nổi (toast),
// kiểm tra quyền vào trang, và 5 trạng thái màn hình (đang tải / rỗng / lỗi / có dữ liệu).
// Mỗi trang HTML có <header id="khung-dau"></header> và nạp api.js -> khung.js -> file riêng của trang.

const Khung = {
  // Vẽ menu. trangHienTai: 'thu-vien' | 'goi-gio' | 'tai-khoan' | 'admin' ...
  veMenu(trangHienTai) {
    const dau = document.getElementById('khung-dau');
    if (!dau) return;
    const nd = Api.layNguoiDung();
    const lienKet = (href, chu, ma) => tao('a', { href, className: ma === trangHienTai ? 'menu-muc dang-chon' : 'menu-muc',
      'aria-current': ma === trangHienTai ? 'page' : null }, chu);

    const menu = tao('nav', { className: 'menu', 'aria-label': 'Menu chính' },
      lienKet('/thu-vien.html', 'Thư viện game', 'thu-vien'),
      lienKet('/goi-gio.html', 'Gói giờ chơi', 'goi-gio'),
      nd ? lienKet('/tai-khoan.html', 'Tài khoản', 'tai-khoan') : null,
      nd && nd.vaiTro === 'admin' ? lienKet('/admin.html', 'Quản trị', 'admin') : null,
    );

    let phai;
    if (nd) {
      phai = tao('div', { className: 'menu-phai' },
        // Admin không chơi game nên không hiện số dư giờ
        nd.vaiTro === 'admin' ? null : tao('span', { className: 'so-du-nho', id: 'so-du-menu', title: 'Số giờ chơi còn lại' }),
        tao('span', { className: 'ten-nguoi-dung' }, nd.hoTen),
        tao('button', { type: 'button', className: 'nut nut-phu nut-nho', onclick: async () => {
          await Api.dangXuat();
          location.href = '/';
        } }, 'Đăng xuất'));
    } else {
      phai = tao('div', { className: 'menu-phai' },
        tao('a', { href: '/dang-nhap.html', className: 'nut nut-phu nut-nho' }, 'Đăng nhập'),
        tao('a', { href: '/dang-ky.html', className: 'nut nut-chinh nut-nho' }, 'Đăng ký'));
    }

    const nutMo = tao('button', { type: 'button', className: 'nut-menu-dt', 'aria-label': 'Mở menu', 'aria-expanded': 'false' },
      tao('span'), tao('span'), tao('span'));
    nutMo.addEventListener('click', () => {
      const mo = dau.classList.toggle('menu-mo');
      nutMo.setAttribute('aria-expanded', String(mo));
    });

    dau.className = 'khung-dau';
    dau.replaceChildren(tao('div', { className: 'khung-dau-trong' },
      // Tên đọc được = chữ nhìn thấy (WCAG 2.5.3), title nói rõ là về trang chủ
      tao('a', { href: '/', className: 'logo', title: 'Về trang chủ' },
        tao('span', { className: 'logo-dau', 'aria-hidden': 'true' }), tao('span', {}, 'Cloud ', tao('b', {}, 'Gaming'))),
      nutMo, menu, phai));

    if (nd) this.capNhatSoDu();
  },

  async capNhatSoDu() {
    const o = document.getElementById('so-du-menu');
    if (!o) return;
    try {
      const { nguoiDung } = await Api.goi('/api/auth/toi');
      o.textContent = DinhDang.thoiLuong(nguoiDung.soDuGiay);
    } catch {
      o.textContent = '';
    }
  },

  // Trang cần đăng nhập: chưa đăng nhập -> chuyển tới trang đăng nhập (kèm địa chỉ quay lại)
  async canDangNhap({ admin = false } = {}) {
    const ok = await Api.damBaoDangNhap();
    if (!ok) {
      location.href = `/dang-nhap.html?tiep=${encodeURIComponent(location.pathname + location.search)}`;
      return null;
    }
    const nd = Api.layNguoiDung();
    if (admin && nd.vaiTro !== 'admin') {
      location.href = '/';
      return null;
    }
    return nd;
  },

  // Thông báo nổi góc màn hình. loai: 'ok' | 'loi' | 'thong-tin'
  thongBao(noiDung, loai = 'thong-tin') {
    let vung = document.getElementById('vung-thong-bao');
    if (!vung) {
      vung = tao('div', { id: 'vung-thong-bao', className: 'vung-thong-bao', role: 'status', 'aria-live': 'polite' });
      document.body.append(vung);
    }
    const the = tao('div', { className: `thong-bao thong-bao-${loai}` }, noiDung);
    vung.append(the);
    setTimeout(() => the.remove(), 4500);
  },

  // ===== 5 TRẠNG THÁI MÀN HÌNH =====
  // Đặt nội dung "đang tải / rỗng / lỗi" vào 1 vùng. Có dữ liệu thì trang tự vẽ.
  dangTai(vung, chu = 'Đang tải...') {
    vung.replaceChildren(tao('div', { className: 'trang-thai-vung', role: 'status' }, tao('span', { className: 'vong-quay', 'aria-hidden': 'true' }), chu));
  },
  rong(vung, tieuDe, moTa, hanhDong) {
    vung.replaceChildren(tao('div', { className: 'trang-thai-vung rong' },
      tao('p', { className: 'trang-thai-tieu-de' }, tieuDe), moTa ? tao('p', {}, moTa) : null, hanhDong || null));
  },
  loi(vung, thongBao, thuLai) {
    vung.replaceChildren(tao('div', { className: 'trang-thai-vung loi', role: 'alert' },
      tao('p', { className: 'trang-thai-tieu-de' }, 'Không tải được dữ liệu'), tao('p', {}, thongBao),
      thuLai ? tao('button', { type: 'button', className: 'nut nut-phu', onclick: thuLai }, 'Thử lại') : null));
  },

  // Nút đang gửi: khóa lại + đổi chữ, xong thì trả như cũ
  async khiBam(nut, viec, chuDangLam = 'Đang xử lý...') {
    const chuCu = nut.textContent;
    nut.disabled = true;
    nut.textContent = chuDangLam;
    try {
      return await viec();
    } finally {
      nut.disabled = false;
      nut.textContent = chuCu;
    }
  },

  // Ô thông báo lỗi trong form
  baoLoiForm(form, thongBao) {
    let o = form.querySelector('.loi-form');
    if (!o) {
      o = tao('p', { className: 'loi-form', role: 'alert' });
      form.prepend(o);
    }
    o.textContent = thongBao || '';
    o.hidden = !thongBao;
  },
};
