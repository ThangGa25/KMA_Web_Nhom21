// GỌI API + QUẢN LÝ ĐĂNG NHẬP PHÍA TRÌNH DUYỆT (mọi trang đều nạp file này đầu tiên)
//
// Access token (JWT, 15 phút) giữ trong sessionStorage: đóng tab là mất, không lưu lâu dài.
// Refresh token nằm trong cookie httpOnly: JavaScript KHÔNG đọc được (kẻ chèn script cũng không lấy được).
// Khi API trả 401 (token hết hạn) -> tự gọi /api/auth/lam-moi lấy token mới -> gửi lại yêu cầu 1 lần.

const KHOA_TOKEN = 'cg_token';
const KHOA_NGUOI_DUNG = 'cg_nguoi_dung';

// KHÓA DỰ PHÒNG giữa các tab (khi trình duyệt không có navigator.locks):
// tab nào ghi được dấu của mình vào localStorage thì được làm mới; tab khác đợi dấu đó xóa (hoặc quá 5 giây) rồi mới tới lượt.
// Ghi xong đọc lại sau 30 ms: 2 tab ghi cùng lúc thì chỉ tab có dấu còn nằm lại mới được chạy.
const KHOA_LAM_MOI = 'cg_dang_lam_moi';
async function khoaDuPhong(congViec) {
  const cua = `${Date.now()}-${Math.random()}`;
  const ngu = (ms) => new Promise((xong) => setTimeout(xong, ms));
  for (let lan = 0; lan < 60; lan++) {
    const dang = localStorage.getItem(KHOA_LAM_MOI);
    const tuoi = dang ? Date.now() - Number(dang.split('-')[0]) : Infinity;
    if (tuoi > 5000) {
      localStorage.setItem(KHOA_LAM_MOI, cua);
      await ngu(30);
      if (localStorage.getItem(KHOA_LAM_MOI) === cua) break;
    }
    await ngu(100 + Math.random() * 100);
  }
  try {
    return await congViec();
  } finally {
    if (localStorage.getItem(KHOA_LAM_MOI) === cua) localStorage.removeItem(KHOA_LAM_MOI);
  }
}

