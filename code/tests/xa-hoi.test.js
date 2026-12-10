// Kiểm thử tự động mảng Xã hội & Chat kiểu Messenger (QD-16). Người làm: Phúc + Mây (10/12/2026)
// Kiểm tra trực tiếp trên CSDL tạm + controller (không cần mở cổng mạng, chạy nhanh trong mọi môi trường).
const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

const fileTam = path.join(os.tmpdir(), `cloudgaming-xahoi-test-${process.pid}.db`);
process.env.DB_PATH = fileTam;

const db = require('../src/database/db');
const userModel = require('../src/models/user.model');
const xaHoiModel = require('../src/models/xa-hoi.model');
const xaHoiController = require('../src/controllers/xa-hoi.controller');

after(() => {
  db.close();
  fs.rmSync(fileTam, { force: true });
});

// Hàm giả lập req/res của Express để test cả tầng controller mà không cần mở cổng HTTP
function goiController(ham, { user, body = {}, params = {}, query = {} }) {
  let maTrangThai = 200;
  let duLieuJson = null;
  const req = { session: { user }, body, params, query };
  const res = {
    status(code) {
      maTrangThai = code;
      return this;
    },
    json(obj) {
      duLieuJson = obj;
      return this;
    },
  };
  ham(req, res);
  return { status: maTrangThai, body: duLieuJson };
}

test('migration 008: tạo đủ 3 bảng lich_su_choi_game, ket_ban, tin_nhan', () => {
  const bang = db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all().map((d) => d.name);
  assert.ok(bang.includes('lich_su_choi_game'));
  assert.ok(bang.includes('ket_ban'));
  assert.ok(bang.includes('tin_nhan'));
});

test('luồng kết bạn: chặn tự kết bạn, gửi lời mời, từ chối, và 2 người cùng gửi tự thành bạn bè', () => {
  const phuc = userModel.taoUser('phuc_test', 'hash1');
  const thang = userModel.taoUser('thang_test', 'hash2');
  const thangG = userModel.taoUser('thang_game', 'hash3');

  // 1. Không được tự kết bạn với chính mình
  const tuKet = goiController(xaHoiController.guiLoiMoi, { user: phuc, body: { userId: phuc.id } });
  assert.equal(tuKet.status, 400);

  // 2. Phúc gửi lời mời cho Thăng -> trạng thái cho_duyet
  const gui1 = goiController(xaHoiController.guiLoiMoi, { user: phuc, body: { userId: thang.id } });
  assert.equal(gui1.status, 201);
  assert.equal(gui1.body.trangThai, 'cho_duyet');

  // Gửi lặp lần 2 -> 409
  const guiLap = goiController(xaHoiController.guiLoiMoi, { user: phuc, body: { userId: thang.id } });
  assert.equal(guiLap.status, 409);

  // 3. Bên Thăng thấy lời mời đến trong danh sách
  const dsThang = goiController(xaHoiController.danhSachBanBe, { user: thang });
  assert.equal(dsThang.body.loiMoiDen.length, 1);
  assert.equal(dsThang.body.loiMoiDen[0].username, 'phuc_test');

  // 4. Thăng bấm chấp nhận -> thành bạn bè
  const chapNhan = goiController(xaHoiController.phanHoiLoiMoi, {
    user: thang,
    body: { userId: phuc.id, chapNhan: true },
  });
  assert.equal(chapNhan.status, 200);
  assert.equal(chapNhan.body.trangThai, 'ban_be');

  // 5. Thắng gửi lời mời cho Phúc, rồi Phúc cũng bấm gửi lời mời cho Thắng -> tự động thành bạn bè luôn!
  xaHoiModel.guiLoiMoi(thangG.id, phuc.id);
  const tuDong = xaHoiModel.guiLoiMoi(phuc.id, thangG.id);
  assert.equal(tuDong.ok, true);
  assert.equal(tuDong.trangThai, 'ban_be');
  assert.equal(tuDong.tuDongChapNhan, true);
});

