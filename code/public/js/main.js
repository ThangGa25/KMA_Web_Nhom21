// Menu dùng chung mọi trang. Người làm: Thắng (menu). Kiểm tra đăng nhập: Phúc, nằm trong auth.js

// Tô sáng mục menu ứng với trang đang mở.
// Ví dụ đang ở /pages/games.html thì link "Thư viện game" được thêm class "dang-mo" (CSS tô xanh).
const duongDanHienTai = window.location.pathname;
const thamSoHienTai = window.location.search;

document.querySelectorAll('.menu > a').forEach((link) => {
  const laTrangChu = link.pathname === '/' &&
    (duongDanHienTai === '/' || duongDanHienTai === '/index.html');
  const khopDuongDan = link.pathname === duongDanHienTai && link.search === thamSoHienTai;

  if (khopDuongDan || laTrangChu) {
    link.classList.add('dang-mo');
  }
});

// ===== MENU THỂ LOẠI XỔ XUỐNG =====
const hopTheLoai = document.getElementById('hop-the-loai');
const nutTheLoai = document.getElementById('nut-the-loai');
const bangTheLoai = document.getElementById('bang-the-loai');
const oLocTheLoai = document.getElementById('loc-the-loai');

if (hopTheLoai && nutTheLoai && bangTheLoai) {
  function dongBangTheLoai() {
    bangTheLoai.hidden = true;
    nutTheLoai.classList.remove('dang-mo');
    nutTheLoai.setAttribute('aria-expanded', 'false');
  }

  nutTheLoai.addEventListener('click', (e) => {
    e.stopPropagation();
    const seMo = bangTheLoai.hidden;
    bangTheLoai.hidden = !seMo;
    nutTheLoai.classList.toggle('dang-mo', seMo);
    nutTheLoai.setAttribute('aria-expanded', String(seMo));
    if (seMo && oLocTheLoai) {
      setTimeout(() => oLocTheLoai.focus(), 50);
    }
  });

  document.addEventListener('click', (e) => {
    if (!hopTheLoai.contains(e.target)) dongBangTheLoai();
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !bangTheLoai.hidden) dongBangTheLoai();
  });

  // Lọc nhanh thể loại khi gõ vào ô "Tìm thể loại..."
  if (oLocTheLoai) {
    oLocTheLoai.addEventListener('input', () => {
      const tu = oLocTheLoai.value.trim().toLowerCase();
      bangTheLoai.querySelectorAll('.nhom-the-loai').forEach((nhom) => {
        let coMucKhop = false;
        nhom.querySelectorAll('.muc-the-loai').forEach((muc) => {
          const khop = muc.textContent.toLowerCase().includes(tu);
          muc.hidden = !khop;
          if (khop) coMucKhop = true;
        });
        nhom.hidden = !coMucKhop;
      });
    });
  }
}

// ===== DỮ LIỆU GAME TỪ API (DÙNG CHO TÌM KIẾM NỔI VÀ XÚC SẮC; CÓ DỰ PHÒNG 5 GAME) =====
let danhSachGame = [
  { slug: 'genshin-impact', ten: 'Genshin Impact', theLoai: 'Action RPG', anh: '/img/genshin.jpg', moTa: 'Khám phá thế giới mở Teyvat rộng lớn, chiến đấu nguyên tố mượt mà.' },
  { slug: 'honkai-star-rail', ten: 'Honkai: Star Rail', theLoai: 'Turn-based RPG', anh: '/img/hsr.jpg', moTa: 'Du hành ngân hà trên đội tàu Astral Express, đồ họa anime sắc nét.' },
  { slug: 'wuthering-waves', ten: 'Wuthering Waves', theLoai: 'Action RPG', anh: '/img/wuthering_waves.jpg', moTa: 'Nhập vai hành động tốc độ cao trong thế giới hậu tận thế.' },
  { slug: 'valorant', ten: 'VALORANT', theLoai: 'Bắn súng 5v5 FPS', anh: '/img/valorant.jpg', moTa: 'Đấu súng chiến thuật kết hợp kỹ năng đặc vụ kịch tính.' },
  { slug: 'counter-strike-2', ten: 'Counter-Strike 2', theLoai: 'Bắn súng FPS', anh: '/img/cs2.jpg', moTa: 'Tựa game bắn súng chiến thuật kinh điển trên nền Source 2.' }
];

