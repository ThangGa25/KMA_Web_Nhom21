// LỖI CÓ MÃ HTTP: controller "ném" (throw) lỗi này, middleware xử lý lỗi (xu-ly-loi.js) trả về JSON { loi }.
// Ví dụ: throw new LoiHttp(404, 'Không có game này')
class LoiHttp extends Error {
  constructor(status, thongBao) {
    super(thongBao);
    this.status = status;
  }
}

module.exports = { LoiHttp };
