// T-04: dọn dẹp máy chủ sau review: bộ điều phối chỉ cấp máy làm được (RV M-3), dữ liệu mẫu khớp bảng gán (RV M-4),
// quét lại khi đang có phiên (RV L-6), báo "bị cắt" (RV L-5), tham số chạy game chỉ trong danh sách cho phép trên PC (SEC-T-02 R1),
// migration chạy lại được (RV L-4 / M-5).
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const mt = require('./helpers/moi-truong');
const { ketNoiMayChu, goi } = require('./helpers/may-chu-gia');
const ghep = require('../host-agent/ghep');

let db;
let tokenAdmin;
const cacSocket = [];
const ad = (pt, duong) => mt.api()[pt](duong).set('Authorization', `Bearer ${tokenAdmin}`);
const nghi = (ms) => new Promise((x) => setTimeout(x, ms));
const idGame = async (maChay) => (await db.mot('SELECT id FROM game WHERE ma_chay = ?', [maChay])).id;
const soHang = async (bang, may) => (await db.mot(`SELECT COUNT(*) AS so FROM ${bang} WHERE may_chu_id = ?`, [may.id])).so;

async function taoMay() {
  const res = await ad('post', '/api/admin/may-chu').send({ ten: `MAY-T04-${crypto.randomBytes(4).toString('hex')}`, moTa: 'Máy thử' });
  assert.equal(res.status, 201, JSON.stringify(res.body));
  return { id: res.body.id, khoa: res.body.khoa };
}
async function noi(may, games = []) {
  const m = await ketNoiMayChu(mt.layDiaChi(), { maMay: may.id, khoa: may.khoa, games });
  cacSocket.push(m.socket);
  return m;
}
const baoQuet = (m, exes, them = {}) => goi(m.socket, 'quet:ket-qua', { exes, maHoa: 'h264_nvenc', coFfmpeg: true, ...them });
const chiTiet = async (may) => (await ad('get', `/api/admin/may-chu/${may.id}`)).body;
const gan = (may, gameId, body) => ad('put', `/api/admin/may-chu/${may.id}/game/${gameId}`).send(body);
const xinChoi = async (nc, gameId) => mt.api().post('/api/phien').set('Authorization', `Bearer ${nc.token}`).send({ gameId });
const ketThuc = (nc, phienId) => mt.api().post(`/api/phien/${phienId}/ket-thuc`).set('Authorization', `Bearer ${nc.token}`);
const phienTrongDb = (id) => db.mot('SELECT trang_thai, may_chu_id FROM phien_choi WHERE id = ?', [id]);
// Máy KHÔNG nhận lệnh bật game trong 600 ms (đủ để vòng cấp máy chạy xong)
async function khongNhanLenh(m) {
  await nghi(600);
  assert.equal(m.nhanDuoc.some((n) => n.suKien === 'phien:bat-dau'), false, 'máy không được nhận phien:bat-dau');
}