// Tải toàn bộ danh sách game thật từ SQLite để hộp tìm kiếm & nút xúc sắc có đủ 10 game
fetch('/api/games')
  .then((res) => (res.ok ? res.json() : null))
  .then((data) => {
    if (data?.ok && Array.isArray(data.games) && data.games.length > 0) {
      danhSachGame = data.games.map((g) => ({
        slug: g.slug,
        ten: g.ten,
        theLoai: (g.the_loai || []).map((t) => t.ten).join(' · '),
        anh: g.anh_bia,
        moTa: g.mo_ta || '',
      }));
    }
  })
  .catch(() => {
    // Nếu mất kết nối tạm thời thì giữ 5 game dự phòng ở trên
  });

// ===== SHOWCASE GAME TRÊN TRANG CHỦ =====
const hopShowcase = document.getElementById('showcase');
let hamChuyenSlide = null;
let viTriSlideHienTai = 0;

if (hopShowcase) {
  const cacSlide = hopShowcase.querySelectorAll('.showcase-slide');
  const hopCham = document.getElementById('showcase-cham');
  const btnTruoc = document.getElementById('btn-truoc');
  const btnSau = document.getElementById('btn-sau');

  cacSlide.forEach((_, chiSo) => {
    const cham = document.createElement('button');
    cham.type = 'button';
    cham.ariaLabel = `Xem game số ${chiSo + 1}`;
    cham.addEventListener('click', () => chuyenSlide(chiSo));
    hopCham.appendChild(cham);
  });

  const cacCham = hopCham.querySelectorAll('button');

  function chuyenSlide(viTriMoi) {
    cacSlide[viTriSlideHienTai].classList.remove('dang-hien');
    cacCham[viTriSlideHienTai].classList.remove('dang-mo');

    viTriSlideHienTai = (viTriMoi + cacSlide.length) % cacSlide.length;

    cacSlide[viTriSlideHienTai].classList.add('dang-hien');
    cacCham[viTriSlideHienTai].classList.add('dang-mo');
  }

  hamChuyenSlide = chuyenSlide;
  cacCham[0].classList.add('dang-mo');

  btnTruoc.addEventListener('click', () => chuyenSlide(viTriSlideHienTai - 1));
  btnSau.addEventListener('click', () => chuyenSlide(viTriSlideHienTai + 1));

  setInterval(() => chuyenSlide(viTriSlideHienTai + 1), 4500);
}

// ===== 1. HỘP TÌM KIẾM NỔI (KHI BẤM KÍNH LÚP) =====
const nutMoTim = document.getElementById('mo-tim-kiem');
const nenMoTim = document.getElementById('nen-mo-tim');
let ngonNguHienTai = localStorage.getItem('playnow_lang') || 'vi';

