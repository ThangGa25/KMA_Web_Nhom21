// Trang Thư viện game (/pages/games.html): lọc đầy đủ (thể loại, năm, nhà phát hành, chữ cái, tìm kiếm, sắp xếp).
// Người làm: Thắng
(function () {
  const KHOA_GAN_DAY = 'playnow_recent_games';
  const oTimGame = document.getElementById('o-tim-game');
  const daiChuCai = document.getElementById('dai-chu-cai');
  const nutMoBoLoc = document.getElementById('nut-mo-bo-loc');
  const demBoLoc = document.getElementById('dem-bo-loc');
  const nutXemLuoi = document.getElementById('xem-luoi');
  const nutXemDanhSach = document.getElementById('xem-danh-sach');
  const thongTinKetQua = document.getElementById('thong-tin-ket-qua');
  const tomTatThuVien = document.getElementById('tom-tat-thu-vien');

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

  // Phần tử trong bảng Modal Game Filters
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

  // Đọc trạng thái ban đầu từ thanh địa chỉ URL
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

  // Bản nháp trong modal (chỉ áp dụng khi bấm "Áp dụng bộ lọc")
  let nhapModal = null;

  let tatCaGame = [];
  let danhSachTheLoai = [];
  let danhSachNam = [];
  let danhSachNph = [];
  let kieuXem = 'grid';
  let boDemGoPhim = null;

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

  // ===== ĐÃ XEM GẦN ĐÂY (localStorage) =====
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
        <a href="/pages/game.html?game=${encodeURIComponent(g.slug)}" class="the-gan-day" data-slug="${escapeHtml(g.slug)}">
          <img src="${escapeHtml(g.anh_bia)}" alt="${escapeHtml(g.ten)}">
          <span>${escapeHtml(g.ten)}</span>
        </a>
      `
      )
      .join('');
  }

  // ===== ĐỒNG BỘ URL & ACTIVE FILTERS =====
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

  function veActiveFilters() {
    const the = [];

    if (trangThai.q.trim()) {
      the.push({ loai: 'q', nhan: `Từ khóa: "${trangThai.q.trim()}"` });
    }
    if (trangThai.genres.length > 0) {
      const kieu = trangThai.match === 'all' && trangThai.genres.length > 1 ? ' · Khớp tất cả' : '';
      the.push({ loai: 'genres', nhan: `Thể loại (${trangThai.genres.length}${kieu})` });
    }
    if (trangThai.years.length > 0) {
      the.push({ loai: 'years', nhan: `Năm: ${trangThai.years.join(', ')}` });
    }
    if (trangThai.publishers.length > 0) {
      the.push({ loai: 'publishers', nhan: `Nhà phát hành (${trangThai.publishers.length})` });
    }
    if (trangThai.letter) {
      the.push({ loai: 'letter', nhan: `Chữ cái: ${trangThai.letter}` });
    }
    if (trangThai.sort) {
      const tenSort = {
        trending: 'Thịnh hành',
        top: 'Đánh giá cao',
        newest: 'Mới nhất',
        az: 'Tên A → Z',
      }[trangThai.sort];
      the.push({ loai: 'sort', nhan: `Sắp xếp: ${tenSort || trangThai.sort}` });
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
        (t) => `
        <button type="button" class="active-tag" data-xoa="${t.loai}">
          <span>${escapeHtml(t.nhan)}</span>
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

  // ===== DẢI LỌC THEO CHỮ CÁI A-Z =====
  function veDaiChuCai() {
    const danhSach = ['Tất cả', '0-9', ...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('')];
    daiChuCai.innerHTML = danhSach
      .map((kyTu) => {
        const giaTri = kyTu === 'Tất cả' ? '' : kyTu;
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

  // ===== CẬP NHẬT HÀNG PILL LỌC NHANH =====
  function capNhatPillNhanh() {
    document.querySelectorAll('[data-quick-sort]').forEach((nut) => {
      nut.classList.toggle('dang-chon', trangThai.sort === nut.dataset.quickSort);
    });
    document.querySelectorAll('[data-quick-genre]').forEach((nut) => {
      const ma = nut.dataset.quickGenre;
      nut.classList.toggle('dang-chon', trangThai.genres.includes(ma));
    });
  }

  // ===== VẼ LƯỚI / DANH SÁCH GAME =====
  function veDanhSachGame(games) {
    const tong = tatCaGame.length || games.length;
    thongTinKetQua.innerHTML = `<b>${games.length}</b> / ${tong} game`;
    luoiGame.classList.toggle('dang-danh-sach', kieuXem === 'list');

    if (games.length === 0) {
      luoiGame.innerHTML = '';
      hopTrong.hidden = false;
      chuTrong.textContent = 'Không có tựa game nào khớp với bộ lọc hiện tại.';
      return;
    }

    hopTrong.hidden = true;
    luoiGame.innerHTML = games
      .map((g) => {
        const nhanTheLoai = (g.the_loai || [])
          .slice(0, 3)
          .map((tl) => `<span class="nhan-the-loai">${escapeHtml(tl.ten)}</span>`)
          .join('');
        const chiTietUrl = `/pages/game.html?game=${encodeURIComponent(g.slug)}`;
        const choiNgayUrl = `/pages/player.html?game=${encodeURIComponent(g.slug)}`;

        return `
          <article class="the-game" data-slug="${escapeHtml(g.slug)}">
            <a href="${chiTietUrl}" class="khung-anh-game link-game">
              <img src="${escapeHtml(g.anh_bia)}" alt="${escapeHtml(g.ten)}" loading="lazy">
              <span class="diem-game">★ ${Number(g.diem_danh_gia).toFixed(1)}</span>
            </a>
            <div class="noi-dung-the-game">
              <div class="the-game-meta">${escapeHtml(g.nha_phat_hanh || 'Miễn phí')} · ${escapeHtml(g.nam_phat_hanh || '')}</div>
              <h2 class="the-game-ten">
                <a href="${chiTietUrl}" class="link-game">${escapeHtml(g.ten)}</a>
              </h2>
              <p class="the-game-mo-ta">${escapeHtml(g.mo_ta || '')}</p>
              <div class="danh-sach-nhan">${nhanTheLoai}</div>
              <div class="the-game-chan">
                <a href="${chiTietUrl}" class="nut nut-vien link-game">Chi tiết ›</a>
                <a href="${choiNgayUrl}" class="nut nut-chinh link-game">Chơi ngay →</a>
              </div>
            </div>
          </article>
        `;
      })
      .join('');

    // Lưu lịch sử Đã xem gần đây khi bấm vào thẻ game
    luoiGame.querySelectorAll('.link-game').forEach((link) => {
      link.addEventListener('click', () => {
        const slug = link.closest('.the-game')?.dataset.slug;
        const game = games.find((x) => x.slug === slug);
        if (game) luuDaXem(game);
      });
    });
  }

  // ===== MODAL GAME FILTERS =====
  function veNoiDungModal() {
    // 1. Thể loại
    const tuTimTl = timTheLoaiModal.value.trim().toLowerCase();
    const tlLoc = danhSachTheLoai.filter(
      (t) => t.ten.toLowerCase().includes(tuTimTl) || t.ma.toLowerCase().includes(tuTimTl)
    );
    dsNutTheLoai.innerHTML = tlLoc
      .map((tl) => {
        const dangChon = nhapModal.genres.includes(tl.ma) ? 'dang-chon' : '';
        return `
          <button type="button" class="nut-loc-item ${dangChon}" data-ma="${escapeHtml(tl.ma)}">
            <span>${escapeHtml(tl.ten)}</span>
            <small>${tl.so_game}</small>
          </button>
        `;
      })
      .join('');

    dsNutTheLoai.querySelectorAll('.nut-loc-item').forEach((btn) => {
      btn.addEventListener('click', () => {
        const ma = btn.dataset.ma;
        if (nhapModal.genres.includes(ma)) {
          nhapModal.genres = nhapModal.genres.filter((x) => x !== ma);
        } else {
          nhapModal.genres.push(ma);
        }
        veNoiDungModal();
      });
    });

    // Công tắc Match ALL / Match ANY (checked = ANY, unchecked = ALL hoặc ngược lại rõ nghĩa)
    congTacMatch.checked = nhapModal.match === 'any';
    moTaMatch.textContent =
      nhapModal.match === 'any'
        ? 'Khớp BẤT KỲ thể loại đã chọn'
        : 'Phải khớp TẤT CẢ thể loại đã chọn';

    // 2. Năm phát hành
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
        if (nhapModal.years.includes(nam)) {
          nhapModal.years = nhapModal.years.filter((x) => x !== nam);
        } else {
          nhapModal.years.push(nam);
        }
        veNoiDungModal();
      });
    });

    // 3. Nhà phát hành
    dsNutNph.innerHTML = danhSachNph
      .map((nph) => {
        const dangChon = nhapModal.publishers.includes(nph) ? 'dang-chon' : '';
        return `<button type="button" class="nut-loc-item ${dangChon}" data-nph="${escapeHtml(nph)}">${escapeHtml(nph)}</button>`;
      })
      .join('');

    dsNutNph.querySelectorAll('.nut-loc-item').forEach((btn) => {
      btn.addEventListener('click', () => {
        const nph = btn.dataset.nph;
        if (nhapModal.publishers.includes(nph)) {
          nhapModal.publishers = nhapModal.publishers.filter((x) => x !== nph);
        } else {
          nhapModal.publishers.push(nph);
        }
        veNoiDungModal();
      });
    });

    // 4. Sắp xếp
    dsNutSapXep.querySelectorAll('.nut-loc-item').forEach((btn) => {
      btn.classList.toggle('dang-chon', nhapModal.sort === btn.dataset.sort);
    });

    // Cập nhật số lượng đã chọn ở tiêu đề mỗi ô
    document.getElementById('dem-chon-the-loai').textContent =
      nhapModal.genres.length > 0 ? `Đã chọn ${nhapModal.genres.length}` : '';
    document.getElementById('dem-chon-nam').textContent =
      nhapModal.years.length > 0 ? `Đã chọn ${nhapModal.years.length}` : '';
    document.getElementById('dem-chon-nph').textContent =
      nhapModal.publishers.length > 0 ? `Đã chọn ${nhapModal.publishers.length}` : '';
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

  // ===== TẢI DỮ LIỆU TỪ API =====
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
      thongTinKetQua.textContent = 'Đang tải...';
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
          const tl = danhSachTheLoai.find((t) => t.ma === ma);
          const el = document.getElementById(idEl);
          if (tl && el) el.textContent = tl.so_game;
        };
        ganSo('multiplayer', 'so-multiplayer');
        ganSo('action', 'so-action');
        ganSo('rpg', 'so-rpg');
      }

      if (dataAll.ok) {
        tatCaGame = dataAll.games;
        tomTatThuVien.textContent = `${tatCaGame.length} tựa game miễn phí · Chơi ngay qua LAN · Không cần cài đặt`;
        // Tự rút danh sách năm và nhà phát hành có thật từ CSDL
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

  // ===== SỰ KIỆN TƯƠNG TÁC =====
  oTimGame.value = trangThai.q;
  oTimGame.addEventListener('input', () => {
    clearTimeout(boDemGoPhim);
    boDemGoPhim = setTimeout(() => {
      trangThai.q = oTimGame.value;
      taiDanhSachGame();
    }, 200);
  });

  // Phím tắt "/" để nhảy nhanh vào ô tìm kiếm (khi chưa đứng trong ô nhập khác)
  document.addEventListener('keydown', (e) => {
    if (e.key === '/' && document.activeElement.tagName !== 'INPUT') {
      e.preventDefault();
      oTimGame.focus();
    }
    if (e.key === 'Escape' && nenModal.classList.contains('dang-mo')) {
      dongModal();
    }
  });

  // Nút pill lọc nhanh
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
      if (trangThai.genres.includes(ma)) {
        trangThai.genres = trangThai.genres.filter((x) => x !== ma);
      } else {
        trangThai.genres = [...trangThai.genres, ma];
      }
      taiDanhSachGame();
    });
  });

  nutNgauNhien.addEventListener('click', () => {
    if (tatCaGame.length === 0) return;
    const g = tatCaGame[Math.floor(Math.random() * tatCaGame.length)];
    luuDaXem(g);
    window.location.href = `/pages/game.html?game=${encodeURIComponent(g.slug)}`;
  });

  // Đổi kiểu hiển thị Lưới / Danh sách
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

  // Modal Game Filters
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

  // Khởi tạo ban đầu
  veDaiChuCai();
  veGanDay();
  taiDuLieuNen().then(() => taiDanhSachGame());
})();
