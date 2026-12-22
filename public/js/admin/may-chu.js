// QUẢN TRỊ – MÁY CHỦ: thêm máy (nhận MÃ GHÉP 1 lần), sửa/bảo trì, cấp lại khóa, xóa,
// và trang chi tiết từng máy: tình trạng + chọn game nào chạy bằng file nào (không phải sửa file JSON nào).
const TEN_BO_NEN = { h264_nvenc: 'NVIDIA (NVENC)', h264_qsv: 'Intel (QuickSync)', h264_amf: 'AMD (AMF)', libx264: 'CPU (x264)' };
const TOI_DA_LUA_CHON = 200; // số file tối đa dựng trong mỗi ô chọn (máy có thể có 1000 file × hàng chục game)

const tenFile = (duongDan) => String(duongDan).split(/[\\/]/).pop();
const rutGon = (chu) => String(chu).toLowerCase().replace(/\.exe$/, '').replace(/[^a-z0-9]/g, '');

// File .exe có tên trùng tên/mã game: "SuperTuxKart" / supertuxkart -> supertuxkart.exe. Ưu tiên trùng hẳn, sau đó tên file nằm trong tên game
// (hoặc ngược lại, tối thiểu 4 ký tự để không gợi ý bừa), chọn đường dẫn ngắn nhất. Không có -> null (không gợi ý, không đoán).
function goiYExe(game, exes) {
  const khoaGame = [rutGon(game.ten), rutGon(game.maChay)].filter((k) => k.length >= 3);
  let tot = null;
  let diem = 0;
  for (const p of exes) {
    const f = rutGon(tenFile(p));
    if (f.length < 3) continue;
    let d = 0;
    if (khoaGame.includes(f)) d = 3;
    else if (f.length >= 4 && khoaGame.some((k) => k.includes(f) || (k.length >= 4 && f.includes(k)))) d = 1;
    if (d > diem || (d === diem && d > 0 && p.length < tot.length)) { tot = p; diem = d; }
  }
  return tot;
}

