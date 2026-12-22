// QUẢN TRỊ – PHIÊN & HÀNG CHỜ: danh sách cập nhật thời gian thực (Socket.IO), kết thúc cưỡng bức
Admin.dangKyMuc('phien', {
  loai: 'dang-mo',
  trang: 1,
  async ve(vung) {
    const kq = await Api.goi(`/api/admin/phien?loai=${this.loai}&trang=${this.trang}&soDong=50`);
    const nhan = (tt) => {
      const [chu, loai] = NHAN_PHIEN_ADMIN[tt] || [tt, 'nhan-xam'];
      return Admin.nhan(chu, loai);
    };
    const dangMo = this.loai === 'dang-mo';
    const dong = kq.phien.map((p) => [
      `#${p.id}`,
      tao('div', {}, tao('div', {}, p.ho_ten), tao('small', { className: 'chu-phu' }, p.email)),
      p.ten_game,
      p.ten_may_chu || '–',
      nhan(p.trang_thai),
      dangMo ? DinhDang.ngayGio(p.vao_hang_luc) : DinhDang.ngayGio(p.ket_thuc_luc),
      dangMo ? (p.trang_thai === 'dang_choi' ? DinhDang.dongHo(p.da_choi_giay) : '–') : DinhDang.thoiLuong(p.so_giay_tinh_tien),
      dangMo
        ? tao('button', { type: 'button', className: 'nut nut-nguy-hiem nut-nho', onclick: () => this.ketThuc(p) }, 'Kết thúc')
        : tao('span', { className: 'chu-phu nho' }, p.ly_do_ket_thuc || ''),
    ]);
    const tab = (ma, chu) => tao('button', { type: 'button', role: 'tab', 'aria-selected': String(this.loai === ma), onclick: () => {
      this.loai = ma;
      this.trang = 1;
      Admin.moMuc('phien');
    } }, chu);
    vung.replaceChildren(
      Admin.dau('Phiên chơi & hàng chờ', 'Danh sách tự cập nhật khi có thay đổi.'),
      tao('div', { className: 'the-tab', role: 'tablist' }, tab('dang-mo', `Đang mở (${dangMo ? kq.tong : '…'})`), tab('lich-su', 'Lịch sử')),
      Admin.bang(
        [{ ten: 'Phiên' }, { ten: 'Người chơi' }, { ten: 'Game' }, { ten: 'Máy chủ' }, { ten: 'Trạng thái' },
          { ten: dangMo ? 'Vào hàng lúc' : 'Kết thúc lúc' }, { ten: dangMo ? 'Đã chơi' : 'Tính tiền', so: true }, { ten: '' }],
        dong, dangMo ? 'Không có phiên nào đang mở' : 'Chưa có lịch sử'),
      Admin.phanTrang(kq.tong, this.trang, 50, (t) => { this.trang = t; Admin.moMuc('phien'); }));
  },
  ketThuc(p) {
    Admin.moForm({
      tieuDe: `Kết thúc phiên #${p.id}`,
      chuNut: 'Kết thúc phiên',
      truong: [{ ten: 'lyDo', nhan: 'Lý do (ghi vào nhật ký)', giaTri: 'Vi phạm quy định', batBuoc: true }],
      guiDi: async ({ lyDo }) => {
        const kq = await Api.goi(`/api/admin/phien/${p.id}/ket-thuc`, { phuongThuc: 'POST', duLieu: { lyDo } });
        Khung.thongBao(`Đã kết thúc phiên #${p.id}, tính ${DinhDang.thoiLuong(kq.soGiayTru)}`, 'ok');
        Admin.moMuc('phien');
      },
    });
  },
});
