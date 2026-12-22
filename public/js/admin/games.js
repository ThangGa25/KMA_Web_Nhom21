// QUẢN TRỊ – GAME: thêm/sửa/ẩn game, tải ảnh bìa
Admin.dangKyMuc('games', {
  async ve(vung) {
    const { games } = await Api.goi('/api/admin/games');
    const dong = games.map((g) => [
      g.anh_bia ? tao('img', { className: 'anh-nho', src: g.anh_bia, alt: '' }) : tao('span', { className: 'anh-nho' }),
      tao('div', {}, tao('div', {}, g.ten), tao('small', { className: 'chu-phu' }, g.ma_chay)),
      g.the_loai,
      g.che_do_chuot === 'khoa' ? 'Khóa chuột' : 'Theo vị trí',
      g.so_may_cai ? Admin.nhan(`Có trên ${g.so_may_cai} máy`, 'nhan-xanh') : Admin.nhan('Chưa có máy nào', 'nhan-vang'),
      String(g.so_phien),
      g.trang_thai === 'hien' ? Admin.nhan('Đang hiện', 'nhan-xanh') : Admin.nhan('Đã ẩn', 'nhan-xam'),
      tao('div', { className: 'hanh-dong-dong' },
        tao('button', { type: 'button', className: 'nut nut-phu nut-nho', onclick: () => this.moForm(g) }, 'Sửa'),
        tao('button', { type: 'button', className: 'nut nut-phu nut-nho', onclick: () => this.doiAnh(g) }, 'Ảnh bìa')),
    ]);
    vung.replaceChildren(
      Admin.dau('Thư viện game', `${games.length} game. Muốn game chơi được, vào Máy chủ > Quản lý game để chọn file chạy game trên từng máy.`,
        tao('button', { type: 'button', className: 'nut nut-chinh nut-nho', onclick: () => this.moForm(null) }, 'Thêm game')),
      Admin.bang([{ ten: '' }, { ten: 'Game' }, { ten: 'Thể loại' }, { ten: 'Chuột' }, { ten: 'Máy chạy được' },
        { ten: 'Số phiên', so: true }, { ten: 'Hiển thị' }, { ten: '' }], dong, 'Chưa có game nào'));
  },
  moForm(g) {
    Admin.moForm({
      tieuDe: g ? `Sửa ${g.ten}` : 'Thêm game',
      truong: [
        { ten: 'ten', nhan: 'Tên game', giaTri: g?.ten, batBuoc: true },
        { ten: 'maChay', nhan: 'Mã chạy', giaTri: g?.ma_chay, batBuoc: true, goiY: 'Chữ thường không dấu, số, gạch ngang. Ví dụ: supertuxkart' },
        { ten: 'theLoai', nhan: 'Thể loại', giaTri: g?.the_loai, batBuoc: true },
        { ten: 'moTa', nhan: 'Mô tả', kieu: 'textarea', giaTri: g?.mo_ta, batBuoc: true },
        { ten: 'nhaPhatHanh', nhan: 'Nhà phát hành', giaTri: g?.nha_phat_hanh },
        { ten: 'namPhatHanh', nhan: 'Năm phát hành', kieu: 'number', giaTri: g?.nam_phat_hanh },
        { ten: 'cauHinhGoiY', nhan: 'Cấu hình máy chủ gợi ý', giaTri: g?.cau_hinh_goi_y },
        { ten: 'cheDoChuot', nhan: 'Chế độ chuột', kieu: 'select', giaTri: g?.che_do_chuot,
          luaChon: [['tuyet_doi', 'Theo vị trí (game 2D, chiến thuật)'], ['khoa', 'Khóa chuột (game 3D, bắn súng)']] },
        { ten: 'trangThai', nhan: 'Hiển thị', kieu: 'select', giaTri: g?.trang_thai, luaChon: [['hien', 'Hiện cho người chơi'], ['an', 'Ẩn']] },
      ],
      guiDi: async (d) => {
        if (g) await Api.goi(`/api/admin/games/${g.id}`, { phuongThuc: 'PUT', duLieu: d });
        else await Api.goi('/api/admin/games', { phuongThuc: 'POST', duLieu: d });
        Khung.thongBao('Đã lưu game', 'ok');
        Admin.moMuc('games');
      },
    });
  },
  doiAnh(g) {
    Admin.moForm({
      tieuDe: `Ảnh bìa ${g.ten}`,
      chuNut: 'Tải lên',
      truong: [{ ten: 'anh', nhan: 'Ảnh PNG, JPEG hoặc WebP, tối đa 2 MB (tỉ lệ 3:4 đẹp nhất)', kieu: 'file', accept: 'image/png,image/jpeg,image/webp' }],
      guiDi: async ({ anh }) => {
        if (!anh) throw new Error('Chưa chọn ảnh');
        if (anh.size > 2 * 1024 * 1024) throw new Error('File quá lớn (tối đa 2 MB)');
        const fd = new FormData();
        fd.append('anh', anh);
        await Api.goi(`/api/admin/games/${g.id}/anh-bia`, { phuongThuc: 'POST', form: fd });
        Khung.thongBao('Đã đổi ảnh bìa', 'ok');
        Admin.moMuc('games');
      },
    });
  },
});
