// Model Xã hội & Tin nhắn kiểu Messenger (QD-16). Người làm: Phúc + Mây (10/12/2026)
// Đọc/ghi 3 bảng: lich_su_choi_game, ket_ban, tin_nhan.
const db = require('../database/db');

// ===== 1. GHI NHẬN LỊCH SỬ CHƠI GAME (phục vụ gợi ý bạn bè cùng sở thích) =====

function ghiNhanChoiGame(userId, gameId) {
  const game = db.prepare('SELECT id FROM games WHERE id = ?').get(gameId);
  if (!game) return false;

  // UPSERT: lần đầu chơi thì thêm dòng mới (so_lan = 1), chơi lại thì cộng thêm 1 và cập nhật thời điểm
  db.prepare(`
    INSERT INTO lich_su_choi_game (user_id, game_id, so_lan, lan_cuoi)
    VALUES (?, ?, 1, CURRENT_TIMESTAMP)
    ON CONFLICT(user_id, game_id) DO UPDATE SET
      so_lan = so_lan + 1,
      lan_cuoi = CURRENT_TIMESTAMP
  `).run(userId, gameId);
  return true;
}

// ===== 2. QUAN HỆ KẾT BẠN =====

// Tra mối quan hệ giữa 2 user bất kỳ (dùng đúng unique index MIN/MAX)
function layQuanHe(userA, userB) {
  return db.prepare(`
    SELECT id, nguoi_gui_id, nguoi_nhan_id, trang_thai, created_at, updated_at
    FROM ket_ban
    WHERE MIN(nguoi_gui_id, nguoi_nhan_id) = ?
      AND MAX(nguoi_gui_id, nguoi_nhan_id) = ?
  `).get(Math.min(userA, userB), Math.max(userA, userB));
}

function laBanBe(userA, userB) {
  const qh = layQuanHe(userA, userB);
  return Boolean(qh && qh.trang_thai === 'ban_be');
}

// Gửi lời mời kết bạn. Nếu bên kia cũng đã gửi cho mình trước đó -> tự động thành bạn bè luôn!
function guiLoiMoi(nguoiGuiId, nguoiNhanId) {
  if (nguoiGuiId === nguoiNhanId) {
    return { ok: false, status: 400, loi: 'Không thể tự kết bạn với chính mình' };
  }
  const nguoiNhan = db.prepare('SELECT id, username FROM users WHERE id = ?').get(nguoiNhanId);
  if (!nguoiNhan) {
    return { ok: false, status: 404, loi: 'Không tìm thấy người chơi này' };
  }

  const hienTai = layQuanHe(nguoiGuiId, nguoiNhanId);
  if (hienTai) {
    if (hienTai.trang_thai === 'ban_be') {
      return { ok: false, status: 409, loi: 'Hai bạn đã là bạn bè' };
    }
    if (hienTai.nguoi_gui_id === nguoiGuiId) {
      return { ok: false, status: 409, loi: 'Bạn đã gửi lời mời cho người này rồi' };
    }
    // Người kia đã gửi lời mời cho mình -> nâng lên 'ban_be' luôn
    db.prepare(`
      UPDATE ket_ban
      SET trang_thai = 'ban_be', updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `).run(hienTai.id);
    return { ok: true, trangThai: 'ban_be', tuDongChapNhan: true, nguoiNhan };
  }

  db.prepare(`
    INSERT INTO ket_ban (nguoi_gui_id, nguoi_nhan_id, trang_thai)
    VALUES (?, ?, 'cho_duyet')
  `).run(nguoiGuiId, nguoiNhanId);

  return { ok: true, trangThai: 'cho_duyet', tuDongChapNhan: false, nguoiNhan };
}

