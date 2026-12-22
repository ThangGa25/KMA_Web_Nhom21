// QUẢN TRỊ – ĐƠN HÀNG: lọc theo trạng thái + "Cần xem xét", xem cổng + mã giao dịch ngân hàng, xác nhận tay khi mất webhook.
// Bố cục: nút xác nhận và trạng thái nằm ngay trong 2 cột đầu/cuối nhìn thấy được (máy tính 1280px không phải cuộn ngang);
// điện thoại: mỗi đơn là 1 thẻ có nhãn từng dòng (xem .xep-the trong admin.css).
const LOC_CAN_XEM_XET = 'can_xem_xet';

Admin.dangKyMuc('don-hang', {
  loc: '', // '' (tất cả) | trạng thái đơn | 'can_xem_xet'
  trang: 1,
  async ve(vung) {
    const duongDan = `/api/admin/don-hang?trang=${this.trang}&soDong=30${this.loc === LOC_CAN_XEM_XET ? '&canXemXet=1' : (this.loc ? `&trangThai=${this.loc}` : '')}`;
    const kq = await Api.goi(duongDan);
    const NHAN = { cho_thanh_toan: ['Chờ thanh toán', 'nhan-vang'], da_thanh_toan: ['Đã thanh toán', 'nhan-xanh'], that_bai: ['Thất bại', 'nhan-do'], het_han: ['Hết hạn', 'nhan-xam'] };
    const TEN_CONG = { sepay: 'QR SePay', mo_phong: 'Mô phỏng' };

    const xacNhanTay = (d) => Admin.moForm({
      tieuDe: `Xác nhận đã nhận tiền – ${d.ma_don}`,
      chuNut: 'Xác nhận và cộng giờ',
      truong: [
        { ten: 'maGiaoDichNganHang', nhan: 'Mã giao dịch ngân hàng (trên sao kê)', kieu: 'text', batBuoc: true,
          goiY: `4-64 ký tự chữ/số, mỗi mã chỉ dùng cho 1 đơn. Chỉ xác nhận khi tiền ${DinhDang.tien(d.so_tien)} đã thật sự vào tài khoản; thao tác được ghi nhật ký và không hoàn tác được.` },
        { ten: 'ghiChu', nhan: 'Ghi chú (không bắt buộc)', kieu: 'textarea' },
      ],
      guiDi: async ({ ghiChu, maGiaoDichNganHang }) => {
        await Api.goi(`/api/admin/don-hang/${encodeURIComponent(d.ma_don)}/xac-nhan-da-nhan-tien`, { phuongThuc: 'POST', duLieu: { ghiChu, maGiaoDichNganHang } });
        Khung.thongBao('Đã cộng giờ cho đơn', 'ok');
        Admin.capNhatDem();
        Admin.moMuc('don-hang');
      },
    });

    const dong = kq.donHang.map((d) => {
      const choXacNhan = d.cong_thanh_toan === 'sepay' && (d.trang_thai === 'cho_thanh_toan' || d.trang_thai === 'het_han');
      const ghiChu = d.can_xem_xet ? tao('div', { className: 'cho-xem-xet' }, Admin.nhan('Cần xem xét', 'nhan-do'), tao('div', { className: 'nho chu-phu' }, d.ghi_chu_xem_xet || '')) : '';
      return [
        tao('div', {}, tao('div', { className: 'ma-don' }, d.ma_don), tao('div', { className: 'nho chu-phu' }, `${d.ten_goi} · ${DinhDang.tien(d.so_tien)}`)),
        tao('div', {}, Admin.nhan(...NHAN[d.trang_thai]), ghiChu),
        d.email,
        tao('div', {}, TEN_CONG[d.cong_thanh_toan] || d.cong_thanh_toan, d.ma_giao_dich_cong ? tao('div', { className: 'nho chu-phu ma-don' }, d.ma_giao_dich_cong) : null),
        DinhDang.ngayGio(d.tao_luc),
        choXacNhan ? tao('button', { type: 'button', className: 'nut nut-phu nut-nho', onclick: () => xacNhanTay(d) }, 'Xác nhận đã nhận tiền') : '',
      ];
    });
    const chon = tao('select', { 'aria-label': 'Lọc đơn hàng' }, tao('option', { value: '' }, 'Tất cả đơn'),
      tao('option', { value: LOC_CAN_XEM_XET }, `Cần xem xét (${kq.canXemXetTong})`),
      ...Object.entries(NHAN).map(([gt, [chu]]) => tao('option', { value: gt }, chu)));
    chon.value = this.loc;
    chon.addEventListener('change', () => {
      this.loc = chon.value;
      this.trang = 1;
      Admin.moMuc('don-hang');
    });
    // Có đơn cần đối chiếu mà đang xem bộ lọc khác: nhắc ngay đầu trang + 1 nút lọc nhanh
    const canhBao = kq.canXemXetTong > 0 && this.loc !== LOC_CAN_XEM_XET
      ? tao('div', { className: 'ghi-chu-canh-bao canh-bao-don', role: 'status' },
        tao('span', {}, `Có ${kq.canXemXetTong} đơn tiền đã về nhưng hệ thống chưa tự cộng giờ được. Hãy đối chiếu sao kê.`),
        tao('button', { type: 'button', className: 'nut nut-phu nut-nho', onclick: () => { chon.value = LOC_CAN_XEM_XET; chon.dispatchEvent(new Event('change')); } }, 'Chỉ xem các đơn này'))
      : null;
    // replaceChildren(null) chèn chữ "null" -> lọc bỏ phần tử rỗng
    vung.replaceChildren(...[
      Admin.dau('Đơn hàng', `${kq.tong} đơn. Đơn chuyển khoản QR tự cộng giờ khi SePay báo tiền về; đơn "Cần xem xét" cần bạn đối chiếu sao kê.`),
      canhBao,
      tao('div', { className: 'cong-cu' }, chon),
      Admin.bang([{ ten: 'Đơn' }, { ten: 'Trạng thái' }, { ten: 'Người mua' }, { ten: 'Thanh toán' }, { ten: 'Tạo lúc' }, { ten: 'Thao tác' }],
        dong, this.loc === LOC_CAN_XEM_XET ? 'Không có đơn nào cần xem xét' : 'Không có đơn hàng', { lop: 'xep-the bang-don-hang', nhan: 'Danh sách đơn hàng' }),
      Admin.phanTrang(kq.tong, this.trang, 30, (t) => { this.trang = t; Admin.moMuc('don-hang'); }),
    ].filter(Boolean));
  },
});
