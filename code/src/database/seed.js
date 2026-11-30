// Dữ liệu mẫu (seed) cho bảng the_loai, games và game_the_loai. Người làm: Thắng
// Tác dụng: tự nạp 16 thể loại và 10 game miễn phí kèm thông tin chi tiết, cấu hình và trang chủ.

const DANH_SACH_THE_LOAI = [
  { ma: 'action', ten: 'Hành động' },
  { ma: 'adventure', ten: 'Phiêu lưu' },
  { ma: 'anime', ten: 'Anime' },
  { ma: 'classic', ten: 'Cổ điển' },
  { ma: 'strategy', ten: 'Chiến thuật' },
  { ma: 'fighting', ten: 'Đối kháng' },
  { ma: 'fps', ten: 'Bắn súng FPS' },
  { ma: 'multiplayer', ten: 'Nhiều người chơi' },
  { ma: 'moba', ten: 'MOBA' },
  { ma: 'open-world', ten: 'Thế giới mở' },
  { ma: 'puzzle', ten: 'Giải đố' },
  { ma: 'racing', ten: 'Đua xe' },
  { ma: 'rpg', ten: 'Nhập vai RPG' },
  { ma: 'simulation', ten: 'Mô phỏng' },
  { ma: 'sports', ten: 'Thể thao' },
  { ma: 'survival', ten: 'Sinh tồn' },
];

