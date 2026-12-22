// QUẢN TRỊ – KHỞI ĐỘNG: kiểm tra quyền, chuyển mục theo #hash, nghe Socket.IO để tự làm mới khi có thay đổi
const vungAdmin = document.getElementById('admin-noi-dung');
let mucHienTai = null;

Admin.moMuc = async function moMuc(ten) {
  const muc = Admin.cacMuc[ten] ? ten : 'tong-quan';
  const doiMuc = muc !== mucHienTai;
  mucHienTai = muc;
  document.querySelectorAll('.admin-ben a').forEach((a) => {
    if (a.dataset.muc === muc) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  });
  dongMenuBen();
  if (doiMuc) Khung.dangTai(vungAdmin);
  try {
    await Admin.cacMuc[muc].ve(vungAdmin);
  } catch (err) {
    Khung.loi(vungAdmin, err.message, () => Admin.moMuc(muc));
  }
  if (doiMuc) vungAdmin.focus();
};

async function capNhatDemPhien() {
  try {
    const tk = await Api.goi('/api/admin/thong-ke');
    const so = tk.phien.dangChoi + tk.phien.dangCho + tk.phien.dangKhoiDong;
    document.getElementById('dem-phien').textContent = so ? String(so) : '';
    document.getElementById('dem-don').textContent = tk.donCanXemXet ? String(tk.donCanXemXet) : ''; // đơn tiền đã về nhưng cần admin đối chiếu
  } catch { /* bỏ qua */ }
}

Admin.capNhatDem = capNhatDemPhien; // mục khác (đơn hàng) gọi lại sau khi xử lý xong để số trên menu đúng ngay

// Có thay đổi phiên/máy chủ -> làm mới mục đang xem (gom nhiều sự kiện liền nhau thành 1 lần tải)
let henGioLamMoi = null;
function lamMoiSau() {
  clearTimeout(henGioLamMoi);
  henGioLamMoi = setTimeout(() => {
    capNhatDemPhien();
    if (['tong-quan', 'phien', 'may-chu'].includes(mucHienTai) && !document.getElementById('hop-thoai').open) Admin.moMuc(mucHienTai);
  }, 600);
}

// Khung riêng của trang quản trị (không dùng menu người chơi): tên admin, đăng xuất, menu bên trượt ra trên điện thoại
const nutMoBen = document.getElementById('nut-mo-ben');
const manChe = document.getElementById('admin-man-che');
function dongMenuBen() {
  document.body.classList.remove('ben-mo');
  nutMoBen.setAttribute('aria-expanded', 'false');
  manChe.hidden = true;
}
nutMoBen.addEventListener('click', () => {
  const mo = document.body.classList.toggle('ben-mo');
  nutMoBen.setAttribute('aria-expanded', String(mo));
  manChe.hidden = !mo;
});
manChe.addEventListener('click', dongMenuBen);
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && document.body.classList.contains('ben-mo')) dongMenuBen(); });

function veKhungAdmin(nd) {
  document.getElementById('admin-ten').textContent = nd.hoTen;
  document.getElementById('nut-dang-xuat').addEventListener('click', async () => {
    await Api.dangXuat();
    location.href = '/dang-nhap.html';
  });
}

(async () => {
  const nd = await Khung.canDangNhap({ admin: true });
  if (!nd) return;
  veKhungAdmin(nd);
  window.addEventListener('hashchange', () => Admin.moMuc(location.hash.slice(1)));
  Admin.moMuc(location.hash.slice(1) || 'tong-quan');
  capNhatDemPhien();
  Admin.socket = io({ auth: (cb) => cb({ token: Api.layToken() }) });
  Admin.socket.on('connect_error', async () => {
    if (await Api.lamMoiToken()) Admin.socket.connect();
  });
  Admin.socket.on('admin:phien', lamMoiSau);
  Admin.socket.on('admin:may-chu', lamMoiSau);
  // Đồng hồ "đã chơi" trong mục phiên chạy theo giây: làm mới mỗi 15 giây
  setInterval(() => { if (mucHienTai === 'phien' && !document.getElementById('hop-thoai').open) Admin.moMuc('phien'); }, 15000);
})();
