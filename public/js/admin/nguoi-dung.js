// QUẢN TRỊ – NGƯỜI DÙNG: tìm kiếm, khóa / mở khóa tài khoản
Admin.dangKyMuc('nguoi-dung', {
  q: '',
  trang: 1,
  async ve(vung) {
    const kq = await Api.goi(`/api/admin/nguoi-dung?trang=${this.trang}&soDong=20${this.q ? `&q=${encodeURIComponent(this.q)}` : ''}`);
    const toi = Api.layNguoiDung();
    const dong = kq.nguoiDung.map((u) => [
      `#${u.id}`,
      tao('div', {}, tao('div', {}, u.ho_ten), tao('small', { className: 'chu-phu' }, u.email)),
      u.vai_tro === 'admin' ? Admin.nhan('Quản trị', 'nhan-lam') : 'Người chơi',
      DinhDang.thoiLuong(u.so_du_giay),
      DinhDang.ngay(u.tao_luc),
      u.dang_nhap_cuoi ? DinhDang.ngayGio(u.dang_nhap_cuoi) : '–',
      u.trang_thai === 'bi_khoa' ? Admin.nhan('Bị khóa', 'nhan-do') : Admin.nhan('Hoạt động', 'nhan-xanh'),
      u.id === toi.id ? tao('span', { className: 'chu-phu nho' }, 'Bạn') : u.trang_thai === 'bi_khoa'
        ? tao('button', { type: 'button', className: 'nut nut-phu nut-nho', onclick: () => this.doiTrangThai(u, 'hoat_dong') }, 'Mở khóa')
        : tao('button', { type: 'button', className: 'nut nut-nguy-hiem nut-nho', onclick: () => this.doiTrangThai(u, 'bi_khoa') }, 'Khóa'),
    ]);
    const oTim = tao('input', { type: 'search', placeholder: 'Tìm email hoặc họ tên', 'aria-label': 'Tìm người dùng', value: this.q });
    let henGio = null;
    oTim.addEventListener('input', () => {
      clearTimeout(henGio);
      henGio = setTimeout(() => {
        this.q = oTim.value.trim();
        this.trang = 1;
        Admin.moMuc('nguoi-dung').then(() => {
          const o = document.querySelector('#admin-noi-dung input[type=search]');
          o.focus();
          o.setSelectionRange(o.value.length, o.value.length);
        });
      }, 350);
    });
    vung.replaceChildren(
      Admin.dau('Người dùng', `${kq.tong} tài khoản`),
      tao('div', { className: 'cong-cu' }, oTim),
      Admin.bang([{ ten: 'Mã' }, { ten: 'Người dùng' }, { ten: 'Vai trò' }, { ten: 'Số dư', so: true }, { ten: 'Ngày tạo' },
        { ten: 'Đăng nhập cuối' }, { ten: 'Trạng thái' }, { ten: '' }], dong, 'Không tìm thấy người dùng'),
      Admin.phanTrang(kq.tong, this.trang, 20, (t) => { this.trang = t; Admin.moMuc('nguoi-dung'); }));
  },
  async doiTrangThai(u, trangThai) {
    const khoa = trangThai === 'bi_khoa';
    if (khoa && !confirm(`Khóa tài khoản ${u.email}? Người này bị đăng xuất khỏi mọi thiết bị và phiên đang chơi bị kết thúc.`)) return;
    try {
      await Api.goi(`/api/admin/nguoi-dung/${u.id}/trang-thai`, { phuongThuc: 'PUT', duLieu: { trangThai } });
      Khung.thongBao(khoa ? 'Đã khóa tài khoản' : 'Đã mở khóa tài khoản', 'ok');
      Admin.moMuc('nguoi-dung');
    } catch (err) {
      Khung.thongBao(err.message, 'loi');
    }
  },
});
