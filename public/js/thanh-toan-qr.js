// TRANG THANH TOÁN QR: hiện mã QR + thông tin chuyển khoản, đếm ngược, cứ 3 giây hỏi server trạng thái đơn.
// Server đổi đơn sang "đã thanh toán" khi SePay báo tiền về -> trang tự chuyển sang trang kết quả.
// Không tin tham số trên URL: mọi thông tin (số tiền, tài khoản, nội dung) lấy từ server theo đúng chủ đơn.
//
// Các trạng thái của trang (mỗi cái có màn hình riêng, không trộn): đang tải · có mã QR · hết hạn · đang chờ admin kiểm tra ·
// thất bại · không tìm thấy · lỗi mạng (banner khi đang hiện QR / nút thử lại khi tải lần đầu).
const vung = document.getElementById('vung-qr');
const maDon = new URLSearchParams(location.search).get('maDon');
const CHU_KY_HOI_MS = 3000;

let henHoi = null;
let henDongHo = null;
let giaoDien = null; // các phần tử cần cập nhật (vẽ 1 lần, không vẽ lại mỗi lần hỏi)
let graceGio = 24;   // server cho biết: tiền về trong số giờ này sau khi hết hạn vẫn tự cộng giờ

const nutMuaLai = () => tao('a', { className: 'nut nut-chinh', href: '/goi-gio.html' }, 'Chọn gói giờ');
const nutTaoDonMoi = () => tao('a', { className: 'nut nut-chinh', href: '/goi-gio.html' }, 'Tạo đơn mới');
const nutLichSu = () => tao('a', { className: 'nut nut-phu', href: '/tai-khoan.html#don-hang' }, 'Xem lịch sử đơn');

function dungHoi() {
  clearTimeout(henHoi);
  clearInterval(henDongHo);
}

async function chep(giaTri, nut) {
  try {
    await navigator.clipboard.writeText(giaTri);
    Khung.thongBao('Đã sao chép', 'ok');
  } catch {
    // Trình duyệt không cho ghi clipboard (HTTP qua IP mạng LAN...): chọn sẵn chữ để người dùng tự bấm Ctrl+C
    const o = nut.closest('li').querySelector('.qr-gia-tri');
    const vungChon = document.createRange();
    vungChon.selectNodeContents(o);
    const chon = window.getSelection();
    chon.removeAllRanges();
    chon.addRange(vungChon);
    Khung.thongBao('Hãy nhấn Ctrl+C để sao chép', 'thong-tin');
  }
}

function dongThongTin(nhan, giaTri, { chep: coChep = true, lon = false, maDonCss = false, tenNut } = {}) {
  const nut = coChep
    ? tao('button', { type: 'button', className: 'nut nut-phu nut-nho', 'aria-label': `Sao chép ${tenNut || nhan.toLowerCase()}` }, 'Sao chép')
    : null;
  if (nut) nut.addEventListener('click', () => chep(giaTri, nut));
  return tao('li', {},
    tao('div', {}, tao('div', { className: 'qr-nhan' }, nhan),
      tao('div', { className: `qr-gia-tri${lon ? ' qr-gia-tri-lon' : ''}${maDonCss ? ' qr-ma-don' : ''}` }, giaTri)),
    nut);
}

// "Gói 5 giờ" đã nói rõ thời lượng thì không lặp "· 5 giờ chơi" nữa
function tieuDeGoi(don) {
  const thoiLuong = DinhDang.thoiLuong(don.so_phut * 60);
  const lap = String(don.ten_goi).toLowerCase().includes(thoiLuong.toLowerCase());
  return lap ? don.ten_goi : `${don.ten_goi} · ${thoiLuong} chơi`;
}

