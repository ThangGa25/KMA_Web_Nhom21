// TRANG CHỦ: số liệu nhanh + game đang có máy rảnh
async function taiTrangChu() {
  await Api.damBaoDangNhap();
  Khung.veMenu('');
  const vung = document.getElementById('game-noi-bat');
  vung.replaceChildren(...taoKhungXuongGame(4));
  try {
    const { games, tong, soMayChuOnline } = await Api.goi('/api/games?soDong=48');
    document.getElementById('so-game').textContent = tong;
    document.getElementById('so-may').textContent = soMayChuOnline;
    // Ưu tiên game đang có máy rảnh, rồi tới game có máy online
    const sapXep = [...games].sort((a, b) => b.soMayRanh - a.soMayRanh || b.soMayOnline - a.soMayOnline);
    vung.replaceChildren(...sapXep.slice(0, 4).map(taoTheGame));
  } catch (err) {
    Khung.loi(vung, err.message, taiTrangChu);
  }
}
taiTrangChu();
