// "Người gác cổng": chưa đăng nhập thì không cho vào trang/API cần đăng nhập. Người làm: Phúc

function yeuCauDangNhap(req, res, next) {
  // Kiểm tra trong session trên server đã lưu thông tin user chưa
  if (req.session && req.session.user) {
    return next(); // Đã đăng nhập -> cho đi tiếp vào hàm xử lý phía sau
  }

  // Chưa đăng nhập -> chặn lại ngay bằng mã 401
  return res.status(401).json({
    ok: false,
    loi: 'Bạn cần đăng nhập để truy cập',
  });
}

module.exports = {
  yeuCauDangNhap,
};