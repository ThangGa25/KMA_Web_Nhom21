// DỮ LIỆU MẪU: tài khoản demo, game, máy chủ, gói giờ, lịch sử 14 ngày để trang quản trị có số liệu thật.
// Chạy tự động khi `npm start` lần đầu (CSDL trống), hoặc chạy tay: npm run db:seed (chỉ nạp khi còn trống).
//
// Lịch sử được tạo ĐÚNG như hệ thống thật làm: mỗi đơn đã thanh toán = 1 dòng sổ cái 'nap',
// mỗi phiên đã chơi = 1 dòng 'tru' -> số dư của mỗi người = tổng sổ cái của người đó (kiểm tra được).
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const db = require('./pool');
const duLieu = require('./du-lieu-mau.json');

// Số ngẫu nhiên "có hạt giống": chạy lại vẫn ra cùng dữ liệu (dễ đối chiếu khi demo)
function taoNgauNhien(hatGiong) {
  let s = hatGiong;
  return () => {
    s = (s * 1103515245 + 12345) % 2147483648;
    return s / 2147483648;
  };
}

function bam(khoa) {
  return crypto.createHash('sha256').update(khoa).digest('hex');
}

const TAI_KHOAN_DEMO = {
  admin: { email: 'admin@cloudgaming.vn', matKhau: 'Admin@2026', hoTen: 'Quản Trị Viên' },
  nguoiChoi: { email: 'nguoichoi@cloudgaming.vn', matKhau: 'Choigame2026', hoTen: 'Người Chơi Demo' },
};

