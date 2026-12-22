// BỘ ĐIỀU PHỐI: hàng chờ + cấp phát máy chủ theo thời gian thực. Đây là "trái tim" của hệ thống.
//
// Ý tưởng chính:
//   - Người chơi bấm "Chơi ngay" -> tạo 1 dòng phien_choi trạng thái 'cho_may' (= đứng vào HÀNG CHỜ).
//   - Hàm capMay() duyệt hàng chờ theo thứ tự ai đến trước, tìm máy rảnh có game đó -> chuyển sang 'dang_khoi_dong',
//     ra lệnh cho máy chủ bật game.
//   - capMay() được gọi lại mỗi khi có gì thay đổi: người mới xếp hàng, máy chủ online, phiên kết thúc, máy hết bảo trì.
//   - Mọi thay đổi trạng thái được "đẩy" ngay tới người chơi + admin qua Socket.IO (thong-bao.js).
//
// Chống cấp trùng (2 người cùng được 1 máy) có 2 lớp:
//   1. Trong server: capMay() chạy TUẦN TỰ (hàng đợi promise bên dưới), không bao giờ 2 lần chồng nhau.
//   2. Trong CSDL: UNIQUE(khoa_may_chu) – 1 máy chỉ có 1 phiên đang chạy. Lỡ code sai thì CSDL vẫn chặn.
const config = require('../config');
const db = require('../db/pool');
const { LoiHttp } = require('../utils/loi-http');
const mayChuOnline = require('./may-chu-online');
const thongBao = require('./thong-bao');
const nhatKy = require('./nhat-ky');
const turn = require('./turn');
const { ketThucPhien } = require('./tinh-gio');

// ===== AI ĐANG ĐIỀU KHIỂN PHIÊN NÀO (RAM) =====
// phienId -> { socketId, matKetNoiLuc }. Mỗi phiên chỉ 1 tab được điều khiển (chống chiếm quyền, BR-07).
const nguoiDieuKhien = new Map();
// Phiên đã được cảnh báo "sắp hết giờ" (để không cảnh báo lặp)
const daCanhBao = new Set();
// Phiên đã cấp máy mà lượt giám sát trước thấy người chơi vắng mặt (lượt sau vẫn vắng -> hủy)
let nghiBoDi = new Set();

// ===== CHẠY TUẦN TỰ =====
// Mỗi lần gọi capMay() được "xếp" sau lần trước: lần trước xong mới tới lần sau.
// Ví dụ: A và B cùng bấm "Chơi" một lúc -> capMay() (của A) rồi capMay() (của B):
//   hangDoi = [lần A]; lần B = hangDoi.then(...) nên chỉ chạy khi lần A XONG -> lần B thấy máy đã bị A lấy.
// then(f, f): lần trước lỗi hay thành công thì lần sau vẫn chạy (1 lần lỗi không làm kẹt cả hàng).
let hangDoi = Promise.resolve();
function capMay() {
  const lanNay = hangDoi.then(capMayMotLan, capMayMotLan);
  hangDoi = lanNay.catch((err) => console.error('[Điều phối] Lỗi cấp máy:', err));
  return lanNay;
}

function docThamSo(chuoiJson) {
  try {
    const m = JSON.parse(chuoiJson || '[]');
    return Array.isArray(m) ? m.map(String) : [];
  } catch {
    return [];
  }
}

// Đọc thông tin đầy đủ của 1 phiên (để gửi cho người chơi / admin)
async function docPhien(phienId) {
  return db.mot(
    `SELECT p.id, p.nguoi_dung_id, p.game_id, p.may_chu_id, p.trang_thai, p.vao_hang_luc, p.cap_may_luc,
            p.bat_dau_luc, p.ket_thuc_luc, p.so_giay_tinh_tien, p.ly_do_ket_thuc,
            g.ten AS ten_game, g.ma_chay, g.che_do_chuot, mc.ten AS ten_may_chu, nd.so_du_giay,
            IF(p.trang_thai = 'dang_choi', GREATEST(0, TIMESTAMPDIFF(SECOND, p.bat_dau_luc, NOW())), 0) AS da_choi_giay
     FROM phien_choi p
     JOIN game g ON g.id = p.game_id
     JOIN nguoi_dung nd ON nd.id = p.nguoi_dung_id
     LEFT JOIN may_chu mc ON mc.id = p.may_chu_id
     WHERE p.id = ?`,
    [phienId]
  );
}

