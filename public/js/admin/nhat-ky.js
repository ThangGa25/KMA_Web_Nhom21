// QUẢN TRỊ – NHẬT KÝ HỆ THỐNG: lọc theo hành động, mức độ, khoảng ngày
Admin.dangKyMuc('nhat-ky', {
  loc: { hanhDong: '', mucDo: '', tu: '', den: '' },
  trang: 1,
  async ve(vung) {
    const p = new URLSearchParams({ trang: this.trang, soDong: 50 });
    Object.entries(this.loc).forEach(([k, v]) => { if (v) p.set(k, v); });
    const kq = await Api.goi(`/api/admin/nhat-ky?${p}`);
    const MUC = { thong_tin: ['Thông tin', 'nhan-xam'], canh_bao: ['Cảnh báo', 'nhan-vang'], loi: ['Lỗi', 'nhan-do'] };
    const dong = kq.nhatKy.map((n) => [
      DinhDang.ngayGio(n.thoi_gian), Admin.nhan(...MUC[n.muc_do]), n.hanh_dong, n.email || '–', n.ip || '–',
      tao('span', { className: 'chi-tiet-log' }, n.chi_tiet),
    ]);
    const chonHanhDong = tao('select', { 'aria-label': 'Hành động' }, tao('option', { value: '' }, 'Mọi hành động'),
      ...kq.cacHanhDong.map((h) => tao('option', { value: h }, h)));
    const chonMuc = tao('select', { 'aria-label': 'Mức độ' }, tao('option', { value: '' }, 'Mọi mức độ'),
      ...Object.entries(MUC).map(([gt, [chu]]) => tao('option', { value: gt }, chu)));
    const tu = tao('input', { type: 'date', 'aria-label': 'Từ ngày' });
    const den = tao('input', { type: 'date', 'aria-label': 'Đến ngày' });
    chonHanhDong.value = this.loc.hanhDong;
    chonMuc.value = this.loc.mucDo;
    tu.value = this.loc.tu;
    den.value = this.loc.den;
    const apDung = () => {
      this.loc = { hanhDong: chonHanhDong.value, mucDo: chonMuc.value, tu: tu.value, den: den.value };
      this.trang = 1;
      Admin.moMuc('nhat-ky');
    };
    [chonHanhDong, chonMuc, tu, den].forEach((o) => o.addEventListener('change', apDung));
    vung.replaceChildren(
      Admin.dau('Nhật ký hệ thống', 'Đăng nhập, thao tác quản trị, thanh toán, cấp máy, máy chủ kết nối/sai khóa...'),
      tao('div', { className: 'cong-cu' }, chonHanhDong, chonMuc, tu, den),
      Admin.bang([{ ten: 'Thời gian' }, { ten: 'Mức' }, { ten: 'Hành động' }, { ten: 'Người dùng' }, { ten: 'IP' }, { ten: 'Chi tiết' }],
        dong, 'Không có bản ghi phù hợp'),
      Admin.phanTrang(kq.tong, this.trang, 50, (t) => { this.trang = t; Admin.moMuc('nhat-ky'); }));
  },
});
