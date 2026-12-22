// MÃ GHÉP máy chủ (dùng 1 lần): chuỗi base64url của { trungTam, maMay, ma } để admin chép sang PC máy chủ
// (npm run host-agent -- --ghep <mã>). Agent giải mã bằng host-agent/ghep.js (cùng định dạng, có test khớp 2 phía).
//
// Mã KHÔNG chứa khóa máy: `ma` là token ngẫu nhiên 1 lần. CSDL chỉ giữ sha256(token), hạn 15 phút, dùng được đúng 1 lần.
// Agent đổi token lấy khóa thật qua POST /api/may-chu/doi-ma-ghep; khóa được XOAY ngay lúc đổi nên khóa hiện cho admin
// (dành cho máy chủ trình duyệt) không còn dùng được khi đã ghép máy Windows. Chép nhầm / lộ mã đã dùng hoặc hết hạn = vô hại.
const crypto = require('crypto');
const config = require('../config');
const db = require('../db/pool');
const thongBao = require('./thong-bao');

const HAN_PHUT = 15;
const bam = (chuoi) => crypto.createHash('sha256').update(chuoi).digest('hex');

// Cấp mã mới cho máy: thu hồi mọi mã cũ của máy (kể cả chưa dùng). Trả chuỗi maGhep.
async function taoMaGhep(maMay) {
  const ma = crypto.randomBytes(24).toString('base64url');
  await db.giaoDich(async (kn) => {
    await kn.query('DELETE FROM may_chu_ma_ghep WHERE may_chu_id = ?', [maMay]);
    await kn.query(
      'INSERT INTO may_chu_ma_ghep (may_chu_id, ma_bam, het_han) VALUES (?, ?, NOW() + INTERVAL ? MINUTE)',
      [maMay, bam(ma), HAN_PHUT]
    );
  });
  const trungTam = config.diaChiCongKhai.replace(/\/+$/, '');
  return Buffer.from(JSON.stringify({ trungTam, maMay, ma })).toString('base64url');
}

// Đổi mã lấy khóa. Trả khóa mới hoặc null (mã sai / sai máy / hết hạn / đã dùng: không phân biệt, để không cho dò).
async function doiMaLayKhoa(maMay, ma) {
  const id = Number(maMay);
  if (!Number.isInteger(id) || id < 1 || typeof ma !== 'string' || !/^[A-Za-z0-9_-]{20,100}$/.test(ma)) return null;
  const khoa = crypto.randomBytes(32).toString('base64url');
  const ok = await db.giaoDich(async (kn) => {
    // Đánh dấu đã dùng bằng UPDATE có điều kiện: 10 yêu cầu đồng thời thì đúng 1 yêu cầu thấy affectedRows = 1
    const [kq] = await kn.query(
      'UPDATE may_chu_ma_ghep SET da_dung_luc = NOW() WHERE may_chu_id = ? AND ma_bam = ? AND da_dung_luc IS NULL AND het_han > NOW()',
      [id, bam(ma)]
    );
    if (!kq.affectedRows) return false;
    await kn.query('UPDATE may_chu SET khoa_bam = ? WHERE id = ?', [bam(khoa), id]);
    return true;
  });
  if (!ok) return null;
  thongBao.ngatMayChu(id); // kết nối đang mở bằng khóa cũ bị ngắt
  return khoa;
}

module.exports = { taoMaGhep, doiMaLayKhoa, HAN_PHUT };
