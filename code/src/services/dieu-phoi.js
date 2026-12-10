// BỘ ĐIỀU PHỐI TRUNG TÂM: giữ danh sách máy chủ game + phiên chơi, chọn máy rảnh cho người chơi (mức 2, QD-14).
// Người làm: Thăng + Mây (30/11)
//
// Ngoài kia (GeForce NOW, Xbox Cloud): bộ điều phối ở trung tâm biết máy nào đang rảnh, có game gì; người chơi bấm
// Chơi thì nó chọn một máy, ra lệnh bật game, rồi đưa người chơi tới máy đó. Hết máy thì xếp hàng.
// Nhóm mình: mỗi "máy chủ game" là một laptop chạy "npm run may-chu" (src/may-chu-game.js), kết nối về đây bằng
// Socket.IO (kênh /may-chu, có khóa chung). File này KHÔNG tự bật game; việc đó ở src/services/chay-game.js trên máy chủ game.
//
// Tất cả lưu trong RAM: tắt server trung tâm là mất (máy chủ game tự kết nối lại, phiên đang chơi thì bị hủy).
const crypto = require('crypto');
const gameModel = require('../models/phien-choi.model');
const xaHoiModel = require('../models/xa-hoi.model');

// socket.id -> { id, ten, socket, games: Map(maChay -> { chuot }), phienId }   (phienId null = rảnh)
const cacMayChu = new Map();
// phienId -> { id, ve, userId, game: { id, ten, maChay }, mayChuId, tenMayChu, cheDoChuot, trangThai, maPhong, loi }
// trangThai: 'dang-bat-game' -> 'dang-mo-may-chu' -> 'san-sang'   (hỏng thì 'loi')
const cacPhien = new Map();

function loiHttp(status, loi) {
  return Object.assign(new Error(loi), { status, loi });
}

// ===== MÁY CHỦ GAME ĐĂNG KÝ / RỜI (may-chu.socket.js gọi) =====

// games: [{ maChay, chuot }] do máy chủ game tự khai (đọc từ may-chu-game.json của máy đó)
function themMayChu(socket, { ten, games }) {
  const dsGame = new Map();
  for (const g of Array.isArray(games) ? games : []) {
    // maChay chỉ gồm chữ thường, số, gạch ngang (giống cột games.ma_chay)
    if (typeof g?.maChay === 'string' && /^[a-z0-9-]{1,50}$/.test(g.maChay)) {
      dsGame.set(g.maChay, { chuot: g.chuot === 'khoa' ? 'khoa' : 'tuyet-doi' });
    }
  }
  const mayChu = { id: socket.id, ten: String(ten || 'không tên').slice(0, 50), socket, games: dsGame, phienId: null };
  cacMayChu.set(socket.id, mayChu);
  console.log(`[Điều phối] Máy chủ game "${mayChu.ten}" vào, có ${dsGame.size} game: ${[...dsGame.keys()].join(', ')}`);
}

function boMayChu(socketId) {
  const mayChu = cacMayChu.get(socketId);
  if (!mayChu) return;
  cacMayChu.delete(socketId);
  console.log(`[Điều phối] Máy chủ game "${mayChu.ten}" rời`);
  const p = cacPhien.get(mayChu.phienId);
  if (p) baoLoi(p, 'Máy chủ game mất kết nối', { baoMayChu: false });
}

// Máy chủ game báo tiến độ phiên: 'dang-mo-may-chu', 'san-sang' (kèm maPhong), 'loi' (kèm loi), 'da-ket-thuc'
function nhanTrangThai(socketId, { phienId, trangThai, maPhong, loi } = {}) {
  const p = cacPhien.get(phienId);
  if (!p || p.mayChuId !== socketId) return; // máy chủ chỉ được báo về phiên của chính nó
  if (trangThai === 'da-ket-thuc') return xoaPhien(p);
  if (trangThai === 'loi') return baoLoi(p, String(loi || 'Lỗi không rõ'), { baoMayChu: false });
  if (trangThai === 'dang-mo-may-chu') p.trangThai = trangThai;
  if (trangThai === 'san-sang' && /^[A-Z0-9]{6}$/.test(String(maPhong))) {
    p.trangThai = 'san-sang';
    p.maPhong = String(maPhong);
    console.log(`[Điều phối] Phiên ${p.id} sẵn sàng ở máy "${p.tenMayChu}", mã phòng ${p.maPhong}`);
  }
}

// ===== PHIÊN CHƠI =====

function traMay(p) {
  const mayChu = cacMayChu.get(p.mayChuId);
  if (mayChu && mayChu.phienId === p.id) mayChu.phienId = null;
  return mayChu;
}

function xoaPhien(p) {
  traMay(p);
  cacPhien.delete(p.id);
}