// Vị trí trong hàng chờ = số người chờ CÙNG GAME đến trước mình + 1
async function viTriHangCho(phien) {
  const dong = await db.mot(
    `SELECT COUNT(*) AS truoc FROM phien_choi
     WHERE trang_thai = 'cho_may' AND game_id = ? AND (vao_hang_luc < ? OR (vao_hang_luc = ? AND id < ?))`,
    [phien.game_id, phien.vao_hang_luc, phien.vao_hang_luc, phien.id]
  );
  return dong.truoc + 1;
}

// Chuyển dòng CSDL -> dữ liệu gửi cho trình duyệt (tên trường camelCase, chỉ những gì cần)
async function moTaPhien(p) {
  const moTa = {
    id: p.id,
    trangThai: p.trang_thai,
    gameId: p.game_id,
    tenGame: p.ten_game,
    cheDoChuot: p.che_do_chuot,
    tenMayChu: p.ten_may_chu || null,
    vaoHangLuc: p.vao_hang_luc,
    batDauLuc: p.bat_dau_luc,
    ketThucLuc: p.ket_thuc_luc,
    daChoiGiay: Number(p.da_choi_giay) || 0,
    soDuGiay: p.so_du_giay,
    conLaiGiay: Math.max(0, p.so_du_giay - (Number(p.da_choi_giay) || 0)),
    soGiayTinhTien: p.so_giay_tinh_tien,
    lyDoKetThuc: p.ly_do_ket_thuc,
    viTri: null,
  };
  if (p.trang_thai === 'cho_may') moTa.viTri = await viTriHangCho(p);
  return moTa;
}

// Gửi trạng thái mới nhất của 1 phiên cho chủ phiên + admin
async function baoThayDoi(phienId) {
  const p = await docPhien(phienId);
  if (!p) return;
  const moTa = await moTaPhien(p);
  thongBao.guiNguoiDung(p.nguoi_dung_id, 'phien:cap-nhat', moTa);
  thongBao.guiAdmin('admin:phien', { id: p.id, trangThai: p.trang_thai });
}

// Báo vị trí mới cho TẤT CẢ người đang chờ (hàng dịch lên khi có người được cấp/rời)
async function baoHangCho() {
  const dangCho = await db.query("SELECT id FROM phien_choi WHERE trang_thai = 'cho_may'");
  for (const { id } of dangCho) await baoThayDoi(id);
}

