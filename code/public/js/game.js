// Trang Chi tiết game (/pages/game.html): tải từ /api/games/:idOrSlug, menu 3 chấm & hỗ trợ song ngữ Việt / Anh.
// Người làm: Thắng
(function () {
  const KHOA_GAN_DAY = 'playnow_recent_games';
  const KHOA_YEU_THICH = 'playnow_favorite_games';
  const i18n = window.PlayNowGameI18n;

  const trangThaiTai = document.getElementById('trang-thai-tai');
  const noiDungChiTiet = document.getElementById('noi-dung-chi-tiet');
  const hopThongBao = document.getElementById('thong-bao-nho');

  const hopBaCham = document.getElementById('hop-ba-cham');
  const nutBaCham = document.getElementById('nut-ba-cham');
  const menuBaCham = document.getElementById('menu-ba-cham');
  const mucTaoShortcut = document.getElementById('muc-tao-shortcut');
  const mucVisitStore = document.getElementById('muc-visit-store');

  const nenModalShortcut = document.getElementById('nen-modal-shortcut');
  const keoIconGame = document.getElementById('keo-icon-game');
  const anhShortcutGame = document.getElementById('anh-shortcut-game');
  const tenShortcutGame = document.getElementById('ten-shortcut-game');
  const nutTaiFileUrl = document.getElementById('nut-tai-file-url');
  const nutDaHieuShortcut = document.getElementById('nut-da-hieu-shortcut');

  const nutYeuThich = document.getElementById('nut-yeu-thich');
  const iconTim = document.getElementById('icon-tim');
  const chuTim = document.getElementById('chu-tim');

  const moTaDayDu = document.getElementById('mo-ta-day-du');

  let gameHienTai = null;
  let danhSachTuongTu = [];
  let boDemToast = null;
  let lang = localStorage.getItem('playnow_lang') || 'vi';

  function t() {
    return i18n.ui[lang] || i18n.ui.vi;
  }

  function tenTheLoai(tl) {
    if (lang === 'en' && i18n.genresEn[tl.ma]) return i18n.genresEn[tl.ma];
    return tl.ten;
  }

  function truongGame(g, tenTruong) {
    if (lang === 'en' && i18n.gamesEn[g.slug]?.[tenTruong]) {
      return i18n.gamesEn[g.slug][tenTruong];
    }
    return g[tenTruong];
  }

  function escapeHtml(chuoi) {
    return String(chuoi ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function hienThongBao(noiDung) {
    if (!hopThongBao) return;
    hopThongBao.textContent = noiDung;
    hopThongBao.hidden = false;
    clearTimeout(boDemToast);
    boDemToast = setTimeout(() => {
      hopThongBao.hidden = true;
    }, 3200);
  }

  function luuDaXem(game) {
    try {
      const cu = JSON.parse(localStorage.getItem(KHOA_GAN_DAY) || '[]');
      const sach = Array.isArray(cu) ? cu.filter((g) => g.slug !== game.slug) : [];
      const moi = [{ slug: game.slug, ten: game.ten, anh_bia: game.anh_bia }, ...sach].slice(0, 6);
      localStorage.setItem(KHOA_GAN_DAY, JSON.stringify(moi));
    } catch {
      // Bỏ qua nếu trình duyệt chặn localStorage
    }
  }

  function layDanhSachYeuThich() {
    try {
      const ds = JSON.parse(localStorage.getItem(KHOA_YEU_THICH) || '[]');
      return Array.isArray(ds) ? ds : [];
    } catch {
      return [];
    }
  }

  function capNhatNutYeuThich() {
    if (!gameHienTai) return;
    const text = t();
    const daThich = layDanhSachYeuThich().includes(gameHienTai.slug);
    nutYeuThich.classList.toggle('da-thich', daThich);
    nutYeuThich.setAttribute('aria-pressed', String(daThich));
    iconTim.textContent = daThich ? '♥' : '♡';
    chuTim.textContent = daThich ? text.faved : text.fav;
  }

  function veBangNgonNgu() {
    const text = t();
    const hopBang = document.querySelector('.bang-ngon-ngu');
    if (!hopBang) return;

    const hopCha = hopBang.closest('.hop-thong-tin');
    if (hopCha) hopCha.querySelector('h2').textContent = text.langTitle;

    const ths = hopBang.querySelectorAll('thead th');
    if (ths.length >= 4) {
      ths[0].textContent = text.thLang;
      ths[1].textContent = text.thUi;
      ths[2].textContent = text.thAudio;
      ths[3].textContent = text.thSub;
    }

    const tenNgonNgu = [text.langEn, text.langVi, text.langJa, text.langZh, text.langKo];
    hopBang.querySelectorAll('tbody tr').forEach((tr, i) => {
      const tdDau = tr.querySelector('td:first-child');
      if (tdDau && tenNgonNgu[i]) tdDau.textContent = tenNgonNgu[i];
    });
  }

  function veGameTuongTu() {
    if (danhSachTuongTu.length === 0) return;
    const text = t();
    const khu = document.getElementById('khu-tuong-tu');
    const luoi = document.getElementById('luoi-game-tuong-tu');

    khu.querySelector('.nhan-nho').textContent = text.similarSub;
    khu.querySelector('h2').textContent = text.similarTitle;
    khu.querySelector('.link-xem-het').textContent = text.seeAll;

    khu.hidden = false;
    luoi.innerHTML = danhSachTuongTu
      .map(
        (g) => `
        <article class="the-game">
          <a href="/pages/game.html?game=${encodeURIComponent(g.slug || g.id)}" class="khung-anh-game">
            ${g.anh_bia ? `<img src="${escapeHtml(g.anh_bia)}" alt="${escapeHtml(g.ten)}" loading="lazy">` : `<div class="anh-game-mac-dinh">${escapeHtml(g.ten)}</div>`}
          </a>
          <div class="noi-dung-the-game">
            <div class="the-game-meta">${escapeHtml(g.nha_phat_hanh || '')} · ${escapeHtml(g.nam_phat_hanh || '')}</div>
            <h3 class="the-game-ten">
              <a href="/pages/game.html?game=${encodeURIComponent(g.slug || g.id)}">${escapeHtml(g.ten)}</a>
            </h3>
            <div class="the-game-chan">
              <a href="${g.ma_chay ? `/pages/player.html?game=${encodeURIComponent(g.id)}` : '/pages/player.html'}" class="nut nut-chinh">${escapeHtml(text.playNow)}</a>
              <a href="/pages/game.html?game=${encodeURIComponent(g.slug || g.id)}" class="nut nut-vien">${escapeHtml(text.details)}</a>
            </div>
          </div>
        </article>
      `
      )
      .join('');
  }

  function anhGameAnToan(g) {
    if (g.anh_bia) return g.anh_bia;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="450"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#0b2239"/><stop offset="100%" stop-color="#2b174f"/></linearGradient></defs><rect width="800" height="450" fill="url(#g)"/><text x="50%" y="50%" dominant-baseline="middle" text-anchor="middle" fill="#00e5ff" font-family="Segoe UI, Arial, sans-serif" font-size="34" font-weight="bold">${escapeHtml(g.ten)}</text></svg>`;
    return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  }

  function veThongTinGame(g) {
    const text = t();
    gameHienTai = g;
    document.title = `${g.ten} – PlayNOW`;
    luuDaXem(g);

    const srcAnh = anhGameAnToan(g);
    document.getElementById('chi-tiet-nen-mo').style.backgroundImage = `url('${srcAnh}')`;
    const anhChinh = document.getElementById('anh-bia-chinh');
    anhChinh.src = srcAnh;
    anhChinh.alt = g.ten;

    const anhGallery1 = document.getElementById('gallery-anh-1');
    anhGallery1.src = srcAnh;
    anhGallery1.alt = g.ten;

    // Đường dẫn Breadcrumb
    const theLoaiChinh = g.the_loai?.[0];
    document.getElementById('duong-dan-trang').innerHTML = `
      <a href="/">${escapeHtml(text.home)}</a>
      <span>/</span>
      <a href="/pages/games.html">${escapeHtml(text.library)}</a>
      ${
        theLoaiChinh
          ? `<span>/</span><a href="/pages/games.html?genre=${encodeURIComponent(theLoaiChinh.ma)}">${escapeHtml(tenTheLoai(theLoaiChinh))}</a>`
          : ''
      }
      <span>/</span>
      <strong>${escapeHtml(g.ten)}</strong>
    `;

    document.getElementById('ten-game').textContent = g.ten;
    document.getElementById('mo-ta-ngan').textContent = truongGame(g, 'mo_ta') || '';

    // Link nút Chơi ngay: nếu game có ma_chay (tự bật được) thì gắn ?game=<id> cho player.js của Thăng
    document.getElementById('nut-choi-ngay').textContent = text.playBtn;
    document.getElementById('nut-choi-ngay').href = g.ma_chay
      ? `/pages/player.html?game=${encodeURIComponent(g.id)}`
      : '/pages/player.html';
    mucTaoShortcut.querySelector('span:last-child').textContent = text.addShortcut;
    mucVisitStore.querySelector('span:last-child').textContent = text.visitHome;
    mucVisitStore.href = g.trang_chu_url || '#';

    // Dòng thông tin gộp 1 hàng (kiểu GeForce NOW)
    const cheDoHienThi = truongGame(g, 'che_do_choi') || 'Chơi đơn';
    const laNhieuNguoi = /nhiều|co-op|đối kháng|online|multiplayer/i.test(cheDoHienThi);
    const dieuKhienHienThi = truongGame(g, 'dieu_khien') || 'Bàn phím & Chuột';
    const coBanPhim = /bàn phím|chuột|keyboard|mouse/i.test(dieuKhienHienThi);
    const coTayCam = /tay cầm|controller/i.test(dieuKhienHienThi);

    const iconNguoi = laNhieuNguoi
      ? `<span class="icon-tom-tat" title="${escapeHtml(cheDoHienThi)}"><svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor"><path d="M16 11c1.66 0 2.99-1.34 2.99-3S17.66 5 16 5s-3 1.34-3 3 1.34 3 3 3zm-8 0c1.66 0 2.99-1.34 2.99-3S9.66 5 8 5 5 6.34 5 8s1.34 3 3 3zm0 2c-2.33 0-7 1.17-7 3.5V19h14v-2.5c0-2.33-4.67-3.5-7-3.5zm8 0c-.29 0-.62.02-.97.05 1.16.84 1.97 1.97 1.97 3.45V19h6v-2.5c0-2.33-4.67-3.5-7-3.5z"/></svg></span>`
      : `<span class="icon-tom-tat" title="${escapeHtml(cheDoHienThi)}"><svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor"><path d="M12 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm0 2c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z"/></svg></span>`;

    const iconBanPhim = coBanPhim
      ? `<span class="icon-tom-tat" title="${escapeHtml(dieuKhienHienThi)}"><svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M20 5H4c-1.1 0-1.99.9-1.99 2L2 17c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V7c0-1.1-.9-2-2-2zm-9 3h2v2h-2V8zm0 3h2v2h-2v-2zM8 8h2v2H8V8zm0 3h2v2H8v-2zm-1 2H5v-2h2v2zm0-3H5V8h2v2zm9 7H8v-2h8v2zm0-4h-2v-2h2v2zm0-3h-2V8h2v2zm3 3h-2v-2h2v2zm0-3h-2V8h2v2z"/></svg></span>`
      : '';

    const iconTayCam = coTayCam
      ? `<span class="icon-tom-tat" title="${escapeHtml(dieuKhienHienThi)}"><svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M21 6H3c-1.1 0-2 .9-2 2v8c0 1.1.9 2 2 2h18c1.1 0 2-.9 2-2V8c0-1.1-.9-2-2-2zm-10 7H8v3H6v-3H3v-2h3V8h2v3h3v2zm4.5 2c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5.67 1.5 1.5-.67 1.5-1.5 1.5zm4-3c-.83 0-1.5-.67-1.5-1.5S18.67 9 19.5 9s1.5.67 1.5 1.5-.67 1.5-1.5 1.5z"/></svg></span>`
      : '';

    const dsTheLoaiLinks = (g.the_loai || [])
      .map((tl) => `<a href="/pages/games.html?genre=${encodeURIComponent(tl.ma)}">${escapeHtml(tenTheLoai(tl))}</a>`)
      .join(', ');

    document.getElementById('chi-tiet-tom-tat-hang').innerHTML = `
      <span>${escapeHtml(text.agePrefix)} ${escapeHtml(g.do_tuoi || '12+')}</span>
      <span class="dau-cham">·</span>
      <span class="nhom-icon-tom-tat">${iconNguoi}${iconBanPhim}${iconTayCam}</span>
      <span class="dau-cham">·</span>
      <span class="chu-the-loai-hang">${dsTheLoaiLinks}${dsTheLoaiLinks ? ', ' : ''}${escapeHtml(text.freeToPlay)}</span>
    `;

    // Bảng Ngôn ngữ & Độ tuổi
    veBangNgonNgu();
    const tuoi = g.do_tuoi || '12+';
    document.getElementById('o-vuong-tuoi').textContent = tuoi;
    document.getElementById('tieu-de-tuoi').textContent = text.ageUp(tuoi.replace('+', ''));
    document.getElementById('mo-ta-tuoi').textContent =
      tuoi === '18+' || tuoi === '16+' ? text.ageDescMature : text.ageDescGeneral;

    // Bảng thông tin trò chơi
    const bangThongSo = document.getElementById('bang-thong-so');
    bangThongSo.closest('.hop-thong-tin').querySelector('h2').textContent = text.infoTitle;
    const chuoiTheLoai = (g.the_loai || []).map((tl) => tenTheLoai(tl)).join(', ');
    bangThongSo.innerHTML = `
      <div><dt>${escapeHtml(text.lblPublisher)}</dt><dd>${escapeHtml(g.nha_phat_hanh || '–')}</dd></div>
      <div><dt>${escapeHtml(text.lblDeveloper)}</dt><dd>${escapeHtml(g.nha_phat_trien || g.nha_phat_hanh || '–')}</dd></div>
      <div><dt>${escapeHtml(text.lblInput)}</dt><dd>${escapeHtml(dieuKhienHienThi)}</dd></div>
      <div><dt>${escapeHtml(text.lblPlayers)}</dt><dd>${escapeHtml(cheDoHienThi)}</dd></div>
      <div><dt>${escapeHtml(text.lblYear)}</dt><dd>${escapeHtml(g.nam_phat_hanh || '–')}</dd></div>
      <div><dt>${escapeHtml(text.lblPlatform)}</dt><dd>${escapeHtml(g.cua_hang || '–')}</dd></div>
      <div><dt>${escapeHtml(text.lblGenres)}</dt><dd>${escapeHtml(chuoiTheLoai || '–')}</dd></div>
    `;

    // Mô tả đầy đủ (có thanh cuộn dọc)
    moTaDayDu.closest('.hop-thong-tin').querySelector('h2').textContent = text.fullDescTitle;
    const noiDungChiTietText = truongGame(g, 'mo_ta_chi_tiet') || truongGame(g, 'mo_ta') || '';
    moTaDayDu.innerHTML = escapeHtml(noiDungChiTietText).replace(/\n/g, '<br>');

    // Khu Gallery 4 ô
    document.querySelector('.tieu-de-gallery-giua').textContent = text.galleryTitle;
    document.querySelectorAll('#luoi-gallery-4 .o-cho span').forEach((span, idx) => {
      span.innerHTML = text.galleryEmpty(idx + 2);
    });

    // Modal Shortcut
    document.getElementById('tieu-de-shortcut').textContent = text.shortcutTitle;
    document.querySelector('.shortcut-huong-dan p').textContent = text.shortcutDesc;
    nutTaiFileUrl.textContent = text.shortcutBtnUrl;
    nutDaHieuShortcut.textContent = text.gotIt;
    tenShortcutGame.textContent = text.shortcutSuffix(g.ten);

    capNhatNutYeuThich();
    veGameTuongTu();

    trangThaiTai.hidden = true;
    noiDungChiTiet.hidden = false;
  }

  async function taiGameTuongTu(maTheLoai, slugHienTai) {
    try {
      const res = await fetch(`/api/games?genre=${encodeURIComponent(maTheLoai)}`);
      const data = await res.json();
      if (!data.ok) return;
      danhSachTuongTu = data.games.filter((g) => g.slug !== slugHienTai).slice(0, 4);
      veGameTuongTu();
    } catch {
      // Bỏ qua nếu gợi ý tải lỗi
    }
  }

  function dongMenuBaCham() {
    menuBaCham.hidden = true;
    nutBaCham.setAttribute('aria-expanded', 'false');
  }

  nutBaCham.addEventListener('click', (e) => {
    e.stopPropagation();
    const seMo = menuBaCham.hidden;
    menuBaCham.hidden = !seMo;
    nutBaCham.setAttribute('aria-expanded', String(seMo));
  });

  document.addEventListener('click', (e) => {
    if (!hopBaCham.contains(e.target)) dongMenuBaCham();
  });

  function moModalShortcut() {
    if (!gameHienTai) return;
    const text = t();
    const linkMoGame = `${window.location.origin}/pages/game.html?game=${encodeURIComponent(gameHienTai.slug)}`;
    keoIconGame.href = linkMoGame;
    anhShortcutGame.src = anhGameAnToan(gameHienTai);
    anhShortcutGame.alt = gameHienTai.ten;
    tenShortcutGame.textContent = text.shortcutSuffix(gameHienTai.ten);

    nenModalShortcut.classList.add('dang-mo');
    nenModalShortcut.setAttribute('aria-hidden', 'false');
  }

  function dongModalShortcut() {
    nenModalShortcut.classList.remove('dang-mo');
    nenModalShortcut.setAttribute('aria-hidden', 'true');
  }

  mucTaoShortcut.addEventListener('click', () => {
    dongMenuBaCham();
    moModalShortcut();
  });

  keoIconGame.addEventListener('dragstart', (e) => {
    if (!gameHienTai) return;
    const linkMoGame = `${window.location.origin}/pages/game.html?game=${encodeURIComponent(gameHienTai.slug)}`;
    e.dataTransfer.setData('text/uri-list', linkMoGame);
    e.dataTransfer.setData('text/plain', linkMoGame);
  });

  nutTaiFileUrl.addEventListener('click', () => {
    if (!gameHienTai) return;
    const linkMoGame = `${window.location.origin}/pages/game.html?game=${encodeURIComponent(gameHienTai.slug)}`;
    const noiDungFile = `[InternetShortcut]\r\nURL=${linkMoGame}\r\n`;
    const blob = new Blob([noiDungFile], { type: 'text/plain;charset=utf-8' });
    const urlTam = URL.createObjectURL(blob);

    const theA = document.createElement('a');
    theA.href = urlTam;
    theA.download = `${gameHienTai.slug}.url`;
    document.body.appendChild(theA);
    theA.click();
    theA.remove();
    URL.revokeObjectURL(urlTam);

    hienThongBao(t().toastShortcutUrl(gameHienTai.slug));
  });

  nutDaHieuShortcut.addEventListener('click', dongModalShortcut);
  nenModalShortcut.addEventListener('click', (e) => {
    if (e.target === nenModalShortcut) dongModalShortcut();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && nenModalShortcut.classList.contains('dang-mo')) dongModalShortcut();
  });

  nutYeuThich.addEventListener('click', () => {
    if (!gameHienTai) return;
    const text = t();
    const ds = layDanhSachYeuThich();
    const moi = ds.includes(gameHienTai.slug)
      ? ds.filter((s) => s !== gameHienTai.slug)
      : [...ds, gameHienTai.slug];
    localStorage.setItem(KHOA_YEU_THICH, JSON.stringify(moi));
    capNhatNutYeuThich();
    hienThongBao(moi.includes(gameHienTai.slug) ? text.toastFavAdd(gameHienTai.ten) : text.toastFavRemove);
  });

  // Lắng nghe sự kiện đổi ngôn ngữ từ thanh menu (main.js)
  window.addEventListener('playnow:lang', (e) => {
    lang = e.detail || 'vi';
    if (gameHienTai) veThongTinGame(gameHienTai);
  });

  async function khoiTao() {
    const params = new URLSearchParams(window.location.search);
    const maGame = params.get('game') || params.get('id') || 'genshin-impact';
    trangThaiTai.querySelector('p').textContent = t().loadingGame;

    try {
      const res = await fetch(`/api/games/${encodeURIComponent(maGame)}`);
      const data = await res.json();
      if (!res.ok || !data.ok) {
        throw new Error(data.loi || 'Không tìm thấy game');
      }
      veThongTinGame(data.game);
      if (data.game.the_loai?.[0]) {
        taiGameTuongTu(data.game.the_loai[0].ma, data.game.slug);
      }
    } catch (err) {
      trangThaiTai.innerHTML = `
        <p>${escapeHtml(err.message || 'Không tìm thấy tựa game này.')}</p>
        <a href="/pages/games.html" class="nut nut-chinh">${escapeHtml(t().backLibrary)}</a>
      `;
    }
  }

  khoiTao();
})();
