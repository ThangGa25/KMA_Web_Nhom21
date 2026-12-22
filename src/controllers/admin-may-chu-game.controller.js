// QUẢN TRỊ – GÁN GAME CHO MÁY CHỦ (T-02). Chỉ admin (chặn ở routes/index.js: canDangNhap + canVaiTro('admin')).
//
// Luồng: agent quét .exe trên PC -> báo lên (may-chu.socket.js, bảng may_chu_exe) -> admin chọn "game X chạy bằng file nào"
// -> may_chu_game_exe. may_chu_game (bảng bộ điều phối đọc) được cập nhật CÙNG GIAO DỊCH, nên logic cấp máy không đổi.
// Chỉ nhận đường dẫn có trong kết quả quét của CHÍNH máy đó: trung tâm không gửi lệnh bật file lạ (ADR-15).
const db = require('../db/pool');
const kiemTra = require('../utils/kiem-tra');
const { LoiHttp } = require('../utils/loi-http');
const nhatKy = require('../services/nhat-ky');
const mayChuOnline = require('../services/may-chu-online');
const thongBao = require('../services/thong-bao');

// Luật lệnh chạy game dùng CHUNG với agent (host-agent/an-toan-lenh.js): 2 phía không lệch nhau, agent vẫn kiểm lại lúc chạy.
const antoan = require('../../host-agent/an-toan-lenh');
const { doiMaLayKhoa } = require('../services/ma-ghep');

function ghiNhatKyAdmin(req, hanhDong, chiTiet) {
  return nhatKy.ghi(hanhDong, { nguoiDungId: req.nguoiDung.id, ip: req.ip, chiTiet });
}

async function layMay(id) {
  const may = await db.mot('SELECT id, ten FROM may_chu WHERE id = ?', [id]);
  if (!may) throw new LoiHttp(404, 'Không tìm thấy máy chủ');
  return may;
}

function docThamSo(giaTri) {
  if (giaTri === undefined || giaTri === null) return [];
  if (!antoan.thamSoHopLe(giaTri)) {
    throw new LoiHttp(400, `Tham số chạy game chỉ nhận cờ dạng --ten hoặc --ten=giatri (chữ, số, . _ - : /), tối đa ${antoan.TOI_DA_THAM_SO} cờ; không nhận tham số trần, dấu cách hay dấu nháy, và không nhận cờ chạy mã/gỡ lỗi`);
  }
  return giaTri;
}

function docTienTrinh(giaTri) {
  if (giaTri === undefined || giaTri === null || giaTri === '') return null;
  if (typeof giaTri !== 'string' || !antoan.tenTienTrinhHopLe(giaTri.trim())) {
    throw new LoiHttp(400, 'Tên tiến trình chỉ gồm chữ, số, dấu cách, dấu chấm và gạch, tối đa 100 ký tự');
  }
  return giaTri.trim();
}

function thamSoTuCsdl(chuoiJson) {
  try {
    const m = JSON.parse(chuoiJson || '[]');
    return Array.isArray(m) ? m.map(String) : [];
  } catch {
    return [];
  }
}

function jsonTuCsdl(chuoiJson) {
  try {
    return JSON.parse(chuoiJson || 'null');
  } catch {
    return null;
  }
}

// GET /api/admin/may-chu/:id – chi tiết máy: tình trạng + danh sách exe đã quét + từng game trong thư viện (đã gán chưa)
async function chiTietMayChu(req, res) {
  const id = kiemTra.id(req.params.id);
  const mc = await db.mot(
    `SELECT mc.id, mc.ten, mc.mo_ta, mc.trang_thai, mc.online_cuoi, mc.dia_chi_ip, mc.bitrate, mc.fps, mc.ma_hoa, mc.quet_luc,
            mc.quet_bi_cat, mc.tham_so_cho_phep,
            (SELECT p.id FROM phien_choi p WHERE p.khoa_may_chu = mc.id) AS phien_dang_chay
     FROM may_chu mc WHERE mc.id = ?`, [id]
  );
  if (!mc) throw new LoiHttp(404, 'Không tìm thấy máy chủ');
  const exes = await db.query('SELECT duong_dan FROM may_chu_exe WHERE may_chu_id = ? ORDER BY duong_dan', [id]);
  const tapExe = new Set(exes.map((e) => e.duong_dan.toLowerCase()));
  const games = await db.query(
    // cach_cu: máy được khai là chạy game này theo cách cũ (máy chủ trình duyệt), chưa gán file nào
    `SELECT g.id, g.ten, g.ma_chay, g.trang_thai, x.duong_dan_exe, x.tham_so, x.tien_trinh,
            (x.game_id IS NULL AND cu.game_id IS NOT NULL) AS cach_cu
     FROM game g LEFT JOIN may_chu_game_exe x ON x.game_id = g.id AND x.may_chu_id = ?
     LEFT JOIN may_chu_game cu ON cu.game_id = g.id AND cu.may_chu_id = ?
     ORDER BY g.ten`, [id, id]
  );
  res.json({
    mayChu: {
      id: mc.id, ten: mc.ten, moTa: mc.mo_ta, trangThai: mc.trang_thai, online: mayChuOnline.coOnline(mc.id),
      onlineCuoi: mc.online_cuoi, diaChiIp: mc.dia_chi_ip, bitrate: mc.bitrate, fps: mc.fps, maHoa: mc.ma_hoa,
      quetLuc: mc.quet_luc, phienDangChay: mc.phien_dang_chay, quetBiCat: Boolean(mc.quet_bi_cat),
      thamSoChoPhep: antoan.docThamSoChoPhep(jsonTuCsdl(mc.tham_so_cho_phep)),
    },
    exes: exes.map((e) => e.duong_dan),
    games: games.map((g) => ({
      id: g.id, ten: g.ten, maChay: g.ma_chay, trangThai: g.trang_thai, cachCu: Boolean(g.cach_cu),
      gan: g.duong_dan_exe
        ? { duongDan: g.duong_dan_exe, thamSo: thamSoTuCsdl(g.tham_so), tienTrinh: g.tien_trinh, conTrongQuet: tapExe.has(g.duong_dan_exe.toLowerCase()) }
        : null,
    })),
  });
}