// ===== CẤP MÁY (chạy tuần tự, xem capMay ở trên) =====
async function capMayMotLan() {
  const idOnline = mayChuOnline.layIdOnline();
  if (!idOnline.length) return;
  const dangCho = await db.query(
    "SELECT id, game_id, nguoi_dung_id FROM phien_choi WHERE trang_thai = 'cho_may' ORDER BY vao_hang_luc, id"
  );
  let coThayDoi = false;
  for (const phien of dangCho) {
    // Máy: online + đang hoạt động (không bảo trì) + có game này + không có phiên nào đang chạy + KHỞI CHẠY ĐƯỢC game này:
    //   - máy agent (admin đã gán file cho game): phải đã báo bộ nén hình (ma_hoa) VÀ file đã gán còn trong lần quét mới nhất,
    //     nếu không agent sẽ từ chối bật game và người chơi bị giao nhầm máy hỏng lần này tới lần khác (RV M-3);
    //   - máy chủ trình duyệt (cách cũ, không có dòng gán file): giữ nguyên như trước.
    const may = await db.mot(
      `SELECT mc.id, mc.ten, mc.bitrate, mc.fps FROM may_chu mc
       JOIN may_chu_game mcg ON mcg.may_chu_id = mc.id AND mcg.game_id = ?
       LEFT JOIN may_chu_game_exe x ON x.may_chu_id = mc.id AND x.game_id = mcg.game_id
       WHERE mc.trang_thai = 'hoat_dong' AND mc.id IN (?)
         AND NOT EXISTS (SELECT 1 FROM phien_choi p WHERE p.khoa_may_chu = mc.id)
         AND (x.game_id IS NULL OR (mc.ma_hoa IS NOT NULL
              AND EXISTS (SELECT 1 FROM may_chu_exe e WHERE e.may_chu_id = mc.id AND e.duong_dan = x.duong_dan_exe)))
       ORDER BY mc.id LIMIT 1`,
      [phien.game_id, idOnline]
    );
    if (!may) continue; // chưa có máy cho game này -> người này chờ tiếp, xét người sau (không chặn cả hàng)

    let ketQua;
    try {
      // "AND trang_thai = 'cho_may'": người chơi vừa bấm hủy thì không cấp nữa (affectedRows = 0)
      ketQua = await db.query(
        `UPDATE phien_choi SET may_chu_id = ?, trang_thai = 'dang_khoi_dong', cap_may_luc = NOW()
         WHERE id = ? AND trang_thai = 'cho_may'`,
        [may.id, phien.id]
      );
    } catch (err) {
      if (err.code === 'ER_DUP_ENTRY') continue; // CSDL chặn cấp trùng máy -> bỏ qua
      throw err;
    }
    if (ketQua.affectedRows !== 1) continue;
    coThayDoi = true;

    const p = await docPhien(phien.id);
    console.log(`[Điều phối] Phiên #${p.id}: cấp máy "${may.ten}" cho game ${p.ten_game}`);
    await nhatKy.ghi('cap_may', { nguoiDungId: p.nguoi_dung_id, chiTiet: { phienId: p.id, mayChu: may.ten, game: p.ten_game } });
    // Lệnh cho máy chủ: bật game nào, chuột kiểu gì, cấu hình ICE (có TURN credential riêng cho máy)
    // exe = file admin đã gán cho (máy, game) trên web; null với máy chủ trình duyệt (không chạy file nào).
    // Agent KHÔNG tin lệnh này mà tự kiểm tra lại (host-agent/an-toan-lenh.js).
    const gan = await db.mot('SELECT duong_dan_exe, tham_so, tien_trinh FROM may_chu_game_exe WHERE may_chu_id = ? AND game_id = ?', [may.id, p.game_id]);
    thongBao.guiMayChu(may.id, 'phien:bat-dau', {
      phienId: p.id,
      maChay: p.ma_chay,
      tenGame: p.ten_game,
      cheDoChuot: p.che_do_chuot,
      exe: gan ? { duongDan: gan.duong_dan_exe, thamSo: docThamSo(gan.tham_so), tienTrinh: gan.tien_trinh } : null,
      maHoa: { bitrate: may.bitrate, fps: may.fps },
      ice: turn.layCauHinhIce(`mc-${may.id}`),
    });
    await baoThayDoi(p.id);
  }
  if (coThayDoi) await baoHangCho();
}

// ===== NGƯỜI CHƠI =====

// Người chơi bấm "Chơi ngay"
async function xinChoi(nguoiDung, gameId) {
  const game = await db.mot("SELECT id, ten FROM game WHERE id = ? AND trang_thai = 'hien'", [gameId]);
  if (!game) throw new LoiHttp(404, 'Không có game này');

  const nd = await db.mot('SELECT so_du_giay FROM nguoi_dung WHERE id = ?', [nguoiDung.id]);
  if (nd.so_du_giay < config.phien.soDuToiThieuGiay) {
    throw new LoiHttp(402, 'Bạn đã hết giờ chơi. Vui lòng mua thêm gói giờ');
  }
  const coMay = await db.mot(
    "SELECT COUNT(*) AS so FROM may_chu_game mcg JOIN may_chu mc ON mc.id = mcg.may_chu_id WHERE mcg.game_id = ?", [gameId]
  );
  if (!coMay.so) throw new LoiHttp(409, 'Game này chưa được cài trên máy chủ nào. Vui lòng chọn game khác');

  let ketQua;
  try {
    ketQua = await db.query('INSERT INTO phien_choi (nguoi_dung_id, game_id) VALUES (?, ?)', [nguoiDung.id, gameId]);
  } catch (err) {
    // UNIQUE(khoa_nguoi_dung): mỗi người chỉ 1 phiên chưa xong
    if (err.code === 'ER_DUP_ENTRY') throw new LoiHttp(409, 'Bạn đang có một phiên chơi hoặc đang xếp hàng');
    throw err;
  }
  const phienId = ketQua.insertId;
  await nhatKy.ghi('vao_hang_cho', { nguoiDungId: nguoiDung.id, chiTiet: { phienId, game: game.ten } });
  await capMay();
  await baoThayDoi(phienId);
  return moTaPhien(await docPhien(phienId));
}