if (nutMoTim && nenMoTim) {
  const oNhap = document.getElementById('o-nhap-tim-noi');
  const khuPhoBien = document.getElementById('khu-pho-bien');
  const khuKetQua = document.getElementById('khu-ket-qua');
  const demKetQua = document.getElementById('dem-ket-qua');
  const dsKetQua = document.getElementById('danh-sach-ket-qua');
  const chanTim = document.getElementById('tim-noi-chan');
  const linkXemTatCa = document.getElementById('link-xem-tat-ca');

  function moHopTim() {
    nenMoTim.classList.add('dang-mo');
    nenMoTim.setAttribute('aria-hidden', 'false');
    oNhap.focus();
  }

  function dongHopTim() {
    nenMoTim.classList.remove('dang-mo');
    nenMoTim.setAttribute('aria-hidden', 'true');
  }

  function locVaHienThi(tuKhoa) {
    const tu = tuKhoa.trim().toLowerCase();

    if (!tu) {
      khuPhoBien.hidden = false;
      khuKetQua.hidden = true;
      chanTim.hidden = true;
      return;
    }

    const ketQua = danhSachGame.filter((g) =>
      g.ten.toLowerCase().includes(tu) || g.theLoai.toLowerCase().includes(tu)
    );

    khuPhoBien.hidden = true;
    khuKetQua.hidden = false;
    chanTim.hidden = false;
    demKetQua.textContent = ketQua.length;
    linkXemTatCa.href = `/pages/games.html?q=${encodeURIComponent(tuKhoa.trim())}`;

    if (ketQua.length === 0) {
      const chuKhongCo = ngonNguHienTai === 'en' ? 'No matching games found.' : 'Không tìm thấy game phù hợp.';
      dsKetQua.innerHTML = `<p style="color: var(--chu-mo); font-size: 13px; margin: 6px 0;">${chuKhongCo}</p>`;
      return;
    }

    dsKetQua.innerHTML = ketQua.map((g) => `
      <a href="/pages/game.html?game=${encodeURIComponent(g.slug)}" class="ket-qua-muc">
        <img src="${g.anh}" alt="${g.ten}">
        <div class="ket-qua-thong-tin">
          <strong>${g.ten}</strong>
          <span>${g.moTa}</span>
        </div>
        <span class="ket-qua-mui-ten">→</span>
      </a>
    `).join('');
  }

  nutMoTim.addEventListener('click', moHopTim);
  nenMoTim.addEventListener('click', (e) => {
    if (e.target === nenMoTim) dongHopTim();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && nenMoTim.classList.contains('dang-mo')) dongHopTim();
  });
  oNhap.addEventListener('input', () => locVaHienThi(oNhap.value));

  document.querySelectorAll('.tu-khoa-goi-y').forEach((nut) => {
    nut.addEventListener('click', () => {
      oNhap.value = nut.dataset.tu;
      locVaHienThi(oNhap.value);
      oNhap.focus();
    });
  });
}

// ===== 2. NÚT XÚC SẮC: CHỌN NGẪU NHIÊN 1 GAME =====
const nutXucSac = document.getElementById('nut-xuc-sac');
const hopThongBao = document.getElementById('thong-bao-nho');
let boDemAnThongBao = null;

if (nutXucSac) {
  nutXucSac.addEventListener('click', () => {
    // Tạo hiệu ứng xoay con xúc sắc
    nutXucSac.classList.remove('dang-quay');
    void nutXucSac.offsetWidth; // reset animation để bấm nhiều lần vẫn quay
    nutXucSac.classList.add('dang-quay');

    // Chọn ngẫu nhiên 1 game khác game đang hiện trên Showcase
    let chiSoNgauNhien = Math.floor(Math.random() * danhSachGame.length);
    if (danhSachGame.length > 1 && chiSoNgauNhien === viTriSlideHienTai) {
      chiSoNgauNhien = (chiSoNgauNhien + 1) % danhSachGame.length;
    }

    const gameDuocChon = danhSachGame[chiSoNgauNhien];
    if (hamChuyenSlide && chiSoNgauNhien < 5) hamChuyenSlide(chiSoNgauNhien);

    if (hopThongBao) {
      const nhan = ngonNguHienTai === 'en' ? '🎲 Random pick:' : '🎲 Game ngẫu nhiên:';
      hopThongBao.textContent = `${nhan} ${gameDuocChon.ten}`;
      hopThongBao.hidden = false;
      clearTimeout(boDemAnThongBao);
      boDemAnThongBao = setTimeout(() => { hopThongBao.hidden = true; }, 3000);
    }

    // Chuyển sang trang chi tiết của game vừa bốc ngẫu nhiên
    setTimeout(() => {
      window.location.href = `/pages/game.html?game=${encodeURIComponent(gameDuocChon.slug)}`;
    }, 350);
  });
}