// PUT /api/admin/may-chu/:id/game/:gameId  { duongDan, thamSo?: string[], tienTrinh?: string }
async function ganGame(req, res) {
  const id = kiemTra.id(req.params.id);
  const gameId = kiemTra.id(req.params.gameId);
  const duongDan = kiemTra.chuoi(req.body.duongDan, 'Đường dẫn file chạy', { max: 400 });
  const thamSo = docThamSo(req.body.thamSo);
  const tienTrinh = docTienTrinh(req.body.tienTrinh);
  const may = await layMay(id);
  const game = await db.mot('SELECT id, ten FROM game WHERE id = ?', [gameId]);
  if (!game) throw new LoiHttp(404, 'Không tìm thấy game');

  // Chỉ nhận file đã được CHÍNH máy này báo trong lần quét (so sánh không phân biệt hoa/thường như Windows; lưu đúng chuỗi của lần quét)
  const trongQuet = await db.mot('SELECT duong_dan FROM may_chu_exe WHERE may_chu_id = ? AND duong_dan = ?', [id, duongDan]);
  if (!trongQuet) throw new LoiHttp(400, 'File này không có trong danh sách game máy đã quét. Hãy bấm "Quét lại game" rồi chọn từ danh sách');

  // Trình thông dịch / công cụ hệ thống (node, python, powershell, cmd...) không bao giờ là "game", dù nằm trong kết quả quét
  if (antoan.laExeNguyHiem(trongQuet.duong_dan)) {
    throw new LoiHttp(400, 'File này là trình thông dịch/công cụ hệ thống, không được gán làm game');
  }
  // Tham số: chỉ được CHỌN trong danh sách cho phép mà chính PC đã khai (cau-hinh-may.json); web không tự đặt thêm cờ (SEC-T-02 R1)
  if (thamSo.length) {
    const rec = await db.mot('SELECT tham_so_cho_phep FROM may_chu WHERE id = ?', [id]);
    const choPhep = antoan.docThamSoChoPhep(jsonTuCsdl(rec && rec.tham_so_cho_phep));
    if (!antoan.thamSoTrongDanhSach(thamSo, trongQuet.duong_dan, choPhep)) {
      throw new LoiHttp(400, 'Tham số chạy game không nằm trong danh sách cho phép của máy này. Danh sách do PC quyết định (thamSoChoPhep trong host-agent/cau-hinh-may.json trên PC), web chỉ chọn trong đó');
    }
  }
  // Tên tiến trình (dùng để dừng game) chỉ được là tên 1 file .exe đã quét nằm trong thư mục game này
  if (tienTrinh) {
    const dsQuet = (await db.query('SELECT duong_dan FROM may_chu_exe WHERE may_chu_id = ?', [id])).map((r) => r.duong_dan);
    if (!antoan.tienTrinhHopLeVoiExe(tienTrinh, trongQuet.duong_dan, dsQuet)) {
      throw new LoiHttp(400, 'Tên tiến trình phải là tên một file .exe (bỏ đuôi) nằm trong thư mục của game này, có trong danh sách đã quét');
    }
  }

  await db.giaoDich(async (kn) => {
    await kn.query(
      `INSERT INTO may_chu_game_exe (may_chu_id, game_id, duong_dan_exe, tham_so, tien_trinh) VALUES (?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE duong_dan_exe = VALUES(duong_dan_exe), tham_so = VALUES(tham_so), tien_trinh = VALUES(tien_trinh)`,
      [id, gameId, trongQuet.duong_dan, thamSo.length ? JSON.stringify(thamSo) : null, tienTrinh]
    );
    await kn.query('INSERT IGNORE INTO may_chu_game (may_chu_id, game_id) VALUES (?, ?)', [id, gameId]);
  });
  await ghiNhatKyAdmin(req, 'admin_gan_game', { mayChuId: id, mayChu: may.ten, gameId, game: game.ten, duongDan: trongQuet.duong_dan, thamSo, tienTrinh });
  thongBao.guiAdmin('admin:may-chu', { id });
  res.json({ ok: true });
}