// Lấy phiên: chỉ chủ phiên hoặc admin (chống IDOR: đoán id phiên người khác cũng không xem được)
async function layPhien(phienId, nguoiDung) {
  const p = await docPhien(phienId);
  if (!p || (p.nguoi_dung_id !== nguoiDung.id && nguoiDung.vaiTro !== 'admin')) {
    throw new LoiHttp(404, 'Không tìm thấy phiên chơi');
  }
  return { dong: p, moTa: await moTaPhien(p) };
}

async function phienHienTai(nguoiDungId) {
  const dong = await db.mot(
    "SELECT id FROM phien_choi WHERE khoa_nguoi_dung = ?", [nguoiDungId]
  );
  return dong ? moTaPhien(await docPhien(dong.id)) : null;
}

// Kết thúc 1 phiên (dùng chung cho người chơi thoát, hết giờ, admin, lỗi máy...)
async function dongPhien(phienId, { trangThai = 'ket_thuc', lyDo, nguoiThucHien = null, dungNhipCuoi = false }) {
  const kq = await ketThucPhien(phienId, { trangThai, lyDo, dungNhipCuoi });
  if (!kq) return null;
  const { phien, soGiayTru } = kq;
  const trangThaiCuoi = phien.trangThaiCuoi; // có thể là 'huy' nếu phiên chưa từng bắt đầu chơi
  nguoiDieuKhien.delete(phienId);
  daCanhBao.delete(phienId);
  console.log(`[Điều phối] Phiên #${phienId} -> ${trangThaiCuoi} (${lyDo}), trừ ${soGiayTru} giây`);
  await nhatKy.ghi('ket_thuc_phien', {
    mucDo: trangThaiCuoi === 'loi' ? 'canh_bao' : 'thong_tin',
    nguoiDungId: nguoiThucHien || phien.nguoi_dung_id,
    chiTiet: { phienId, trangThai: trangThaiCuoi, lyDo, soGiayTru },
  });
  if (phien.may_chu_id) thongBao.guiMayChu(phien.may_chu_id, 'phien:ket-thuc', { phienId, lyDo });
  await baoThayDoi(phienId);
  await capMay(); // máy vừa rảnh -> cấp cho người đang chờ
  await baoHangCho();
  return kq;
}

// Người chơi bấm Thoát / Rời hàng chờ
async function roiPhien(phienId, nguoiDung) {
  const { dong } = await layPhien(phienId, nguoiDung);
  if (dong.nguoi_dung_id !== nguoiDung.id) throw new LoiHttp(404, 'Không tìm thấy phiên chơi');
  const trangThai = dong.trang_thai === 'dang_choi' ? 'ket_thuc' : 'huy';
  const lyDo = dong.trang_thai === 'cho_may' ? 'Rời hàng chờ' : 'Người chơi thoát';
  await dongPhien(phienId, { trangThai, lyDo });
  return moTaPhien(await docPhien(phienId));
}

// ===== MÁY CHỦ =====

// Máy chủ báo tiến độ: 'dang_choi' (WebRTC đã nối, bắt đầu tính giờ) hoặc 'loi'
async function mayChuBao(mayChuId, { phienId, trangThai, loi } = {}) {
  const id = Number(phienId);
  if (!Number.isInteger(id)) return;
  const p = await db.mot('SELECT id, may_chu_id, trang_thai FROM phien_choi WHERE id = ?', [id]);
  if (!p || p.may_chu_id !== mayChuId) return; // máy chỉ được báo về phiên của chính nó
  if (trangThai === 'dang_choi' && p.trang_thai === 'dang_khoi_dong') {
    await db.query(
      `UPDATE phien_choi SET trang_thai = 'dang_choi', bat_dau_luc = NOW(), nhip_cuoi_luc = NOW()
       WHERE id = ? AND trang_thai = 'dang_khoi_dong'`, [id]
    );
    await nhatKy.ghi('bat_dau_choi', { chiTiet: { phienId: id, mayChuId } });
    await baoThayDoi(id);
  } else if (trangThai === 'loi') {
    await dongPhien(id, { trangThai: 'loi', lyDo: `Máy chủ báo lỗi: ${String(loi || 'không rõ').slice(0, 60)}` });
  }
}