function veChinh(don) {
  const qr = don.thanhToanQr;
  const anh = tao('img', { src: qr.qrUrl, width: '276', height: '276', alt: `Mã QR chuyển khoản ${DinhDang.tien(qr.soTien)} tới ${qr.tenTaiKhoan}, nội dung ${qr.noiDung}`, referrerpolicy: 'no-referrer' });
  // Trong lúc ảnh QR (từ qr.sepay.vn) đang tải: vòng quay + chữ, không để ô trắng trống
  const dangTai = tao('span', { className: 'qr-tai', role: 'status' }, tao('span', { className: 'vong-quay', 'aria-hidden': 'true' }), tao('span', {}, 'Đang tải mã QR...'));
  const hopAnh = tao('div', { className: 'qr-anh-hop' }, dangTai, anh);
  const daTai = () => { anh.classList.add('da-tai'); dangTai.remove(); };
  anh.addEventListener('load', daTai);
  anh.addEventListener('error', () => {
    hopAnh.replaceChildren(tao('p', { className: 'qr-anh-loi' }, 'Không tải được mã QR. Hãy chuyển khoản thủ công theo thông tin bên cạnh.'));
  });
  if (anh.complete && anh.naturalWidth > 0) daTai();

  const dongHo = tao('b', { id: 'dem-nguoc' }, '--:--');
  const canhBaoMang = tao('p', { className: 'qr-canh-bao', role: 'status', hidden: true }, 'Mất kết nối tới máy chủ, đang thử lại...');
  const nhanTrangThai = tao('span', { className: 'qr-dang-cho' }, tao('span', { className: 'vong-quay', 'aria-hidden': 'true' }), 'Đang chờ ngân hàng báo tiền về...');
  const khungTT = tao('div', { className: 'qr-dong-ho' }, tao('div', {}, tao('div', { className: 'qr-nhan' }, 'Còn hiệu lực'), dongHo), nhanTrangThai);

  const bang = tao('ul', { className: 'qr-bang' },
    dongThongTin('Số tiền', String(qr.soTien), { lon: true, tenNut: 'số tiền' }),
    dongThongTin('Ngân hàng', qr.nganHang, { chep: false }),
    dongThongTin('Số tài khoản', qr.soTaiKhoan, { tenNut: 'số tài khoản' }),
    dongThongTin('Chủ tài khoản', qr.tenTaiKhoan, { chep: false }),
    dongThongTin('Nội dung chuyển khoản', qr.noiDung, { maDonCss: true, tenNut: 'nội dung chuyển khoản' }));
  // Số tiền hiển thị có đơn vị, nút sao chép lấy số thuần (nhập vào app ngân hàng)
  bang.querySelector('.qr-gia-tri-lon').textContent = DinhDang.tien(qr.soTien);

  const the = tao('section', { className: 'the', 'aria-label': 'Thông tin chuyển khoản' },
    tao('h2', { className: 'cach-duoi' }, tieuDeGoi(don)),
    canhBaoMang, khungTT, bang,
    tao('p', { className: 'qr-luu-y' }, 'Giữ nguyên số tiền và nội dung chuyển khoản. Nếu sửa nội dung, hệ thống không nhận ra đơn của bạn.'));

  vung.replaceChildren(tao('div', { className: 'qr-khung' }, hopAnh, the));
  return { dongHo, canhBaoMang, nhanTrangThai, hopAnh, the, khungTT };
}

function veKetThuc(tieuDe, moTa, ...nut) {
  dungHoi();
  vung.replaceChildren(tao('div', { className: 'the qr-ket-thuc', role: 'status' },
    tao('h2', {}, tieuDe), tao('p', { className: 'chu-phu' }, moTa),
    tao('div', { className: 'hero-nut cach-tren' }, ...nut)));
}

// Hết hạn: bỏ HẲN mã QR + thông tin chuyển khoản + nút sao chép (không ai nên chuyển tiền vào đơn đã hết hạn),
// chỉ nói rõ: chưa chuyển -> tạo đơn mới; đã chuyển -> tự cộng giờ trong N giờ, quá thì admin kiểm tra. Vẫn hỏi server để tự chuyển trang khi tiền về.
function veHetHan(don) {
  if (giaoDien && giaoDien.daHetHan) return;
  clearInterval(henDongHo);
  giaoDien = { daHetHan: true };
  vung.replaceChildren(tao('section', { className: 'the qr-ket-thuc qr-het-han', 'aria-labelledby': 'tieu-de-het-han' },
    tao('span', { className: 'nhan nhan-xam' }, 'Hết hạn'),
    tao('h2', { id: 'tieu-de-het-han', className: 'cach-tren' }, 'Đơn đã hết hạn'),
    don ? tao('p', { className: 'chu-phu' }, `${tieuDeGoi(don)} · mã đơn `, tao('b', { className: 'qr-ma-don' }, don.ma_don)) : null,
    tao('p', {}, 'Nếu bạn chưa chuyển tiền: hãy tạo đơn mới (mã QR của đơn này không dùng được nữa).'),
    tao('p', {}, `Nếu bạn đã chuyển tiền: không cần làm gì thêm. Hệ thống tự cộng giờ khi nhận được tiền trong vòng ${graceGio} giờ sau khi đơn hết hạn, `
      + 'nếu quá thời gian đó hoặc gói đã đổi giá thì quản trị viên sẽ kiểm tra thủ công.'),
    tao('div', { className: 'hero-nut cach-tren' }, nutTaoDonMoi(), nutLichSu())));
}