// ===== 3. ĐỔI NGÔN NGỮ (TIẾNG VIỆT / ENGLISH) =====
const tuDien = {
  vi: {
    page_title: 'PlayNOW – Cloud Gaming Thế Hệ Mới',
    nav_home: 'Trang chủ',
    nav_games: 'Thư viện game',
    nav_top: 'Top',
    nav_trending: 'Thịnh hành',
    nav_genre: 'Thể loại',
    nav_play: 'Chơi ngay',
    genre_panel_title: 'THỂ LOẠI NỔI BẬT',
    genre_panel_sub: 'Chọn thể loại bạn yêu thích để bắt đầu.',
    genre_show_all: 'Xem tất cả ›',
    genre_search_ph: 'Tìm thể loại...',
    g_action: 'Hành động',
    g_adventure: 'Phiêu lưu',
    g_classic: 'Cổ điển',
    g_strategy: 'Chiến thuật',
    g_fighting: 'Đối kháng',
    g_fps: 'Bắn súng FPS',
    g_multiplayer: 'Nhiều người chơi',
    g_open_world: 'Thế giới mở',
    g_puzzle: 'Giải đố',
    g_racing: 'Đua xe',
    g_rpg: 'Nhập vai RPG',
    g_simulation: 'Mô phỏng',
    g_sports: 'Thể thao',
    g_survival: 'Sinh tồn',
    auth_login: 'Đăng nhập',
    auth_register: 'Đăng ký',
    search_placeholder: 'Tìm game theo tên hoặc thể loại...',
    search_filter: 'Bộ lọc',
    search_popular: '🔥 TÌM KIẾM PHỔ BIẾN',
    search_results: 'Kết quả',
    search_view_all: 'Xem tất cả kết quả →',
    hero_badge: '● STREAM TRỰC TIẾP · KHÔNG CẦN CÀI ĐẶT',
    hero_title: 'CHIẾN GAME<br><span class="chu-noi">ĐỈNH CAO</span> TRÊN WEB',
    hero_desc: 'Biến mọi trình duyệt thành máy chơi game mạnh mẽ. Kết nối phòng stream, trải nghiệm mượt mà 60 FPS ngay trong mạng nội bộ mà không cần tải game.',
    hero_btn_play: 'Vào phòng chơi ngay →',
    hero_btn_library: 'Xem thư viện game',
    stat_fps: 'Hình ảnh mượt mà',
    stat_webrtc: 'Độ trễ cực thấp',
    stat_size: 'Không cần tải về',
    play_now_arrow: 'Chơi ngay →',
    details_arrow: 'Chi tiết ›',
    game1_tag: 'Action RPG · Miễn phí',
    game1_desc: 'Khám phá thế giới mở Teyvat rộng lớn, chiến đấu nguyên tố mượt mà.',
    game2_tag: 'Turn-based RPG · Miễn phí',
    game2_desc: 'Du hành ngân hà trên đội tàu Astral Express, đồ họa anime sắc nét.',
    game3_tag: 'Action RPG · Miễn phí',
    game3_desc: 'Nhập vai hành động tốc độ cao trong thế giới hậu tận thế.',
    game4_tag: 'Bắn súng 5v5 · Miễn phí',
    game4_desc: 'Đấu súng chiến thuật kết hợp kỹ năng đặc vụ kịch tính.',
    game5_tag: 'Bắn súng FPS · Miễn phí',
    game5_desc: 'Tựa game bắn súng chiến thuật kinh điển trên nền Source 2.',
    steps_sub: 'QUY TRÌNH ĐƠN GIẢN',
    steps_title: 'Chơi game chỉ với 3 bước',
    step1_title: 'Chọn tựa game',
    step1_desc: 'Khám phá danh sách game miễn phí trong thư viện, xem mô tả và chọn trò bạn thích.',
    step2_title: 'Nhập mã phòng',
    step2_desc: 'Máy chủ (Host) tạo phòng và gửi mã 6 ký tự. Bạn chỉ cần nhập mã để ghép kết nối.',
    step3_title: 'Bắt đầu chiến',
    step3_desc: 'Video màn hình game truyền trực tiếp về trình duyệt với độ trễ thấp, chơi ngay lập tức.',
    genres_sub: 'KHÁM PHÁ',
    genres_title: 'Thể loại phổ biến',
    genres_view_all: 'Xem tất cả game →',
    genre1_title: 'Hành động',
    genre1_desc: 'Nhịp độ nhanh, kịch tính',
    genre2_title: 'Đua xe',
    genre2_desc: 'Tốc độ cao, phản xạ tốt',
    genre3_title: 'Giải đố',
    genre3_desc: 'Thư giãn, rèn tư duy',
    genre4_title: 'Cổ điển',
    genre4_desc: 'Nhẹ nhàng, dễ chơi',
    footer_team: 'Cloud Gaming Nhóm 21'
  },
  en: {
    page_title: 'PlayNOW – Next-Gen Cloud Gaming',
    nav_home: 'Home',
    nav_games: 'Game Library',
    nav_top: 'Top',
    nav_trending: 'Trending',
    nav_genre: 'Genre',
    nav_play: 'Play Now',
    genre_panel_title: 'FEATURED GENRES',
    genre_panel_sub: 'Hand-picked genres to get you started.',
    genre_show_all: 'Show All ›',
    genre_search_ph: 'Search genres',
    g_action: 'Action',
    g_adventure: 'Adventure',
    g_classic: 'Classic',
    g_strategy: 'Strategy',
    g_fighting: 'Fighting',
    g_fps: 'FPS',
    g_multiplayer: 'Multiplayer',
    g_open_world: 'Open World',
    g_puzzle: 'Puzzle',
    g_racing: 'Racing',
    g_rpg: 'RPG',
    g_simulation: 'Simulation',
    g_sports: 'Sports',
    g_survival: 'Survival',
    auth_login: 'Sign in',
    auth_register: 'Sign up',
    search_placeholder: 'Search games by title or genre...',
    search_filter: 'Filters',
    search_popular: '🔥 POPULAR SEARCHES',
    search_results: 'Results',
    search_view_all: 'View all results →',
    hero_badge: '● LIVE STREAMING · NO INSTALL NEEDED',
    hero_title: 'PLAY <span class="chu-noi">EPIC GAMES</span><br>ON THE WEB',
    hero_desc: 'Turn any browser into a powerful gaming rig. Join a stream room and enjoy smooth 60 FPS over LAN with zero downloads.',
    hero_btn_play: 'Join Room Now →',
    hero_btn_library: 'Browse Library',
    stat_fps: 'Smooth visuals',
    stat_webrtc: 'Ultra-low latency',
    stat_size: 'Zero download',
    play_now_arrow: 'Play Now →',
    details_arrow: 'Details ›',
    game1_tag: 'Action RPG · Free to Play',
    game1_desc: 'Explore the vast open world of Teyvat with seamless elemental combat.',
    game2_tag: 'Turn-based RPG · Free to Play',
    game2_desc: 'Journey across the galaxy aboard the Astral Express in crisp anime style.',
    game3_tag: 'Action RPG · Free to Play',
    game3_desc: 'Fast-paced action combat across a stunning post-apocalyptic world.',
    game4_tag: '5v5 Tactical Shooter · Free to Play',
    game4_desc: 'Precise gunplay paired with unique agent abilities.',
    game5_tag: 'Tactical FPS · Free to Play',
    game5_desc: 'The iconic tactical shooter rebuilt on the Source 2 engine.',
    steps_sub: 'SIMPLE WORKFLOW',
    steps_title: 'Start playing in 3 steps',
    step1_title: 'Pick a game',
    step1_desc: 'Browse free games in the library, read details, and pick your favorite title.',
    step2_title: 'Enter room code',
    step2_desc: 'The Host creates a room and shares a 6-character code. Enter it to connect.',
    step3_title: 'Start playing',
    step3_desc: 'Live game video streams straight to your browser with low latency.',
    genres_sub: 'EXPLORE',
    genres_title: 'Popular Genres',
    genres_view_all: 'View all games →',
    genre1_title: 'Action',
    genre1_desc: 'Fast-paced and thrilling',
    genre2_title: 'Racing',
    genre2_desc: 'High speed, sharp reflexes',
    genre3_title: 'Puzzle',
    genre3_desc: 'Relaxing brain teasers',
    genre4_title: 'Classic',
    genre4_desc: 'Light and easy to play',
    footer_team: 'Cloud Gaming Team 21'
  }
};

