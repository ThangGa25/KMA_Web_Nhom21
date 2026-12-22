// Kiểm thử MÁY CHỦ CHƠI GAME (AC-09, AC-10, AC-11): khóa bí mật, khai báo game, bảo trì, xóa, dò khóa.
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
// Phải đặt TRƯỚC khi nạp app: kiểm thử lấy IP thật từ X-Forwarded-For như khi chạy sau proxy (cPanel/nginx)
process.env.TRUST_PROXY = '1';
const mt = require('./helpers/moi-truong');
const { ketNoiMayChu } = require('./helpers/may-chu-gia');

let db;
let tokenAdmin;
const KHOA_DEMO = 'khoa-may-demo-kiem-thu-0123456789';
const cacSocket = [];

const ad = (pt, duong) => mt.api()[pt](duong).set('Authorization', `Bearer ${tokenAdmin}`);
const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex');
const nghi = (ms) => new Promise((x) => setTimeout(x, ms));
const tenMoi = () => `MAY-TEST-${crypto.randomBytes(4).toString('hex')}`;

async function taoMay(ten = tenMoi()) {
  const res = await ad('post', '/api/admin/may-chu').send({ ten, moTa: 'Máy thử' });
  assert.equal(res.status, 201, JSON.stringify(res.body));
  return { id: res.body.id, khoa: res.body.khoa, ten };
}
async function noi(maMay, khoa, games = []) {
  const may = await ketNoiMayChu(mt.layDiaChi(), { maMay, khoa, games });
  cacSocket.push(may.socket);
  return may;
}
// Đợi socket bị ngắt (trả true) hoặc hết thời gian (false)
function choNgat(socket, ms = 2000) {
  return new Promise((xong) => {
    if (socket.disconnected) return xong(true);
    const hen = setTimeout(() => xong(false), ms);
    socket.once('disconnect', () => { clearTimeout(hen); xong(true); });
  });
}
async function idGame(maChay) {
  return (await db.mot('SELECT id FROM game WHERE ma_chay = ?', [maChay])).id;
}

