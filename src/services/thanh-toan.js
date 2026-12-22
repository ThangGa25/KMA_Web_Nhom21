// THANH TOÁN GÓI GIỜ
//
// Luồng (giống VNPay/MoMo ngoài thực tế):
//   1. Người chơi chọn gói -> server tạo đơn 'cho_thanh_toan' -> tạo LINK sang cổng thanh toán, kèm CHỮ KÝ.
//   2. Người chơi trả tiền ở trang của cổng.
//   3. Cổng gửi KẾT QUẢ về server (2 đường: IPN gọi thẳng server-server, và chuyển trình duyệt về trang kết quả).
//   4. Server KIỂM TRA chữ ký + số tiền, rồi mới cộng giờ (1 lần duy nhất).
//
// Vì sao cần chữ ký? Kết quả đi qua trình duyệt người dùng -> họ có thể sửa "thất bại" thành "thành công",
// sửa số tiền. Chữ ký = HMAC-SHA512(khóa bí mật chung, các tham số). Không có khóa thì không ký giả được.
//
// Mã kết quả trả cho cổng (theo kiểu VNPay): 00 ok, 01 không có đơn, 02 đơn đã xử lý, 04 sai số tiền, 97 sai chữ ký
//
// CỔNG SEPAY (chuyển khoản QR, xuLyGiaoDichSepay): SePay báo "tiền đã vào tài khoản" -> bảng quyết định, xét từ trên xuống:
//   tiền ra (không phải 'in') .................................. bo_qua           (không làm gì)
//   không có mã đơn trong nội dung ............................. khong_ro_don     (chỉ ghi nhật ký)
//   từ 2 mã đơn KHÁC NHAU trong nội dung ....................... can_xem_xet      (gắn cờ các đơn chưa trả, KHÔNG cộng giờ)
//   mã không phải đơn sepay ..................................... khong_ro_don
//   đơn đã trả + cùng id giao dịch (SePay gửi lại) ............ trung_giao_dich  (bỏ qua)
//   đơn đã trả + id khác (khách chuyển 2 lần) .................. trung_don        (nhật ký để hoàn tiền)
//   đơn thất bại ................................................ can_xem_xet
//   sai số tiền ................................................. sai_so_tien      (gắn cờ)
//   quá hạn, quá ân hạn HOẶC gói đã đổi giá / ngừng bán ........ can_xem_xet
//   còn lại (đúng tiền, còn hạn hoặc trong ân hạn) ............. da_cong         (cộng giờ 1 lần)
// Mọi ca đều trả 200 cho SePay để nó ngừng gửi lại; ca cần người xử lý nằm ở nhật ký + cờ "Cần xem xét" trên trang quản trị.
const crypto = require('crypto');
const config = require('../config');
const db = require('../db/pool');
const nhatKy = require('./nhat-ky');
const sepay = require('./cong-sepay');
const { LoiHttp } = require('../utils/loi-http');

const TEN_CONG = 'mo_phong';
const TEN_CONG_SEPAY = 'sepay';
const DUONG_DAN_CONG = '/cong-thanh-toan-mo-phong.html';
const DUONG_DAN_QR = '/thanh-toan-qr.html';

// Ghép tham số theo thứ tự tên (a-z) thành chuỗi "a=1&b=2" -> 2 bên ghép giống hệt nhau thì chữ ký mới khớp
function chuoiKy(thamSo) {
  return Object.keys(thamSo)
    .filter((k) => k !== 'chuKy' && thamSo[k] !== undefined && thamSo[k] !== null && thamSo[k] !== '')
    .sort()
    .map((k) => `${encodeURIComponent(k)}=${encodeURIComponent(String(thamSo[k]))}`)
    .join('&');
}

function kyThamSo(thamSo) {
  return crypto.createHmac('sha512', config.thanhToan.biMat).update(chuoiKy(thamSo)).digest('hex');
}

function dungChuKy(thamSo) {
  if (typeof thamSo.chuKy !== 'string' || !/^[0-9a-f]{128}$/.test(thamSo.chuKy)) return false;
  return crypto.timingSafeEqual(Buffer.from(kyThamSo(thamSo), 'hex'), Buffer.from(thamSo.chuKy, 'hex'));
}