// Người nhận bấm Chấp nhận (chapNhan = true) hoặc Từ chối (chapNhan = false)
function phanHoiLoiMoi(nguoiNhanId, nguoiGuiId, chapNhan) {
  const loiMoi = db.prepare(`
    SELECT id FROM ket_ban
    WHERE nguoi_gui_id = ? AND nguoi_nhan_id = ? AND trang_thai = 'cho_duyet'
  `).get(nguoiGuiId, nguoiNhanId);

  if (!loiMoi) {
    return { ok: false, status: 404, loi: 'Không tìm thấy lời mời kết bạn đang chờ' };
  }

  if (chapNhan) {
    db.prepare(`
      UPDATE ket_ban
      SET trang_thai = 'ban_be', updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `).run(loiMoi.id);
    return { ok: true, trangThai: 'ban_be' };
  }

  db.prepare('DELETE FROM ket_ban WHERE id = ?').run(loiMoi.id);
  return { ok: true, trangThai: 'da_tu_choi' };
}

// Hủy kết bạn hoặc thu hồi lời mời mình đã gửi
function xoaQuanHe(userId, doiPhuongId) {
  const kq = db.prepare(`
    DELETE FROM ket_ban
    WHERE MIN(nguoi_gui_id, nguoi_nhan_id) = ?
      AND MAX(nguoi_gui_id, nguoi_nhan_id) = ?
  `).run(Math.min(userId, doiPhuongId), Math.max(userId, doiPhuongId));
  return { ok: true, daXoa: kq.changes > 0 };
}

// Lấy trọn bộ danh sách bạn bè (kèm tin nhắn cuối + số tin chưa đọc kiểu Messenger) và lời mời
function layDanhSachBanBeVaLoiMoi(userId) {
  const dsBan = db.prepare(`
    SELECT
      u.id,
      u.username,
      kb.updated_at AS ket_ban_luc,
      (
        SELECT COUNT(*) FROM tin_nhan tn
        WHERE tn.nguoi_gui_id = u.id AND tn.nguoi_nhan_id = @userId AND tn.da_doc = 0
      ) AS so_chua_doc
    FROM ket_ban kb
    JOIN users u ON u.id = CASE
      WHEN kb.nguoi_gui_id = @userId THEN kb.nguoi_nhan_id
      ELSE kb.nguoi_gui_id
    END
    WHERE (kb.nguoi_gui_id = @userId OR kb.nguoi_nhan_id = @userId)
      AND kb.trang_thai = 'ban_be'
  `).all({ userId });

  const cauTinCuoi = db.prepare(`
    SELECT id, nguoi_gui_id, noi_dung, loai, ma_phong, created_at
    FROM tin_nhan
    WHERE MIN(nguoi_gui_id, nguoi_nhan_id) = ?
      AND MAX(nguoi_gui_id, nguoi_nhan_id) = ?
    ORDER BY id DESC
    LIMIT 1
  `);

  const banBe = dsBan
    .map((b) => {
      const tinCuoi = cauTinCuoi.get(Math.min(userId, b.id), Math.max(userId, b.id)) || null;
      return {
        id: b.id,
        username: b.username,
        soChuaDoc: b.so_chua_doc,
        tinCuoi: tinCuoi
          ? {
              id: tinCuoi.id,
              nguoiGuiId: tinCuoi.nguoi_gui_id,
              noiDung: tinCuoi.noi_dung,
              loai: tinCuoi.loai,
              maPhong: tinCuoi.ma_phong,
              createdAt: tinCuoi.created_at,
            }
          : null,
        sapXepLuc: tinCuoi ? tinCuoi.created_at : b.ket_ban_luc,
      };
    })
    // Người vừa nhắn tin gần nhất xếp lên đầu giống Messenger
    .sort((a, b) => String(b.sapXepLuc || '').localeCompare(String(a.sapXepLuc || '')));

  const loiMoiDen = db.prepare(`
    SELECT u.id, u.username, kb.created_at AS createdAt
    FROM ket_ban kb
    JOIN users u ON u.id = kb.nguoi_gui_id
    WHERE kb.nguoi_nhan_id = ? AND kb.trang_thai = 'cho_duyet'
    ORDER BY kb.id DESC
  `).all(userId);

  const loiMoiDaGui = db.prepare(`
    SELECT u.id, u.username, kb.created_at AS createdAt
    FROM ket_ban kb
    JOIN users u ON u.id = kb.nguoi_nhan_id
    WHERE kb.nguoi_gui_id = ? AND kb.trang_thai = 'cho_duyet'
    ORDER BY kb.id DESC
  `).all(userId);

  const tongTinChuaDoc = banBe.reduce((tong, b) => tong + b.soChuaDoc, 0);

  return {
    banBe,
    loiMoiDen,
    loiMoiDaGui,
    tongTinChuaDoc,
    tongThongBao: tongTinChuaDoc + loiMoiDen.length,
  };
}