const nutNgonNgu = document.getElementById('nut-ngon-ngu');
const menuNgonNgu = document.getElementById('menu-ngon-ngu');
const coHienTai = document.getElementById('co-hien-tai');
const hopNgonNgu = document.getElementById('hop-ngon-ngu');

function apDungNgonNgu(lang) {
  const boTu = tuDien[lang] || tuDien.vi;
  ngonNguHienTai = lang;
  localStorage.setItem('playnow_lang', lang);
  document.documentElement.lang = lang;

  const laTrangChu =
    window.location.pathname === '/' || window.location.pathname === '/index.html';
  if (laTrangChu) {
    document.title = boTu.page_title;
  }

  document.querySelectorAll('[data-i18n]').forEach((el) => {
    const khoa = el.dataset.i18n;
    if (boTu[khoa]) el.textContent = boTu[khoa];
  });
  document.querySelectorAll('[data-i18n-html]').forEach((el) => {
    const khoa = el.dataset.i18nHtml;
    if (boTu[khoa]) el.innerHTML = boTu[khoa];
  });
  document.querySelectorAll('[data-i18n-placeholder]').forEach((el) => {
    const khoa = el.dataset.i18nPlaceholder;
    if (boTu[khoa]) el.placeholder = boTu[khoa];
  });

  // Đổi lá cờ hiển thị trên nút và đánh dấu mục đang chọn trong danh sách
  document.querySelectorAll('.muc-ngon-ngu').forEach((muc) => {
    const dangChon = muc.dataset.lang === lang;
    muc.classList.toggle('dang-chon', dangChon);
    if (dangChon && coHienTai) {
      coHienTai.innerHTML = muc.querySelector('.co-tron').innerHTML;
    }
  });

  // Báo cho các trang con (games.js, game.js) cập nhật lại nội dung theo ngôn ngữ mới
  window.dispatchEvent(new CustomEvent('playnow:lang', { detail: lang }));
}