function taoMaDon() {
  // CG + thời gian + 6 ký tự ngẫu nhiên: không đoán được, không trùng
  return `CG${Date.now()}${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
}

// Bước 1: tạo đơn + link thanh toán
async function taoDon(nguoiDungId, goiId) {
  const goi = await db.mot("SELECT id, ten, so_phut, gia_vnd FROM goi_gio WHERE id = ? AND trang_thai = 'dang_ban'", [goiId]);
  if (!goi) return null;
  const maDon = taoMaDon();
  const congSepay = config.thanhToan.cong === TEN_CONG_SEPAY;
  await db.query(
    `INSERT INTO don_hang (ma_don, nguoi_dung_id, goi_gio_id, ten_goi, so_phut, so_tien, cong_thanh_toan)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [maDon, nguoiDungId, goi.id, goi.ten, goi.so_phut, goi.gia_vnd, congSepay ? TEN_CONG_SEPAY : TEN_CONG]
  );
  if (congSepay) {
    // Chuyển khoản QR: không có link ký số. Người chơi quét QR, ngân hàng -> SePay -> webhook -> xuLyGiaoDichSepay
    await nhatKy.ghi('tao_don_hang', { nguoiDungId, chiTiet: { maDon, goi: goi.ten, soTien: goi.gia_vnd, cong: TEN_CONG_SEPAY } });
    return { maDon, soTien: goi.gia_vnd, urlThanhToan: `${DUONG_DAN_QR}?${new URLSearchParams({ maDon })}` };
  }
  const thamSo = {
    maDon,
    soTien: goi.gia_vnd,
    noiDung: `Mua ${goi.ten}`,
    urlTraVe: `${config.diaChiCongKhai}/api/thanh-toan/ket-qua`,
    hetHan: Math.floor(Date.now() / 1000) + config.thanhToan.phutHetHan * 60,
  };
  thamSo.chuKy = kyThamSo(thamSo);
  await nhatKy.ghi('tao_don_hang', { nguoiDungId, chiTiet: { maDon, goi: goi.ten, soTien: goi.gia_vnd } });
  return { maDon, soTien: goi.gia_vnd, urlThanhToan: `${DUONG_DAN_CONG}?${new URLSearchParams(thamSo)}` };
}

// Bước 4: xử lý kết quả cổng gửi về. thamSo = { maDon, soTien, maGiaoDich, ketQua ('00' = thành công), chuKy }
// Gọi bao nhiêu lần, gọi đồng thời cũng chỉ cộng giờ 1 lần (idempotent).
async function xuLyKetQua(thamSo, ip = null) {
  if (!dungChuKy(thamSo)) {
    await nhatKy.ghi('thanh_toan_sai_chu_ky', { mucDo: 'canh_bao', ip, chiTiet: { maDon: String(thamSo.maDon).slice(0, 40) } });
    return { ma: '97', thongBao: 'Sai chữ ký' };
  }
  // Nhật ký ghi SAU khi transaction xong: ghi trong lúc đang giữ khóa sẽ mượn thêm 1 kết nối của pool,
  // nhiều IPN đồng thời làm cạn pool -> kẹt chính transaction đang thắng (lỗi QA D-2).
  let canGhi = null;
  const ketQua = await db.giaoDich(async (kn) => {
    // FOR UPDATE: khóa dòng đơn hàng -> 2 lần gọi đồng thời phải xếp hàng, lần sau thấy đơn đã xử lý
    const [dongDon] = await kn.query('SELECT * FROM don_hang WHERE ma_don = ? FOR UPDATE', [String(thamSo.maDon)]);
    const don = dongDon[0];
    // Kết quả ký bằng khóa cổng mô phỏng chỉ có giá trị với đơn của cổng mô phỏng (không cộng giờ cho đơn chuyển khoản QR)
    if (!don || don.cong_thanh_toan !== TEN_CONG) return { ma: '01', thongBao: 'Không có đơn hàng' };
    if (Number(thamSo.soTien) !== don.so_tien) {
      canGhi = ['thanh_toan_sai_so_tien', {
        mucDo: 'canh_bao', ip, nguoiDungId: don.nguoi_dung_id, chiTiet: { maDon: don.ma_don, gui: thamSo.soTien, dung: don.so_tien },
      }];
      return { ma: '04', thongBao: 'Sai số tiền', don };
    }
    if (don.trang_thai === 'da_thanh_toan' || don.trang_thai === 'that_bai') {
      return { ma: '02', thongBao: 'Đơn đã được xử lý', don };
    }
    if (thamSo.ketQua !== '00') {
      await kn.query("UPDATE don_hang SET trang_thai = 'that_bai' WHERE id = ?", [don.id]);
      return { ma: '00', thongBao: 'Đã ghi nhận thanh toán thất bại', don: { ...don, trang_thai: 'that_bai' } };
    }

    // Thành công: đổi trạng thái đơn + cộng giờ + ghi sổ cái, tất cả trong 1 transaction
    await congGioChoDon(kn, don, thamSo.maGiaoDich);
    canGhi = ['thanh_toan_thanh_cong', {
      nguoiDungId: don.nguoi_dung_id, ip, chiTiet: { maDon: don.ma_don, soTien: don.so_tien, soPhut: don.so_phut },
    }];
    return { ma: '00', thongBao: 'Thành công', don: { ...don, trang_thai: 'da_thanh_toan' } };
  });
  if (canGhi) await nhatKy.ghi(...canGhi);
  return ketQua;
}