// Chỉ lấy mảng ID bạn bè (dùng cho Socket.IO báo Online/Offline nhanh)
function layIdBanBe(userId) {
  return db.prepare(`
    SELECT CASE WHEN nguoi_gui_id = @userId THEN nguoi_nhan_id ELSE nguoi_gui_id END AS friend_id
    FROM ket_ban
    WHERE (nguoi_gui_id = @userId OR nguoi_nhan_id = @userId) AND trang_thai = 'ban_be'
  `).all({ userId }).map((d) => d.friend_id);
}

// ===== 3. TÌM KIẾM & GỢI Ý BẠN BÈ THEO GAME HAY CHƠI =====

function timNguoiChoi(userId, tuKhoa, gioiHan = 10) {
  const sach = String(tuKhoa || '').trim();
  if (!sach) return [];
  // Thoát ký tự đặc biệt % và _ của SQL LIKE để người dùng gõ "_" không biến thành ký tự đại diện
  const mauLike = `%${sach.replace(/[\\%_]/g, '\\$&')}%`;

  const nguoi = db.prepare(`
    SELECT id, username
    FROM users
    WHERE id <> ? AND username LIKE ? ESCAPE '\\'
    ORDER BY username ASC
    LIMIT ?
  `).all(userId, mauLike, gioiHan);

  return nguoi.map((u) => {
    const qh = layQuanHe(userId, u.id);
    let trangThaiQuanHe = 'chua_ket_ban';
    if (qh) {
      if (qh.trang_thai === 'ban_be') trangThaiQuanHe = 'ban_be';
      else if (qh.nguoi_gui_id === userId) trangThaiQuanHe = 'da_gui';
      else trangThaiQuanHe = 'cho_minh_duyet';
    }
    return { id: u.id, username: u.username, quanHe: trangThaiQuanHe };
  });
}