if (nutNgonNgu && menuNgonNgu) {
  nutNgonNgu.addEventListener('click', (e) => {
    e.stopPropagation();
    const dangMo = !menuNgonNgu.hidden;
    menuNgonNgu.hidden = dangMo;
    nutNgonNgu.setAttribute('aria-expanded', String(!dangMo));
  });

  document.querySelectorAll('.muc-ngon-ngu').forEach((muc) => {
    muc.addEventListener('click', () => {
      apDungNgonNgu(muc.dataset.lang);
      menuNgonNgu.hidden = true;
      nutNgonNgu.setAttribute('aria-expanded', 'false');
    });
  });

  document.addEventListener('click', (e) => {
    if (hopNgonNgu && !hopNgonNgu.contains(e.target)) {
      menuNgonNgu.hidden = true;
      nutNgonNgu.setAttribute('aria-expanded', 'false');
    }
  });
}

// Khôi phục ngôn ngữ đã lưu (mặc định là tiếng Việt)
apDungNgonNgu(ngonNguHienTai);

// ===== 4. ĐỔI CHẾ ĐỘ SÁNG / TỐI =====
const nutCheDo = document.getElementById('nut-che-do');
const cheDoDaLuu = localStorage.getItem('playnow_theme') || 'dark';
if (cheDoDaLuu === 'light') {
  document.documentElement.classList.add('che-do-sang');
}

if (nutCheDo) {
  nutCheDo.addEventListener('click', () => {
    const laSang = document.documentElement.classList.toggle('che-do-sang');
    localStorage.setItem('playnow_theme', laSang ? 'light' : 'dark');
  });
}

// ===== 5. NÚT CUỘN LÊN ĐẦU TRANG =====
const nutLenDau = document.getElementById('nut-len-dau');
if (nutLenDau) {
  window.addEventListener('scroll', () => {
    // Cuộn xuống quá 180px thì hiện nút, ở gần đầu trang thì ẩn đi
    nutLenDau.classList.toggle('hien', window.scrollY > 180);
  });

  nutLenDau.addEventListener('click', () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });
}