Admin.dangKyMuc('may-chu', {
  dangXem: null,   // id máy đang mở trang chi tiết (null = danh sách)
  chuaLuu: false,  // có chỗ chọn dở chưa bấm Lưu -> không tự làm mới đè mất

  async ve(vung) {
    if (this.dangXem) {
      if (this.chuaLuu && vung.querySelector('.chi-tiet-may')) return; // tự làm mới (socket) không được đè lựa chọn đang làm dở
      return this.veChiTiet(vung, this.dangXem);
    }
    const { mayChu } = await Api.goi('/api/admin/may-chu');
    const dong = mayChu.map((m) => [
      `#${m.id}`,
      tao('div', {}, tao('div', {}, m.ten), tao('small', { className: 'chu-phu' }, m.mo_ta)),
      m.online ? Admin.nhan('Online', 'nhan-xanh') : Admin.nhan('Offline', 'nhan-xam'),
      m.trang_thai === 'bao_tri' ? Admin.nhan('Bảo trì', 'nhan-vang') : Admin.nhan('Hoạt động', 'nhan-lam'),
      m.phien_dang_chay ? `Phiên #${m.phien_dang_chay}` : '–',
      tao('span', { className: 'nho' }, m.games || '–'),
      tao('span', { className: 'nho chu-phu' }, m.online_cuoi ? `${DinhDang.ngayGio(m.online_cuoi)}${m.dia_chi_ip ? ` · ${m.dia_chi_ip}` : ''}` : 'Chưa từng'),
      tao('div', { className: 'hanh-dong-dong' },
        tao('button', { type: 'button', className: 'nut nut-chinh nut-nho', onclick: () => this.moChiTiet(m.id) }, 'Quản lý game'),
        tao('button', { type: 'button', className: 'nut nut-phu nut-nho', onclick: () => this.sua(m) }, 'Sửa'),
        tao('button', { type: 'button', className: 'nut nut-phu nut-nho', onclick: () => this.capLaiKhoa(m) }, 'Cấp lại khóa'),
        tao('button', { type: 'button', className: 'nut nut-nguy-hiem nut-nho', onclick: () => this.xoa(m) }, 'Xóa')),
    ]);
    vung.replaceChildren(
      Admin.dau('Máy chủ chơi game', 'Thêm máy, ghép mã trên PC, rồi chọn game cho máy ngay tại đây. Không cần sửa file cấu hình.',
        tao('button', { type: 'button', className: 'nut nut-chinh nut-nho', onclick: () => this.them() }, 'Thêm máy chủ')),
      Admin.bang([{ ten: 'Mã' }, { ten: 'Tên' }, { ten: 'Kết nối' }, { ten: 'Trạng thái' }, { ten: 'Đang chạy' }, { ten: 'Game gán cho máy' },
        { ten: 'Online lần cuối' }, { ten: '' }], dong, 'Chưa có máy chủ nào'));
  },

  moChiTiet(id) {
    this.dangXem = id;
    this.chuaLuu = false;
    Admin.moMuc('may-chu');
  },
  veDanhSach() {
    this.dangXem = null;
    this.chuaLuu = false;
    Admin.moMuc('may-chu');
  },

  // ===== TRANG CHI TIẾT MỘT MÁY =====
  async veChiTiet(vung, id) {
    let ct;
    try {
      ct = await Api.goi(`/api/admin/may-chu/${id}`);
    } catch (err) {
      this.dangXem = null; // máy không còn (đã xóa) -> về danh sách khi bấm thử lại
      throw err;
    }
    const { mayChu: m, exes, games } = ct;
    const trangThai = tao('div', { className: 'hanh-dong-dong' },
      m.online ? Admin.nhan('Online', 'nhan-xanh') : Admin.nhan('Offline', 'nhan-xam'),
      m.trangThai === 'bao_tri' ? Admin.nhan('Bảo trì', 'nhan-vang') : Admin.nhan('Hoạt động', 'nhan-lam'),
      m.phienDangChay ? Admin.nhan(`Đang chạy phiên #${m.phienDangChay}`, 'nhan-lam') : null);

    const thongTin = tao('dl', { className: 'thong-tin-may' },
      ...[
        ['Địa chỉ IP', m.diaChiIp || '–'],
        ['Kết nối lần cuối', m.onlineCuoi ? DinhDang.ngayGio(m.onlineCuoi) : 'Chưa từng'],
        ['Bộ nén hình (agent tự chọn)', m.maHoa ? (TEN_BO_NEN[m.maHoa] || m.maHoa) : 'Chưa báo'],
        ['Phát hình', `${m.bitrate} · ${m.fps} khung/giây`],
        ['Quét game lần cuối', m.quetLuc ? `${DinhDang.ngayGio(m.quetLuc)} (${exes.length} file .exe)` : 'Chưa quét'],
      ].flatMap(([nhan, giaTri]) => [tao('dt', {}, nhan), tao('dd', {}, giaTri)]));

    const nutQuet = tao('button', { type: 'button', className: 'nut nut-phu nut-nho', disabled: !m.online,
      title: m.online ? null : 'Máy đang offline, bật agent trên máy rồi thử lại', onclick: () => this.quetLai(m, nutQuet) }, 'Quét lại game');
    const dau = Admin.dau(`Máy #${m.id}: ${m.ten}`, m.moTa || 'Chọn mỗi game chạy bằng file nào trên máy này.',
      tao('button', { type: 'button', className: 'nut nut-phu nut-nho', onclick: () => this.veDanhSach() }, 'Quay lại danh sách'),
      nutQuet,
      tao('button', { type: 'button', className: 'nut nut-phu nut-nho', onclick: () => this.suaMaHoa(m) }, 'Cài đặt phát hình'));

    const phan = [dau, tao('div', { className: 'the chi-tiet-may' }, trangThai, thongTin)];
    if (!m.online) {
      phan.push(tao('p', { className: 'ghi-chu-canh-bao', role: 'status' },
        'Máy đang offline: bạn vẫn lưu được cách gán game, nhưng danh sách file bên dưới là của lần quét gần nhất.'));
    }
    if (m.quetBiCat) {
      phan.push(tao('p', { className: 'ghi-chu-canh-bao', role: 'status' },
        `Danh sách file chưa đủ: máy có từ ${exes.length} file .exe trở lên nên đã bị cắt, game của bạn có thể không hiện trong ô chọn. `
        + 'Hãy thu hẹp thư mục quét (thuMucGame trong host-agent/cau-hinh-may.json trên PC) rồi bấm "Quét lại game".'));
    }
    phan.push(this.veBangGame(m, exes, games));
    vung.replaceChildren(...phan);
  },

  veBangGame(m, exes, games) {
    const khung = tao('section', { 'aria-labelledby': 'tieu-de-gan-game' });
    const trangThaiChon = new Map(); // gameId -> { duongDan, thamSo, tienTrinh }
    const oChon = []; // các ô <select> để lọc

    const cachCu = games.filter((g) => g.cachCu);
    if (!exes.length) {
      khung.append(tao('h2', { id: 'tieu-de-gan-game' }, 'Game trên máy này'),
        tao('div', { className: 'the' }, tao('div', { className: 'trang-thai-vung rong' },
          tao('p', { className: 'trang-thai-tieu-de' }, 'Chưa có danh sách game của máy này'),
          tao('p', {}, m.online
            ? 'Bấm "Quét lại game" để máy tìm các file .exe trong C:\\Games và các thư viện Steam (không quét Program Files).'
            : 'Bật agent trên PC máy chủ (npm run host-agent). Agent tự quét game và gửi lên đây khi kết nối.'),
          cachCu.length ? tao('p', { className: 'chu-phu nho' }, `Máy này đang khai game theo cách cũ (máy chủ trình duyệt, không có file .exe để gán): ${cachCu.map((g) => g.ten).join(', ')}.`) : null)));
      return khung;
    }

    const oLoc = tao('input', { type: 'search', id: 'loc-exe', placeholder: 'Gõ để lọc, ví dụ: supertux', 'aria-label': 'Lọc danh sách file game' });
    const veLuaChon = (o, giaTri, tuKhoa) => {
      const kw = tuKhoa.trim().toLowerCase();
      const khop = exes.filter((p) => !kw || p.toLowerCase().includes(kw) || p === giaTri);
      // Máy có tới 1000 file: không dựng 1000 <option> cho MỖI game mỗi lần gõ; hiện tối đa TOI_DA_LUA_CHON, còn lại gõ để lọc
      const ds = khop.slice(0, TOI_DA_LUA_CHON);
      if (giaTri && exes.includes(giaTri) && !ds.includes(giaTri)) ds.unshift(giaTri); // file đang chọn luôn có mặt
      const con = khop.length - ds.length;
      o.replaceChildren(...[tao('option', { value: '' }, '(Chưa gán)'),
        // file đã gán nhưng không còn trong lần quét: vẫn hiện để admin thấy
        giaTri && !exes.includes(giaTri) ? tao('option', { value: giaTri }, `${giaTri} (không còn trên máy)`) : null,
        ...ds.map((p) => tao('option', { value: p }, p)),
        con > 0 ? tao('option', { value: '', disabled: true }, `… còn ${con} file nữa, gõ vào ô lọc để thu hẹp`) : null].filter(Boolean));
      o.value = giaTri || '';
    };
    oLoc.addEventListener('input', () => oChon.forEach((c) => veLuaChon(c.o, c.o.value, oLoc.value)));

    const dong = games.map((g) => {
      const gan = g.gan;
      const tt = { duongDan: gan ? gan.duongDan : '', thamSo: gan ? gan.thamSo.slice() : [], tienTrinh: gan ? gan.tienTrinh || '' : '' };
      trangThaiChon.set(g.id, tt);
      const o = tao('select', { 'aria-label': `File chạy của ${g.ten}` });
      veLuaChon(o, tt.duongDan, '');
      oChon.push({ o });
      const nutLuu = tao('button', { type: 'button', className: 'nut nut-chinh nut-nho', disabled: true, onclick: () => this.luuGan(m, g, tt, nutLuu) }, 'Lưu');
      const nutGo = tao('button', { type: 'button', className: 'nut nut-nguy-hiem nut-nho', disabled: !gan, onclick: () => this.goGan(m, g) }, 'Gỡ');
      const nutNangCao = tao('button', { type: 'button', className: 'nut nut-phu nut-nho', onclick: () => this.nangCao(m, g, tt, () => { this.chuaLuu = true; nutLuu.disabled = !tt.duongDan; }) }, 'Tùy chọn');
      const chonFile = (duongDan) => {
        tt.duongDan = duongDan;
        tt.thamSo = []; // cờ của file cũ không mang sang file mới (mỗi file có danh sách cho phép riêng)
        this.chuaLuu = true;
        nutLuu.disabled = !tt.duongDan;
      };
      o.addEventListener('change', () => chonFile(o.value));
      const canhBao = gan && !gan.conTrongQuet ? tao('div', { className: 'ghi-chu-canh-bao nho' }, 'File này không còn trong lần quét mới nhất. Máy sẽ từ chối bật game cho tới khi chọn lại.') : null;
      // Gợi ý theo tên: game chưa gán mà có file .exe trùng tên (SuperTuxKart -> supertuxkart.exe) thì cho bấm 1 lần để chọn
      const goiY = !gan ? goiYExe(g, exes) : null;
      const nutGoiY = goiY ? tao('button', { type: 'button', className: 'nut nut-phu nut-nho nut-goi-y', 'aria-label': `Chọn gợi ý ${tenFile(goiY)} cho ${g.ten}`,
        onclick: () => { veLuaChon(o, goiY, oLoc.value); chonFile(goiY); nutGoiY.remove(); } }, `Gợi ý: ${tenFile(goiY)}`) : null;
      return [
        tao('div', {}, tao('div', {}, g.ten), tao('small', { className: 'chu-phu' }, g.maChay),
          g.trangThai === 'an' ? tao('div', {}, Admin.nhan('Đang ẩn', 'nhan-xam')) : null),
        tao('div', { className: 'o-chon-exe' }, o, nutGoiY, canhBao),
        gan ? Admin.nhan('Đã gán', 'nhan-xanh')
          : (g.cachCu ? tao('div', {}, Admin.nhan('Cách cũ', 'nhan-lam'), tao('div', { className: 'nho chu-phu' }, 'Khai theo kiểu máy chủ trình duyệt, chưa gán file')) : Admin.nhan('Chưa gán', 'nhan-xam')),
        tao('div', { className: 'hanh-dong-dong' }, nutLuu, nutNangCao, nutGo),
      ];
    });

    const bang = Admin.bang([{ ten: 'Game' }, { ten: 'File chạy trên máy' }, { ten: 'Trạng thái' }, { ten: 'Thao tác' }], dong, 'Thư viện chưa có game nào');
    bang.classList.add('xep-doc'); // trên điện thoại mỗi game xếp thành 1 khối dọc (xem admin.css)
    khung.append(
      tao('h2', { id: 'tieu-de-gan-game' }, 'Game trên máy này'),
      tao('p', { className: 'chu-phu' }, `Máy đã tìm thấy ${exes.length} file .exe. Chọn file chạy cho mỗi game rồi bấm Lưu; game đã gán sẽ tự có thể chơi trên máy này.`),
      tao('div', { className: 'cong-cu' }, tao('label', { for: 'loc-exe', className: 'chu-phu' }, 'Lọc danh sách file'), oLoc),
      bang);
    return khung;
  },

  async luuGan(m, g, tt, nut) {
    try {
      await Khung.khiBam(nut, () => Api.goi(`/api/admin/may-chu/${m.id}/game/${g.id}`, {
        phuongThuc: 'PUT', duLieu: { duongDan: tt.duongDan, thamSo: tt.thamSo, tienTrinh: tt.tienTrinh || null } }), 'Đang lưu...');
      this.chuaLuu = false;
      Khung.thongBao(`Đã gán ${g.ten} cho máy ${m.ten}`, 'ok');
      Admin.moMuc('may-chu');
    } catch (err) {
      Khung.thongBao(err.message, 'loi');
    }
  },

  async goGan(m, g) {
    if (!confirm(`Gỡ ${g.ten} khỏi máy ${m.ten}? Máy này sẽ không được cấp phiên chơi game đó nữa.`)) return;
    try {
      await Api.goi(`/api/admin/may-chu/${m.id}/game/${g.id}`, { phuongThuc: 'DELETE' });
      this.chuaLuu = false;
      Khung.thongBao('Đã gỡ game khỏi máy', 'ok');
      Admin.moMuc('may-chu');
    } catch (err) {
      Khung.thongBao(err.message, 'loi');
    }
  },

  // Tham số dòng lệnh + tên tiến trình: chỉ chỉnh trong bộ nhớ, bấm Lưu ở dòng game mới ghi
  // Tham số chỉ được chọn trong danh sách cho phép do chủ máy khai trên chính máy đó (không gõ tự do: ADR-15)
  nangCao(m, g, tt, khiXong) {
    const cho = (tt.duongDan && (m.thamSoChoPhep || {})[tenFile(tt.duongDan).toLowerCase()]) || [];
    const truong = [];
    if (!tt.duongDan) {
      truong.push({ kieu: 'ghi-chu', nhan: 'Hãy chọn file chạy của game trước, rồi mới chọn tham số.' });
    } else if (!cho.length) {
      truong.push({ kieu: 'ghi-chu', nhan: `Máy này chưa cho phép tham số nào cho ${tenFile(tt.duongDan)}. Muốn dùng, chủ máy thêm mục "thamSoChoPhep" vào file host-agent/cau-hinh-may.json trên máy đó rồi bật lại agent và quét lại game.` });
    } else {
      truong.push({ kieu: 'ghi-chu', nhan: 'Chỉ chọn được các tham số mà chủ máy đã cho phép cho file này.' });
      cho.forEach((co, i) => truong.push({ ten: `co${i}`, nhan: co, kieu: 'checkbox', giaTri: tt.thamSo.includes(co) }));
    }
    truong.push({ ten: 'tienTrinh', nhan: 'Tên tiến trình có cửa sổ game', giaTri: tt.tienTrinh,
      goiY: 'Chỉ cần khi khác tên file .exe (ví dụ game chạy qua launcher): nhập tên một file .exe khác nằm trong thư mục game, bỏ đuôi .exe. Để trống = lấy theo tên file.' });
    Admin.moForm({
      tieuDe: `Tùy chọn chạy ${g.ten}`,
      chuNut: 'Áp dụng',
      truong,
      guiDi: async (d) => {
        const dong = cho.filter((_, i) => d[`co${i}`]);
        if (d.tienTrinh && !/^\w[\w .-]{0,99}$/.test(d.tienTrinh)) throw new Error('Tên tiến trình chỉ gồm chữ, số, dấu cách, dấu chấm và gạch');
        tt.thamSo = dong;
        tt.tienTrinh = d.tienTrinh;
        khiXong();
        Khung.thongBao('Đã áp dụng. Nhớ bấm Lưu ở dòng game để ghi lại', 'thong-tin');
      },
    });
  },

  async quetLai(m, nut) {
    try {
      await Khung.khiBam(nut, () => Api.goi(`/api/admin/may-chu/${m.id}/quet-lai`, { phuongThuc: 'POST' }), 'Đang gửi...');
      Khung.thongBao('Đã bảo máy quét lại game. Danh sách sẽ tự cập nhật sau vài giây', 'ok');
    } catch (err) {
      Khung.thongBao(err.message, 'loi');
    }
  },

  suaMaHoa(m) {
    Admin.moForm({
      tieuDe: `Cài đặt phát hình máy #${m.id}`,
      truong: [
        { ten: 'bitrate', nhan: 'Bitrate (Mbps, dạng 15M)', giaTri: m.bitrate, batBuoc: true, goiY: '15M cho mạng LAN, 8M nếu Wi-Fi yếu. Tối đa 100M.' },
        { ten: 'fps', nhan: 'Khung hình mỗi giây', kieu: 'number', giaTri: m.fps, batBuoc: true, goiY: 'Từ 15 đến 120. Thường dùng 30 hoặc 60.' },
      ],
      guiDi: async (d) => {
        await Api.goi(`/api/admin/may-chu/${m.id}/ma-hoa`, { phuongThuc: 'PUT', duLieu: d });
        Khung.thongBao('Đã lưu cài đặt phát hình (áp dụng cho phiên mới)', 'ok');
        this.chuaLuu = false;
        Admin.moMuc('may-chu');
      },
    });
  },

  // ===== MÃ GHÉP =====
  // Hiện đúng 1 lần (sau Thêm máy / Cấp lại khóa). Mã ghép là token dùng 1 lần, hạn 15 phút, không chứa khóa; hệ thống chỉ lưu mã băm.
  hienMaGhep(m, kq) {
    const lenh = `npm run host-agent -- --ghep ${kq.maGhep}`;
    const khoiChep = (chu, nhan) => {
      const nut = tao('button', { type: 'button', className: 'nut nut-phu nut-nho' }, `Sao chép ${nhan}`);
      nut.addEventListener('click', async () => {
        try {
          await navigator.clipboard.writeText(chu);
          Khung.thongBao('Đã sao chép', 'ok');
        } catch {
          Khung.thongBao('Trình duyệt không cho sao chép tự động, hãy bôi đen và chép tay', 'loi');
        }
      });
      return nut;
    };
    Admin.moThongBao(`Ghép máy #${m.id} với trung tâm`,
      tao('p', {}, 'Trên PC máy chủ, mở cửa sổ lệnh trong thư mục dự án, dán lệnh dưới đây rồi nhấn Enter. Chỉ cần làm 1 lần; lần sau chạy npm run host-agent.'),
      tao('p', { className: 'khoa-hien-mot-lan', id: 'lenh-ghep' }, lenh),
      tao('div', { className: 'hanh-dong-dong' }, khoiChep(lenh, 'lệnh'), khoiChep(kq.maGhep, 'mã ghép')),
      tao('p', { className: 'ghi-chu-canh-bao' }, 'Mã này dùng được MỘT LẦN và hết hạn sau 15 phút. Đóng cửa sổ này là không xem lại được; khi đó dùng "Cấp lại khóa" để lấy mã mới. Khi ghép xong, khóa cũ của máy này (nếu có) hết hiệu lực.'),
      tao('details', { className: 'chu-phu nho' },
        tao('summary', {}, 'Dùng cho máy chủ trình duyệt (/may-chu.html)'),
        tao('p', {}, 'Khóa này chỉ dành cho máy chủ trình duyệt. Nếu bạn ghép máy Windows bằng mã ở trên thì khóa này sẽ không còn dùng được.'),
        tao('p', {}, `Mã máy: ${m.id}`),
        tao('p', { className: 'khoa-hien-mot-lan' }, kq.khoa)));
  },
  them() {
    Admin.moForm({
      tieuDe: 'Thêm máy chủ',
      chuNut: 'Tạo máy chủ',
      truong: [
        { ten: 'ten', nhan: 'Tên máy', batBuoc: true, goiY: 'Ví dụ PC-LAB-03' },
        { ten: 'moTa', nhan: 'Mô tả cấu hình', goiY: 'CPU, GPU, vị trí đặt máy' },
      ],
      guiDi: async (d) => {
        const kq = await Api.goi('/api/admin/may-chu', { phuongThuc: 'POST', duLieu: d });
        await Admin.moMuc('may-chu');
        setTimeout(() => this.hienMaGhep({ id: kq.id }, kq), 50);
      },
    });
  },
  sua(m) {
    Admin.moForm({
      tieuDe: `Sửa máy chủ #${m.id}`,
      truong: [
        { ten: 'ten', nhan: 'Tên máy', giaTri: m.ten, batBuoc: true },
        { ten: 'moTa', nhan: 'Mô tả', giaTri: m.mo_ta },
        { ten: 'trangThai', nhan: 'Trạng thái', kieu: 'select', giaTri: m.trang_thai,
          luaChon: [['hoat_dong', 'Hoạt động (được cấp phiên)'], ['bao_tri', 'Bảo trì (không cấp phiên mới)']] },
      ],
      guiDi: async (d) => {
        await Api.goi(`/api/admin/may-chu/${m.id}`, { phuongThuc: 'PUT', duLieu: d });
        Khung.thongBao('Đã lưu máy chủ', 'ok');
        Admin.moMuc('may-chu');
      },
    });
  },
  async capLaiKhoa(m) {
    if (!confirm(`Cấp lại khóa cho ${m.ten}? Khóa cũ hết hiệu lực ngay, máy đang kết nối sẽ bị ngắt.`)) return;
    try {
      const kq = await Api.goi(`/api/admin/may-chu/${m.id}/cap-lai-khoa`, { phuongThuc: 'POST' });
      this.hienMaGhep(m, kq);
      Admin.moMuc('may-chu');
    } catch (err) {
      Khung.thongBao(err.message, 'loi');
    }
  },
  async xoa(m) {
    if (!confirm(`Xóa máy chủ ${m.ten}?`)) return;
    try {
      await Api.goi(`/api/admin/may-chu/${m.id}`, { phuongThuc: 'DELETE' });
      Khung.thongBao('Đã xóa máy chủ', 'ok');
      Admin.moMuc('may-chu');
    } catch (err) {
      Khung.thongBao(err.message, 'loi');
    }
  },
});

// Chuyển sang mục khác rồi quay lại thì về danh sách máy (không kẹt ở trang chi tiết cũ)
window.addEventListener('hashchange', () => {
  const muc = Admin.cacMuc['may-chu'];
  muc.dangXem = null;
  muc.chuaLuu = false;
});