// Đề xuất những người chơi chưa kết bạn có chơi CÙNG GAME hoặc GAME CÙNG THỂ LOẠI mà mình hay chơi
function goiYBanBe(userId, gioiHan = 8) {
  // 1. Game mình đã chơi (xếp từ chơi nhiều nhất xuống)
  const gameCuaMinh = db.prepare(`
    SELECT ls.game_id, g.ten, ls.so_lan
    FROM lich_su_choi_game ls
    JOIN games g ON g.id = ls.game_id
    WHERE ls.user_id = ?
    ORDER BY ls.so_lan DESC, ls.lan_cuoi DESC
  `).all(userId);

  const mapGameMinh = new Map(gameCuaMinh.map((g) => [g.game_id, g]));

  // Các thể loại từ những game mình hay chơi (để tìm người chơi "tựa game liên quan")
  const theLoaiMinh = new Map(); // the_loai_id -> ten
  if (gameCuaMinh.length > 0) {
    const dsTheLoai = db.prepare(`
      SELECT DISTINCT tl.id, tl.ten
      FROM lich_su_choi_game ls
      JOIN game_the_loai gtl ON gtl.game_id = ls.game_id
      JOIN the_loai tl ON tl.id = gtl.the_loai_id
      WHERE ls.user_id = ?
    `).all(userId);
    for (const tl of dsTheLoai) theLoaiMinh.set(tl.id, tl.ten);
  }

  // 2. Lấy các người chơi chưa có bất kỳ quan hệ nào trong bảng ket_ban với mình
  const ungVien = db.prepare(`
    SELECT u.id, u.username
    FROM users u
    WHERE u.id <> @userId
      AND NOT EXISTS (
        SELECT 1 FROM ket_ban kb
        WHERE MIN(kb.nguoi_gui_id, kb.nguoi_nhan_id) = MIN(@userId, u.id)
          AND MAX(kb.nguoi_gui_id, kb.nguoi_nhan_id) = MAX(@userId, u.id)
      )
    ORDER BY u.id DESC
    LIMIT 50
  `).all({ userId });

  if (!ungVien.length) return [];

  const cauGameUngVien = db.prepare(`
    SELECT ls.game_id, g.ten, ls.so_lan
    FROM lich_su_choi_game ls
    JOIN games g ON g.id = ls.game_id
    WHERE ls.user_id = ?
    ORDER BY ls.so_lan DESC, ls.lan_cuoi DESC
  `);

  const cauTheLoaiGame = db.prepare(`
    SELECT tl.id, tl.ten
    FROM game_the_loai gtl
    JOIN the_loai tl ON tl.id = gtl.the_loai_id
    WHERE gtl.game_id = ?
  `);

  // 3. Chấm điểm độ hợp gu game cho từng ứng viên
  const ketQua = ungVien.map((uv) => {
    const dsGameUv = cauGameUngVien.all(uv.id);
    let diem = 0;
    const gameChung = [];
    const goiYLienQuan = [];

    for (const g of dsGameUv) {
      if (mapGameMinh.has(g.game_id)) {
        // Cùng chơi đúng tựa game đó -> điểm cao nhất (+5 điểm + số lần chơi)
        diem += 5 + Math.min(g.so_lan, 3);
        gameChung.push(g.ten);
      } else if (theLoaiMinh.size > 0) {
        // Không trùng tên game, nhưng kiểm tra xem có trùng thể loại (tựa game liên quan) không
        const tlCuaGame = cauTheLoaiGame.all(g.game_id);
        const tlTrung = tlCuaGame.find((tl) => theLoaiMinh.has(tl.id));
        if (tlTrung) {
          diem += 2;
          goiYLienQuan.push({ tenGame: g.ten, tenTheLoai: tlTrung.ten });
        }
      }
    }

    let lyDo = 'Gợi ý kết bạn';
    if (gameChung.length > 0) {
      lyDo = `Cùng hay chơi ${gameChung.slice(0, 2).join(', ')}`;
    } else if (goiYLienQuan.length > 0) {
      lyDo = `Hay chơi ${goiYLienQuan[0].tenGame} (cùng gu ${goiYLienQuan[0].tenTheLoai})`;
    } else if (dsGameUv.length > 0) {
      lyDo = `Hay chơi ${dsGameUv.slice(0, 2).map((x) => x.ten).join(', ')}`;
    }

    return {
      id: uv.id,
      username: uv.username,
      diem,
      gameChung,
      gameHayChoi: dsGameUv.slice(0, 3).map((x) => x.ten),
      lyDo,
    };
  });

  // Sắp xếp ưu tiên: điểm hợp gu cao nhất -> người chăm chơi game -> tài khoản mới
  return ketQua
    .sort((a, b) => (b.diem - a.diem) || (b.gameHayChoi.length - a.gameHayChoi.length) || (b.id - a.id))
    .slice(0, gioiHan);
}

// ===== 4. TIN NHẮN 1-1 KIỂU MESSENGER =====

