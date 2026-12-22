// TÍNH GIỜ CHƠI: kết thúc phiên và trừ số dư.
//
// Quy tắc (PRD BR-01, GD-03):
//   - Chỉ tính thời gian ở trạng thái dang_choi, theo GIÂY, từ bat_dau_luc đến lúc kết thúc.
//   - Không trừ quá số dư (số dư không bao giờ âm).
//   - Trừ giờ + ghi sổ cái + đóng phiên nằm trong 1 TRANSACTION, có khóa dòng (FOR UPDATE):
//     2 yêu cầu kết thúc cùng lúc (người chơi bấm Thoát đúng lúc hết giờ) thì chỉ 1 cái trừ tiền.
//   - Sổ cái có UNIQUE(phien_choi_id): kể cả code sai, CSDL cũng không cho trừ 2 lần 1 phiên.
const db = require('../db/pool');

const TRANG_THAI_DANG_MO = ['cho_may', 'dang_khoi_dong', 'dang_choi'];

// tuyChon: { trangThai: 'ket_thuc' | 'huy' | 'loi', lyDo, dungNhipCuoi (server sập: tính đến nhịp giám sát cuối) }
// Trả về { phien, soGiayTru, soDuSau } hoặc null nếu phiên đã kết thúc từ trước.
async function ketThucPhien(phienId, { trangThai = 'ket_thuc', lyDo = '', dungNhipCuoi = false } = {}) {
  return db.giaoDich(async (kn) => {
    const [dongPhien] = await kn.query(
      `SELECT id, nguoi_dung_id, game_id, may_chu_id, trang_thai, bat_dau_luc,
              GREATEST(0, TIMESTAMPDIFF(SECOND, bat_dau_luc, ${dungNhipCuoi ? 'COALESCE(nhip_cuoi_luc, bat_dau_luc)' : 'NOW()'})) AS da_choi
       FROM phien_choi WHERE id = ? FOR UPDATE`,
      [phienId]
    );
    const phien = dongPhien[0];
    if (!phien || !TRANG_THAI_DANG_MO.includes(phien.trang_thai)) return null;

    const [dongNd] = await kn.query('SELECT so_du_giay FROM nguoi_dung WHERE id = ? FOR UPDATE', [phien.nguoi_dung_id]);
    const soDu = dongNd[0].so_du_giay;
    const soGiayTru = phien.trang_thai === 'dang_choi' ? Math.min(Number(phien.da_choi) || 0, soDu) : 0;
    const soDuSau = soDu - soGiayTru;
    // Trạng thái cuối quyết định từ dòng ĐÃ KHÓA (không tin dữ liệu đọc trước đó, có thể đã cũ):
    // phiên chưa từng vào dang_choi mà bị đóng "bình thường" -> 'huy' (chưa chơi giây nào), không phải 'ket_thuc'
    const trangThaiCuoi = trangThai === 'ket_thuc' && phien.trang_thai !== 'dang_choi' ? 'huy' : trangThai;
    phien.trangThaiCuoi = trangThaiCuoi;

    await kn.query(
      `UPDATE phien_choi SET trang_thai = ?, ket_thuc_luc = ${dungNhipCuoi ? 'COALESCE(nhip_cuoi_luc, NOW())' : 'NOW()'},
              so_giay_tinh_tien = ?, ly_do_ket_thuc = ? WHERE id = ?`,
      [trangThaiCuoi, soGiayTru, String(lyDo).slice(0, 100), phienId]
    );
    if (soGiayTru > 0) {
      await kn.query('UPDATE nguoi_dung SET so_du_giay = ? WHERE id = ?', [soDuSau, phien.nguoi_dung_id]);
      await kn.query(
        `INSERT INTO so_cai_gio (nguoi_dung_id, loai, so_giay, so_du_sau, phien_choi_id, ghi_chu)
         VALUES (?, 'tru', ?, ?, ?, ?)`,
        [phien.nguoi_dung_id, -soGiayTru, soDuSau, phienId, `Phiên chơi #${phienId}`]
      );
    }
    return { phien, soGiayTru, soDuSau };
  });
}

module.exports = { ketThucPhien, TRANG_THAI_DANG_MO };
