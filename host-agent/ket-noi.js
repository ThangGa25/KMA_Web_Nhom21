// QUYẾT ĐỊNH KHI KẾT NỐI TRUNG TÂM LỖI. Chỉ MÃ LỖI có cấu trúc (err.data.ma) mới quyết định thoát; không dò chữ trong câu thông báo
// (trước đây câu "Sai khóa quá nhiều lần" cũng chứa "khóa" -> agent tự thoát vĩnh viễn, SEC M3).
//   SAI_KHOA : khóa của máy sai/đã bị cấp lại -> thử lại vô ích -> thoát, báo admin ghép lại.
//   còn lại (BI_CHAN, lỗi mạng, trung tâm khởi động lại...) -> thử lại với thời gian chờ tăng dần.
function phanLoaiLoi(err) {
  const ma = err && err.data && typeof err.data === 'object' ? err.data.ma : null;
  return { thoat: ma === 'SAI_KHOA' };
}

// 2s, 4s, 8s ... tối đa 60s, cộng nhiễu ngẫu nhiên tới 20% (nhiều máy không dồn cùng lúc)
function thoiGianCho(lanThu, ngauNhien = Math.random) {
  const co = Math.min(60000, 1000 * 2 ** Math.min(lanThu, 6));
  return Math.min(60000, Math.round(co * (1 + 0.2 * ngauNhien())));
}

module.exports = { phanLoaiLoi, thoiGianCho };