const DANH_SACH_GAME = [
  {
    slug: 'genshin-impact',
    ten: 'Genshin Impact',
    mo_ta: 'Khám phá thế giới mở Teyvat rộng lớn, chiến đấu nguyên tố mượt mà cùng hàng chục nhân vật.',
    mo_ta_chi_tiet:
      'Bước vào Teyvat — thế giới giả tưởng rộng lớn nơi bảy nguyên tố Phong, Nham, Lôi, Thảo, Thủy, Hỏa, Băng cùng tồn tại và giao hòa. Bạn hóa thân thành Nhà Lữ Hành từ thế giới khác, tỉnh dậy sau giấc ngủ dài và bắt đầu hành trình tìm lại người thân thất lạc giữa những biến cố của bảy quốc gia.\n\nHệ thống chiến đấu dựa trên phản ứng nguyên tố là linh hồn của trò chơi: bạn điều khiển linh hoạt tổ đội 4 nhân vật, kết hợp các đòn đánh Thủy + Hỏa để tạo Bốc Hơi, Băng + Lôi để tạo Siêu Dẫn hay Thảo + Thủy + Lôi để kích hoạt Nở Rộ. Mỗi nhân vật có bộ kỹ năng, vũ khí và câu chuyện riêng biệt.\n\nNgoài cốt truyện chính đầy cảm xúc, người chơi có thể tự do leo núi, bay lượn, giải đố trong các di tích cổ, săn boss thế giới hoặc mời tối đa 3 người bạn vào chế độ Co-op để cùng chinh phục Bí Cảnh.',
    anh_bia: '/img/genshin.jpg',
    nha_phat_hanh: 'HoYoverse',
    nha_phat_trien: 'miHoYo',
    nam_phat_hanh: 2020,
    do_tuoi: '12+',
    dieu_khien: 'Bàn phím & Chuột · Tay cầm',
    che_do_choi: 'Chơi đơn · Co-op tối đa 4 người',
    cua_hang: 'HoYoverse Play',
    trang_chu_url: 'https://genshin.hoyoverse.com',
    cau_hinh_toi_thieu: 'Hệ điều hành: Windows 10 64-bit | Vi xử lý: Intel Core i5 hoặc tương đương | Bộ nhớ: 8 GB RAM | Đồ họa: NVIDIA GT 1030 | Dung lượng: 70 GB trống',
    the_loai: ['action', 'adventure', 'anime', 'open-world', 'rpg'],
  },
  {
    slug: 'honkai-star-rail',
    ten: 'Honkai: Star Rail',
    mo_ta: 'Du hành ngân hà trên đội tàu Astral Express, chiến đấu theo lượt đậm chất chiến thuật.',
    mo_ta_chi_tiet:
      'Honkai: Star Rail đưa bạn lên chuyến tàu Astral Express xuyên qua các vì sao để khám phá những thế giới mang bản sắc hoàn toàn khác biệt, từ hành tinh băng giá Jarilo-VI, tàu tiên hạm Xianzhou Luofu cho tới vùng đất mộng mơ Penacony.\n\nTrò chơi sử dụng lối đánh theo lượt dễ tiếp cận nhưng đòi hỏi tính toán kỹ lưỡng: mỗi kẻ địch đều có điểm yếu thuộc tính riêng, buộc bạn phải sắp xếp đội hình 4 nhân vật theo các Vận Mệnh như Hủy Diệt, Săn Bắn, Hòa Hợp hay Trù Phú để phá vỡ thanh sức bền và tung Tuyệt Kỹ đúng thời điểm.\n\nBên cạnh mạch truyện khoa học viễn tưởng hài hước mà sâu lắng, game còn có nhiều chế độ thử thách dài hơi như Vũ Trụ Mô Phỏng và Sảnh Đường Lãng Quên cho phép người chơi thử nghiệm vô số cách phối trang bị.',
    anh_bia: '/img/hsr.jpg',
    nha_phat_hanh: 'HoYoverse',
    nha_phat_trien: 'miHoYo',
    nam_phat_hanh: 2023,
    do_tuoi: '12+',
    dieu_khien: 'Bàn phím & Chuột · Tay cầm',
    che_do_choi: 'Chơi đơn',
    cua_hang: 'HoYoverse Play',
    trang_chu_url: 'https://hsr.hoyoverse.com',
    cau_hinh_toi_thieu: 'Hệ điều hành: Windows 10 64-bit | Vi xử lý: Intel Core i3 | Bộ nhớ: 6 GB RAM | Đồ họa: NVIDIA GTX 650 | Dung lượng: 30 GB trống',
    the_loai: ['anime', 'rpg', 'strategy'],
  },
  {
    slug: 'wuthering-waves',
    ten: 'Wuthering Waves',
    mo_ta: 'Nhập vai hành động tốc độ cao trong thế giới hậu tận thế với hệ thống phản đòn đã tay.',
    mo_ta_chi_tiet:
      'Lấy bối cảnh thế giới Solaris-3 đang hồi sinh sau đại thảm họa Lament, Wuthering Waves cho phép bạn vào vai Rover — người thức tỉnh không còn ký ức, đồng hành cùng các Resonator để tìm lại quá khứ và giải mã những hiện tượng dị thường.\n\nĐiểm sáng nổi bật của trò chơi là nhịp độ chiến đấu cực nhanh và mượt: chạy trên vách đá dựng đứng, móc dây đu trên không, né đòn hoàn hảo để làm chậm thời gian và căn nhịp phản đòn (Parry) trực diện vào chiêu thức của trùm.\n\nHệ thống Echo độc đáo cho phép bạn thu phục dư âm của hầu hết quái vật gặp trên đường, gắn vào nhân vật để tăng chỉ số và triệu hồi chính con quái đó tung kỹ năng giữa trận đấu.',
    anh_bia: '/img/wuthering_waves.jpg',
    nha_phat_hanh: 'Kuro Games',
    nha_phat_trien: 'Kuro Games',
    nam_phat_hanh: 2024,
    do_tuoi: '12+',
    dieu_khien: 'Bàn phím & Chuột · Tay cầm',
    che_do_choi: 'Chơi đơn · Co-op tối đa 3 người',
    cua_hang: 'Kuro Games',
    trang_chu_url: 'https://wutheringwaves.kurogames.com',
    cau_hinh_toi_thieu: 'Hệ điều hành: Windows 10 64-bit | Vi xử lý: Intel Core i5 Gen 9 | Bộ nhớ: 16 GB RAM | Đồ họa: NVIDIA GTX 1060 | Dung lượng: 30 GB trống',
    the_loai: ['action', 'anime', 'open-world', 'rpg'],
  },
  {
    slug: 'valorant',
    ten: 'VALORANT',
    mo_ta: 'Đấu súng chiến thuật 5v5 kết hợp kỹ năng đặc vụ kịch tính và đòi hỏi phản xạ chuẩn xác.',
    mo_ta_chi_tiet:
      'VALORANT là tựa game bắn súng chiến thuật góc nhìn thứ nhất 5 đấu 5 do Riot Games phát triển, nơi kỹ năng ngắm bắn chuẩn xác song hành cùng tư duy phối hợp đội hình.\n\nMỗi trận đấu chuẩn gồm hai phe Tấn công và Phòng thủ xoay quanh việc đặt hoặc gỡ Spike qua tối đa 25 vòng. Người chơi lựa chọn các Đặc Vụ (Agent) thuộc 4 vai trò Đối Đầu, Kiểm Soát, Khởi Tranh và Hộ Vệ — mỗi người mang bộ chiêu thức tạo khói, làm choáng, do thám hay hồi máu hỗ trợ giao tranh.\n\nHệ thống vũ khí có độ giật rõ rệt và kinh tế mua sắm từng vòng đấu khiến mọi quyết định tiết kiệm tiền, ép góc hay giữ vị trí đều ảnh hưởng trực tiếp tới cục diện trận đấu.',
    anh_bia: '/img/valorant.jpg',
    nha_phat_hanh: 'Riot Games',
    nha_phat_trien: 'Riot Games',
    nam_phat_hanh: 2020,
    do_tuoi: '16+',
    dieu_khien: 'Bàn phím & Chuột',
    che_do_choi: 'Nhiều người chơi (5v5)',
    cua_hang: 'Riot Client',
    trang_chu_url: 'https://playvalorant.com',
    cau_hinh_toi_thieu: 'Hệ điều hành: Windows 10 64-bit | Vi xử lý: Intel Core 2 Duo E8400 | Bộ nhớ: 4 GB RAM | Đồ họa: Intel HD 4000 | Dung lượng: 28 GB trống',
    the_loai: ['action', 'fps', 'multiplayer', 'strategy'],
  },
  {
    slug: 'counter-strike-2',
    ten: 'Counter-Strike 2',
    mo_ta: 'Tựa game bắn súng chiến thuật kinh điển trên nền đồ họa Source 2 với khói động chân thực.',
    mo_ta_chi_tiet:
      'Counter-Strike 2 là bước nâng cấp kỹ thuật lớn nhất trong lịch sử dòng game Counter-Strike, được xây dựng lại toàn bộ trên nền tảng Source 2 với ánh sáng, vật liệu và hiệu ứng vật lý sắc nét.\n\nCơ chế sub-tick hoàn toàn mới giúp máy chủ ghi nhận chính xác khoảnh khắc bạn bóp cò, di chuyển hay ném lựu đạn bất kể nhịp tick truyền thống. Đặc biệt, lựu đạn khói giờ đây là vật thể 3D tương tác trực tiếp với môi trường: đạn bắn xuyên qua có thể xé tan làn khói trong thoáng chốc, còn lựu đạn nổ sẽ thổi bay khói tạm thời.\n\nTất cả các bản đồ huyền thoại như Dust II, Mirage, Inferno hay Overpass đều được làm mới, giữ trọn lối chơi đấu trí đặt bom kinh điển giữa phe T và CT.',
    anh_bia: '/img/cs2.jpg',
    nha_phat_hanh: 'Valve',
    nha_phat_trien: 'Valve',
    nam_phat_hanh: 2023,
    do_tuoi: '18+',
    dieu_khien: 'Bàn phím & Chuột',
    che_do_choi: 'Nhiều người chơi (5v5)',
    cua_hang: 'Steam',
    trang_chu_url: 'https://store.steampowered.com/app/730',
    cau_hinh_toi_thieu: 'Hệ điều hành: Windows 10 64-bit | Vi xử lý: CPU 4 luồng Intel Core i5-750 | Bộ nhớ: 8 GB RAM | Đồ họa: GPU 1 GB hỗ trợ DX11 | Dung lượng: 85 GB trống',
    the_loai: ['action', 'classic', 'fps', 'multiplayer'],
  },
  {
    slug: 'dota-2',
    ten: 'Dota 2',
    mo_ta: 'Đấu trường MOBA 5v5 kinh điển với hơn 120 tướng và chiều sâu chiến thuật gần như vô hạn.',
    mo_ta_chi_tiet:
      'Dota 2 là đấu trường trực tuyến 5v5 miễn phí nổi tiếng với tính cạnh tranh cao và toàn bộ hơn 120 vị tướng đều được mở khóa sẵn cho mọi người chơi ngay từ trận đầu tiên.\n\nHai đội Radiant và Dire đối đầu trên bản đồ đối xứng rộng lớn với mục tiêu phá hủy Thánh Tích (Ancient) đối phương. Mỗi trận đấu là bài toán chiến thuật đa tầng: từ khâu cấm chọn tướng, kiểm soát tài nguyên rừng, deny lính, cắm mắt kiểm soát bản đồ cho đến những pha giao tranh tranh giành Khiên Bất Tử của Roshan.\n\nKho trang bị đa dạng cùng các hiệu ứng kích hoạt chủ động giúp ngay cả những tướng hỗ trợ vẫn có thể xoay chuyển cục diện trận đấu vào phút chót.',
    anh_bia: '/img/dota2.jpg',
    nha_phat_hanh: 'Valve',
    nha_phat_trien: 'Valve',
    nam_phat_hanh: 2013,
    do_tuoi: '12+',
    dieu_khien: 'Bàn phím & Chuột',
    che_do_choi: 'Nhiều người chơi (5v5)',
    cua_hang: 'Steam',
    trang_chu_url: 'https://store.steampowered.com/app/570',
    cau_hinh_toi_thieu: 'Hệ điều hành: Windows 10 | Vi xử lý: Dual Core Intel / AMD 2.8 GHz | Bộ nhớ: 4 GB RAM | Đồ họa: GeForce 8600 / 9600GT | Dung lượng: 60 GB trống',
    the_loai: ['moba', 'multiplayer', 'strategy'],
  },
  {
    slug: 'sky-children-of-the-light',
    ten: 'Sky: Children of the Light',
    mo_ta: 'Phiêu lưu thư giãn giữa những vương quốc trên mây, bay lượn và kết bạn khắp thế giới.',
    mo_ta_chi_tiet:
      'Được tạo nên bởi đội ngũ đứng sau tuyệt phẩm Journey, Sky: Children of the Light là chuyến phiêu lưu giàu chất thơ đưa bạn bay qua bảy vương quốc trên tầng mây để đưa các vì sao lạc lối trở về chòm sao của họ.\n\nTrò chơi hoàn toàn không có giao tranh thắng thua căng thẳng. Thay vào đó, trải nghiệm tập trung vào cảm giác tự do sải cánh giữa biển mây, giải những câu đố ánh sáng nhẹ nhàng, thu thập trang phục, học các điệu nhảy và hòa tấu nhạc cụ cùng người chơi khác.\n\nTính năng tương tác xã hội tinh tế cho phép bạn thắp nến làm quen, nắm tay bạn đồng hành vượt qua những cơn bão gió ở Eden và chia sẻ khoảnh khắc ấm áp.',
    anh_bia: '/img/sky.jpg',
    nha_phat_hanh: 'thatgamecompany',
    nha_phat_trien: 'thatgamecompany',
    nam_phat_hanh: 2019,
    do_tuoi: '7+',
    dieu_khien: 'Bàn phím & Chuột · Tay cầm',
    che_do_choi: 'Nhiều người chơi · Co-op thư giãn',
    cua_hang: 'Steam',
    trang_chu_url: 'https://store.steampowered.com/app/2325290',
    cau_hinh_toi_thieu: 'Hệ điều hành: Windows 10 64-bit | Vi xử lý: Intel Core i5-6400 | Bộ nhớ: 8 GB RAM | Đồ họa: NVIDIA GTX 1030 | Dung lượng: 5 GB trống',
    the_loai: ['adventure', 'multiplayer', 'open-world', 'puzzle'],
  },
  {
    slug: 'dead-or-alive-xtreme-venus-vacation',
    ten: 'DEAD OR ALIVE Xtreme Venus Vacation',
    mo_ta: 'Kỳ nghỉ thư giãn trên hòn đảo thiên đường cùng giải đấu bóng chuyền bãi biển sôi động.',
    mo_ta_chi_tiet:
      'Chào mừng bạn tới Quần đảo Venus đầy nắng gió trong DEAD OR ALIVE Xtreme Venus Vacation — tựa game mô phỏng nghỉ dưỡng và thể thao bãi biển miễn phí của KOEI TECMO GAMES.\n\nBạn vào vai người quản lý đồng hành cùng các cô gái trong chuỗi sự kiện bóng chuyền bãi biển theo mùa. Người chơi xây dựng chiến thuật chuyền – đập bóng, chọn trang phục, nâng cấp chỉ số kỹ năng và tham gia các giải đấu xếp hạng để mở khóa vật phẩm mới.\n\nNgoài những trận đấu bóng chuyền kịch tính, trò chơi còn nổi bật với chế độ chụp ảnh phong cảnh biển nhiệt đới và nhiều hoạt động giải trí nhẹ nhàng hàng ngày.',
    anh_bia: '/img/dead_or_alive.jpg',
    nha_phat_hanh: 'KOEI TECMO',
    nha_phat_trien: 'KOEI TECMO GAMES',
    nam_phat_hanh: 2019,
    do_tuoi: '16+',
    dieu_khien: 'Chuột · Bàn phím',
    che_do_choi: 'Chơi đơn',
    cua_hang: 'Steam',
    trang_chu_url: 'https://store.steampowered.com/app/958260',
    cau_hinh_toi_thieu: 'Hệ điều hành: Windows 10 64-bit | Vi xử lý: Intel Core i5 | Bộ nhớ: 8 GB RAM | Đồ họa: NVIDIA GTX 770 | Dung lượng: 10 GB trống',
    the_loai: ['anime', 'simulation', 'sports'],
  },
  {
    slug: 'umamusume-pretty-derby',
    ten: 'Umamusume: Pretty Derby',
    mo_ta: 'Huấn luyện các cô gái ngựa tài năng, lập chiến thuật tập luyện để chinh phục đường đua.',
    mo_ta_chi_tiet:
      'Trong Umamusume: Pretty Derby, bạn trở thành huấn luyện viên tại Học viện Tracen danh giá với nhiệm vụ dẫn dắt các Umamusume chinh phục chuỗi giải đua đỉnh cao.\n\nLối chơi kết hợp giữa mô phỏng huấn luyện dạng roguelite và quản lý chỉ số: qua mỗi lượt tập luyện Tốc độ, Sức bền, Sức mạnh, Gan dạ và Trí tuệ, bạn phải cân đối thể lực tránh chấn thương đồng thời mở khóa kỹ năng đặc biệt từ các Thẻ Hỗ Trợ (Support Card).\n\nKhi bước vào ngày thi đấu chính thức, cuộc đua 3D diễn ra căng thẳng với nhiều chiến thuật bứt tốc khác nhau, khép lại bằng màn trình diễn âm nhạc Winning Live rực rỡ dành cho nhà vô địch.',
    anh_bia: '/img/umamusume.jpg',
    nha_phat_hanh: 'Cygames',
    nha_phat_trien: 'Cygames',
    nam_phat_hanh: 2021,
    do_tuoi: '12+',
    dieu_khien: 'Chuột · Bàn phím',
    che_do_choi: 'Chơi đơn · Đấu hạng online',
    cua_hang: 'Trang chủ chính thức',
    trang_chu_url: 'https://umamusume.com',
    cau_hinh_toi_thieu: 'Hệ điều hành: Windows 10 64-bit | Vi xử lý: Intel Core i3-4360 | Bộ nhớ: 8 GB RAM | Đồ họa: NVIDIA GTX 750 | Dung lượng: 15 GB trống',
    the_loai: ['anime', 'racing', 'simulation', 'sports'],
  },
  {
    slug: 'doki-doki-literature-club',
    ten: 'Doki Doki Literature Club!',
    mo_ta: 'Tiểu thuyết tương tác tưởng chừng nhẹ nhàng tại câu lạc bộ văn học với nhiều cú ngoặt bất ngờ.',
    mo_ta_chi_tiet:
      'Bạn vào vai một nam sinh trung học miễn cưỡng tham gia Câu lạc bộ Văn học cùng cô bạn thuở nhỏ Sayori và làm quen với ba thành viên cá tính khác là Yuri, Natsuki và hội trưởng Monika.\n\nMỗi ngày sau giờ học, bạn trò chuyện cùng các thành viên và tham gia trò chơi nhỏ ghép từ viết thơ để chinh phục cảm tình của nhân vật mình thích. Tùy theo lựa chọn từ ngữ, mạch truyện và phản ứng của từng người sẽ rẽ sang những hướng khác nhau.\n\nẨn sau vẻ ngoài tươi sáng đậm chất anime là một câu chuyện tâm lý đầy bất ngờ phá vỡ ranh giới giữa trò chơi và người điều khiển. Khuyến cáo đọc kỹ lưu ý độ tuổi trước khi trải nghiệm.',
    anh_bia: '/img/Doki-Doki.jpg',
    nha_phat_hanh: 'Team Salvato',
    nha_phat_trien: 'Team Salvato',
    nam_phat_hanh: 2017,
    do_tuoi: '16+',
    dieu_khien: 'Chuột · Bàn phím',
    che_do_choi: 'Chơi đơn',
    cua_hang: 'Steam',
    trang_chu_url: 'https://store.steampowered.com/app/698780',
    cau_hinh_toi_thieu: 'Hệ điều hành: Windows 7 trở lên | Vi xử lý: 1.8 GHz Dual-Core | Bộ nhớ: 4 GB RAM | Đồ họa: Card đồ họa tích hợp | Dung lượng: 1 GB trống',
    the_loai: ['anime', 'classic', 'puzzle', 'simulation'],
  },
];

