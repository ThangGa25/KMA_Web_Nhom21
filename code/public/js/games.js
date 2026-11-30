// Trang Thư viện game (/pages/games.html): lọc đầy đủ + hỗ trợ song ngữ Việt / Anh.
// Người làm: Thắng
(function () {
  const KHOA_GAN_DAY = 'playnow_recent_games';
  const i18n = window.PlayNowGameI18n;

  const oTimGame = document.getElementById('o-tim-game');
  const daiChuCai = document.getElementById('dai-chu-cai');
  const nutMoBoLoc = document.getElementById('nut-mo-bo-loc');
  const demBoLoc = document.getElementById('dem-bo-loc');
  const nutXemLuoi = document.getElementById('xem-luoi');
  const nutXemDanhSach = document.getElementById('xem-danh-sach');
  const thongTinKetQua = document.getElementById('thong-tin-ket-qua');

  const khungActive = document.getElementById('khung-active-filters');
  const dsActiveTags = document.getElementById('danh-sach-active-tags');
  const nutXoaTatCa = document.getElementById('nut-xoa-tat-ca');

  const khuGanDay = document.getElementById('khu-gan-day');
  const hangGanDay = document.getElementById('hang-gan-day');
  const nutXoaGanDay = document.getElementById('nut-xoa-gan-day');

  const luoiGame = document.getElementById('luoi-game');
  const hopTrong = document.getElementById('hop-trong');
  const chuTrong = document.getElementById('chu-trong');
  const nutDatLai = document.getElementById('nut-dat-lai');
  const nutNgauNhien = document.getElementById('nut-chon-ngau-nhien');

  const nenModal = document.getElementById('nen-modal-loc');
  const nutDongModal = document.getElementById('dong-modal-loc');
  const nutHuyModal = document.getElementById('huy-modal-loc');
  const nutApDungModal = document.getElementById('ap-dung-modal-loc');
  const nutDatLaiModal = document.getElementById('dat-lai-trong-modal');

  const timTheLoaiModal = document.getElementById('tim-the-loai-modal');
  const dsNutTheLoai = document.getElementById('ds-nut-the-loai');
  const congTacMatch = document.getElementById('cong-tac-match');
  const moTaMatch = document.getElementById('mo-ta-che-do-khop');
  const timNamModal = document.getElementById('tim-nam-modal');
  const dsNutNam = document.getElementById('ds-nut-nam');
  const dsNutNph = document.getElementById('ds-nut-nph');
  const dsNutSapXep = document.getElementById('ds-nut-sap-xep');

  const thamSoUrl = new URLSearchParams(window.location.search);
  const tachMang = (ten) =>
    (thamSoUrl.get(ten) || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

  const trangThai = {
    q: thamSoUrl.get('q') || '',
    genres: tachMang('genre'),
    match: thamSoUrl.get('match') === 'all' ? 'all' : 'any',
    years: tachMang('year'),
    publishers: tachMang('publisher'),
    letter: thamSoUrl.get('letter') || '',
    sort: thamSoUrl.get('sort') || '',
  };

  let nhapModal = null;
  let tatCaGame = [];
  let gamesHienTai = [];
  let danhSachTheLoai = [];
  let danhSachNam = [];
  let danhSachNph = [];
  let kieuXem = 'grid';
  let boDemGoPhim = null;
  let lang = localStorage.getItem('playnow_lang') || 'vi';

  function t() {
    return i18n.ui[lang] || i18n.ui.vi;
  }

  function tenTheLoai(tl) {
    if (lang === 'en' && i18n.genresEn[tl.ma]) return i18n.genresEn[tl.ma];
    return tl.ten;
  }

  function moTaGame(g) {
    if (lang === 'en' && i18n.gamesEn[g.slug]?.mo_ta) {
      return i18n.gamesEn[g.slug].mo_ta;
    }
    return g.mo_ta || '';
  }

  function escapeHtml(chuoi) {
    return String(chuoi ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function saoChepTrangThai() {
    return {
      genres: [...trangThai.genres],
      match: trangThai.match,
      years: [...trangThai.years],
      publishers: [...trangThai.publishers],
      sort: trangThai.sort,
    };
  }

  function layGanDay() {
    try {
      const ds = JSON.parse(localStorage.getItem(KHOA_GAN_DAY) || '[]');
      return Array.isArray(ds) ? ds : [];
    } catch {
      return [];
    }
  }

  function luuDaXem(game) {
    const cu = layGanDay().filter((g) => g.slug !== game.slug);
    const moi = [{ slug: game.slug, ten: game.ten, anh_bia: game.anh_bia }, ...cu].slice(0, 6);
    localStorage.setItem(KHOA_GAN_DAY, JSON.stringify(moi));
  }

  function veGanDay() {
    const ds = layGanDay();
    if (ds.length === 0) {
      khuGanDay.hidden = true;
      return;
    }
    khuGanDay.hidden = false;
    hangGanDay.innerHTML = ds
      .map(
        (g) => `
        <a href="/pages/game.html?game=${encodeURIComponent(g.slug)}" class="the-gan-day">
          <img src="${escapeHtml(g.anh_bia)}" alt="${escapeHtml(g.ten)}">
          <span>${escapeHtml(g.ten)}</span>
        </a>
      `
      )
      .join('');
  }

  function dongBoUrl() {
    const params = new URLSearchParams();
    if (trangThai.q.trim()) params.set('q', trangThai.q.trim());
    if (trangThai.genres.length > 0) params.set('genre', trangThai.genres.join(','));
    if (trangThai.match === 'all' && trangThai.genres.length > 1) params.set('match', 'all');
    if (trangThai.years.length > 0) params.set('year', trangThai.years.join(','));
    if (trangThai.publishers.length > 0) params.set('publisher', trangThai.publishers.join(','));
    if (trangThai.letter) params.set('letter', trangThai.letter);
    if (trangThai.sort) params.set('sort', trangThai.sort);

    const query = params.toString();
    window.history.replaceState(null, '', query ? `/pages/games.html?${query}` : '/pages/games.html');
  }

  function apDungChuTinhTheoNgonNgu() {
    const text = t();
    document.title = `${text.libTitle} – PlayNOW`;
    document.getElementById('tieu-de-trang').textContent = text.libTitle;
    document.querySelector('.thu-vien-phu').textContent = text.libSub;
    oTimGame.placeholder = text.libSearchPh;
    nutNgauNhien.textContent = text.quickRandom;

    document.querySelector('[data-quick-sort="newest"]').textContent = text.quickNewest;
    document.querySelector('[data-quick-sort="az"]').textContent = text.quickAz;
    const setQuickGenre = (ma, idSo) => {
      const btn = document.querySelector(`[data-quick-genre="${ma}"]`);
      if (!btn) return;
      const soText = document.getElementById(idSo)?.textContent || '';
      const nhan = lang === 'en' ? i18n.genresEn[ma] : { multiplayer: 'Nhiều người chơi', action: 'Hành động', rpg: 'Nhập vai RPG' }[ma];
      btn.innerHTML = `${escapeHtml(nhan)} <span class="pill-so" id="${idSo}">${escapeHtml(soText)}</span>`;
    };
    setQuickGenre('multiplayer', 'so-multiplayer');
    setQuickGenre('action', 'so-action');
    setQuickGenre('rpg', 'so-rpg');

    document.querySelector('.nhan-nho-giua').textContent = text.browseLetter;
    document.querySelector('.tieu-de-khu').textContent = text.availableGames;
    nutMoBoLoc.querySelector('span').textContent = text.filtersBtn;
    document.querySelector('.khung-active-filters .nhan-active').textContent = text.activeFilters;
    nutXoaTatCa.textContent = text.clearAll;
    document.querySelector('.khu-gan-day .nhan-active').textContent = text.recentlyViewed;
    nutXoaGanDay.textContent = text.clear;
    nutDatLai.textContent = text.viewAllGames;

    // Nhãn trong Modal Game Filters
    document.getElementById('tieu-de-modal-loc').textContent = text.modalTitle;
    const cacTieuDeModal = document.querySelectorAll('.the-bo-loc-tieu-de span');
    if (cacTieuDeModal.length >= 4) {
      cacTieuDeModal[0].textContent = text.modalGenres;
      cacTieuDeModal[1].textContent = text.modalYear;
      cacTieuDeModal[2].textContent = text.modalPub;
      cacTieuDeModal[3].textContent = text.modalSort;
    }
    timTheLoaiModal.placeholder = text.modalGenresPh;
    timNamModal.placeholder = text.modalYearPh;
    document.querySelector('.dong-cong-tac strong').textContent = text.modalMatchLabel;
    nutDatLaiModal.textContent = text.resetAll;
    nutHuyModal.textContent = text.close;
    nutApDungModal.textContent = text.applyFilters;

    const mapSort = { '': text.sortDefault, newest: text.sortNewest, az: text.sortAz };
    dsNutSapXep.querySelectorAll('.nut-loc-item').forEach((btn) => {
      if (mapSort[btn.dataset.sort]) btn.textContent = mapSort[btn.dataset.sort];
    });
  }

  function veActiveFilters() {
    const text = t();
    const the = [];

    if (trangThai.q.trim()) {
      the.push({ loai: 'q', nhan: text.tagQuery(trangThai.q.trim()) });
    }
    if (trangThai.genres.length > 0) {
      the.push({
        loai: 'genres',
        nhan: text.tagGenres(trangThai.genres.length, trangThai.match === 'all' && trangThai.genres.length > 1),
      });
    }
    if (trangThai.years.length > 0) {
      the.push({ loai: 'years', nhan: text.tagYears(trangThai.years.join(', ')) });
    }
    if (trangThai.publishers.length > 0) {
      the.push({ loai: 'publishers', nhan: text.tagPubs(trangThai.publishers.length) });
    }
    if (trangThai.letter) {
      the.push({ loai: 'letter', nhan: text.tagLetter(trangThai.letter) });
    }
    if (trangThai.sort) {
      const tenSort = {
        trending: lang === 'en' ? 'Trending' : 'Thịnh hành',
        top: 'Top',
        newest: text.sortNewest,
        az: text.sortAz,
      }[trangThai.sort];
      the.push({ loai: 'sort', nhan: text.tagSort(tenSort || trangThai.sort) });
    }

    const soBoLocTrongModal =
      trangThai.genres.length +
      trangThai.years.length +
      trangThai.publishers.length +
      (trangThai.sort ? 1 : 0);
    demBoLoc.textContent = soBoLocTrongModal;
    demBoLoc.hidden = soBoLocTrongModal === 0;
    nutMoBoLoc.classList.toggle('co-loc', soBoLocTrongModal > 0);

    if (the.length === 0) {
      khungActive.hidden = true;
      return;
    }

    khungActive.hidden = false;
    dsActiveTags.innerHTML = the
      .map(
        (item) => `
        <button type="button" class="active-tag" data-xoa="${item.loai}">
          <span>${escapeHtml(item.nhan)}</span>
          <span aria-hidden="true">×</span>
        </button>
      `
      )
      .join('');

    dsActiveTags.querySelectorAll('.active-tag').forEach((btn) => {
      btn.addEventListener('click', () => {
        const loai = btn.dataset.xoa;
        if (loai === 'q') {
          trangThai.q = '';
          oTimGame.value = '';
        } else if (loai === 'genres') {
          trangThai.genres = [];
          trangThai.match = 'any';
        } else if (loai === 'years') {
          trangThai.years = [];
        } else if (loai === 'publishers') {
          trangThai.publishers = [];
        } else if (loai === 'letter') {
          trangThai.letter = '';
          veDaiChuCai();
        } else if (loai === 'sort') {
          trangThai.sort = '';
        }
        capNhatPillNhanh();
        taiDanhSachGame();
      });
    });
  }

  function veDaiChuCai() {
    const text = t();
    const danhSach = [text.allLetters, '0-9', ...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('')];
    daiChuCai.innerHTML = danhSach
      .map((kyTu, i) => {
        const giaTri = i === 0 ? '' : kyTu;
        const dangChon = trangThai.letter === giaTri ? 'dang-chon' : '';
        return `<button type="button" class="nut-chu-cai ${dangChon}" data-chu="${giaTri}">${kyTu}</button>`;
      })
      .join('');

    daiChuCai.querySelectorAll('.nut-chu-cai').forEach((nut) => {
      nut.addEventListener('click', () => {
        trangThai.letter = nut.dataset.chu;
        veDaiChuCai();
        taiDanhSachGame();
      });
    });
  }

  function capNhatPillNhanh() {
    document.querySelectorAll('[data-quick-sort]').forEach((nut) => {
      nut.classList.toggle('dang-chon', trangThai.sort === nut.dataset.quickSort);
    });
    document.querySelectorAll('[data-quick-genre]').forEach((nut) => {
      const ma = nut.dataset.quickGenre;
      nut.classList.toggle('dang-chon', trangThai.genres.includes(ma));
    });
  }

  function veDanhSachGame(games) {
    gamesHienTai = games;
    const text = t();
    const tong = tatCaGame.length || games.length;
    thongTinKetQua.innerHTML = text.countGames(games.length, tong);
    luoiGame.classList.toggle('dang-danh-sach', kieuXem === 'list');

    if (games.length === 0) {
      luoiGame.innerHTML = '';
      hopTrong.hidden = false;
      if (trangThai.sort === 'top') {
        chuTrong.textContent = text.emptyTop;
      } else if (trangThai.sort === 'trending') {
        chuTrong.textContent = text.emptyTrending;
      } else {
        chuTrong.textContent = text.emptyFilter;
      }
      return;
    }

    hopTrong.hidden = true;
    luoiGame.innerHTML = games
      .map((g) => {
        const nhanTheLoai = (g.the_loai || [])
          .slice(0, 3)
          .map((tl) => `<span class="nhan-the-loai">${escapeHtml(tenTheLoai(tl))}</span>`)
          .join('');
        const chiTietUrl = `/pages/game.html?game=${encodeURIComponent(g.slug || g.id)}`;
        const choiNgayUrl = g.ma_chay
          ? `/pages/player.html?game=${encodeURIComponent(g.id)}`
          : '/pages/player.html';
        const anhThe = g.anh_bia
          ? `<img src="${escapeHtml(g.anh_bia)}" alt="${escapeHtml(g.ten)}" loading="lazy">`
          : `<div class="anh-game-mac-dinh">${escapeHtml(g.ten)}</div>`;

        return `
          <article class="the-game" data-slug="${escapeHtml(g.slug || g.id)}">
            <a href="${chiTietUrl}" class="khung-anh-game link-game">
              ${anhThe}
            </a>
            <div class="noi-dung-the-game">
              <div class="the-game-meta">${escapeHtml(g.nha_phat_hanh || '')} · ${escapeHtml(g.nam_phat_hanh || '')}</div>
              <h2 class="the-game-ten">
                <a href="${chiTietUrl}" class="link-game">${escapeHtml(g.ten)}</a>
              </h2>
              <p class="the-game-mo-ta">${escapeHtml(moTaGame(g))}</p>
              <div class="danh-sach-nhan">${nhanTheLoai}</div>
              <div class="the-game-chan">
                <a href="${choiNgayUrl}" class="nut nut-chinh link-game">${escapeHtml(text.playNow)}</a>
                <a href="${chiTietUrl}" class="nut nut-vien link-game">${escapeHtml(text.details)}</a>
              </div>
            </div>
          </article>
        `;
      })
      .join('');

    luoiGame.querySelectorAll('.link-game').forEach((link) => {
      link.addEventListener('click', () => {
        const slug = link.closest('.the-game')?.dataset.slug;
        const game = games.find((x) => x.slug === slug);
        if (game) luuDaXem(game);
      });
    });
  }

  function veNoiDungModal() {
    const text = t();
    const tuTimTl = timTheLoaiModal.value.trim().toLowerCase();
    const tlLoc = danhSachTheLoai.filter(
      (tl) =>
        tl.ten.toLowerCase().includes(tuTimTl) ||
        tenTheLoai(tl).toLowerCase().includes(tuTimTl) ||
        tl.ma.toLowerCase().includes(tuTimTl)
    );
    dsNutTheLoai.innerHTML = tlLoc
      .map((tl) => {
        const dangChon = nhapModal.genres.includes(tl.ma) ? 'dang-chon' : '';
        return `
          <button type="button" class="nut-loc-item ${dangChon}" data-ma="${escapeHtml(tl.ma)}">
            <span>${escapeHtml(tenTheLoai(tl))}</span>
            <small>${tl.so_game}</small>
          </button>
        `;
      })
      .join('');

    dsNutTheLoai.querySelectorAll('.nut-loc-item').forEach((btn) => {
      btn.addEventListener('click', () => {
        const ma = btn.dataset.ma;
        nhapModal.genres = nhapModal.genres.includes(ma)
          ? nhapModal.genres.filter((x) => x !== ma)
          : [...nhapModal.genres, ma];
        veNoiDungModal();
      });
    });

    congTacMatch.checked = nhapModal.match === 'any';
    moTaMatch.textContent = nhapModal.match === 'any' ? text.modalMatchAny : text.modalMatchAll;

    const tuTimNam = timNamModal.value.trim();
    const namLoc = danhSachNam.filter((y) => String(y).includes(tuTimNam));
    dsNutNam.innerHTML = namLoc
      .map((nam) => {
        const strNam = String(nam);
        const dangChon = nhapModal.years.includes(strNam) ? 'dang-chon' : '';
        return `<button type="button" class="nut-loc-item ${dangChon}" data-nam="${strNam}">${strNam}</button>`;
      })
      .join('');

    dsNutNam.querySelectorAll('.nut-loc-item').forEach((btn) => {
      btn.addEventListener('click', () => {
        const nam = btn.dataset.nam;
        nhapModal.years = nhapModal.years.includes(nam)
          ? nhapModal.years.filter((x) => x !== nam)
          : [...nhapModal.years, nam];
        veNoiDungModal();
      });
    });

    dsNutNph.innerHTML = danhSachNph
      .map((nph) => {
        const dangChon = nhapModal.publishers.includes(nph) ? 'dang-chon' : '';
        return `<button type="button" class="nut-loc-item ${dangChon}" data-nph="${escapeHtml(nph)}">${escapeHtml(nph)}</button>`;
      })
      .join('');

    dsNutNph.querySelectorAll('.nut-loc-item').forEach((btn) => {
      btn.addEventListener('click', () => {
        const nph = btn.dataset.nph;
        nhapModal.publishers = nhapModal.publishers.includes(nph)
          ? nhapModal.publishers.filter((x) => x !== nph)
          : [...nhapModal.publishers, nph];
        veNoiDungModal();
      });
    });

    dsNutSapXep.querySelectorAll('.nut-loc-item').forEach((btn) => {
      btn.classList.toggle('dang-chon', nhapModal.sort === btn.dataset.sort);
    });

    document.getElementById('dem-chon-the-loai').textContent = text.selectedCount(nhapModal.genres.length);
    document.getElementById('dem-chon-nam').textContent = text.selectedCount(nhapModal.years.length);
    document.getElementById('dem-chon-nph').textContent = text.selectedCount(nhapModal.publishers.length);
  }

  function moModal() {
    nhapModal = saoChepTrangThai();
    timTheLoaiModal.value = '';
    timNamModal.value = '';
    veNoiDungModal();
    nenModal.classList.add('dang-mo');
    nenModal.setAttribute('aria-hidden', 'false');
  }

  function dongModal() {
    nenModal.classList.remove('dang-mo');
    nenModal.setAttribute('aria-hidden', 'true');
  }

  async function taiDanhSachGame() {
    dongBoUrl();
    veActiveFilters();
    capNhatPillNhanh();

    const params = new URLSearchParams();
    if (trangThai.q.trim()) params.set('q', trangThai.q.trim());
    if (trangThai.genres.length > 0) params.set('genre', trangThai.genres.join(','));
    if (trangThai.match === 'all' && trangThai.genres.length > 1) params.set('match', 'all');
    if (trangThai.years.length > 0) params.set('year', trangThai.years.join(','));
    if (trangThai.publishers.length > 0) params.set('publisher', trangThai.publishers.join(','));
    if (trangThai.letter) params.set('letter', trangThai.letter);
    if (trangThai.sort) params.set('sort', trangThai.sort);

    const urlApi = params.toString() ? `/api/games?${params.toString()}` : '/api/games';

    try {
      thongTinKetQua.textContent = t().loading;
      const res = await fetch(urlApi);
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.loi || 'Lỗi tải game');
      veDanhSachGame(data.games);
    } catch (err) {
      luoiGame.innerHTML = '';
      hopTrong.hidden = false;
      chuTrong.textContent = 'Không kết nối được tới máy chủ để tải danh sách game.';
      thongTinKetQua.textContent = 'Lỗi tải dữ liệu';
      console.error(err);
    }
  }

  async function taiDuLieuNen() {
    try {
      const [resTl, resAll] = await Promise.all([
        fetch('/api/games/the-loai'),
        fetch('/api/games'),
      ]);
      const dataTl = await resTl.json();
      const dataAll = await resAll.json();

      if (dataTl.ok) {
        danhSachTheLoai = dataTl.the_loai;
        const ganSo = (ma, idEl) => {
          const tl = danhSachTheLoai.find((x) => x.ma === ma);
          const el = document.getElementById(idEl);
          if (tl && el) el.textContent = tl.so_game;
        };
        ganSo('multiplayer', 'so-multiplayer');
        ganSo('action', 'so-action');
        ganSo('rpg', 'so-rpg');
      }

      if (dataAll.ok) {
        tatCaGame = dataAll.games;
        danhSachNam = [...new Set(tatCaGame.map((g) => g.nam_phat_hanh).filter(Boolean))].sort((a, b) => b - a);
        danhSachNph = [...new Set(tatCaGame.map((g) => g.nha_phat_hanh).filter(Boolean))].sort();
      }
    } catch (err) {
      console.error('Lỗi tải dữ liệu nền:', err);
    }
  }

  function xoaTatCaBoLoc() {
    trangThai.q = '';
    trangThai.genres = [];
    trangThai.match = 'any';
    trangThai.years = [];
    trangThai.publishers = [];
    trangThai.letter = '';
    trangThai.sort = '';
    oTimGame.value = '';
    veDaiChuCai();
    taiDanhSachGame();
  }

  oTimGame.value = trangThai.q;
  oTimGame.addEventListener('input', () => {
    clearTimeout(boDemGoPhim);
    boDemGoPhim = setTimeout(() => {
      trangThai.q = oTimGame.value;
      taiDanhSachGame();
    }, 200);
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === '/' && document.activeElement.tagName !== 'INPUT') {
      e.preventDefault();
      oTimGame.focus();
    }
    if (e.key === 'Escape' && nenModal.classList.contains('dang-mo')) {
      dongModal();
    }
  });

  document.querySelectorAll('[data-quick-sort]').forEach((nut) => {
    nut.addEventListener('click', () => {
      const kieu = nut.dataset.quickSort;
      trangThai.sort = trangThai.sort === kieu ? '' : kieu;
      taiDanhSachGame();
    });
  });

  document.querySelectorAll('[data-quick-genre]').forEach((nut) => {
    nut.addEventListener('click', () => {
      const ma = nut.dataset.quickGenre;
      trangThai.genres = trangThai.genres.includes(ma)
        ? trangThai.genres.filter((x) => x !== ma)
        : [...trangThai.genres, ma];
      taiDanhSachGame();
    });
  });

  nutNgauNhien.addEventListener('click', () => {
    if (tatCaGame.length === 0) return;
    const g = tatCaGame[Math.floor(Math.random() * tatCaGame.length)];
    luuDaXem(g);
    window.location.href = `/pages/game.html?game=${encodeURIComponent(g.slug)}`;
  });

  nutXemLuoi.addEventListener('click', () => {
    kieuXem = 'grid';
    nutXemLuoi.classList.add('dang-chon');
    nutXemDanhSach.classList.remove('dang-chon');
    luoiGame.classList.remove('dang-danh-sach');
  });
  nutXemDanhSach.addEventListener('click', () => {
    kieuXem = 'list';
    nutXemDanhSach.classList.add('dang-chon');
    nutXemLuoi.classList.remove('dang-chon');
    luoiGame.classList.add('dang-danh-sach');
  });

  nutMoBoLoc.addEventListener('click', moModal);
  nutDongModal.addEventListener('click', dongModal);
  nutHuyModal.addEventListener('click', dongModal);
  nenModal.addEventListener('click', (e) => {
    if (e.target === nenModal) dongModal();
  });

  timTheLoaiModal.addEventListener('input', veNoiDungModal);
  timNamModal.addEventListener('input', veNoiDungModal);
  congTacMatch.addEventListener('change', () => {
    nhapModal.match = congTacMatch.checked ? 'any' : 'all';
    veNoiDungModal();
  });

  dsNutSapXep.querySelectorAll('.nut-loc-item').forEach((btn) => {
    btn.addEventListener('click', () => {
      nhapModal.sort = btn.dataset.sort;
      veNoiDungModal();
    });
  });

  nutDatLaiModal.addEventListener('click', () => {
    nhapModal = { genres: [], match: 'any', years: [], publishers: [], sort: '' };
    veNoiDungModal();
  });

  nutApDungModal.addEventListener('click', () => {
    trangThai.genres = [...nhapModal.genres];
    trangThai.match = nhapModal.match;
    trangThai.years = [...nhapModal.years];
    trangThai.publishers = [...nhapModal.publishers];
    trangThai.sort = nhapModal.sort;
    dongModal();
    taiDanhSachGame();
  });

  nutXoaTatCa.addEventListener('click', xoaTatCaBoLoc);
  nutDatLai.addEventListener('click', xoaTatCaBoLoc);
  nutXoaGanDay.addEventListener('click', () => {
    localStorage.removeItem(KHOA_GAN_DAY);
    veGanDay();
  });

  // Khi bấm lá cờ đổi ngôn ngữ trên navbar -> cập nhật ngay toàn bộ trang Thư viện
  window.addEventListener('playnow:lang', (e) => {
    lang = e.detail || 'vi';
    apDungChuTinhTheoNgonNgu();
    veDaiChuCai();
    veActiveFilters();
    veDanhSachGame(gamesHienTai);
    if (nenModal.classList.contains('dang-mo') && nhapModal) veNoiDungModal();
  });

  apDungChuTinhTheoNgonNgu();
  veDaiChuCai();
  veGanDay();
  taiDuLieuNen().then(() => taiDanhSachGame());
})();