// Máy chủ mất kết nối: phiên đang chạy trên máy đó -> lỗi (chỉ tính phần đã chơi)
async function mayChuMatKetNoi(mayChuId) {
  const cacPhien = await db.query('SELECT id FROM phien_choi WHERE khoa_may_chu = ?', [mayChuId]);
  for (const { id } of cacPhien) await dongPhien(id, { trangThai: 'loi', lyDo: 'Máy chủ mất kết nối' });
}

// ===== KẾT NỐI ĐIỀU KHIỂN (signaling) =====

// Tab của người chơi xin điều khiển phiên. Trả { socketCu } nếu tab cũ bị thay.
async function ganNguoiChoi(phienId, nguoiDungId, socketId) {
  const p = await db.mot('SELECT id, nguoi_dung_id, may_chu_id, trang_thai FROM phien_choi WHERE id = ?', [phienId]);
  if (!p || p.nguoi_dung_id !== nguoiDungId) throw new LoiHttp(404, 'Không tìm thấy phiên chơi');
  if (!['dang_khoi_dong', 'dang_choi'].includes(p.trang_thai)) throw new LoiHttp(409, 'Phiên chưa được cấp máy hoặc đã kết thúc');
  const cu = nguoiDieuKhien.get(phienId);
  nguoiDieuKhien.set(phienId, { socketId, matKetNoiLuc: null });
  return { mayChuId: p.may_chu_id, socketCu: cu && cu.socketId !== socketId ? cu.socketId : null };
}

function laNguoiDieuKhien(phienId, socketId) {
  const dk = nguoiDieuKhien.get(phienId);
  return Boolean(dk && dk.socketId === socketId && !dk.matKetNoiLuc);
}

function socketDieuKhien(phienId) {
  const dk = nguoiDieuKhien.get(phienId);
  return dk && !dk.matKetNoiLuc ? dk.socketId : null;
}

// Socket người chơi rớt: ghi lại lúc rớt; quá 60 giây không quay lại thì bộ giám sát kết thúc phiên
function nguoiChoiRot(socketId) {
  const cacPhien = [];
  for (const [phienId, dk] of nguoiDieuKhien) {
    if (dk.socketId === socketId && !dk.matKetNoiLuc) {
      dk.matKetNoiLuc = Date.now();
      cacPhien.push(phienId);
    }
  }
  return cacPhien;
}

// ===== BỘ GIÁM SÁT (chạy mỗi 10 giây) =====
const CHO_QUAY_LAI_MS = 60 * 1000;