describe('T-04 máy chủ: dọn dẹp sau review', () => {
  before(async () => {
    await mt.batDau();
    db = require('../src/db/pool');
    tokenAdmin = (await mt.dangNhap(mt.TAI_KHOAN.admin.email, mt.TAI_KHOAN.admin.matKhau)).token;
  });
  after(async () => {
    cacSocket.forEach((s) => s.disconnect());
    await nghi(600);
    await mt.ketThuc();
  });

  describe('RV M-3: điều phối chỉ cấp máy khởi chạy được', () => {
    const EXE = (ten, game) => `C:\\Games\\${game}\\${ten}.exe`;

    it('máy chưa báo bộ nén hình (ma_hoa NULL) -> không được cấp phiên; khi báo bộ nén hợp lệ thì người đang chờ được cấp ngay', async () => {
      const may = await taoMay();
      const m = await noi(may);
      const exe = EXE('luanti', 'Luanti');
      await baoQuet(m, [exe], { maHoa: null });
      const gid = await idGame('luanti');
      assert.equal((await gan(may, gid, { duongDan: exe })).status, 200);
      const nc = await mt.taoNguoiChoi(3600);
      const res = await xinChoi(nc, gid);
      assert.equal(res.status, 201, JSON.stringify(res.body));
      await khongNhanLenh(m);
      assert.deepEqual(await phienTrongDb(res.body.phien.id), { trang_thai: 'cho_may', may_chu_id: null });

      await baoQuet(m, [exe]); // agent có ffmpeg + bộ nén: báo lại -> hết chờ
      const lenh = await m.cho('phien:bat-dau');
      assert.equal(lenh.phienId, res.body.phien.id);
      assert.equal((await phienTrongDb(res.body.phien.id)).may_chu_id, may.id);
      await ketThuc(nc, res.body.phien.id);
    });

    it('file đã gán không còn trong lần quét mới nhất -> không cấp máy đó; máy kia có file hợp lệ được cấp; người chờ không bị kẹt', async () => {
      const hong = await taoMay();
      const tot = await taoMay();
      const mHong = await noi(hong);
      const mTot = await noi(tot);
      const gid = await idGame('xonotic');
      const exe = EXE('xonotic', 'Xonotic');
      await baoQuet(mHong, [exe]);
      await baoQuet(mTot, [exe]);
      // máy "hong" có id nhỏ hơn: nếu không lọc, nó sẽ được chọn trước
      assert.equal((await gan(hong, gid, { duongDan: exe })).status, 200);
      assert.equal((await gan(tot, gid, { duongDan: exe })).status, 200);
      await baoQuet(mHong, [EXE('khac', 'Khac')]); // game bị gỡ khỏi PC: exe đã gán biến mất khỏi lần quét
      assert.equal((await chiTiet(hong)).games.find((g) => g.id === gid).gan.conTrongQuet, false);

      const nc = await mt.taoNguoiChoi(3600);
      const res = await xinChoi(nc, gid);
      assert.equal(res.status, 201);
      const lenh = await mTot.cho('phien:bat-dau');
      assert.equal(lenh.phienId, res.body.phien.id);
      assert.deepEqual(await phienTrongDb(res.body.phien.id), { trang_thai: 'dang_khoi_dong', may_chu_id: tot.id });
      await khongNhanLenh(mHong);
      await ketThuc(nc, res.body.phien.id);
    });

    it('chỉ máy hỏng (file mất) -> phiên đứng chờ, không bị giao cho máy không chạy được; quét lại có đủ file thì được cấp', async () => {
      const may = await taoMay();
      const m = await noi(may);
      const gid = await idGame('veloren');
      const exe = EXE('veloren', 'Veloren');
      await baoQuet(m, [exe]);
      assert.equal((await gan(may, gid, { duongDan: exe })).status, 200);
      await baoQuet(m, [EXE('khac', 'Khac')]);
      const nc = await mt.taoNguoiChoi(3600);
      const res = await xinChoi(nc, gid);
      assert.equal(res.status, 201);
      await khongNhanLenh(m);
      assert.equal((await phienTrongDb(res.body.phien.id)).trang_thai, 'cho_may');
      await baoQuet(m, [exe]);
      await m.cho('phien:bat-dau');
      assert.equal((await phienTrongDb(res.body.phien.id)).may_chu_id, may.id);
      await ketThuc(nc, res.body.phien.id);
    });

    it('máy chủ trình duyệt (cách cũ, không có dòng gán exe, không có bộ nén) vẫn được cấp như trước', async () => {
      const may = await taoMay();
      const m = await noi(may);
      const gid = await idGame('mindustry');
      await db.query('INSERT INTO may_chu_game (may_chu_id, game_id) VALUES (?, ?)', [may.id, gid]);
      assert.equal(await soHang('may_chu_game_exe', may), 0);
      const nc = await mt.taoNguoiChoi(3600);
      const res = await xinChoi(nc, gid);
      assert.equal(res.status, 201);
      const lenh = await m.cho('phien:bat-dau');
      assert.equal(lenh.exe, null);
      assert.equal((await phienTrongDb(res.body.phien.id)).may_chu_id, may.id);
      await ketThuc(nc, res.body.phien.id);
    });
  });

  describe('RV M-4: dữ liệu mẫu khớp bảng gán game', () => {
    const MAU = ['supertuxkart', '0ad', 'xonotic', 'mindustry', 'veloren', 'luanti'];

    it('máy mẫu PC-LAB-01/02: chi tiết hiện đủ 6 game đã gán, file còn trong lần quét, có bộ nén; mỗi dòng gán có dòng may_chu_game', async () => {
      for (const id of [2, 3]) {
        const ct = (await ad('get', `/api/admin/may-chu/${id}`)).body;
        const daGan = ct.games.filter((g) => g.gan);
        assert.deepEqual(daGan.map((g) => g.maChay).sort(), [...MAU].sort(), `máy #${id}`);
        assert.ok(daGan.every((g) => g.gan.conTrongQuet === true && /^C:\\Games\\/.test(g.gan.duongDan) && g.gan.duongDan.endsWith('.exe')));
        assert.ok(ct.mayChu.maHoa && ct.mayChu.quetLuc, 'có bộ nén + thời điểm quét');
        assert.ok(ct.exes.length >= 6);
        const lech = await db.query(
          `SELECT x.game_id FROM may_chu_game_exe x LEFT JOIN may_chu_game g ON g.may_chu_id = x.may_chu_id AND g.game_id = x.game_id
           WHERE x.may_chu_id = ? AND g.game_id IS NULL`, [id]
        );
        assert.equal(lech.length, 0);
      }
    });

    it('danh sách máy hiện cùng tập game với trang chi tiết (không còn "list có game / detail trống")', async () => {
      const ds = (await ad('get', '/api/admin/may-chu')).body.mayChu;
      for (const id of [2, 3]) {
        const tenTrongList = ds.find((m) => m.id === id).games.split(', ').sort();
        const ct = (await ad('get', `/api/admin/may-chu/${id}`)).body;
        assert.deepEqual(ct.games.filter((g) => g.gan).map((g) => g.ten).sort(), tenTrongList);
      }
    });

    it('máy chủ trình duyệt mẫu (#1): game khai kiểu cũ hiện rõ cachCu=true, gan=null; game khác cachCu=false', async () => {
      const ct = (await ad('get', '/api/admin/may-chu/1')).body;
      const demo = ct.games.find((g) => g.maChay === 'demo-ne-thien-thach');
      assert.equal(demo.gan, null);
      assert.equal(demo.cachCu, true);
      assert.ok(ct.games.filter((g) => g.maChay !== 'demo-ne-thien-thach').every((g) => g.cachCu === false));
      assert.ok(ct.games.filter((g) => g.gan).every((g) => g.cachCu === false), 'đã gán file thì không còn là cách cũ');
    });

    it('agent thật ghép vào máy mẫu #2 (khai games rỗng): 6 dòng gán và 6 dòng may_chu_game còn nguyên; quét lại thiếu 1 file -> chỉ game đó báo mất, 5 game kia vẫn còn gán', async () => {
      const truocDong = await db.query('SELECT game_id, duong_dan_exe FROM may_chu_game_exe WHERE may_chu_id = 2 ORDER BY game_id');
      const cap = await ad('post', '/api/admin/may-chu/2/cap-lai-khoa');
      assert.equal(cap.status, 200, JSON.stringify(cap.body));
      const g = ghep.giaiMaGhep(cap.body.maGhep);
      const khoa = await ghep.doiMaThat(mt.layDiaChi(), g.maMay, g.ma);
      const m = await noi({ id: 2, khoa }, []);
      assert.equal(m.socket.connected, true);
      assert.deepEqual(await db.query('SELECT game_id, duong_dan_exe FROM may_chu_game_exe WHERE may_chu_id = 2 ORDER BY game_id'), truocDong);
      assert.equal((await db.mot('SELECT COUNT(*) AS so FROM may_chu_game WHERE may_chu_id = 2')).so, 6);

      const exes = truocDong.map((d) => d.duong_dan_exe);
      await baoQuet(m, exes.slice(1)); // exe đầu tiên biến mất khỏi PC
      const ct = await chiTiet({ id: 2 });
      const mat = ct.games.filter((x) => x.gan && x.gan.conTrongQuet === false);
      assert.equal(mat.length, 1);
      assert.equal(mat[0].gan.duongDan, exes[0]);
      assert.equal(ct.games.filter((x) => x.gan && x.gan.conTrongQuet).length, 5);
      assert.equal((await db.mot('SELECT COUNT(*) AS so FROM may_chu_game_exe WHERE may_chu_id = 2')).so, 6, 'quét lại không xóa dòng gán');
    });

    it('agent kiểu cũ khai thêm mã game (games: [...]) trên máy đã có gán: các dòng gán giữ nguyên, game khai thêm được cộng vào', async () => {
      const may = await taoMay();
      const m1 = await noi(may);
      const exe = 'C:\\Games\\Luanti\\luanti.exe';
      await baoQuet(m1, [exe]);
      const gid = await idGame('luanti');
      assert.equal((await gan(may, gid, { duongDan: exe })).status, 200);
      m1.socket.disconnect();
      await nghi(300);
      const m2 = await noi(may, ['luanti', 'xonotic', 'khong-co-ma-nay']);
      await m2.cho('chao');
      const co = (await db.query('SELECT g.ma_chay FROM may_chu_game mcg JOIN game g ON g.id = mcg.game_id WHERE mcg.may_chu_id = ? ORDER BY g.ma_chay', [may.id])).map((d) => d.ma_chay);
      assert.deepEqual(co, ['luanti', 'xonotic']);
      assert.equal(await soHang('may_chu_game_exe', may), 1);
    });
  });

  describe('RV L-6: quét lại khi máy đang có phiên', () => {
    it('đang có phiên -> 409 rõ lý do, KHÔNG gửi lệnh quét cho agent; hết phiên -> 200 và agent nhận lệnh', async () => {
      const may = await taoMay();
      const m = await noi(may);
      const exe = 'C:\\Games\\OpenTTD\\openttd.exe';
      await baoQuet(m, [exe]);
      const gid = await idGame('openttd');
      await gan(may, gid, { duongDan: exe });
      const nc = await mt.taoNguoiChoi(3600);
      const res = await xinChoi(nc, gid);
      assert.equal(res.status, 201);
      await m.cho('phien:bat-dau');
      const r = await ad('post', `/api/admin/may-chu/${may.id}/quet-lai`);
      assert.equal(r.status, 409);
      assert.match(r.body.loi, /đang có phiên/);
      await nghi(300);
      assert.equal(m.nhanDuoc.filter((n) => n.suKien === 'quet:yeu-cau').length, 0);
      await ketThuc(nc, res.body.phien.id);
      await nghi(300);
      assert.equal((await ad('post', `/api/admin/may-chu/${may.id}/quet-lai`)).status, 200);
      await m.cho('quet:yeu-cau');
    });
  });

  describe('RV L-5: báo danh sách quét bị cắt', () => {
    it('agent báo biCat -> chi tiết máy có quetBiCat=true; quét lại không cắt -> false; phần tiếp mang biCat giữ cờ; chạm trần 1000 server cũng bật cờ', async () => {
      const may = await taoMay();
      const m = await noi(may);
      assert.equal((await chiTiet(may)).mayChu.quetBiCat, false);
      await baoQuet(m, ['C:\\Games\\a\\a.exe'], { biCat: true });
      assert.equal((await chiTiet(may)).mayChu.quetBiCat, true);
      await baoQuet(m, ['C:\\Games\\a\\a.exe']);
      assert.equal((await chiTiet(may)).mayChu.quetBiCat, false);
      await baoQuet(m, ['C:\\Games\\a\\a.exe']);
      await goi(m.socket, 'quet:ket-qua', { exes: ['C:\\Games\\b\\b.exe'], tiepTuc: true, biCat: true });
      assert.equal((await chiTiet(may)).mayChu.quetBiCat, true);
      const nghin = Array.from({ length: 1000 }, (_, i) => `C:\\Games\\g${i}\\g${i}.exe`);
      await baoQuet(m, nghin.slice(0, 300));
      await goi(m.socket, 'quet:ket-qua', { exes: nghin.slice(300, 600), tiepTuc: true });
      await goi(m.socket, 'quet:ket-qua', { exes: nghin.slice(600), tiepTuc: true });
      assert.equal((await chiTiet(may)).mayChu.quetBiCat, true, 'đủ 1000 = có thể còn file chưa liệt kê');
    });
  });

  describe('SEC-T-02 R1: tham số chạy game chỉ trong danh sách cho phép trên chính PC', () => {
    const EXE = 'C:\\Games\\SuperTuxKart\\supertuxkart.exe';
    const DANH_SACH = { 'supertuxkart.exe': ['--fullscreen', '--lang=vi'] };

    it('agent báo danh sách -> chi tiết máy trả đúng; gán tham số nằm trong danh sách OK; ngoài danh sách -> 400, không đổi dữ liệu', async () => {
      const may = await taoMay();
      const m = await noi(may);
      await baoQuet(m, [EXE], { thamSoChoPhep: DANH_SACH });
      const ct = await chiTiet(may);
      assert.deepEqual(ct.mayChu.thamSoChoPhep, DANH_SACH);
      const gid = await idGame('supertuxkart');
      const ok = await gan(may, gid, { duongDan: EXE, thamSo: ['--fullscreen'] });
      assert.equal(ok.status, 200, JSON.stringify(ok.body));
      assert.deepEqual(JSON.parse((await db.mot('SELECT tham_so FROM may_chu_game_exe WHERE may_chu_id = ?', [may.id])).tham_so), ['--fullscreen']);
      for (const thamSo of [['--lang=de'], ['--fullscreen', '--no-intro'], ['--FULLSCREEN'], ['--fullscreen=1']]) {
        const r = await gan(may, gid, { duongDan: EXE, thamSo });
        assert.equal(r.status, 400, JSON.stringify(thamSo));
        assert.match(r.body.loi, /danh sách cho phép/);
      }
      assert.deepEqual(JSON.parse((await db.mot('SELECT tham_so FROM may_chu_game_exe WHERE may_chu_id = ?', [may.id])).tham_so), ['--fullscreen'], 'giữ nguyên giá trị cũ');
    });

    it('danh sách rỗng mặc định: không có tham số nào được phép; thamSo rỗng hoặc bỏ trống luôn được', async () => {
      const may = await taoMay();
      const m = await noi(may);
      await baoQuet(m, [EXE]); // agent không khai danh sách
      assert.deepEqual((await chiTiet(may)).mayChu.thamSoChoPhep, {});
      const gid = await idGame('supertuxkart');
      assert.equal((await gan(may, gid, { duongDan: EXE, thamSo: ['--fullscreen'] })).status, 400);
      assert.equal((await gan(may, gid, { duongDan: EXE, thamSo: [] })).status, 200);
      assert.equal((await gan(may, gid, { duongDan: EXE })).status, 200);
    });

    it('danh sách theo từng file: cờ của file A không dùng được cho file B', async () => {
      const may = await taoMay();
      const m = await noi(may);
      const B = 'C:\\Games\\Mindustry\\Mindustry.exe';
      await baoQuet(m, [EXE, B], { thamSoChoPhep: DANH_SACH });
      assert.equal((await gan(may, await idGame('mindustry'), { duongDan: B, thamSo: ['--fullscreen'] })).status, 400);
      assert.equal((await gan(may, await idGame('supertuxkart'), { duongDan: EXE, thamSo: ['--lang=vi'] })).status, 200);
    });

    it('giá trị là đường dẫn / URL / địa chỉ trong danh sách agent báo bị loại; cờ nguy hiểm bị loại; dữ liệu rác không làm sập', async () => {
      const may = await taoMay();
      const m = await noi(may);
      const baoXau = {
        'supertuxkart.exe': ['--config=C:/Windows/System32/cmd.exe', '--url=http://evil/x', '--p=..\\x', '--server=1.2.3.4:80', '--file=/etc/passwd',
          '-e', '--eval=1', '--inspect', '--ok-flag', 'khong-co-gach', '--a b', ['x'], 5, null],
        'Evil.exe': 'khong-phai-mang',
        'a/b.exe': ['--ok'],
        'game.exe': Array.from({ length: 50 }, (_, i) => `--f${i}`),
      };
      await baoQuet(m, [EXE], { thamSoChoPhep: baoXau });
      const luu = (await chiTiet(may)).mayChu.thamSoChoPhep;
      assert.deepEqual(luu['supertuxkart.exe'], ['--ok-flag']);
      assert.equal(luu['Evil.exe'], undefined);
      assert.equal(luu['evil.exe'], undefined);
      assert.equal(luu['a/b.exe'], undefined);
      assert.equal(luu['game.exe'].length, 10, 'tối đa 10 cờ cho mỗi file');
      assert.equal(m.socket.connected, true);
      const gid = await idGame('supertuxkart');
      for (const thamSo of [['--config=C:/Windows/System32/cmd.exe'], ['--url=http://evil/x'], ['--server=1.2.3.4:80']]) {
        assert.equal((await gan(may, gid, { duongDan: EXE, thamSo })).status, 400, JSON.stringify(thamSo));
      }
    });

    it('trung tâm cũng không nhận giá trị đường dẫn/URL ở thamSo (cùng luật với agent) dù danh sách có', async () => {
      const may = await taoMay();
      const m = await noi(may);
      await baoQuet(m, [EXE], { thamSoChoPhep: { 'supertuxkart.exe': ['--ok'] } });
      const gid = await idGame('supertuxkart');
      for (const thamSo of [['--path=C:/Windows'], ['--u=http://x'], ['--a=..\\b'], ['--s=h:80']]) {
        const r = await gan(may, gid, { duongDan: EXE, thamSo });
        assert.equal(r.status, 400, JSON.stringify(thamSo));
        assert.match(r.body.loi, /cờ dạng/);
      }
    });
  });

  describe('RV L-4/M-5: migration chạy lại được ở mọi trạng thái dở dang', () => {
    it('003: đã chạy đủ rồi chạy lại (mất dấu) -> không lỗi, dữ liệu đơn hàng + ma_sepay giữ nguyên', async () => {
      const { chayMigration } = require('../src/db/migrate');
      const truoc = await db.query('SELECT id, ma_don, can_xem_xet, ghi_chu_xem_xet, ma_sepay FROM don_hang ORDER BY id');
      await db.query("DELETE FROM schema_migrations WHERE ten = '003_thanh_toan_sepay.sql'");
      await chayMigration({ imLang: true });
      assert.deepEqual(await db.query('SELECT id, ma_don, can_xem_xet, ghi_chu_xem_xet, ma_sepay FROM don_hang ORDER BY id'), truoc);
      assert.equal((await db.query("SELECT 1 FROM schema_migrations WHERE ten = '003_thanh_toan_sepay.sql'")).length, 1);
    });

    it('003: trạng thái dở (thiếu 1 cột + mất chỉ mục UNIQUE) -> chạy lại bổ sung đủ; UNIQUE hoạt động lại (1 mã sepay không dùng cho 2 đơn)', async () => {
      const { chayMigration } = require('../src/db/migrate');
      await db.query('ALTER TABLE don_hang DROP INDEX uq_don_hang_ma_sepay');
      await db.query('ALTER TABLE don_hang DROP COLUMN ghi_chu_xem_xet');
      await db.query("DELETE FROM schema_migrations WHERE ten = '003_thanh_toan_sepay.sql'");
      await chayMigration({ imLang: true });
      assert.equal((await db.query("SHOW COLUMNS FROM don_hang LIKE 'ghi_chu_xem_xet'")).length, 1);
      const chiMuc = await db.query("SHOW INDEX FROM don_hang WHERE Key_name = 'uq_don_hang_ma_sepay'");
      assert.equal(chiMuc.length, 1);
      assert.equal(chiMuc[0].Non_unique, 0);
      const nd = await mt.taoNguoiChoi();
      const goi = (await mt.api().get('/api/goi-gio')).body.goiGio[0];
      const them = (ma) => db.query(
        "INSERT INTO don_hang (ma_don, nguoi_dung_id, goi_gio_id, ten_goi, so_phut, so_tien, cong_thanh_toan, ma_giao_dich_cong) VALUES (?, ?, ?, 'x', 60, 1000, 'sepay', 'DUP-TEST-1')",
        [ma, nd.id, goi.id]
      );
      await them(`CG${Date.now()}AAAAAA`);
      await assert.rejects(them(`CG${Date.now() + 1}BBBBBB`), (err) => err.code === 'ER_DUP_ENTRY');
    });

    it('003: thiếu cả 3 cột + chỉ mục (CSDL mới có 001) -> chạy lại tạo đủ, đơn cũ nhận mặc định can_xem_xet=0, ma_sepay tính lại từ dữ liệu', async () => {
      const { chayMigration } = require('../src/db/migrate');
      const mauCu = await db.mot("SELECT id FROM don_hang WHERE cong_thanh_toan = 'sepay' LIMIT 1");
      await db.query('ALTER TABLE don_hang DROP INDEX uq_don_hang_ma_sepay');
      await db.query('ALTER TABLE don_hang DROP COLUMN ma_sepay, DROP COLUMN ghi_chu_xem_xet, DROP COLUMN can_xem_xet');
      await db.query("DELETE FROM schema_migrations WHERE ten = '003_thanh_toan_sepay.sql'");
      const soDon = (await db.mot('SELECT COUNT(*) AS so FROM don_hang')).so;
      await chayMigration({ imLang: true });
      assert.equal((await db.mot('SELECT COUNT(*) AS so FROM don_hang')).so, soDon);
      assert.equal((await db.mot('SELECT COUNT(*) AS so FROM don_hang WHERE can_xem_xet <> 0')).so, 0);
      assert.equal((await db.mot("SELECT COUNT(*) AS so FROM don_hang WHERE cong_thanh_toan = 'mo_phong' AND ma_sepay IS NOT NULL")).so, 0);
      assert.ok(mauCu, 'có đơn sepay mẫu từ các test trước để kiểm tra ma_sepay');
      const co = await db.mot("SELECT ma_giao_dich_cong, ma_sepay FROM don_hang WHERE id = ?", [mauCu.id]);
      assert.equal(co.ma_sepay, co.ma_giao_dich_cong);
    });

    it('005: chạy lại khi thiếu 1 trong 2 cột -> bổ sung đủ; dữ liệu máy giữ nguyên', async () => {
      const { chayMigration } = require('../src/db/migrate');
      const may = await taoMay();
      const m = await noi(may);
      await baoQuet(m, ['C:\\Games\\a\\a.exe'], { biCat: true, thamSoChoPhep: { 'a.exe': ['--x'] } });
      await db.query('ALTER TABLE may_chu DROP COLUMN quet_bi_cat');
      await db.query("DELETE FROM schema_migrations WHERE ten = '005_may_chu_tham_so_cat.sql'");
      await chayMigration({ imLang: true });
      assert.equal((await db.query("SHOW COLUMNS FROM may_chu LIKE 'quet_bi_cat'")).length, 1);
      assert.deepEqual(JSON.parse((await db.mot('SELECT tham_so_cho_phep AS t FROM may_chu WHERE id = ?', [may.id])).t), { 'a.exe': ['--x'] });
      await chayMigration({ imLang: true }); // lần nữa: không làm gì
    });
  });
});
