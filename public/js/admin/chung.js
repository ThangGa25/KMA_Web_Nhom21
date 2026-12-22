// QUẢN TRỊ – PHẦN DÙNG CHUNG: đăng ký mục, vẽ bảng, hộp thoại form, nhãn trạng thái.
// Mỗi mục (tong-quan.js, games.js...) gọi Admin.dangKyMuc('ten', { tieuDe, ve(vung) }) để tự đăng ký.
const Admin = {
  cacMuc: {},
  socket: null,

  dangKyMuc(ten, muc) {
    this.cacMuc[ten] = muc;
  },

  // Tiêu đề mục + nút bên phải
  dau(tieuDe, moTa, ...nut) {
    return tao('div', { className: 'admin-dau' },
      tao('div', {}, tao('h1', {}, tieuDe), moTa ? tao('p', { className: 'chu-phu' }, moTa) : null),
      tao('div', { className: 'hanh-dong-dong' }, ...nut));
  },

  // Bảng: cot = [{ ten, so? }], dong = mảng các mảng ô (chuỗi hoặc phần tử)
  // tuyChon.lop: thêm class cho khung bảng. 'xep-the' = trên điện thoại mỗi dòng thành 1 thẻ, mỗi ô có nhãn cột (data-nhan) phía trước.
  bang(cot, dong, chuRong = 'Chưa có dữ liệu', tuyChon = {}) {
    if (!dong.length) {
      const vung = tao('div', { className: 'the' });
      Khung.rong(vung, chuRong);
      return vung;
    }
    // tabindex=0: bảng rộng cuộn ngang được bằng bàn phím (WCAG)
    const khung = tao('div', { className: 'bang-cuon', tabindex: '0', role: 'region', 'aria-label': tuyChon.nhan || 'Bảng dữ liệu' }, tao('table', {},
      tao('thead', {}, tao('tr', {}, ...cot.map((c) => tao('th', { scope: 'col', className: c.so ? 'so' : null }, c.ten)))),
      tao('tbody', {}, ...dong.map((d) => tao('tr', {}, ...d.map((o, i) => tao('td', {
        className: cot[i] && cot[i].so ? 'so' : null, 'data-nhan': cot[i] && cot[i].ten ? cot[i].ten : null,
      }, o)))))));
    if (tuyChon.lop) khung.classList.add(...tuyChon.lop.split(' '));
    return khung;
  },

  phanTrang(tong, trang, soDong, khiDoi) {
    const soTrang = Math.ceil(tong / soDong);
    if (soTrang <= 1) return tao('div');
    return tao('div', { className: 'phan-trang' },
      tao('button', { type: 'button', className: 'nut nut-phu nut-nho', disabled: trang <= 1, onclick: () => khiDoi(trang - 1) }, 'Trước'),
      tao('span', {}, `Trang ${trang}/${soTrang} · ${tong} dòng`),
      tao('button', { type: 'button', className: 'nut nut-phu nut-nho', disabled: trang >= soTrang, onclick: () => khiDoi(trang + 1) }, 'Sau'));
  },

  nhan(chu, loai) {
    return tao('span', { className: `nhan ${loai}` }, chu);
  },

  // Hộp thoại form. truong = [{ ten, nhan, kieu: 'text'|'number'|'textarea'|'select'|'checkbox'|'file'|'ghi-chu', giaTri, luaChon: [[giaTri, chu]], batBuoc, goiY }]
  // guiDi(duLieu, form) trả Promise; lỗi -> hiện trong form, thành công -> đóng
  moForm({ tieuDe, truong, chuNut = 'Lưu', guiDi }) {
    const hop = document.getElementById('hop-thoai');
    const form = tao('form', { novalidate: true });
    const than = tao('div', { className: 'hop-thoai-than' });
    for (const t of truong) {
      // kieu 'ghi-chu': chỉ là đoạn chữ giải thích trong form (không phải ô nhập)
      if (t.kieu === 'ghi-chu') {
        than.append(tao('p', { className: 'chu-phu nho' }, t.nhan));
        continue;
      }
      const id = `f-${t.ten}`;
      let o;
      if (t.kieu === 'textarea') {
        o = tao('textarea', { id, name: t.ten, required: t.batBuoc });
        o.value = t.giaTri ?? '';
      } else if (t.kieu === 'select') {
        o = tao('select', { id, name: t.ten }, ...t.luaChon.map(([gt, chu]) => tao('option', { value: gt }, chu)));
        o.value = t.giaTri ?? t.luaChon[0][0];
      } else if (t.kieu === 'checkbox') {
        o = tao('input', { id, name: t.ten, type: 'checkbox' });
        o.checked = Boolean(t.giaTri);
        than.append(tao('div', { className: 'truong o-chon' }, o, tao('label', { for: id }, t.nhan)));
        continue;
      } else {
        o = tao('input', { id, name: t.ten, type: t.kieu || 'text', required: t.batBuoc, accept: t.accept });
        if (t.kieu !== 'file') o.value = t.giaTri ?? '';
      }
      than.append(tao('div', { className: 'truong' }, tao('label', { for: id }, t.nhan), o, t.goiY ? tao('span', { className: 'goi-y-truong' }, t.goiY) : null));
    }
    const nutLuu = tao('button', { type: 'submit', className: 'nut nut-chinh' }, chuNut);
    const nutHuy = tao('button', { type: 'button', className: 'nut nut-phu', onclick: () => hop.close() }, 'Hủy');
    form.append(than, tao('div', { className: 'hop-thoai-chan' }, nutHuy, nutLuu));
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const duLieu = {};
      for (const t of truong) {
        if (t.kieu === 'ghi-chu') continue;
        const o = form.elements[t.ten];
        if (t.kieu === 'checkbox') duLieu[t.ten] = o.checked;
        else if (t.kieu === 'file') duLieu[t.ten] = o.files[0] || null;
        else if (t.kieu === 'number') duLieu[t.ten] = o.value === '' ? null : Number(o.value);
        else duLieu[t.ten] = o.value.trim();
      }
      try {
        await Khung.khiBam(nutLuu, () => guiDi(duLieu, form), 'Đang lưu...');
        hop.close();
      } catch (err) {
        Khung.baoLoiForm(than, err.message);
      }
    });
    hop.replaceChildren(
      tao('div', { className: 'hop-thoai-dau' }, tao('h2', { id: 'hop-thoai-tieu-de' }, tieuDe),
        tao('button', { type: 'button', className: 'nut-dong', 'aria-label': 'Đóng', onclick: () => hop.close() }, '×')),
      form);
    hop.showModal();
  },

  // Hộp thoại chỉ để thông báo (vd khóa máy chủ hiện 1 lần)
  moThongBao(tieuDe, ...noiDung) {
    const hop = document.getElementById('hop-thoai');
    hop.replaceChildren(
      tao('div', { className: 'hop-thoai-dau' }, tao('h2', { id: 'hop-thoai-tieu-de' }, tieuDe)),
      tao('div', { className: 'hop-thoai-than' }, ...noiDung),
      tao('div', { className: 'hop-thoai-chan' }, tao('button', { type: 'button', className: 'nut nut-chinh', onclick: () => hop.close() }, 'Đã chép, đóng')));
    hop.showModal();
  },
};

const NHAN_PHIEN_ADMIN = {
  cho_may: ['Chờ máy', 'nhan-vang'], dang_khoi_dong: ['Khởi động', 'nhan-lam'], dang_choi: ['Đang chơi', 'nhan-xanh'],
  ket_thuc: ['Kết thúc', 'nhan-xam'], huy: ['Hủy', 'nhan-xam'], loi: ['Lỗi', 'nhan-do'],
};
