// LỊCH SỬ & THỐNG KÊ CỦA CHÍNH NGƯỜI ĐANG ĐĂNG NHẬP (/api/toi/...)
// Mọi câu SQL đều có "WHERE nguoi_dung_id = <người đang đăng nhập>" -> không xem được của người khác.
const db = require('../db/pool');
const kiemTra = require('../utils/kiem-tra');

// GET /api/toi/phien?trang=
async function lichSuPhien(req, res) {
  const { trang, soDong, boQua } = kiemTra.phanTrang(req.query);
  const [{ tong }] = await db.query('SELECT COUNT(*) AS tong FROM phien_choi WHERE nguoi_dung_id = ?', [req.nguoiDung.id]);
  const dong = await db.query(
    `SELECT p.id, p.trang_thai, p.vao_hang_luc, p.bat_dau_luc, p.ket_thuc_luc, p.so_giay_tinh_tien, p.ly_do_ket_thuc,
            g.ten AS ten_game, mc.ten AS ten_may_chu
     FROM phien_choi p JOIN game g ON g.id = p.game_id LEFT JOIN may_chu mc ON mc.id = p.may_chu_id
     WHERE p.nguoi_dung_id = ? ORDER BY p.id DESC LIMIT ? OFFSET ?`,
    [req.nguoiDung.id, soDong, boQua]
  );
  res.json({ phien: dong, tong, trang, soDong });
}

// GET /api/toi/so-cai?trang= – lịch sử cộng/trừ giờ chơi
async function soCai(req, res) {
  const { trang, soDong, boQua } = kiemTra.phanTrang(req.query);
  const [{ tong }] = await db.query('SELECT COUNT(*) AS tong FROM so_cai_gio WHERE nguoi_dung_id = ?', [req.nguoiDung.id]);
  const dong = await db.query(
    `SELECT id, loai, so_giay, so_du_sau, ghi_chu, tao_luc FROM so_cai_gio
     WHERE nguoi_dung_id = ? ORDER BY id DESC LIMIT ? OFFSET ?`,
    [req.nguoiDung.id, soDong, boQua]
  );
  res.json({ soCai: dong, tong, trang, soDong });
}

// GET /api/toi/don-hang?trang=
async function donHang(req, res) {
  const { trang, soDong, boQua } = kiemTra.phanTrang(req.query);
  const [{ tong }] = await db.query('SELECT COUNT(*) AS tong FROM don_hang WHERE nguoi_dung_id = ?', [req.nguoiDung.id]);
  const dong = await db.query(
    `SELECT ma_don, ten_goi, so_phut, so_tien, trang_thai, cong_thanh_toan, tao_luc, thanh_toan_luc, can_xem_xet FROM don_hang
     WHERE nguoi_dung_id = ? ORDER BY id DESC LIMIT ? OFFSET ?`,
    [req.nguoiDung.id, soDong, boQua]
  );
  // Chỉ cờ boolean "đang chờ kiểm tra" (không trả ghi chú nội bộ của admin)
  res.json({ donHang: dong.map(({ can_xem_xet: co, ...d }) => ({ ...d, canXemXet: Boolean(co) })), tong, trang, soDong });
}

// GET /api/toi/thong-ke – tổng quan cho trang tài khoản
async function thongKe(req, res) {
  const id = req.nguoiDung.id;
  const tongQuan = await db.mot(
    `SELECT COUNT(*) AS so_phien, COALESCE(SUM(so_giay_tinh_tien), 0) AS tong_giay
     FROM phien_choi WHERE nguoi_dung_id = ? AND trang_thai IN ('ket_thuc', 'loi') AND so_giay_tinh_tien > 0`,
    [id]
  );
  const topGame = await db.query(
    `SELECT g.id, g.ten, COUNT(*) AS so_phien, SUM(p.so_giay_tinh_tien) AS tong_giay
     FROM phien_choi p JOIN game g ON g.id = p.game_id
     WHERE p.nguoi_dung_id = ? AND p.so_giay_tinh_tien > 0
     GROUP BY g.id, g.ten ORDER BY tong_giay DESC LIMIT 5`,
    [id]
  );
  // Giờ chơi 7 ngày gần nhất (theo ngày giờ Việt Nam, UTC+7)
  const theoNgay = await db.query(
    `SELECT DATE_FORMAT(DATE_ADD(ket_thuc_luc, INTERVAL 7 HOUR), '%Y-%m-%d') AS ngay, SUM(so_giay_tinh_tien) AS tong_giay
     FROM phien_choi WHERE nguoi_dung_id = ? AND so_giay_tinh_tien > 0 AND ket_thuc_luc >= NOW() - INTERVAL 7 DAY
     GROUP BY ngay ORDER BY ngay`,
    [id]
  );
  const nd = await db.mot('SELECT so_du_giay FROM nguoi_dung WHERE id = ?', [id]);
  res.json({
    soDuGiay: nd.so_du_giay,
    soPhien: tongQuan.so_phien,
    tongGiayDaChoi: Number(tongQuan.tong_giay),
    topGame: topGame.map((g) => ({ id: g.id, ten: g.ten, soPhien: g.so_phien, tongGiay: Number(g.tong_giay) })),
    theoNgay: theoNgay.map((d) => ({ ngay: d.ngay, tongGiay: Number(d.tong_giay) })),
  });
}

module.exports = { lichSuPhien, soCai, donHang, thongKe };
