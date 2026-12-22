// XỬ LÝ LỖI TẬP TRUNG: mọi lỗi (controller ném ra hoặc gọi next(err)) đều chạy về đây.
//   LoiHttp -> trả đúng mã + thông báo.
//   Lỗi lạ  -> in chi tiết ra màn hình server, nhưng chỉ trả "Lỗi hệ thống" cho trình duyệt (không lộ thông tin nội bộ).
const { LoiHttp } = require('../utils/loi-http');

function khongTimThay(req, res) {
  res.status(404).json({ loi: 'Không tìm thấy đường dẫn API này' });
}

// eslint-disable-next-line no-unused-vars -- Express nhận biết middleware lỗi nhờ ĐỦ 4 tham số
function xuLyLoi(err, req, res, next) {
  if (err instanceof LoiHttp) return res.status(err.status).json({ loi: err.message });
  // Lỗi của thư viện multer khi tải file
  if (err && err.code === 'LIMIT_FILE_SIZE') return res.status(400).json({ loi: 'File quá lớn (tối đa 2 MB)' });
  // Các lỗi multer khác (sai tên trường, gửi nhiều file...) đều là lỗi của bên gửi -> 400
  if (err && err.name === 'MulterError') return res.status(400).json({ loi: 'Chỉ gửi đúng 1 file ảnh trong trường "anh"' });
  // JSON gửi lên bị hỏng hoặc quá lớn
  if (err && err.type === 'entity.parse.failed') return res.status(400).json({ loi: 'Dữ liệu gửi lên không đúng định dạng JSON' });
  if (err && err.type === 'entity.too.large') return res.status(413).json({ loi: 'Dữ liệu gửi lên quá lớn' });
  console.error('[Lỗi hệ thống]', req.method, req.originalUrl, err);
  res.status(500).json({ loi: 'Lỗi hệ thống, vui lòng thử lại sau' });
}

module.exports = { khongTimThay, xuLyLoi };