// HÀM CỘNG GIỜ DUY NHẤT (dùng chung cổng mô phỏng, webhook SePay và admin xác nhận tay).
// Người gọi PHẢI đang trong transaction và đã khóa dòng đơn (SELECT ... FOR UPDATE) + kiểm tra đơn chưa thanh toán.
// UNIQUE so_cai_gio.don_hang_id là chốt chặn cuối: dù lỡ gọi 2 lần, đơn vẫn chỉ cộng giờ 1 lần.
async function congGioChoDon(kn, don, maGiaoDich) {
  await kn.query(
    `UPDATE don_hang SET trang_thai = 'da_thanh_toan', ma_giao_dich_cong = ?, thanh_toan_luc = NOW(),
            can_xem_xet = 0, ghi_chu_xem_xet = NULL WHERE id = ?`,
    [String(maGiaoDich || '').slice(0, 64), don.id]
  );
  const [dongNd] = await kn.query('SELECT so_du_giay FROM nguoi_dung WHERE id = ? FOR UPDATE', [don.nguoi_dung_id]);
  const soGiayCong = don.so_phut * 60;
  const soDuSau = dongNd[0].so_du_giay + soGiayCong;
  await kn.query('UPDATE nguoi_dung SET so_du_giay = ? WHERE id = ?', [soDuSau, don.nguoi_dung_id]);
  await kn.query(
    `INSERT INTO so_cai_gio (nguoi_dung_id, loai, so_giay, so_du_sau, don_hang_id, ghi_chu) VALUES (?, 'nap', ?, ?, ?, ?)`,
    [don.nguoi_dung_id, soGiayCong, soDuSau, don.id, `Mua ${don.ten_goi}`]
  );
}