async function giamSat() {
  // 1. Phiên đang chơi: ghi nhịp (để tính tiền nếu server sập), hết giờ thì kết thúc, sắp hết thì cảnh báo
  await db.query("UPDATE phien_choi SET nhip_cuoi_luc = NOW() WHERE trang_thai = 'dang_choi'");
  const dangChoi = await db.query(
    // CAST ... AS SIGNED: cột so_du_giay không dấu (UNSIGNED), trừ ra số âm thì MySQL báo lỗi tràn số
    `SELECT p.id, p.nguoi_dung_id, CAST(nd.so_du_giay AS SIGNED) - TIMESTAMPDIFF(SECOND, p.bat_dau_luc, NOW()) AS con_lai
     FROM phien_choi p JOIN nguoi_dung nd ON nd.id = p.nguoi_dung_id WHERE p.trang_thai = 'dang_choi'`
  );
  for (const p of dangChoi) {
    const conLai = Number(p.con_lai);
    if (conLai <= 0) {
      await dongPhien(p.id, { lyDo: 'Hết giờ chơi' });
    } else if (conLai <= config.phien.canhBaoTruocGiay && !daCanhBao.has(p.id)) {
      daCanhBao.add(p.id);
      thongBao.guiNguoiDung(p.nguoi_dung_id, 'phien:sap-het-gio', { phienId: p.id, conLaiGiay: conLai });
    }
  }
  // 2. Cấp máy rồi mà quá lâu chưa chơi được (máy treo / người chơi bỏ đi) -> hủy, không tính tiền
  const treo = await db.query(
    "SELECT id FROM phien_choi WHERE trang_thai = 'dang_khoi_dong' AND cap_may_luc < NOW() - INTERVAL ? SECOND",
    [config.phien.khoiDongToiDaGiay]
  );
  for (const { id } of treo) await dongPhien(id, { trangThai: 'loi', lyDo: 'Quá thời gian khởi động' });
  // 2b. Được cấp máy > 30 giây mà KHÔNG có tab nào vào phiên và người chơi không mở trang nào (đã bỏ đi)
  //     -> hủy để nhường máy cho người đang chờ thật (lỗi rv H-2: trước đây giữ máy tới hết thời gian khởi động)
  const khongAiVao = await db.query(
    "SELECT id, nguoi_dung_id FROM phien_choi WHERE trang_thai = 'dang_khoi_dong' AND cap_may_luc < NOW() - INTERVAL 30 SECOND"
  );
  //     Phải vắng mặt ở 2 lượt giám sát LIÊN TIẾP (~10 giây): người chơi bấm F5 đúng lúc giám sát chạy thì không bị hủy oan.
  const vangLanNay = new Set();
  for (const p of khongAiVao) {
    if (nguoiDieuKhien.has(p.id) || thongBao.nguoiDungOnline(p.nguoi_dung_id)) continue;
    if (nghiBoDi.has(p.id)) await dongPhien(p.id, { trangThai: 'huy', lyDo: 'Người chơi không vào phiên' });
    else vangLanNay.add(p.id);
  }
  nghiBoDi = vangLanNay;
  // 3. Chờ quá lâu trong hàng -> hủy
  const choLau = await db.query(
    "SELECT id FROM phien_choi WHERE trang_thai = 'cho_may' AND vao_hang_luc < NOW() - INTERVAL ? MINUTE",
    [config.phien.hangChoToiDaPhut]
  );
  for (const { id } of choLau) await dongPhien(id, { trangThai: 'huy', lyDo: 'Chờ quá lâu' });
  // 4. Người chơi rớt mạng quá 60 giây -> kết thúc phiên
  for (const [phienId, dk] of nguoiDieuKhien) {
    if (dk.matKetNoiLuc && Date.now() - dk.matKetNoiLuc > CHO_QUAY_LAI_MS) {
      await dongPhien(phienId, { lyDo: 'Người chơi mất kết nối' });
    }
  }
  // 5. Đơn hàng chờ thanh toán quá lâu -> hết hạn
  await db.query(
    "UPDATE don_hang SET trang_thai = 'het_han' WHERE trang_thai = 'cho_thanh_toan' AND tao_luc < NOW() - INTERVAL ? MINUTE",
    [config.thanhToan.phutHetHan * 2]
  );
}

// Server vừa khởi động lại: phiên đang chơi dở được tính tiền đến nhịp giám sát cuối; phiên chưa chơi thì hủy
async function khoiPhucSauKhoiDong() {
  const dangMo = await db.query("SELECT id, trang_thai FROM phien_choi WHERE trang_thai IN ('cho_may', 'dang_khoi_dong', 'dang_choi')");
  for (const p of dangMo) {
    if (p.trang_thai === 'dang_choi') {
      await ketThucPhien(p.id, { trangThai: 'loi', lyDo: 'Server khởi động lại', dungNhipCuoi: true });
    } else {
      await ketThucPhien(p.id, { trangThai: 'huy', lyDo: 'Server khởi động lại' });
    }
  }
  if (dangMo.length) console.log(`[Điều phối] Đã đóng ${dangMo.length} phiên dở dang từ lần chạy trước`);
}

// Cho kiểm thử: đợi mọi lần cấp máy đang xếp hàng chạy xong
function doiCapMayXong() {
  return hangDoi;
}

function xoaTrangThaiRam() {
  nguoiDieuKhien.clear();
  daCanhBao.clear();
}

module.exports = {
  capMay, xinChoi, layPhien, phienHienTai, roiPhien, dongPhien, mayChuBao, mayChuMatKetNoi,
  ganNguoiChoi, laNguoiDieuKhien, socketDieuKhien, nguoiChoiRot, giamSat, khoiPhucSauKhoiDong,
  baoThayDoi, baoHangCho, moTaPhien, docPhien, doiCapMayXong, xoaTrangThaiRam,
};
