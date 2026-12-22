// THẺ GAME dùng chung cho trang chủ + thư viện: ảnh bìa, tên, thể loại, tình trạng máy chủ.
function nhanTinhTrangMay(game) {
  if (game.soMayRanh > 0) return tao('span', { className: 'nhan nhan-xanh' }, `${game.soMayRanh} máy rảnh`);
  if (game.soMayOnline > 0) return tao('span', { className: 'nhan nhan-vang' }, 'Đang đông – xếp hàng');
  return tao('span', { className: 'nhan nhan-xam' }, 'Máy chủ offline');
}

function taoTheGame(game) {
  return tao('a', { className: 'the-game', href: `/game.html?id=${game.id}` },
    tao('div', { className: 'the-game-anh' },
      game.anhBia ? tao('img', { src: game.anhBia, alt: `Ảnh bìa ${game.ten}`, loading: 'lazy' }) : null,
      tao('div', { className: 'the-game-tinh-trang' }, nhanTinhTrangMay(game))),
    tao('div', { className: 'the-game-than' },
      tao('p', { className: 'the-game-ten' }, game.ten),
      tao('span', { className: 'the-game-loai' }, game.theLoai)));
}

// Khung xương lúc đang tải (thay vòng quay, đỡ giật layout)
function taoKhungXuongGame(so) {
  return Array.from({ length: so }, () => tao('div', { className: 'the-game xuong khung-xuong', 'aria-hidden': 'true' }));
}