// ===== SEPAY: tiền ĐÃ vào tài khoản ngân hàng, SePay báo về bằng webhook =====
// gd = kết quả của sepay.docGiaoDich (id, soTien, loai, noiDung, code). Luôn trả về mà không ném lỗi nghiệp vụ:
// webhook phải được trả 200 để SePay ngừng gửi lại; những ca cần người xử lý thì ghi nhật ký + gắn cờ đơn.
async function xuLyGiaoDichSepay(gd, ip = null) {
  if (gd.loai !== 'in') return { ketQua: 'bo_qua' }; // tiền ra, không phải thanh toán
  const cacMa = sepay.trichCacMaDon(gd.code, gd.noiDung);
  const chiTietGd = { sepayId: gd.id, soTien: gd.soTien, noiDung: sepay.rutGonNoiDung(gd.noiDung) }; // không lưu nguyên chữ người chuyển nhập (riêng tư)
  if (!cacMa.length) {
    await nhatKy.ghi('thanh_toan_khong_ro_don', { mucDo: 'canh_bao', ip, chiTiet: chiTietGd });
    return { ketQua: 'khong_ro_don' };
  }
  if (cacMa.length > 1) return gacCoNhieuMa(cacMa, gd, chiTietGd, ip);
  const maDon = cacMa[0];
  // Ghi nhật ký SAU khi transaction xong (không mượn thêm kết nối khi đang giữ khóa – xem ghi chú ở xuLyKetQua)
  const canGhi = [];
  let ketQua;
  try {
    ketQua = await db.giaoDich(async (kn) => {
      const [dong] = await kn.query(
        'SELECT *, TIMESTAMPDIFF(SECOND, DATE_ADD(tao_luc, INTERVAL ? MINUTE), NOW()) AS giay_qua_han FROM don_hang WHERE ma_don = ? FOR UPDATE',
        [config.thanhToan.phutHetHan, maDon]
      );
      const don = dong[0];
      if (!don || don.cong_thanh_toan !== TEN_CONG_SEPAY) {
        canGhi.push(['thanh_toan_khong_ro_don', { mucDo: 'canh_bao', ip, chiTiet: { ...chiTietGd, maDon } }]);
        return 'khong_ro_don';
      }
      const chiTiet = { ...chiTietGd, maDon, soTienDon: don.so_tien };
      if (don.trang_thai === 'da_thanh_toan') {
        if (don.ma_giao_dich_cong === gd.id) return 'trung_giao_dich'; // SePay gửi lại đúng giao dịch này: bỏ qua
        // Giao dịch KHÁC cho đơn đã trả: khách chuyển 2 lần -> không cộng, ghi để admin hoàn tiền
        canGhi.push(['thanh_toan_trung_don', { mucDo: 'canh_bao', ip, nguoiDungId: don.nguoi_dung_id, chiTiet }]);
        return 'trung_don';
      }
      // 'that_bai' chỉ do cổng MÔ PHỎNG đặt (khách bấm hủy); đơn sepay bình thường không bao giờ ở trạng thái này. Giữ nhánh để an toàn
      // nếu trạng thái bị sửa tay trong CSDL: tiền thật đã về thì không tự cộng, gắn cờ cho admin (có test).
      if (don.trang_thai === 'that_bai') {
        await kn.query('UPDATE don_hang SET can_xem_xet = 1, ghi_chu_xem_xet = ? WHERE id = ?', [`Tiền về (giao dịch ${gd.id}) cho đơn đã thất bại`, don.id]);
        canGhi.push(['thanh_toan_don_that_bai_co_tien', { mucDo: 'canh_bao', ip, nguoiDungId: don.nguoi_dung_id, chiTiet }]);
        return 'can_xem_xet';
      }
      if (gd.soTien !== don.so_tien) {
        await kn.query('UPDATE don_hang SET can_xem_xet = 1, ghi_chu_xem_xet = ? WHERE id = ?',
          [`Nhận ${gd.soTien}đ, đơn cần ${don.so_tien}đ (giao dịch ${gd.id})`, don.id]);
        canGhi.push(['thanh_toan_sai_so_tien', { mucDo: 'canh_bao', ip, nguoiDungId: don.nguoi_dung_id, chiTiet }]);
        return 'sai_so_tien';
      }
      // Đã quá hạn (trạng thái het_han, hoặc quá giờ mà cron chưa kịp đổi): chỉ tự cộng nếu tiền về trong thời gian ân hạn
      // VÀ gói còn bán đúng giá cũ. Nếu không: không cộng, gắn cờ cho admin (tránh giữ giá khuyến mãi / gói đã gỡ mãi mãi).
      const daHetHan = don.trang_thai === 'het_han' || don.giay_qua_han > 0;
      if (daHetHan) {
        const [goiDong] = await kn.query('SELECT gia_vnd, trang_thai FROM goi_gio WHERE id = ?', [don.goi_gio_id]);
        const goi = goiDong[0];
        const trongAnHan = don.giay_qua_han <= config.thanhToan.graceGio * 3600;
        const goiNguyen = Boolean(goi) && goi.trang_thai === 'dang_ban' && goi.gia_vnd === don.so_tien;
        if (!trongAnHan || !goiNguyen) {
          const lyDo = trongAnHan ? 'gói đã đổi giá hoặc ngừng bán' : `quá ${config.thanhToan.graceGio} giờ sau hạn`;
          await kn.query('UPDATE don_hang SET can_xem_xet = 1, ghi_chu_xem_xet = ? WHERE id = ?', [`Tiền về (giao dịch ${gd.id}) sau hạn: ${lyDo}`, don.id]);
          canGhi.push(['thanh_toan_tre_han_can_xem_xet', { mucDo: 'canh_bao', ip, nguoiDungId: don.nguoi_dung_id, chiTiet }]);
          return 'can_xem_xet';
        }
      }
      await congGioChoDon(kn, don, gd.id);
      if (daHetHan) canGhi.push(['thanh_toan_don_het_han', { mucDo: 'canh_bao', ip, nguoiDungId: don.nguoi_dung_id, chiTiet }]);
      canGhi.push(['thanh_toan_thanh_cong', { ip, nguoiDungId: don.nguoi_dung_id, chiTiet: { maDon, soTien: don.so_tien, soPhut: don.so_phut, sepayId: gd.id } }]);
      return 'da_cong';
    });
  } catch (err) {
    // UNIQUE uq_don_hang_ma_sepay: cùng 1 id giao dịch đang định gán cho 2 đơn khác nhau -> đơn đến sau bị từ chối
    if (err.code !== 'ER_DUP_ENTRY') throw err;
    await nhatKy.ghi('thanh_toan_trung_giao_dich', { mucDo: 'canh_bao', ip, chiTiet: { ...chiTietGd, maDon } });
    return { ketQua: 'trung_giao_dich' };
  }
  for (const dong of canGhi) await nhatKy.ghi(...dong);
  return { ketQua };
}

