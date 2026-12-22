// CỔNG THANH TOÁN MÔ PHỎNG (đóng vai VNPay): đọc link có chữ ký -> hỏi cổng kiểm tra -> người dùng bấm Thanh toán/Hủy
const vung = document.getElementById('noi-dung-cong');
const thamSoLink = Object.fromEntries(new URLSearchParams(location.search));

async function xacNhan(ketQua, nut) {
  try {
    const { chuyenHuong } = await Khung.khiBam(nut, () => Api.goi('/api/cong-mo-phong/xac-nhan', {
      phuongThuc: 'POST', duLieu: { ...thamSoLink, ketQua },
    }), 'Đang xử lý...');
    location.href = chuyenHuong;
  } catch (err) {
    Khung.loi(vung, err.message);
  }
}

async function taiCong() {
  Khung.dangTai(vung, 'Đang kiểm tra đơn hàng...');
  try {
    const don = await Api.goi(`/api/cong-mo-phong/kiem-tra?${new URLSearchParams(thamSoLink)}`);
    const nutTra = tao('button', { type: 'button', className: 'nut nut-chinh nut-rong nut-lon' }, `Thanh toán ${DinhDang.tien(don.soTien)}`);
    const nutHuy = tao('button', { type: 'button', className: 'nut nut-phu nut-rong' }, 'Hủy giao dịch');
    nutTra.addEventListener('click', () => xacNhan('thanh_cong', nutTra));
    nutHuy.addEventListener('click', () => xacNhan('huy', nutHuy));
    vung.replaceChildren(
      tao('ul', { className: 'danh-sach-gon' },
        tao('li', {}, tao('span', { className: 'chu-phu' }, 'Đơn hàng'), tao('b', {}, don.maDon)),
        tao('li', {}, tao('span', { className: 'chu-phu' }, 'Nội dung'), tao('span', {}, don.noiDung)),
        tao('li', {}, tao('span', { className: 'chu-phu' }, 'Số tiền'), tao('b', {}, DinhDang.tien(don.soTien)))),
      tao('div', { className: 'truong' }, tao('label', { for: 'the-gia' }, 'Thẻ ngân hàng (mô phỏng)'),
        tao('input', { id: 'the-gia', value: '9704 0000 0000 0018', readonly: true })),
      nutTra, nutHuy);
  } catch (err) {
    Khung.loi(vung, err.message);
  }
}
taiCong();
