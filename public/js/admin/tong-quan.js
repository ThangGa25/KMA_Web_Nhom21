// QUẢN TRỊ – TỔNG QUAN: số liệu chính, doanh thu 14 ngày, top game, phiên đang chạy
Admin.dangKyMuc('tong-quan', {
  async ve(vung) {
    const tk = await Api.goi('/api/admin/thong-ke');
    const o = (nhan, giaTri, phu, loai) => tao('div', { className: `o-so ${loai || ''}` }, tao('span', {}, nhan), tao('b', {}, giaTri), phu ? tao('small', {}, phu) : null);

    // Doanh thu 14 ngày (đủ 14 cột, ngày không có đơn = 0)
    const theoNgay = new Map(tk.doanhThu14Ngay.map((d) => [d.ngay, d]));
    const cacNgay = Array.from({ length: 14 }, (_, i) => new Date(Date.now() + 7 * 3600000 - (13 - i) * 86400000).toISOString().slice(0, 10));
    const lonNhat = Math.max(1, ...tk.doanhThu14Ngay.map((d) => d.tong));
    const tongDoanhThu = tk.doanhThu14Ngay.reduce((s, d) => s + d.tong, 0);
    const bieuDo = tao('div', { className: 'bieu-do-doanh-thu', role: 'img', 'aria-label': `Doanh thu 14 ngày: tổng ${DinhDang.tien(tongDoanhThu)}` },
      ...cacNgay.map((n) => {
        const d = theoNgay.get(n);
        const cot = tao('i', { title: `${n}: ${DinhDang.tien(d ? d.tong : 0)} (${d ? d.soDon : 0} đơn)` });
        cot.style.height = `${Math.round(((d ? d.tong : 0) / lonNhat) * 100)}%`;
        return tao('div', {}, cot, tao('small', {}, n.slice(8)));
      }));

    vung.replaceChildren(
      Admin.dau('Tổng quan', `Cập nhật lúc ${new Date().toLocaleTimeString('vi-VN')}`,
        tao('button', { type: 'button', className: 'nut nut-phu nut-nho', onclick: () => Admin.moMuc('tong-quan') }, 'Làm mới')),
      tao('div', { className: 'o-so-lieu admin' },
        o('Người chơi', tk.nguoiDung.tong, `+${tk.nguoiDung.moi7Ngay} trong 7 ngày`),
        o('Máy chủ online', `${tk.mayChu.online}/${tk.mayChu.tong}`, `${tk.mayChu.baoTri} máy bảo trì`),
        o('Đang chơi / chờ', `${tk.phien.dangChoi} / ${tk.phien.dangCho}`, `${tk.phien.dangKhoiDong} đang khởi động`),
        o('Cảnh báo 24 giờ', tk.canhBao24h, 'xem Nhật ký hệ thống', tk.canhBao24h ? 'canh-bao' : '')),
      tao('div', { className: 'luoi-2' },
        tao('section', { className: 'the' },
          tao('div', { className: 'the-tieu-de' }, tao('h2', { className: 'nho' }, 'Doanh thu 14 ngày'), tao('b', {}, DinhDang.tien(tongDoanhThu))),
          bieuDo),
        tao('section', { className: 'the' },
          tao('h2', { className: 'nho' }, 'Game chơi nhiều nhất (30 ngày)'),
          tk.topGame.length
            ? tao('ul', { className: 'danh-sach-gon' }, ...tk.topGame.map((g) => tao('li', {}, tao('span', {}, g.ten), tao('span', { className: 'chu-phu' }, DinhDang.thoiLuong(g.tongGiay)))))
            : tao('p', { className: 'chu-phu' }, 'Chưa có dữ liệu'),
          tao('p', { className: 'chu-phu nho cach-tren' }, `Hôm nay: ${tk.phien.homNay} phiên, ${DinhDang.thoiLuong(tk.phien.giayHomNay)} đã tính tiền`))));
  },
});
