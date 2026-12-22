// QUẢN TRỊ – GÓI GIỜ: thêm/sửa/ngừng bán. Đổi giá không ảnh hưởng đơn đã tạo (đơn lưu giá lúc mua).
Admin.dangKyMuc('goi-gio', {
  async ve(vung) {
    const { goiGio } = await Api.goi('/api/admin/goi-gio');
    const dong = goiGio.map((g) => [
      tao('div', {}, tao('div', {}, g.ten, g.noi_bat ? ' ' : '', g.noi_bat ? Admin.nhan('Nổi bật', 'nhan-lam') : ''), tao('small', { className: 'chu-phu' }, g.mo_ta)),
      DinhDang.thoiLuong(g.so_phut * 60),
      DinhDang.tien(g.gia_vnd),
      String(g.so_da_ban),
      g.trang_thai === 'dang_ban' ? Admin.nhan('Đang bán', 'nhan-xanh') : Admin.nhan('Ngừng bán', 'nhan-xam'),
      tao('button', { type: 'button', className: 'nut nut-phu nut-nho', onclick: () => this.moForm(g) }, 'Sửa'),
    ]);
    vung.replaceChildren(
      Admin.dau('Gói giờ chơi', 'Giá tính bằng đồng (số nguyên).',
        tao('button', { type: 'button', className: 'nut nut-chinh nut-nho', onclick: () => this.moForm(null) }, 'Thêm gói')),
      Admin.bang([{ ten: 'Gói' }, { ten: 'Thời lượng' }, { ten: 'Giá', so: true }, { ten: 'Đã bán', so: true }, { ten: 'Trạng thái' }, { ten: '' }], dong));
  },
  moForm(g) {
    Admin.moForm({
      tieuDe: g ? `Sửa ${g.ten}` : 'Thêm gói giờ',
      truong: [
        { ten: 'ten', nhan: 'Tên gói', giaTri: g?.ten, batBuoc: true },
        { ten: 'soPhut', nhan: 'Số phút chơi', kieu: 'number', giaTri: g?.so_phut, batBuoc: true },
        { ten: 'giaVnd', nhan: 'Giá (đồng)', kieu: 'number', giaTri: g?.gia_vnd, batBuoc: true },
        { ten: 'moTa', nhan: 'Mô tả ngắn', giaTri: g?.mo_ta },
        { ten: 'noiBat', nhan: 'Đánh dấu nổi bật trên bảng giá', kieu: 'checkbox', giaTri: g?.noi_bat },
        { ten: 'trangThai', nhan: 'Trạng thái', kieu: 'select', giaTri: g?.trang_thai, luaChon: [['dang_ban', 'Đang bán'], ['ngung_ban', 'Ngừng bán']] },
      ],
      guiDi: async (d) => {
        if (g) await Api.goi(`/api/admin/goi-gio/${g.id}`, { phuongThuc: 'PUT', duLieu: d });
        else await Api.goi('/api/admin/goi-gio', { phuongThuc: 'POST', duLieu: d });
        Khung.thongBao('Đã lưu gói giờ', 'ok');
        Admin.moMuc('goi-gio');
      },
    });
  },
});
