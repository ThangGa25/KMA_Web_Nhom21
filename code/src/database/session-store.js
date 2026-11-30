// Nơi cất session (phiên đăng nhập) trong SQLite thay vì RAM. Người làm: Thăng + Mây (30/11)
//
// Vì sao cần: express-session mặc định cất session trong RAM (MemoryStore).
//   -> tắt/bật lại server là mất hết, mọi người bị đăng xuất; RAM còn phình dần vì không tự dọn.
//   Chính tài liệu express-session ghi: MemoryStore KHÔNG dùng cho web thật.
// Cách làm: express-session cho phép thay "kho" bằng một class có các hàm get / set / destroy (+ touch).
//   Mỗi request, express-session đọc mã phiên trong cookie connect.sid rồi gọi get(maPhien) để lấy dữ liệu,
//   cuối request gọi set(maPhien, duLieu) để lưu lại. Mình chỉ việc đọc/ghi bảng phien_dang_nhap.
// Ngoài kia thường cài sẵn thư viện làm việc này (connect-redis, better-sqlite3-session-store...).
const session = require('express-session');

const MOT_NGAY = 24 * 60 * 60 * 1000;
const DON_RAC_MOI = 15 * 60 * 1000; // 15 phút xóa phiên hết hạn một lần

class SQLiteSessionStore extends session.Store {
  constructor(db) {
    super();
    // Chuẩn bị sẵn câu lệnh (prepare 1 lần, chạy nhiều lần -> nhanh hơn và chống SQL injection)
    this.lenhLay = db.prepare('SELECT du_lieu FROM phien_dang_nhap WHERE sid = ? AND het_han > ?');
    this.lenhLuu = db.prepare(
      // Có rồi thì ghi đè, chưa có thì thêm mới ("upsert")
      `INSERT INTO phien_dang_nhap (sid, du_lieu, het_han) VALUES (?, ?, ?)
       ON CONFLICT(sid) DO UPDATE SET du_lieu = excluded.du_lieu, het_han = excluded.het_han`
    );
    this.lenhGiaHan = db.prepare('UPDATE phien_dang_nhap SET het_han = ? WHERE sid = ?');
    this.lenhXoa = db.prepare('DELETE FROM phien_dang_nhap WHERE sid = ?');
    this.lenhDonRac = db.prepare('DELETE FROM phien_dang_nhap WHERE het_han <= ?'); // dùng index het_han

    // Định kỳ xóa phiên hết hạn. unref(): bộ hẹn giờ này không giữ chương trình sống khi mọi thứ khác đã tắt
    this.donRac();
    setInterval(() => this.donRac(), DON_RAC_MOI).unref();
  }

  // Thời điểm hết hạn = ngày hết hạn của cookie; cookie không ghi thì mặc định 1 ngày
  tinhHetHan(duLieu) {
    const ngay = duLieu?.cookie?.expires;
    return ngay ? new Date(ngay).getTime() : Date.now() + MOT_NGAY;
  }

  // Các hàm dưới theo kiểu "callback(loi, ketQua)" mà express-session yêu cầu
  get(sid, callback) {
    try {
      const dong = this.lenhLay.get(sid, Date.now());
      callback(null, dong ? JSON.parse(dong.du_lieu) : null); // null = không có phiên -> coi như chưa đăng nhập
    } catch (err) {
      callback(err);
    }
  }

  set(sid, duLieu, callback) {
    try {
      this.lenhLuu.run(sid, JSON.stringify(duLieu), this.tinhHetHan(duLieu));
      callback?.(null);
    } catch (err) {
      callback?.(err);
    }
  }

  // Người dùng còn hoạt động -> lùi hạn (không cần ghi lại toàn bộ dữ liệu)
  touch(sid, duLieu, callback) {
    try {
      this.lenhGiaHan.run(this.tinhHetHan(duLieu), sid);
      callback?.(null);
    } catch (err) {
      callback?.(err);
    }
  }

  // Đăng xuất: req.session.destroy() gọi vào đây
  destroy(sid, callback) {
    try {
      this.lenhXoa.run(sid);
      callback?.(null);
    } catch (err) {
      callback?.(err);
    }
  }

  donRac() {
    this.lenhDonRac.run(Date.now());
  }
}

module.exports = SQLiteSessionStore;