// DELETE /api/admin/may-chu/:id/game/:gameId – gỡ gán (máy không còn chạy game này)
async function goGan(req, res) {
  const id = kiemTra.id(req.params.id);
  const gameId = kiemTra.id(req.params.gameId);
  await layMay(id);
  const daXoa = await db.giaoDich(async (kn) => {
    const [kq] = await kn.query('DELETE FROM may_chu_game_exe WHERE may_chu_id = ? AND game_id = ?', [id, gameId]);
    if (!kq.affectedRows) return false;
    await kn.query('DELETE FROM may_chu_game WHERE may_chu_id = ? AND game_id = ?', [id, gameId]);
    return true;
  });
  if (!daXoa) throw new LoiHttp(404, 'Game này chưa được gán cho máy');
  await ghiNhatKyAdmin(req, 'admin_go_gan_game', { mayChuId: id, gameId });
  thongBao.guiAdmin('admin:may-chu', { id });
  res.json({ ok: true });
}

// POST /api/admin/may-chu/:id/quet-lai – bảo agent quét lại game; kết quả về qua sự kiện "quet:ket-qua"
async function quetLai(req, res) {
  const id = kiemTra.id(req.params.id);
  await layMay(id);
  if (!mayChuOnline.coOnline(id)) throw new LoiHttp(409, 'Máy đang offline nên chưa quét được. Hãy bật agent trên máy rồi thử lại');
  // Agent bỏ qua yêu cầu quét khi đang có phiên (quét làm giật luồng hình): nói thẳng với admin thay vì báo "đã gửi" rồi không có gì xảy ra
  const dangChay = await db.mot('SELECT id FROM phien_choi WHERE khoa_may_chu = ?', [id]);
  if (dangChay) throw new LoiHttp(409, `Máy đang có phiên chơi #${dangChay.id} nên chưa quét lại được. Hãy thử lại khi phiên kết thúc`);
  thongBao.guiMayChu(id, 'quet:yeu-cau', {});
  res.json({ ok: true });
}

// PUT /api/admin/may-chu/:id/ma-hoa  { bitrate: "15M", fps: 60 }
async function datMaHoa(req, res) {
  const id = kiemTra.id(req.params.id);
  const bitrate = req.body.bitrate;
  const m = typeof bitrate === 'string' ? /^([1-9]\d{0,2})M$/.exec(bitrate) : null;
  if (!m || Number(m[1]) > 100) throw new LoiHttp(400, 'Bitrate phải dạng 8M, 15M... (1 đến 100 Mbps)');
  const fps = kiemTra.soNguyen(req.body.fps, 'FPS', { min: 15, max: 120 });
  const kq = await db.query('UPDATE may_chu SET bitrate = ?, fps = ? WHERE id = ?', [bitrate, fps, id]);
  if (!kq.affectedRows) throw new LoiHttp(404, 'Không tìm thấy máy chủ');
  await ghiNhatKyAdmin(req, 'admin_sua_ma_hoa', { id, bitrate, fps });
  res.json({ ok: true });
}

// POST /api/may-chu/doi-ma-ghep  { maMay, ma } (công khai, agent gọi 1 lần) -> { khoa }
// Mã sai / sai máy / hết hạn / đã dùng đều trả cùng 1 lỗi 401: kẻ dò không biết mình sai ở đâu.
async function doiMaGhep(req, res) {
  const { maMay, ma } = req.body || {};
  const khoa = await doiMaLayKhoa(maMay, ma);
  res.set('Cache-Control', 'no-store');
  if (!khoa) {
    await nhatKy.ghi('ghep_may_that_bai', { mucDo: 'canh_bao', ip: req.ip, chiTiet: { maMay: String(maMay).slice(0, 20) } });
    throw new LoiHttp(401, 'Mã ghép không đúng, đã dùng hoặc hết hạn. Hãy lấy mã mới trên trang quản trị');
  }
  await nhatKy.ghi('ghep_may_thanh_cong', { ip: req.ip, chiTiet: { mayChuId: Number(maMay) } }); // không ghi khóa
  thongBao.guiAdmin('admin:may-chu', { id: Number(maMay) });
  res.json({ khoa });
}

module.exports = { chiTietMayChu, ganGame, goGan, quetLai, datMaHoa, doiMaGhep };
