// THƯ VIỆN GAME: tìm kiếm (gõ tới đâu lọc tới đó), lọc thể loại, phân trang. Trạng thái lọc giữ trên URL
// (?q=...&theLoai=...) để bấm F5 hoặc gửi link cho bạn vẫn ra đúng kết quả.
const luoi = document.getElementById('luoi-game');
const oTim = document.getElementById('o-tim');
const vungTheLoai = document.getElementById('loc-the-loai');
const vungPhanTrang = document.getElementById('phan-trang');
const SO_DONG = 24;

const thamSoUrl = new URLSearchParams(location.search);
const boLoc = { q: thamSoUrl.get('q') || '', theLoai: thamSoUrl.get('theLoai') || '', trang: Number(thamSoUrl.get('trang')) || 1 };
oTim.value = boLoc.q;

function capNhatUrl() {
  const p = new URLSearchParams();
  if (boLoc.q) p.set('q', boLoc.q);
  if (boLoc.theLoai) p.set('theLoai', boLoc.theLoai);
  if (boLoc.trang > 1) p.set('trang', boLoc.trang);
  history.replaceState(null, '', `${location.pathname}${p.toString() ? `?${p}` : ''}`);
}

async function taiTheLoai() {
  try {
    const { theLoai } = await Api.goi('/api/games/the-loai');
    const chip = (ten, nhan) => tao('button', { type: 'button', className: 'chip', 'aria-pressed': String(boLoc.theLoai === ten),
      onclick: () => {
        boLoc.theLoai = ten;
        boLoc.trang = 1;
        vungTheLoai.querySelectorAll('.chip').forEach((c) => c.setAttribute('aria-pressed', String(c.dataset.ten === ten)));
        taiGame();
      }, dataset: { ten } }, nhan);
    vungTheLoai.replaceChildren(chip('', 'Tất cả'), ...theLoai.map((t) => chip(t.ten, `${t.ten} (${t.so})`)));
  } catch {
    vungTheLoai.replaceChildren();
  }
}

let lanTai = 0; // chỉ hiện kết quả của lần tải mới nhất (gõ nhanh thì kết quả cũ về muộn bị bỏ)
async function taiGame() {
  const lanNay = ++lanTai;
  capNhatUrl();
  luoi.replaceChildren(...taoKhungXuongGame(8));
  vungPhanTrang.replaceChildren();
  const p = new URLSearchParams({ trang: boLoc.trang, soDong: SO_DONG });
  if (boLoc.q) p.set('q', boLoc.q);
  if (boLoc.theLoai) p.set('theLoai', boLoc.theLoai);
  try {
    const { games, tong } = await Api.goi(`/api/games?${p}`);
    if (lanNay !== lanTai) return;
    if (!games.length) {
      const xoaLoc = tao('button', { type: 'button', className: 'nut nut-phu', onclick: () => {
        boLoc.q = '';
        boLoc.theLoai = '';
        oTim.value = '';
        taiTheLoai();
        taiGame();
      } }, 'Xóa bộ lọc');
      Khung.rong(luoi, 'Không tìm thấy game nào', 'Thử từ khóa khác hoặc bỏ bộ lọc thể loại.', boLoc.q || boLoc.theLoai ? xoaLoc : null);
      luoi.firstChild.style.gridColumn = '1 / -1';
      return;
    }
    luoi.replaceChildren(...games.map(taoTheGame));
    const soTrang = Math.ceil(tong / SO_DONG);
    if (soTrang > 1) {
      vungPhanTrang.replaceChildren(
        tao('button', { type: 'button', className: 'nut nut-phu nut-nho', disabled: boLoc.trang <= 1, onclick: () => { boLoc.trang--; taiGame(); } }, 'Trang trước'),
        tao('span', {}, `Trang ${boLoc.trang}/${soTrang}`),
        tao('button', { type: 'button', className: 'nut nut-phu nut-nho', disabled: boLoc.trang >= soTrang, onclick: () => { boLoc.trang++; taiGame(); } }, 'Trang sau'));
    }
  } catch (err) {
    if (lanNay !== lanTai) return;
    Khung.loi(luoi, err.message, taiGame);
    luoi.firstChild.style.gridColumn = '1 / -1';
  }
}

// Gõ xong 300ms mới tìm (không gọi API mỗi phím)
let henGioTim = null;
oTim.addEventListener('input', () => {
  clearTimeout(henGioTim);
  henGioTim = setTimeout(() => {
    boLoc.q = oTim.value.trim();
    boLoc.trang = 1;
    taiGame();
  }, 300);
});

(async () => {
  await Api.damBaoDangNhap();
  Khung.veMenu('thu-vien');
  taiTheLoai();
  taiGame();
})();
