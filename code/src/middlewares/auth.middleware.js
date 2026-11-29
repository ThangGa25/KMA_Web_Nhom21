// "Người gác cổng": chưa đăng nhập thì không cho vào trang/API cần đăng nhập. Người làm: Phúc

// Dùng để chặn API (ví dụ /api/auth/me): chưa đăng nhập thì trả mã lỗi 401 dạng JSON
function yeuCauDangNhap(req, res, next) {
  if (req.session && req.session.user) {
    return next();
  }

  return res.status(401).json({
    ok: false,
    loi: 'Bạn cần đăng nhập để truy cập',
  });
}

// Dùng để chặn trang HTML (ví dụ host.html, player.html): chưa đăng nhập thì đẩy về trang đăng nhập
function yeuCauDangNhapTrang(req, res, next) {
  if (req.session && req.session.user) {
    return next(); // Đã đăng nhập -> cho đi tiếp tới express.static để trả file HTML
  }

  // Chưa đăng nhập -> chuyển hướng (redirect) trình duyệt về trang đăng nhập
  return res.redirect('/pages/login.html');
}

module.exports = {
  yeuCauDangNhap,
  yeuCauDangNhapTrang,
};