function guiTinNhan({ nguoiGuiId, nguoiNhanId, noiDung, loai = 'van_ban', maPhong = null }) {
  if (!laBanBe(nguoiGuiId, nguoiNhanId)) {
    return { ok: false, status: 403, loi: 'Hai bạn cần kết bạn trước khi nhắn tin' };
  }

  const chu = String(noiDung || '').trim();
  if (!chu) {
    return { ok: false, status: 400, loi: 'Nội dung tin nhắn không được để trống' };
  }
  if (chu.length > 1000) {
    return { ok: false, status: 400, loi: 'Tin nhắn tối đa 1000 ký tự' };
  }

  const loaiHopLe = loai === 'moi_xem' ? 'moi_xem' : 'van_ban';
  let phongHopLe = null;
  if (loaiHopLe === 'moi_xem') {
    const ma = String(maPhong || '').trim().toUpperCase();
    if (!/^[A-Z0-9]{6}$/.test(ma)) {
      return { ok: false, status: 400, loi: 'Mã phòng mời xem không hợp lệ' };
    }
    phongHopLe = ma;
  }

  const kq = db.prepare(`
    INSERT INTO tin_nhan (nguoi_gui_id, nguoi_nhan_id, noi_dung, loai, ma_phong)
    VALUES (?, ?, ?, ?, ?)
  `).run(nguoiGuiId, nguoiNhanId, chu, loaiHopLe, phongHopLe);

  const tin = db.prepare(`
    SELECT id, nguoi_gui_id AS nguoiGuiId, nguoi_nhan_id AS nguoiNhanId,
           noi_dung AS noiDung, loai, ma_phong AS maPhong,
           da_doc AS daDoc, created_at AS createdAt
    FROM tin_nhan
    WHERE id = ?
  `).get(kq.lastInsertRowid);

  return { ok: true, tinNhan: tin };
}

// Lấy lịch sử hội thoại giữa userId và friendId + đánh dấu đã đọc các tin friendId gửi cho userId
function layLichSuTinNhan(userId, friendId, { gioiHan = 50 } = {}) {
  if (!laBanBe(userId, friendId)) {
    return { ok: false, status: 403, loi: 'Hai bạn chưa là bạn bè' };
  }

  const soTinVuaDoc = db.prepare(`
    UPDATE tin_nhan
    SET da_doc = 1
    WHERE nguoi_gui_id = ? AND nguoi_nhan_id = ? AND da_doc = 0
  `).run(friendId, userId).changes;

  // Lấy N tin mới nhất (DESC) rồi đảo lại (ASC) để hiển thị từ trên xuống dưới như Messenger
  const ds = db.prepare(`
    SELECT id, nguoi_gui_id AS nguoiGuiId, nguoi_nhan_id AS nguoiNhanId,
           noi_dung AS noiDung, loai, ma_phong AS maPhong,
           da_doc AS daDoc, created_at AS createdAt
    FROM tin_nhan
    WHERE MIN(nguoi_gui_id, nguoi_nhan_id) = ?
      AND MAX(nguoi_gui_id, nguoi_nhan_id) = ?
    ORDER BY id DESC
    LIMIT ?
  `).all(Math.min(userId, friendId), Math.max(userId, friendId), Math.min(100, Math.max(1, Number(gioiHan) || 50)));

  ds.reverse();
  return { ok: true, tinNhan: ds, soTinVuaDoc };
}

function danhDauDaDoc(userId, friendId) {
  const changes = db.prepare(`
    UPDATE tin_nhan
    SET da_doc = 1
    WHERE nguoi_gui_id = ? AND nguoi_nhan_id = ? AND da_doc = 0
  `).run(friendId, userId).changes;
  return { ok: true, soTinVuaDoc: changes };
}

module.exports = {
  ghiNhanChoiGame,
  layQuanHe,
  laBanBe,
  guiLoiMoi,
  phanHoiLoiMoi,
  xoaQuanHe,
  layDanhSachBanBeVaLoiMoi,
  layIdBanBe,
  timNguoiChoi,
  goiYBanBe,
  guiTinNhan,
  layLichSuTinNhan,
  danhDauDaDoc,
};