describe('Máy chủ chơi game', () => {
  before(async () => {
    await mt.batDau();
    db = require('../src/db/pool');
    tokenAdmin = (await mt.dangNhap(mt.TAI_KHOAN.admin.email, mt.TAI_KHOAN.admin.matKhau)).token;
  });
  after(async () => {
    cacSocket.forEach((s) => s.disconnect());
    await nghi(600); // để server xử lý xong các sự kiện ngắt kết nối trước khi đóng CSDL
    await mt.ketThuc();
  });

  describe('AC-09 khóa bí mật', () => {
    it('AC-09: tạo máy -> trả khóa 1 lần; DB chỉ lưu sha256, KHÔNG đâu chứa khóa thật; danh sách không lộ khóa', async () => {
      const may = await taoMay();
      assert.ok(may.khoa.length >= 32);
      const dong = await db.mot('SELECT * FROM may_chu WHERE id = ?', [may.id]);
      assert.equal(dong.khoa_bam, sha256(may.khoa));
      assert.notEqual(dong.khoa_bam, may.khoa);
      assert.ok(!JSON.stringify(dong).includes(may.khoa));
      const ds = await ad('get', '/api/admin/may-chu');
      assert.ok(ds.body.mayChu.some((m) => m.id === may.id));
      assert.ok(!JSON.stringify(ds.body).includes(may.khoa));
      assert.ok(!JSON.stringify(ds.body).includes(dong.khoa_bam), 'danh sách không được lộ cả mã băm');
      assert.ok(ds.body.mayChu.every((m) => !('khoa' in m) && !('khoa_bam' in m)));
      assert.ok(await db.mot("SELECT id FROM nhat_ky WHERE hanh_dong = 'admin_them_may_chu'"));
      // 2 máy khác nhau có khóa khác nhau
      assert.notEqual((await taoMay()).khoa, may.khoa);
    });

    it('AC-09: tên máy trùng -> 409; tên rỗng / quá dài / sai kiểu -> 400; người chơi -> 403', async () => {
      const ten = tenMoi();
      await taoMay(ten);
      assert.equal((await ad('post', '/api/admin/may-chu').send({ ten })).status, 409);
      for (const t of ['', '   ', 'x'.repeat(81), 123, null]) {
        assert.equal((await ad('post', '/api/admin/may-chu').send({ ten: t })).status, 400, JSON.stringify(t));
      }
      assert.equal((await ad('post', '/api/admin/may-chu').send({ ten: 'x'.repeat(80) })).status, 201);
      const nc = await mt.taoNguoiChoi();
      assert.equal((await mt.api().post('/api/admin/may-chu').set('Authorization', `Bearer ${nc.token}`).send({ ten: tenMoi() })).status, 403);
    });

    it('AC-09: cấp lại khóa -> khóa cũ bị từ chối, socket đang nối bị ngắt, khóa mới dùng được', async () => {
      const may = await taoMay();
      const dangNoi = await noi(may.id, may.khoa, []);
      const bamCu = (await db.mot('SELECT khoa_bam FROM may_chu WHERE id = ?', [may.id])).khoa_bam;
      const res = await ad('post', `/api/admin/may-chu/${may.id}/cap-lai-khoa`);
      assert.equal(res.status, 200);
      assert.notEqual(res.body.khoa, may.khoa);
      assert.equal((await db.mot('SELECT khoa_bam FROM may_chu WHERE id = ?', [may.id])).khoa_bam, sha256(res.body.khoa));
      assert.notEqual(sha256(res.body.khoa), bamCu);
      assert.equal(await choNgat(dangNoi.socket), true, 'máy đang online phải bị ngắt ngay');
      await assert.rejects(ketNoiMayChu(mt.layDiaChi(), { maMay: may.id, khoa: may.khoa, games: [] }), /Sai mã máy/);
      const moi = await noi(may.id, res.body.khoa, []);
      assert.equal(moi.socket.connected, true);
      assert.ok(await db.mot("SELECT id FROM nhat_ky WHERE hanh_dong = 'admin_cap_lai_khoa' AND chi_tiet LIKE ?", [`%"id":${may.id}%`]));
    });

    it('AC-09: cấp lại khóa máy không tồn tại -> 404; người chơi -> 403', async () => {
      assert.equal((await ad('post', '/api/admin/may-chu/99999/cap-lai-khoa')).status, 404);
      const nc = await mt.taoNguoiChoi();
      assert.equal((await mt.api().post('/api/admin/may-chu/1/cap-lai-khoa').set('Authorization', `Bearer ${nc.token}`)).status, 403);
      // khóa máy demo không bị đổi
      assert.equal((await db.mot('SELECT khoa_bam FROM may_chu WHERE id = 1')).khoa_bam, sha256(KHOA_DEMO));
    });
  });

  describe('AC-10 kết nối + khai báo game', () => {
    it('AC-10: khóa đúng -> online, nhận "chao"; game khai báo lưu vào may_chu_game, mã lạ/độc hại bị bỏ qua', async () => {
      const may = await taoMay();
      const khaiBao = ['demo-ne-thien-thach', 'supertuxkart', 'khong-co-trong-thu-vien', '../etc/passwd', "x'; DROP TABLE game;--", 'HOA-THUONG', 42, null, ''];
      const m = await noi(may.id, may.khoa, khaiBao);
      const chao = await m.cho('chao');
      assert.equal(chao.id, may.id);
      assert.equal(chao.soGame, 2);
      const dong = await db.query('SELECT g.ma_chay FROM may_chu_game mcg JOIN game g ON g.id = mcg.game_id WHERE mcg.may_chu_id = ? ORDER BY g.ma_chay', [may.id]);
      assert.deepEqual(dong.map((d) => d.ma_chay), ['demo-ne-thien-thach', 'supertuxkart']);
      const [{ so }] = await db.query('SELECT COUNT(*) AS so FROM game');
      assert.equal(so, 12, 'không có game lạ nào bị tạo ra, bảng game còn nguyên');
      const ds = await ad('get', '/api/admin/may-chu');
      const mc = ds.body.mayChu.find((x) => x.id === may.id);
      assert.equal(mc.online, true);
      assert.match(mc.games, /SuperTuxKart/);
      assert.ok((await db.mot('SELECT online_cuoi, dia_chi_ip FROM may_chu WHERE id = ?', [may.id])).online_cuoi);
      assert.ok(await db.mot("SELECT id FROM nhat_ky WHERE hanh_dong = 'host_ket_noi' AND chi_tiet LIKE ?", [`%${may.ten}%`]));
    });

    it('AC-10: kết nối lại với danh sách khác -> danh sách game được THAY (không cộng dồn); không khai game -> rỗng', async () => {
      const may = await taoMay();
      const a = await noi(may.id, may.khoa, ['supertuxkart', 'xonotic']);
      await a.cho('chao');
      a.socket.disconnect();
      await nghi(200);
      const b = await noi(may.id, may.khoa, ['xonotic']);
      await b.cho('chao');
      const co = await db.query('SELECT game_id FROM may_chu_game WHERE may_chu_id = ?', [may.id]);
      assert.deepEqual(co.map((d) => d.game_id), [await idGame('xonotic')]);
      b.socket.disconnect();
      await nghi(200);
      const c = await noi(may.id, may.khoa);
      await c.cho('chao');
      assert.equal((await db.query('SELECT COUNT(*) AS so FROM may_chu_game WHERE may_chu_id = ?', [may.id]))[0].so, 0);
    });

    it('AC-10: máy online thì game hiện soMayOnline/soMayRanh đúng; máy offline -> về 0', async () => {
      const may = await taoMay();
      const m = await noi(may.id, may.khoa, ['luanti']);
      await m.cho('chao');
      const id = await idGame('luanti');
      const bat = (await mt.api().get(`/api/games/${id}`)).body.game;
      assert.equal(bat.soMayOnline, 1);
      assert.equal(bat.soMayRanh, 1);
      m.socket.disconnect();
      await nghi(400);
      const tat = (await mt.api().get(`/api/games/${id}`)).body.game;
      assert.equal(tat.soMayOnline, 0);
      assert.equal(tat.soMayRanh, 0);
      assert.ok(await db.mot("SELECT id FROM nhat_ky WHERE hanh_dong = 'host_mat_ket_noi' AND chi_tiet LIKE ?", [`%${may.ten}%`]));
    });

    it('AC-10: kết nối thứ hai của cùng máy thay kết nối cũ; máy vẫn online sau khi kết nối cũ bị ngắt', async () => {
      const may = await taoMay();
      const cu = await noi(may.id, may.khoa, ['xonotic']);
      await cu.cho('chao');
      const moi = await noi(may.id, may.khoa, ['xonotic']);
      await moi.cho('chao');
      assert.equal(await choNgat(cu.socket), true);
      await nghi(300);
      const mc = (await ad('get', '/api/admin/may-chu')).body.mayChu.find((x) => x.id === may.id);
      assert.equal(mc.online, true, 'ngắt kết nối cũ không được làm máy tụt offline');
      assert.equal(moi.socket.connected, true);
    });

    it('AC-10: sai khóa / sai mã máy / khóa quá ngắn / mã máy sai kiểu -> từ chối "Sai mã máy hoặc khóa", ghi host_sai_khoa', async () => {
      const may = await taoMay();
      const truoc = (await db.mot("SELECT COUNT(*) AS so FROM nhat_ky WHERE hanh_dong = 'host_sai_khoa'")).so;
      const cacCa = [
        [may.id, 'sai-khoa-hoan-toan-0123456789abcdef'],
        [99999, may.khoa],
        [may.id, 'ngan'],
        [may.id, may.khoa.slice(0, -1) + (may.khoa.endsWith('A') ? 'B' : 'A')],
        ['abc', may.khoa],
      ];
      for (const [maMay, khoa] of cacCa) {
        await assert.rejects(ketNoiMayChu(mt.layDiaChi(), { maMay, khoa, games: [] }), /Sai mã máy hoặc khóa/, `maMay=${maMay}`);
      }
      const sau = (await db.mot("SELECT COUNT(*) AS so FROM nhat_ky WHERE hanh_dong = 'host_sai_khoa'")).so;
      assert.equal(sau - truoc, cacCa.length);
      const nk = await db.mot("SELECT muc_do FROM nhat_ky WHERE hanh_dong = 'host_sai_khoa' ORDER BY id DESC LIMIT 1");
      assert.equal(nk.muc_do, 'canh_bao');
      // khóa của máy khác không dùng được cho máy này
      const khac = await taoMay();
      await assert.rejects(ketNoiMayChu(mt.layDiaChi(), { maMay: may.id, khoa: khac.khoa, games: [] }), /Sai mã máy/);
    });
  });

  describe('AC-11 bảo trì', () => {
    let idDemo;
    before(async () => {
      idDemo = await idGame('demo-ne-thien-thach');
      // ngắt các máy của test trước (cũng khai demo-ne-thien-thach) để chỉ còn máy demo id 1 trong phép thử
      cacSocket.splice(0).forEach((s) => s.disconnect());
      await nghi(500);
    });

    async function datTrangThai(trangThai) {
      return ad('put', '/api/admin/may-chu/1').send({ ten: 'MAY-DEMO-TRINH-DUYET', moTa: 'Máy demo', trangThai });
    }

    it('AC-11: máy bảo trì không được cấp phiên mới (vẫn cho_may); trở lại hoạt động -> cấp ngay cho người đang chờ', async () => {
      const may = await noi(1, KHOA_DEMO, ['demo-ne-thien-thach']);
      await may.cho('chao');
      assert.equal((await datTrangThai('bao_tri')).status, 200);
      assert.equal((await db.mot('SELECT trang_thai FROM may_chu WHERE id = 1')).trang_thai, 'bao_tri');
      // máy online nhưng bảo trì -> game không hiện máy rảnh
      assert.equal((await mt.api().get(`/api/games/${idDemo}`)).body.game.soMayRanh, 0);

      const nc = await mt.taoNguoiChoi(3600);
      const res = await mt.api().post('/api/phien').set('Authorization', `Bearer ${nc.token}`).send({ gameId: idDemo });
      assert.equal(res.status, 201);
      assert.equal(res.body.phien.trangThai, 'cho_may');
      assert.equal(res.body.phien.viTri, 1);
      await nghi(300);
      assert.equal(may.nhanDuoc.filter((n) => n.suKien === 'phien:bat-dau').length, 0, 'máy bảo trì không được nhận lệnh bật game');
      const dong = await db.mot('SELECT trang_thai, may_chu_id FROM phien_choi WHERE id = ?', [res.body.phien.id]);
      assert.equal(dong.trang_thai, 'cho_may');
      assert.equal(dong.may_chu_id, null);

      assert.equal((await datTrangThai('hoat_dong')).status, 200);
      const lenh = await may.cho('phien:bat-dau');
      assert.equal(lenh.phienId, res.body.phien.id);
      const sau = await db.mot('SELECT trang_thai, may_chu_id FROM phien_choi WHERE id = ?', [res.body.phien.id]);
      assert.equal(sau.trang_thai, 'dang_khoi_dong');
      assert.equal(sau.may_chu_id, 1);
      assert.equal((await mt.api().get(`/api/games/${idDemo}`)).body.game.soMayRanh, 0, 'máy đang bận thì không còn rảnh');
      await mt.api().post(`/api/phien/${res.body.phien.id}/ket-thuc`).set('Authorization', `Bearer ${nc.token}`);
      may.socket.disconnect();
      await nghi(300);
    });

    it('AC-11: trạng thái sai -> 400; máy không có -> 404; người chơi -> 403; có nhật ký admin_sua_may_chu', async () => {
      assert.equal((await datTrangThai('hacker')).status, 400);
      assert.equal((await datTrangThai(undefined)).status, 400);
      assert.equal((await ad('put', '/api/admin/may-chu/99999').send({ ten: 'x', trangThai: 'hoat_dong' })).status, 404);
      const nc = await mt.taoNguoiChoi();
      assert.equal((await mt.api().put('/api/admin/may-chu/1').set('Authorization', `Bearer ${nc.token}`).send({ ten: 'x', trangThai: 'bao_tri' })).status, 403);
      assert.equal((await db.mot('SELECT trang_thai FROM may_chu WHERE id = 1')).trang_thai, 'hoat_dong');
      assert.equal((await datTrangThai('bao_tri')).status, 200);
      assert.ok(await db.mot("SELECT id FROM nhat_ky WHERE hanh_dong = 'admin_sua_may_chu' AND chi_tiet LIKE '%bao_tri%'"));
      assert.equal((await datTrangThai('hoat_dong')).status, 200);
    });

    it('AC-11: đổi tên máy sang tên máy khác đã có -> 409', async () => {
      const may = await taoMay();
      const res = await ad('put', `/api/admin/may-chu/${may.id}`).send({ ten: 'PC-LAB-01', trangThai: 'hoat_dong' });
      assert.equal(res.status, 409);
    });
  });

  describe('Xóa máy', () => {
    it('AC-09: xóa máy có lịch sử phiên -> 409 và máy còn nguyên; máy chưa dùng -> 200, bị ngắt, mất khỏi DB', async () => {
      // seed: máy id 1 có phiên lịch sử
      const [{ so }] = await db.query('SELECT COUNT(*) AS so FROM phien_choi WHERE may_chu_id = 1');
      assert.ok(so > 0);
      const loi = await ad('delete', '/api/admin/may-chu/1');
      assert.equal(loi.status, 409);
      assert.ok(await db.mot('SELECT id FROM may_chu WHERE id = 1'));

      const may = await taoMay();
      const m = await noi(may.id, may.khoa, ['xonotic']);
      await m.cho('chao');
      const ok = await ad('delete', `/api/admin/may-chu/${may.id}`);
      assert.equal(ok.status, 200);
      assert.equal(await db.mot('SELECT id FROM may_chu WHERE id = ?', [may.id]), null);
      assert.equal((await db.query('SELECT COUNT(*) AS so FROM may_chu_game WHERE may_chu_id = ?', [may.id]))[0].so, 0);
      assert.equal(await choNgat(m.socket), true);
      assert.equal((await ad('delete', `/api/admin/may-chu/${may.id}`)).status, 404);
      assert.equal((await ad('delete', '/api/admin/may-chu/abc')).status, 400);
    });

    it('AC-09: xóa máy có phiên đã hủy/lỗi (vẫn là lịch sử) -> 409', async () => {
      const may = await taoMay();
      const nc = await mt.taoNguoiChoi();
      await db.query("INSERT INTO phien_choi (nguoi_dung_id, game_id, may_chu_id, trang_thai, ket_thuc_luc) VALUES (?, ?, ?, 'huy', NOW())", [nc.id, await idGame('xonotic'), may.id]);
      assert.equal((await ad('delete', `/api/admin/may-chu/${may.id}`)).status, 409);
    });
  });

  describe('AC-10 chống dò khóa (đếm theo IP + mã máy; khóa đúng luôn qua)', () => {
    const khoaSai = (i) => `khoa-sai-so-${i}-${crypto.randomBytes(8).toString('hex')}`;
    const thuSai = async (may, n, headers = {}) => {
      const loi = [];
      for (let i = 0; i < n; i++) {
        try {
          await ketNoiMayChu(mt.layDiaChi(), { maMay: may.id, khoa: khoaSai(i), games: [], headers });
          assert.fail('khóa sai mà vẫn nối được');
        } catch (err) {
          if (err.name === 'AssertionError') throw err;
          loi.push(err);
        }
      }
      return loi;
    };

    it('AC-10/M3: 11 khóa sai liên tiếp -> lần thứ 11 bị chặn (data.ma = BI_CHAN); sai thường có data.ma = SAI_KHOA; khóa ĐÚNG VẪN VÀO ĐƯỢC', async () => {
      const may = await taoMay();
      const loi = await thuSai(may, 11);
      for (let i = 0; i < 10; i++) assert.equal(loi[i].data?.ma, 'SAI_KHOA', `lần ${i + 1}`);
      assert.match(loi[10].message, /Sai khóa quá nhiều lần/);
      assert.equal(loi[10].data?.ma, 'BI_CHAN');
      // Khóa đúng KHÔNG bị khóa theo: kẻ gõ sai không cắt được máy thật cùng IP
      const m = await noi(may.id, may.khoa, []);
      await m.cho('chao');
      // ...và khóa đúng xóa bộ đếm của (IP, máy) này
      const sau = await thuSai(may, 1);
      assert.equal(sau[0].data?.ma, 'SAI_KHOA');
    });

    it('M3: bộ đếm theo (IP, mã máy): sai nhiều lần ở máy A không ảnh hưởng máy B (khóa sai của B vẫn chỉ là SAI_KHOA)', async () => {
      const a = await taoMay();
      const b = await taoMay();
      await thuSai(a, 11);
      const loiB = await thuSai(b, 1);
      assert.equal(loiB[0].data?.ma, 'SAI_KHOA');
      const mB = await noi(b.id, b.khoa, []);
      await mB.cho('chao');
    });

    it('M3: đứng sau proxy (TRUST_PROXY=1) đếm theo IP thật trong X-Forwarded-For (phần tử cuối); IP khác không bị chặn lây; phần bên trái tự khai không đổi được IP', async () => {
      const may = await taoMay();
      const ipA = { 'X-Forwarded-For': '203.0.113.7' };
      const loi = await thuSai(may, 11, ipA);
      assert.equal(loi[10].data?.ma, 'BI_CHAN');
      // Giả mạo bên trái để lách: vẫn bị tính là IP 203.0.113.7 (phần tử cuối do proxy tin cậy thêm)
      const lach = await thuSai(may, 1, { 'X-Forwarded-For': '198.51.100.99, 203.0.113.7' });
      assert.equal(lach[0].data?.ma, 'BI_CHAN');
      // IP khác: chưa bị chặn
      const ipB = await thuSai(may, 1, { 'X-Forwarded-For': '203.0.113.8' });
      assert.equal(ipB[0].data?.ma, 'SAI_KHOA');
    });
  });
});