const Api = {
  layToken() {
    return sessionStorage.getItem(KHOA_TOKEN);
  },

  layNguoiDung() {
    try {
      return JSON.parse(sessionStorage.getItem(KHOA_NGUOI_DUNG));
    } catch {
      return null;
    }
  },

  luuDangNhap({ accessToken, nguoiDung }) {
    // Dấu "có đăng nhập" (không phải bí mật): tab mới biết nên thử làm mới token, khỏi gọi vô ích khi chưa đăng nhập
    localStorage.setItem('cg_co_phien', '1');
    sessionStorage.setItem(KHOA_TOKEN, accessToken);
    sessionStorage.setItem(KHOA_NGUOI_DUNG, JSON.stringify(nguoiDung));
  },

  xoaDangNhap() {
    localStorage.removeItem('cg_co_phien');
    sessionStorage.removeItem(KHOA_TOKEN);
    sessionStorage.removeItem(KHOA_NGUOI_DUNG);
  },

  // Xin access token mới bằng refresh cookie. Nhiều yêu cầu cùng lúc bị 401 thì chỉ gọi làm mới 1 lần.
  _dangLamMoi: null,
  lamMoiToken() {
    if (!this._dangLamMoi) {
      const goiLamMoi = () => fetch('/api/auth/lam-moi', { method: 'POST', credentials: 'same-origin' });
      // Nhiều tab cùng làm mới 1 lúc bằng CÙNG cookie -> server tưởng token bị trộm và đăng xuất mọi nơi.
      // navigator.locks: các tab cùng trang xếp hàng, tab sau chạy khi tab trước đã nhận cookie mới.
      // navigator.locks chỉ có trên HTTPS hoặc localhost -> chạy HTTP qua IP mạng LAN thì dùng khóa dự phòng localStorage.
      const coKhoa = typeof navigator !== 'undefined' && navigator.locks;
      this._dangLamMoi = (coKhoa ? navigator.locks.request('cg-lam-moi-token', goiLamMoi) : khoaDuPhong(goiLamMoi))
        .then(async (res) => {
          if (!res.ok) {
            this.xoaDangNhap();
            return false;
          }
          this.luuDangNhap(await res.json());
          return true;
        })
        .catch(() => false)
        .finally(() => {
          this._dangLamMoi = null;
        });
    }
    return this._dangLamMoi;
  },

  // Gọi API. Trả về dữ liệu JSON; lỗi thì ném Error có .status và .message (thông báo tiếng Việt từ server)
  async goi(duongDan, { phuongThuc = 'GET', duLieu, form, thuLai = true, hetGioMs = 15000 } = {}) {
    const headers = {};
    const token = this.layToken();
    if (token) headers.Authorization = `Bearer ${token}`;
    let body;
    if (form) {
      body = form; // FormData (tải file): trình duyệt tự đặt Content-Type
    } else if (duLieu !== undefined) {
      headers['Content-Type'] = 'application/json';
      body = JSON.stringify(duLieu);
    }
    // Mạng yếu: quá 15 giây không trả lời thì báo lỗi, không để trang treo mãi
    const huy = new AbortController();
    const henGio = setTimeout(() => huy.abort(), hetGioMs);
    let res;
    try {
      res = await fetch(duongDan, { method: phuongThuc, headers, body, credentials: 'same-origin', signal: huy.signal });
    } catch {
      throw Object.assign(new Error('Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại'), { status: 0 });
    } finally {
      clearTimeout(henGio);
    }
    if (res.status === 401 && thuLai && !duongDan.startsWith('/api/auth/dang-nhap')) {
      if (await this.lamMoiToken()) return this.goi(duongDan, { phuongThuc, duLieu, form, thuLai: false, hetGioMs });
    }
    const ketQua = await res.json().catch(() => ({}));
    if (!res.ok) throw Object.assign(new Error(ketQua.loi || `Lỗi ${res.status}`), { status: res.status });
    return ketQua;
  },

  // Đảm bảo có token còn dùng được (mở tab mới: sessionStorage trống nhưng cookie refresh vẫn còn)
  async damBaoDangNhap() {
    if (this.layToken()) return true;
    if (!localStorage.getItem('cg_co_phien')) return false;
    return this.lamMoiToken();
  },

  async dangXuat() {
    await fetch('/api/auth/dang-xuat', { method: 'POST', credentials: 'same-origin' }).catch(() => {});
    this.xoaDangNhap();
  },
};

// ===== ĐỊNH DẠNG HIỂN THỊ =====
const DinhDang = {
  tien(so) {
    return `${Number(so).toLocaleString('vi-VN')}đ`;
  },
  // 3725 giây -> "1 giờ 2 phút"
  thoiLuong(giay) {
    const g = Math.max(0, Math.floor(giay));
    const gio = Math.floor(g / 3600);
    const phut = Math.floor((g % 3600) / 60);
    if (gio && phut) return `${gio} giờ ${phut} phút`;
    if (gio) return `${gio} giờ`;
    if (phut) return `${phut} phút`;
    return `${g % 60} giây`;
  },
  // Đồng hồ 01:02:05
  dongHo(giay) {
    const g = Math.max(0, Math.floor(giay));
    const hai = (n) => String(n).padStart(2, '0');
    return `${hai(Math.floor(g / 3600))}:${hai(Math.floor((g % 3600) / 60))}:${hai(g % 60)}`;
  },
  ngayGio(chuoi) {
    if (!chuoi) return '–';
    return new Date(chuoi).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', hour12: false,
      day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  },
  ngay(chuoi) {
    if (!chuoi) return '–';
    return new Date(chuoi).toLocaleDateString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' });
  },
};

// Tạo phần tử HTML nhanh, AN TOÀN: chữ luôn gán bằng textContent (không bao giờ innerHTML với dữ liệu người dùng)
//   tao('a', { href: '/x', className: 'nut' }, 'Chữ', conKhac)
function tao(the, thuocTinh = {}, ...con) {
  const el = document.createElement(the);
  for (const [k, v] of Object.entries(thuocTinh)) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'className') el.className = v;
    else if (k === 'dataset') Object.assign(el.dataset, v);
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else if (k === 'text') el.textContent = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of con.flat()) {
    if (c === null || c === undefined || c === false) continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return el;
}