async function napDuLieuMau() {
  const [{ so }] = await db.query('SELECT COUNT(*) AS so FROM nguoi_dung');
  if (so) {
    console.log('[Seed] CSDL đã có dữ liệu, bỏ qua');
    return null;
  }
  const ngauNhien = taoNgauNhien(2026);
  const chon = (mang) => mang[Math.floor(ngauNhien() * mang.length)];
  const bayGio = Date.now();
  const ngayTruoc = (soNgay, gio = 20) => new Date(bayGio - soNgay * 86400000 - (24 - gio) * 3600000);

  return db.giaoDich(async (kn) => {
    // ----- Game -----
    const idGame = {};
    for (const g of duLieu.games) {
      const [kq] = await kn.query('INSERT INTO game SET ?', [{ ...g, anh_bia: `/img/bia/${g.ma_chay}.svg` }]);
      idGame[g.ma_chay] = kq.insertId;
    }

    // ----- Gói giờ -----
    const goi = [];
    for (const g of duLieu.goiGio) {
      const [kq] = await kn.query('INSERT INTO goi_gio SET ?', [g]);
      goi.push({ ...g, id: kq.insertId });
    }

    // ----- Máy chủ -----
    // Khóa máy demo lấy từ .env (DEMO_HOST_KEY) để demo/kiểm thử dễ; máy khác khóa ngẫu nhiên (admin cấp lại trên web)
    const khoaDemo = process.env.DEMO_HOST_KEY || crypto.randomBytes(24).toString('base64url');
    const cacMay = [
      { ten: 'MAY-DEMO-TRINH-DUYET', mo_ta: 'Máy chủ trình duyệt chạy game demo (mở /may-chu.html)', khoa: khoaDemo, trang_thai: 'hoat_dong' },
      { ten: 'PC-LAB-01', mo_ta: 'Core i7-12700, RTX 3060, phòng Lab tầng 3', khoa: crypto.randomBytes(24).toString('base64url'), trang_thai: 'hoat_dong' },
      { ten: 'PC-LAB-02', mo_ta: 'Core i5-12400, RTX 2060, phòng Lab tầng 3', khoa: crypto.randomBytes(24).toString('base64url'), trang_thai: 'bao_tri' },
    ];
    const idMay = [];
    for (const m of cacMay) {
      const [kq] = await kn.query('INSERT INTO may_chu (ten, mo_ta, khoa_bam, trang_thai, online_cuoi) VALUES (?, ?, ?, ?, ?)',
        [m.ten, m.mo_ta, bam(m.khoa), m.trang_thai, ngayTruoc(1)]);
      idMay.push(kq.insertId);
    }
    // Máy chủ trình duyệt (#1): game khai kiểu cũ (không có file .exe để gán)
    await kn.query('INSERT INTO may_chu_game (may_chu_id, game_id) VALUES (?, ?)', [idMay[0], idGame['demo-ne-thien-thach']]);
    // 2 máy PC-LAB: GIỐNG HỆT kết quả của quy trình thật (agent quét -> may_chu_exe, admin gán -> may_chu_game_exe + may_chu_game),
    // để trang chi tiết máy, danh sách máy và bộ điều phối cùng thấy một dữ liệu. Chỉ là dữ liệu demo: máy thật ghép vào sẽ quét lại
    // và phải chọn lại file cho khớp PC của nó (dòng gán giữ nguyên, file nào không còn thì báo "không còn trên máy").
    const FILE_EXE = {
      supertuxkart: 'SuperTuxKart\\supertuxkart.exe', '0ad': '0 A.D.\\binaries\\system\\pyrogenesis.exe', xonotic: 'Xonotic\\xonotic.exe',
      mindustry: 'Mindustry\\Mindustry.exe', veloren: 'Veloren\\veloren-voxygen.exe', luanti: 'Luanti\\bin\\luanti.exe',
    };
    const boNenMau = ['h264_nvenc', 'libx264'];
    for (const [i, mayId] of [idMay[1], idMay[2]].entries()) {
      await kn.query('UPDATE may_chu SET ma_hoa = ?, quet_luc = ? WHERE id = ?', [boNenMau[i], ngayTruoc(1), mayId]);
      for (const [ma, file] of Object.entries(FILE_EXE)) {
        const duongDan = `C:\\Games\\${file}`;
        await kn.query('INSERT INTO may_chu_exe (may_chu_id, duong_dan) VALUES (?, ?)', [mayId, duongDan]);
        await kn.query('INSERT INTO may_chu_game_exe (may_chu_id, game_id, duong_dan_exe) VALUES (?, ?, ?)', [mayId, idGame[ma], duongDan]);
        await kn.query('INSERT INTO may_chu_game (may_chu_id, game_id) VALUES (?, ?)', [mayId, idGame[ma]]);
      }
    }

    // ----- Người dùng -----
    const matKhauAdmin = await bcrypt.hash(TAI_KHOAN_DEMO.admin.matKhau, 10);
    await kn.query("INSERT INTO nguoi_dung (email, ho_ten, mat_khau_bam, vai_tro, tao_luc) VALUES (?, ?, ?, 'admin', ?)",
      [TAI_KHOAN_DEMO.admin.email, TAI_KHOAN_DEMO.admin.hoTen, matKhauAdmin, ngayTruoc(30)]);

    const matKhauChung = await bcrypt.hash(TAI_KHOAN_DEMO.nguoiChoi.matKhau, 10);
    const nguoiChoi = [{ email: TAI_KHOAN_DEMO.nguoiChoi.email, hoTen: TAI_KHOAN_DEMO.nguoiChoi.hoTen, tuNgay: 6 }]; // gần đây để biểu đồ "7 ngày qua" có dữ liệu
    duLieu.nguoiChoi.forEach(([hoTen, ten], i) => nguoiChoi.push({ email: `${ten}@gmail.com`, hoTen, tuNgay: 14 - (i % 14) }));

    const gameCoMay = ['supertuxkart', '0ad', 'xonotic', 'mindustry', 'veloren', 'luanti', 'demo-ne-thien-thach'];
    let soDon = 0;
    for (const [i, nc] of nguoiChoi.entries()) {
      const [kq] = await kn.query('INSERT INTO nguoi_dung (email, ho_ten, mat_khau_bam, tao_luc, dang_nhap_cuoi) VALUES (?, ?, ?, ?, ?)',
        [nc.email, nc.hoTen, matKhauChung, ngayTruoc(nc.tuNgay + 1), ngayTruoc(Math.floor(ngauNhien() * 3))]);
      const ndId = kq.insertId;
      let soDu = 0;

      // Mỗi người 1–3 đơn đã thanh toán, rải trong 14 ngày
      const soDonNguoi = i === 0 ? 1 : 1 + Math.floor(ngauNhien() * 3);
      const cacNgay = [];
      for (let d = 0; d < soDonNguoi; d++) {
        const g = i === 0 ? goi[1] : chon(goi);
        const ngay = Math.max(0, nc.tuNgay - d * 4 - Math.floor(ngauNhien() * 3));
        const luc = ngayTruoc(ngay, 9 + Math.floor(ngauNhien() * 12));
        soDon++;
        const maDon = `CG${luc.getTime()}${String(soDon).padStart(4, '0')}`;
        const [don] = await kn.query(
          `INSERT INTO don_hang (ma_don, nguoi_dung_id, goi_gio_id, ten_goi, so_phut, so_tien, trang_thai, cong_thanh_toan,
             ma_giao_dich_cong, tao_luc, thanh_toan_luc) VALUES (?, ?, ?, ?, ?, ?, 'da_thanh_toan', 'mo_phong', ?, ?, ?)`,
          [maDon, ndId, g.id, g.ten, g.so_phut, g.gia_vnd, `MP${luc.getTime()}`, luc, luc]);
        soDu += g.so_phut * 60;
        await kn.query(
          "INSERT INTO so_cai_gio (nguoi_dung_id, loai, so_giay, so_du_sau, don_hang_id, ghi_chu, tao_luc) VALUES (?, 'nap', ?, ?, ?, ?, ?)",
          [ndId, g.so_phut * 60, soDu, don.insertId, `Mua ${g.ten}`, luc]);
        cacNgay.push(ngay);
      }

      // Vài phiên chơi đã kết thúc sau ngày mua đầu tiên
      const soPhien = 2 + Math.floor(ngauNhien() * 4);
      for (let s = 0; s < soPhien && soDu > 600; s++) {
        const ngay = Math.max(0, Math.min(...cacNgay) - 1 - s);
        const batDau = ngayTruoc(ngay, 14 + Math.floor(ngauNhien() * 8));
        const giay = Math.min(soDu - 300, 900 + Math.floor(ngauNhien() * 4800));
        const ketThuc = new Date(batDau.getTime() + giay * 1000);
        const ma = i === 0 && s === 0 ? 'demo-ne-thien-thach' : chon(gameCoMay);
        const may = ma === 'demo-ne-thien-thach' ? idMay[0] : idMay[1];
        const [p] = await kn.query(
          `INSERT INTO phien_choi (nguoi_dung_id, game_id, may_chu_id, trang_thai, vao_hang_luc, cap_may_luc, bat_dau_luc,
             nhip_cuoi_luc, ket_thuc_luc, so_giay_tinh_tien, ly_do_ket_thuc) VALUES (?, ?, ?, 'ket_thuc', ?, ?, ?, ?, ?, ?, 'Người chơi thoát')`,
          [ndId, idGame[ma], may, new Date(batDau.getTime() - 40000), new Date(batDau.getTime() - 15000), batDau, ketThuc, ketThuc, giay]);
        soDu -= giay;
        await kn.query(
          "INSERT INTO so_cai_gio (nguoi_dung_id, loai, so_giay, so_du_sau, phien_choi_id, ghi_chu, tao_luc) VALUES (?, 'tru', ?, ?, ?, ?, ?)",
          [ndId, -giay, soDu, p.insertId, `Phiên chơi #${p.insertId}`, ketThuc]);
      }
      await kn.query('UPDATE nguoi_dung SET so_du_giay = ? WHERE id = ?', [soDu, ndId]);
    }

    // 1 tài khoản bị khóa để thấy trạng thái trên trang quản trị
    await kn.query("UPDATE nguoi_dung SET trang_thai = 'bi_khoa' WHERE email = 'long.phan@gmail.com'");

    // ----- Nhật ký mẫu -----
    const nk = [
      ['host_ket_noi', 'thong_tin', { mayChu: 'PC-LAB-01', soGame: 6 }, 1],
      ['dang_nhap_that_bai', 'canh_bao', { email: 'admin@cloudgaming.vn' }, 2],
      ['host_sai_khoa', 'canh_bao', { maMay: '2' }, 3],
      ['admin_khoa_tai_khoan', 'canh_bao', { nguoiBiTacDong: 'long.phan@gmail.com' }, 4],
    ];
    for (const [hanhDong, mucDo, chiTiet, ngay] of nk) {
      await kn.query('INSERT INTO nhat_ky (thoi_gian, muc_do, hanh_dong, ip, chi_tiet) VALUES (?, ?, ?, ?, ?)',
        [ngayTruoc(ngay, 10), mucDo, hanhDong, '192.168.1.25', JSON.stringify(chiTiet)]);
    }

    console.log('[Seed] Đã nạp dữ liệu mẫu:');
    console.log(`   Admin      : ${TAI_KHOAN_DEMO.admin.email} / ${TAI_KHOAN_DEMO.admin.matKhau}`);
    console.log(`   Người chơi : ${TAI_KHOAN_DEMO.nguoiChoi.email} / ${TAI_KHOAN_DEMO.nguoiChoi.matKhau}`);
    console.log(`   Máy chủ demo (mở /may-chu.html): mã máy ${idMay[0]}, khóa ${process.env.DEMO_HOST_KEY ? '= DEMO_HOST_KEY trong .env' : khoaDemo}`);
    return { idMayDemo: idMay[0], khoaDemo };
  });
}

if (require.main === module) {
  const { chayMigration } = require('./migrate');
  chayMigration()
    .then(napDuLieuMau)
    .then(() => db.dong())
    .catch((err) => {
      console.error('[Seed] Lỗi:', err.message);
      process.exit(1);
    });
}

module.exports = { napDuLieuMau, TAI_KHOAN_DEMO };
