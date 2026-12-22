// BỌC AN TOÀN cho hàm xử lý sự kiện Socket.IO.
//
// Vì sao cần? Hàm "async" ném lỗi mà không ai bắt -> Node coi là "unhandled rejection" -> TẮT CẢ SERVER.
// Một người chơi gửi tin rác (null, chữ thay số...) là đủ làm sập hệ thống của mọi người (lỗi rv/sec tìm ra).
// Nên: MỌI sự kiện socket đều đi qua anToan(): dữ liệu lạ -> bỏ qua; lỗi bất ngờ -> ghi log, server vẫn chạy.
const { LoiHttp } = require('../utils/loi-http');

// Dữ liệu client gửi lên phải là object thường; null / số / chuỗi -> coi như {}
function laObject(duLieu) {
  return duLieu && typeof duLieu === 'object' && !Array.isArray(duLieu) ? duLieu : {};
}

// Mã phiên hợp lệ = số nguyên dương. Sai -> null (người gọi bỏ qua tin nhắn)
function layPhienId(duLieu) {
  const gt = laObject(duLieu).phienId;
  // Chỉ nhận số hoặc chuỗi số (Number([1]) = 1 nên phải chặn mảng/đối tượng trước)
  const id = typeof gt === 'number' || typeof gt === 'string' ? Number(gt) : NaN;
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

// Thông báo lỗi trả cho client: chỉ lỗi nghiệp vụ (LoiHttp) mới hiện nguyên văn, lỗi khác không lộ chi tiết nội bộ
function thongBaoLoi(err) {
  return err instanceof LoiHttp ? err.message : 'Lỗi hệ thống, vui lòng thử lại';
}

// anToan('tên sự kiện', async (duLieu, traLoi) => {...})
//   - duLieu luôn là object (không bao giờ null)
//   - traLoi luôn là hàm (client không gửi callback thì dùng hàm rỗng)
//   - lỗi bất ngờ: ghi log + trả { ok:false } nếu có callback, KHÔNG làm sập server
function anToan(tenSuKien, xuLy) {
  return (duLieu, traLoi) => {
    const goiLai = typeof traLoi === 'function' ? traLoi : () => {};
    Promise.resolve()
      .then(() => xuLy(laObject(duLieu), goiLai))
      .catch((err) => {
        if (!(err instanceof LoiHttp)) console.error(`[Socket] Lỗi xử lý "${tenSuKien}":`, err);
        goiLai({ ok: false, loi: thongBaoLoi(err) });
      });
  };
}

module.exports = { anToan, layPhienId, laObject, thongBaoLoi };