/**
 * Nạp dữ liệu mẫu nếu bảng games đang trống, và đồng bộ thông tin chi tiết
 * cho các bản ghi game mẫu có sẵn trên máy đã chạy migration trước đó.
 */
function napDuLieuMau(db) {
  const { soGame } = db.prepare('SELECT COUNT(*) AS soGame FROM games').get();

  const themTheLoai = db.prepare('INSERT OR IGNORE INTO the_loai (ma, ten) VALUES (?, ?)');
  const timTheLoaiId = db.prepare('SELECT id FROM the_loai WHERE ma = ?');
  const themGame = db.prepare(`
    INSERT OR IGNORE INTO games
      (slug, ten, mo_ta, anh_bia, nha_phat_hanh, nam_phat_hanh, cau_hinh_toi_thieu,
       nha_phat_trien, do_tuoi, dieu_khien, che_do_choi, cua_hang, trang_chu_url, mo_ta_chi_tiet)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const capNhatChiTiet = db.prepare(`
    UPDATE games
    SET ten = ?,
        mo_ta = ?,
        cau_hinh_toi_thieu = ?,
        nha_phat_trien = ?,
        do_tuoi = ?,
        dieu_khien = ?,
        che_do_choi = ?,
        cua_hang = ?,
        trang_chu_url = ?,
        mo_ta_chi_tiet = ?
    WHERE slug = ?
  `);
  const doiSlugCuDoa = db.prepare(`
    UPDATE games SET slug = 'dead-or-alive-xtreme-venus-vacation' WHERE slug = 'dead-or-alive-6'
  `);
  const xoaLienKetGame = db.prepare('DELETE FROM game_the_loai WHERE game_id = ?');
  const timGameId = db.prepare('SELECT id FROM games WHERE slug = ?');
  const noiTheLoai = db.prepare('INSERT OR IGNORE INTO game_the_loai (game_id, the_loai_id) VALUES (?, ?)');

  db.transaction(() => {
    if (soGame === 0) {
      for (const tl of DANH_SACH_THE_LOAI) {
        themTheLoai.run(tl.ma, tl.ten);
      }

      for (const g of DANH_SACH_GAME) {
        themGame.run(
          g.slug,
          g.ten,
          g.mo_ta,
          g.anh_bia,
          g.nha_phat_hanh,
          g.nam_phat_hanh,
          g.cau_hinh_toi_thieu,
          g.nha_phat_trien,
          g.do_tuoi,
          g.dieu_khien,
          g.che_do_choi,
          g.cua_hang,
          g.trang_chu_url,
          g.mo_ta_chi_tiet
        );
        const dongGame = timGameId.get(g.slug);
        if (!dongGame) continue;

        for (const maTl of g.the_loai) {
          const dongTl = timTheLoaiId.get(maTl);
          if (dongTl) noiTheLoai.run(dongGame.id, dongTl.id);
        }
      }
      console.log(`[CSDL] Đã nạp dữ liệu mẫu: ${DANH_SACH_THE_LOAI.length} thể loại, ${DANH_SACH_GAME.length} game`);
      return;
    }

    // Chuyển bản ghi DOA cũ (nếu có) sang DEAD OR ALIVE Xtreme Venus Vacation
    const daDoiDoa = doiSlugCuDoa.run().changes > 0;

    // Đồng bộ thông tin chi tiết cho dữ liệu mẫu sẵn có
    for (const g of DANH_SACH_GAME) {
      capNhatChiTiet.run(
        g.ten,
        g.mo_ta,
        g.cau_hinh_toi_thieu,
        g.nha_phat_trien,
        g.do_tuoi,
        g.dieu_khien,
        g.che_do_choi,
        g.cua_hang,
        g.trang_chu_url,
        g.mo_ta_chi_tiet,
        g.slug
      );
    }

    if (daDoiDoa) {
      const dongDoa = timGameId.get('dead-or-alive-xtreme-venus-vacation');
      if (dongDoa) {
        xoaLienKetGame.run(dongDoa.id);
        for (const maTl of ['anime', 'simulation', 'sports']) {
          const dongTl = timTheLoaiId.get(maTl);
          if (dongTl) noiTheLoai.run(dongDoa.id, dongTl.id);
        }
      }
    }
  })();
}

module.exports = { napDuLieuMau };

if (require.main === module) {
  const db = require('./db');
  napDuLieuMau(db);
}