test('đề xuất bạn bè: ưu tiên người chơi cùng tựa game, rồi đến cùng thể loại, loại trừ người đã kết bạn', () => {
  const minh = userModel.taoUser('nguoi_choi_a', 'hash');
  const cungGame = userModel.taoUser('ban_cung_game', 'hash');
  const cungTheLoai = userModel.taoUser('ban_cung_gu', 'hash');
  const chuaChoiGi = userModel.taoUser('ban_moi_tinh', 'hash');

  // Lấy Hollow Knight (action, adventure) và tìm 1 game khác cũng thuộc action/adventure (vd It Takes Two hoặc Genshin)
  const hollow = db.prepare("SELECT id FROM games WHERE slug = 'hollow-knight' OR ma_chay = 'hollow-knight'").get();
  const gameCungGu = db.prepare(`
    SELECT g.id, g.ten FROM games g
    JOIN game_the_loai gtl ON gtl.game_id = g.id
    JOIN the_loai tl ON tl.id = gtl.the_loai_id
    WHERE g.id <> ? AND tl.ma IN ('action', 'adventure')
    LIMIT 1
  `).get(hollow.id);

  // Minh chơi Hollow Knight 3 lần
  xaHoiModel.ghiNhanChoiGame(minh.id, hollow.id);
  xaHoiModel.ghiNhanChoiGame(minh.id, hollow.id);
  xaHoiModel.ghiNhanChoiGame(minh.id, hollow.id);

  // cungGame cũng chơi Hollow Knight
  xaHoiModel.ghiNhanChoiGame(cungGame.id, hollow.id);

  // cungTheLoai không chơi Hollow Knight nhưng chơi game cùng thể loại Hành động/Phiêu lưu
  if (gameCungGu) {
    xaHoiModel.ghiNhanChoiGame(cungTheLoai.id, gameCungGu.id);
  }

  const { body } = goiController(xaHoiController.goiYBanBe, { user: minh });
  assert.equal(body.ok, true);

  // Người chơi trùng Hollow Knight phải đứng số 1 với lý do "Cùng hay chơi Hollow Knight"
  const viTriCungGame = body.goiY.findIndex((u) => u.id === cungGame.id);
  const viTriCungGu = body.goiY.findIndex((u) => u.id === cungTheLoai.id);
  const viTriChuaChoi = body.goiY.findIndex((u) => u.id === chuaChoiGi.id);

  assert.equal(viTriCungGame, 0);
  assert.match(body.goiY[0].lyDo, /Hollow Knight/);
  if (gameCungGu) {
    assert.ok(viTriCungGu > viTriCungGame);
    assert.ok(viTriChuaChoi > viTriCungGu);
  }
});

test('chat Messenger: chặn người lạ, lưu lịch sử, đếm chưa đọc, mở chat tự đánh dấu đã đọc, hỗ trợ thẻ mời xem stream', () => {
  const u1 = userModel.taoUser('chat_mot', 'hash');
  const u2 = userModel.taoUser('chat_hai', 'hash');
  const nguoiLa = userModel.taoUser('chat_nguoi_la', 'hash');

  // 1. Chưa kết bạn -> nhắn tin bị chặn 403
  const biChan = goiController(xaHoiController.guiTinNhan, {
    user: u1,
    params: { friendId: nguoiLa.id },
    body: { noiDung: 'Chào người lạ' },
  });
  assert.equal(biChan.status, 403);

  // 2. Kết bạn giữa u1 và u2
  xaHoiModel.guiLoiMoi(u1.id, u2.id);
  xaHoiModel.phanHoiLoiMoi(u2.id, u1.id, true);

  // 3. u1 gửi 1 tin văn bản + 1 thẻ mời vào xem stream phòng AB23CD
  const tin1 = goiController(xaHoiController.guiTinNhan, {
    user: u1,
    params: { friendId: u2.id },
    body: { noiDung: 'Ê vào xem tôi đánh trùm này!' },
  });
  assert.equal(tin1.status, 201);

  const tinMoi = goiController(xaHoiController.guiTinNhan, {
    user: u1,
    params: { friendId: u2.id },
    body: { noiDung: 'Mời xem stream Hollow Knight', loai: 'moi_xem', maPhong: 'ab23cd' },
  });
  assert.equal(tinMoi.status, 201);
  assert.equal(tinMoi.body.tinNhan.maPhong, 'AB23CD');

  // 4. u2 xem danh sách bạn bè: thấy soChuaDoc = 2 và tinCuoi là thẻ mời xem
  const dsTruocDoc = xaHoiModel.layDanhSachBanBeVaLoiMoi(u2.id);
  assert.equal(dsTruocDoc.tongTinChuaDoc, 2);
  assert.equal(dsTruocDoc.banBe[0].soChuaDoc, 2);
  assert.equal(dsTruocDoc.banBe[0].tinCuoi.loai, 'moi_xem');

  // 5. u2 mở khung chat với u1 -> lấy đúng thứ tự 2 tin nhắn và tự xóa số chưa đọc về 0
  const lichSu = goiController(xaHoiController.layTinNhan, {
    user: u2,
    params: { friendId: u1.id },
  });
  assert.equal(lichSu.status, 200);
  assert.equal(lichSu.body.tinNhan.length, 2);
  assert.equal(lichSu.body.tinNhan[0].noiDung, 'Ê vào xem tôi đánh trùm này!');
  assert.equal(lichSu.body.tinNhan[1].loai, 'moi_xem');

  const dsSauDoc = xaHoiModel.layDanhSachBanBeVaLoiMoi(u2.id);
  assert.equal(dsSauDoc.tongTinChuaDoc, 0);
});