// Nội dung chuyển khoản chứa từ 2 mã đơn khác nhau: không đoán, không cộng giờ cho đơn nào. Mỗi đơn QR (chưa trả) có trong nội dung
// được gắn cờ "Cần xem xét" để admin đối chiếu sao kê. Khóa đơn theo thứ tự mã để 2 webhook đồng thời không khóa chéo nhau.
async function gacCoNhieuMa(cacMa, gd, chiTietGd, ip) {
  const ghiChu = `Nội dung chuyển khoản có nhiều mã đơn (giao dịch ${gd.id}, ${gd.soTien}đ)`;
  const daGac = await db.giaoDich(async (kn) => {
    const ds = [];
    for (const ma of [...cacMa].sort()) {
      const [dong] = await kn.query('SELECT id, nguoi_dung_id, trang_thai, cong_thanh_toan FROM don_hang WHERE ma_don = ? FOR UPDATE', [ma]);
      const don = dong[0];
      if (!don || don.cong_thanh_toan !== TEN_CONG_SEPAY || don.trang_thai === 'da_thanh_toan') continue;
      await kn.query('UPDATE don_hang SET can_xem_xet = 1, ghi_chu_xem_xet = ? WHERE id = ?', [ghiChu, don.id]);
      ds.push(ma);
    }
    return ds;
  });
  await nhatKy.ghi('thanh_toan_nhieu_ma_don', { mucDo: 'canh_bao', ip, chiTiet: { ...chiTietGd, cacMa, daGacCo: daGac } });
  return { ketQua: 'can_xem_xet' };
}

// Admin xác nhận tay "đã nhận tiền" (mất webhook, SePay lỗi...). Cùng hàm cộng giờ, có nhật ký ghi rõ ai làm.
// maGiaoDichNganHang: mã giao dịch trên sao kê (bắt buộc) – lưu vào đơn để đối soát; UNIQUE chặn dùng 1 mã cho 2 đơn.
async function adminXacNhanDaNhanTien(maDon, adminId, maGiaoDichNganHang, ghiChu, ip = null) {
  let canGhi = null;
  const maGd = /^\d+$/.test(maGiaoDichNganHang) ? sepay.chuanHoaId(maGiaoDichNganHang) : maGiaoDichNganHang;
  const don = await db.giaoDich(async (kn) => {
    const [dong] = await kn.query('SELECT * FROM don_hang WHERE ma_don = ? FOR UPDATE', [maDon]);
    const d = dong[0];
    if (!d) throw new LoiHttp(404, 'Không tìm thấy đơn hàng');
    if (d.cong_thanh_toan !== TEN_CONG_SEPAY) throw new LoiHttp(409, 'Chỉ xác nhận tay được đơn chuyển khoản QR');
    if (d.trang_thai === 'da_thanh_toan') throw new LoiHttp(409, 'Đơn này đã được thanh toán, không cộng giờ thêm');
    if (d.trang_thai === 'that_bai') throw new LoiHttp(409, 'Đơn đã thất bại, không xác nhận được');
    await congGioChoDon(kn, d, maGd);
    canGhi = ['admin_xac_nhan_don', {
      mucDo: 'canh_bao', nguoiDungId: adminId, ip,
      chiTiet: { maDon: d.ma_don, maGd, soTien: d.so_tien, nguoiMua: d.nguoi_dung_id, truoc: d.trang_thai, ghiChu: String(ghiChu || '').slice(0, 120) },
    }];
    return { ...d, trang_thai: 'da_thanh_toan' };
  }).catch((err) => {
    if (err.code === 'ER_DUP_ENTRY') throw new LoiHttp(409, 'Mã giao dịch ngân hàng này đã được dùng cho một đơn khác');
    throw err;
  });
  await nhatKy.ghi(...canGhi);
  return don;
}

module.exports = {
  taoDon, xuLyKetQua, xuLyGiaoDichSepay, adminXacNhanDaNhanTien, kyThamSo, dungChuKy, chuoiKy, TEN_CONG, TEN_CONG_SEPAY,
};
