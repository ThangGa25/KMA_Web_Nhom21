// NHẬT KÝ HỆ THỐNG: ghi các sự kiện quan trọng vào bảng nhat_ky để admin tra cứu (giám sát, điều tra sự cố).
// Ghi nhật ký KHÔNG được làm hỏng việc chính: lỗi khi ghi thì chỉ in ra màn hình, không ném lỗi.
const db = require('../db/pool');

// mucDo: 'thong_tin' | 'canh_bao' | 'loi'
async function ghi(hanhDong, { mucDo = 'thong_tin', nguoiDungId = null, ip = null, chiTiet = {} } = {}) {
  try {
    const chuoiChiTiet = JSON.stringify(chiTiet).slice(0, 1000);
    await db.query(
      'INSERT INTO nhat_ky (muc_do, hanh_dong, nguoi_dung_id, ip, chi_tiet) VALUES (?, ?, ?, ?, ?)',
      [mucDo, hanhDong, nguoiDungId, ip, chuoiChiTiet]
    );
  } catch (err) {
    console.error('[Nhật ký] Không ghi được:', err.message);
  }
}

module.exports = { ghi };