// Tiền đã về nhưng hệ thống chưa tự cộng được (lệch số tiền, trễ hạn, nhiều mã đơn...): người trả cần biết là KHÔNG mất tiền và phải làm gì
function veChoKiemTra(don) {
  if (giaoDien && giaoDien.choKiemTra) return;
  clearInterval(henDongHo);
  giaoDien = { choKiemTra: true, daHetHan: true };
  vung.replaceChildren(tao('section', { className: 'the qr-ket-thuc qr-cho-kiem-tra', role: 'status', 'aria-labelledby': 'tieu-de-cho-kiem-tra' },
    tao('span', { className: 'nhan nhan-vang' }, 'Đang chờ kiểm tra'),
    tao('h2', { id: 'tieu-de-cho-kiem-tra', className: 'cach-tren' }, 'Đơn đang chờ kiểm tra'),
    tao('p', {}, 'Hệ thống đã nhận được chuyển khoản liên quan tới đơn này nhưng chưa tự cộng giờ được '
      + '(ví dụ số tiền chưa khớp với gói hoặc tiền về sau khi đơn hết hạn). Tiền của bạn không bị mất.'),
    tao('p', {}, 'Quản trị viên sẽ đối chiếu sao kê và cộng giờ hoặc liên hệ lại với bạn. Nếu cần gấp, hãy liên hệ quản trị viên và gửi kèm mã đơn: ',
      tao('b', { className: 'qr-ma-don' }, don.ma_don)),
    tao('p', { className: 'chu-phu' }, `${tieuDeGoi(don)} · ${DinhDang.tien(don.so_tien)}`),
    tao('div', { className: 'hero-nut cach-tren' }, nutLichSu(), nutMuaLai())));
}

function chayDongHo(don) {
  const han = new Date(don.het_han_luc).getTime();
  const capNhat = () => {
    const conLai = Math.ceil((han - Date.now()) / 1000);
    if (conLai <= 0) return veHetHan(don);
    const hai = (n) => String(n).padStart(2, '0');
    giaoDien.dongHo.textContent = `${hai(Math.floor(conLai / 60))}:${hai(conLai % 60)}`;
  };
  capNhat();
  henDongHo = setInterval(capNhat, 1000);
}

// Áp trạng thái mới nhất của đơn lên màn hình. Trả true nếu đã chuyển trang / kết thúc (không cần hỏi tiếp).
function apDungTrangThai(don) {
  graceGio = don.graceGio || graceGio;
  if (don.trang_thai === 'da_thanh_toan') {
    veKetThuc('Đã nhận tiền', 'Đang chuyển sang trang kết quả...');
    location.replace(`/ket-qua-thanh-toan.html?${new URLSearchParams({ maDon })}`);
    return true;
  }
  if (don.trang_thai === 'that_bai') {
    veKetThuc('Giao dịch không thành công', 'Đơn này đã bị hủy. Bạn có thể chọn gói và tạo đơn mới.', nutMuaLai());
    return true;
  }
  if (don.canXemXet) veChoKiemTra(don);
  else if (don.trang_thai === 'het_han') veHetHan(don);
  return false;
}

async function hoiTrangThai() {
  try {
    const { don } = await Api.goi(`/api/thanh-toan/don/${encodeURIComponent(maDon)}`, { hetGioMs: 8000 });
    if (giaoDien && giaoDien.canhBaoMang) giaoDien.canhBaoMang.hidden = true;
    if (apDungTrangThai(don)) return;
  } catch (err) {
    if (err.status === 404) return veKetThuc('Không tìm thấy đơn hàng', 'Đơn không tồn tại hoặc không phải của bạn.', nutMuaLai());
    if (giaoDien && giaoDien.canhBaoMang) giaoDien.canhBaoMang.hidden = false;
  }
  henHoi = setTimeout(hoiTrangThai, CHU_KY_HOI_MS);
}

async function khoiDong() {
  const nd = await Khung.canDangNhap();
  if (!nd) return;
  Khung.veMenu('goi-gio');
  if (!maDon) return Khung.rong(vung, 'Không có thông tin đơn hàng', 'Hãy chọn gói giờ để tạo đơn.', nutMuaLai());
  Khung.dangTai(vung, 'Đang tải thông tin thanh toán...');
  try {
    const { don } = await Api.goi(`/api/thanh-toan/don/${encodeURIComponent(maDon)}`);
    graceGio = don.graceGio || graceGio;
    if (don.trang_thai === 'da_thanh_toan') return location.replace(`/ket-qua-thanh-toan.html?${new URLSearchParams({ maDon })}`);
    if (!don.thanhToanQr) return veKetThuc('Đơn này không thanh toán bằng chuyển khoản QR', 'Vui lòng tạo đơn mới từ trang gói giờ.', nutMuaLai());
    if (don.trang_thai === 'that_bai' || don.canXemXet || don.trang_thai === 'het_han') {
      if (apDungTrangThai(don)) return;
    } else {
      giaoDien = veChinh(don);
      chayDongHo(don);
    }
    henHoi = setTimeout(hoiTrangThai, CHU_KY_HOI_MS);
  } catch (err) {
    if (err.status === 404) return veKetThuc('Không tìm thấy đơn hàng', 'Đơn không tồn tại hoặc không phải của bạn.', nutMuaLai());
    Khung.loi(vung, err.message, khoiDong);
  }
}

khoiDong();