// Lỗi: trả máy, GIỮ phiên ở trạng thái 'loi' để trang người chơi đọc được lý do (người đó bấm game khác thì xóa)
function baoLoi(p, loi, { baoMayChu = true } = {}) {
  if (p.trangThai === 'loi') return;
  console.log(`[Điều phối] Phiên ${p.id} lỗi: ${loi}`);
  p.trangThai = 'loi';
  p.loi = loi;
  const mayChu = traMay(p);
  if (baoMayChu && mayChu) mayChu.socket.emit('ket-thuc', { phienId: p.id }); // bảo máy đó dọn luôn
}

// Danh sách game người chơi chọn được: game có ít nhất 1 máy chủ game đang kết nối cài sẵn
function layGameChoiDuoc() {
  return gameModel
    .layGameCoMaChay()
    .map((g) => {
      const coGame = [...cacMayChu.values()].filter((m) => m.games.has(g.ma_chay));
      return { id: g.id, ten: g.ten, mo_ta: g.mo_ta, soMay: coGame.length, soMayRanh: coGame.filter((m) => !m.phienId).length };
    })
    .filter((g) => g.soMay > 0);
}

// Người chơi bấm "Chơi"
function batDau(user, gameId) {
  // Mỗi người 1 phiên. Đang có phiên chạy (vd bấm F5) -> trả lại phiên đó; phiên cũ bị lỗi -> xóa để chơi lại
  for (const p of cacPhien.values()) {
    if (p.userId !== user.id) continue;
    if (p.trangThai !== 'loi') return p;
    xoaPhien(p);
  }

  const game = gameModel.layGameTheoId(gameId);
  if (!game) throw loiHttp(404, 'Không có game này');
  // Ghi nhận sở thích chơi game để đề xuất bạn bè có cùng gu game (QD-16)
  try {
    if (user?.id) xaHoiModel.ghiNhanChoiGame(user.id, game.id);
  } catch { /* user giả trong test chưa có trong bảng users thì bỏ qua */ }
  const coGame = [...cacMayChu.values()].filter((m) => m.games.has(game.ma_chay));
  if (!coGame.length) throw loiHttp(400, 'Chưa máy chủ game nào cài game này');
  const mayRanh = coGame.find((m) => !m.phienId);
  if (!mayRanh) throw loiHttp(409, `Hết máy rảnh cho ${game.ten} (${coGame.length} máy đều đang có người chơi). Thử lại sau ít phút`);

  const p = {
    id: crypto.randomUUID(),
    // "Vé" bí mật: chỉ máy chủ game được chọn biết. Trình duyệt máy chủ dùng vé để báo mã phòng + gửi phím cho agent.
    ve: crypto.randomBytes(24).toString('hex'),
    userId: user.id,
    game: { id: game.id, ten: game.ten, maChay: game.ma_chay },
    mayChuId: mayRanh.id,
    tenMayChu: mayRanh.ten,
    cheDoChuot: mayRanh.games.get(game.ma_chay).chuot,
    trangThai: 'dang-bat-game',
    maPhong: null,
    loi: null,
  };
  cacPhien.set(p.id, p);
  mayRanh.phienId = p.id;
  console.log(`[Điều phối] ${user.username} chơi ${game.ten} -> máy "${mayRanh.ten}" (phiên ${p.id})`);

  // Ra lệnh cho máy chủ game. Nó trả lời ngay "nhận lệnh" hoặc lý do từ chối; 5 giây không trả lời = coi như hỏng.
  mayRanh.socket.timeout(5000).emit('bat-game', { phienId: p.id, ve: p.ve, maChay: game.ma_chay }, (err, kq) => {
    if (err) baoLoi(p, 'Máy chủ game không trả lời');
    else if (!kq?.ok) baoLoi(p, kq?.loi || 'Máy chủ game từ chối', { baoMayChu: false });
  });
  return p;
}

// Trạng thái để trang người chơi hỏi mỗi giây
function layTrangThai(id, userId) {
  const p = cacPhien.get(id);
  if (!p) return { trangThai: 'da-ket-thuc' };
  if (p.userId !== userId) throw loiHttp(403, 'Không phải phiên của bạn');
  const { trangThai, maPhong, loi, game, cheDoChuot, tenMayChu } = p;
  return { trangThai, maPhong, loi, tenGame: game.ten, cheDoChuot, tenMayChu };
}

// Người chơi bấm Thoát
function ketThuc(id, userId) {
  const p = cacPhien.get(id);
  if (!p) return;
  if (p.userId !== userId) throw loiHttp(403, 'Không phải phiên của bạn');
  console.log(`[Điều phối] Người chơi kết thúc phiên ${id}`);
  const mayChu = traMay(p);
  cacPhien.delete(id);
  if (mayChu) mayChu.socket.emit('ket-thuc', { phienId: id });
}

// Cho test: xem nhanh đang có gì
function thongKe() {
  return { soMayChu: cacMayChu.size, soPhien: cacPhien.size };
}

module.exports = {
  themMayChu, boMayChu, nhanTrangThai, layGameChoiDuoc, batDau, layTrangThai, ketThuc, thongKe,
};
