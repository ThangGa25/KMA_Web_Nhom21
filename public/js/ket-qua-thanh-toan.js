// KẾT QUẢ THANH TOÁN: không tin tham số trên URL (ai cũng sửa được) – hỏi lại server trạng thái thật của đơn
const vungKq = document.getElementById('ket-qua');
const maDon = new URLSearchParams(location.search).get('maDon');

async function taiKetQua() {
  const nd = await Khung.canDangNhap();
  if (!nd) return;
  Khung.veMenu('');
  if (!maDon) return Khung.rong(vungKq, 'Không có thông tin đơn hàng', null, tao('a', { className: 'nut nut-phu', href: '/goi-gio.html' }, 'Về bảng giá'));
  Khung.dangTai(vungKq, 'Đang kiểm tra kết quả thanh toán...');
  try {
    const { don } = await Api.goi(`/api/thanh-toan/don/${encodeURIComponent(maDon)}`);
    const thanhCong = don.trang_thai === 'da_thanh_toan';
    // Tiền đã về nhưng admin cần kiểm tra: không phải "thất bại" -> nói rõ để người trả không chuyển tiền lần nữa
    const choKiemTra = !thanhCong && don.canXemXet;
    vungKq.replaceChildren(
      tao('p', {}, tao('span', { className: thanhCong ? 'nhan nhan-xanh' : (choKiemTra ? 'nhan nhan-vang' : 'nhan nhan-do') },
        thanhCong ? 'Thanh toán thành công' : (choKiemTra ? 'Đang chờ kiểm tra' : 'Thanh toán không thành công'))),
      tao('h1', {}, thanhCong ? `Đã cộng ${DinhDang.thoiLuong(don.so_phut * 60)} chơi` : (choKiemTra ? 'Đơn đang chờ kiểm tra' : 'Giao dịch chưa hoàn tất')),
      choKiemTra ? tao('p', { className: 'chu-phu', role: 'status' }, 'Hệ thống đã nhận được chuyển khoản liên quan tới đơn này nhưng chưa tự cộng giờ được. '
        + 'Tiền của bạn không bị mất: quản trị viên sẽ đối chiếu và cộng giờ hoặc liên hệ lại. Đừng chuyển khoản lần nữa; nếu cần gấp, hãy liên hệ quản trị viên kèm mã đơn bên dưới.') : null,
      tao('ul', { className: 'danh-sach-gon' },
        tao('li', {}, tao('span', { className: 'chu-phu' }, 'Mã đơn'), tao('span', {}, don.ma_don)),
        tao('li', {}, tao('span', { className: 'chu-phu' }, 'Gói'), tao('span', {}, don.ten_goi)),
        tao('li', {}, tao('span', { className: 'chu-phu' }, 'Số tiền'), tao('b', {}, DinhDang.tien(don.so_tien))),
        tao('li', {}, tao('span', { className: 'chu-phu' }, 'Thời gian'), tao('span', {}, DinhDang.ngayGio(don.thanh_toan_luc || don.tao_luc)))),
      tao('div', { className: 'hero-nut cach-tren' },
        thanhCong ? tao('a', { className: 'nut nut-chinh', href: '/thu-vien.html' }, 'Chọn game để chơi')
          : (choKiemTra ? null : tao('a', { className: 'nut nut-chinh', href: '/goi-gio.html' }, 'Thử lại')),
        tao('a', { className: 'nut nut-phu', href: '/tai-khoan.html#don-hang' }, 'Xem lịch sử')));
  } catch (err) {
    Khung.loi(vungKq, err.message, taiKetQua);
  }
}
taiKetQua();
