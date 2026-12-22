// T-02: admin thêm máy + gán game cho máy ngay trên web (AC1, AC2, AC3, AC5 phía trung tâm, AC6).
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const mt = require('./helpers/moi-truong');
const { ketNoiMayChu, goi } = require('./helpers/may-chu-gia');
const ghep = require('../host-agent/ghep');
const anToan = require('../host-agent/an-toan-lenh');

let db;
let tokenAdmin;
const cacSocket = [];
const ad = (pt, duong) => mt.api()[pt](duong).set('Authorization', `Bearer ${tokenAdmin}`);
const nghi = (ms) => new Promise((x) => setTimeout(x, ms));
const tenMoi = () => `MAY-ONB-${crypto.randomBytes(4).toString('hex')}`;
const idGame = async (maChay) => (await db.mot('SELECT id FROM game WHERE ma_chay = ?', [maChay])).id;

async function taoMay() {
  const res = await ad('post', '/api/admin/may-chu').send({ ten: tenMoi(), moTa: 'Máy thử' });
  assert.equal(res.status, 201, JSON.stringify(res.body));
  return { id: res.body.id, khoa: res.body.khoa, maGhep: res.body.maGhep };
}
async function noi(may, games = []) {
  const m = await ketNoiMayChu(mt.layDiaChi(), { maMay: may.id, khoa: may.khoa, games });
  cacSocket.push(m.socket);
  return m;
}
const EXE_A = 'C:\\Games\\SuperTuxKart\\supertuxkart.exe';
const EXE_B = 'C:\\Games\\Mindustry\\Mindustry.exe';
async function baoQuet(m, exes = [EXE_A, EXE_B], them = {}) {
  // thamSoChoPhep: danh sách cờ do PC khai (T-04 R1); web chỉ chọn trong đó
  return goi(m.socket, 'quet:ket-qua', { exes, maHoa: 'h264_nvenc', coFfmpeg: true, thamSoChoPhep: { 'supertuxkart.exe': ['--fullscreen', '--lang=vi', '--a'] }, ...them });
}
const soHang = async (bang, may) => (await db.mot(`SELECT COUNT(*) AS so FROM ${bang} WHERE may_chu_id = ?`, [may.id])).so;

describe('T-02 quản lý máy chủ trên web', () => {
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

  describe('AC5/M2 phía trung tâm: mã ghép dùng 1 lần', () => {
    const doi = (maMay, ma) => mt.api().post('/api/may-chu/doi-ma-ghep').send({ maMay, ma });

    it('M2: thêm máy trả maGhep KHÔNG chứa khóa; đổi mã -> khóa thật dùng được để kết nối; DB chỉ lưu sha256 của mã', async () => {
      const may = await taoMay();
      const g = ghep.giaiMaGhep(may.maGhep);
      assert.equal(g.maMay, may.id);
      assert.equal(g.trungTam, require('../src/config').diaChiCongKhai.replace(/\/+$/, ''));
      assert.ok(!Buffer.from(may.maGhep, 'base64url').toString().includes(may.khoa), 'mã ghép không chứa khóa');
      const dong = await db.mot('SELECT ma_bam, het_han, da_dung_luc FROM may_chu_ma_ghep WHERE may_chu_id = ?', [may.id]);
      assert.equal(dong.ma_bam, crypto.createHash('sha256').update(g.ma).digest('hex'));
      assert.ok(!JSON.stringify(dong).includes(g.ma));
      assert.equal(dong.da_dung_luc, null);
      const conLai = new Date(dong.het_han).getTime() - Date.now();
      assert.ok(conLai > 14 * 60 * 1000 && conLai <= 15 * 60 * 1000 + 5000, `hạn ~15 phút, còn ${conLai} ms`);

      const khoa = await ghep.doiMaThat(mt.layDiaChi(), g.maMay, g.ma);
      assert.ok(khoa.length >= 32);
      assert.notEqual(khoa, may.khoa);
      const m = await ketNoiMayChu(mt.layDiaChi(), { ...ghep.taoAuth({ maMay: g.maMay, khoa }) });
      cacSocket.push(m.socket);
      assert.equal(m.socket.connected, true);
      assert.equal((await db.mot('SELECT khoa_bam FROM may_chu WHERE id = ?', [may.id])).khoa_bam, crypto.createHash('sha256').update(khoa).digest('hex'));
      assert.ok(await db.mot("SELECT id FROM nhat_ky WHERE hanh_dong = 'ghep_may_thanh_cong' AND chi_tiet LIKE ?", [`%"mayChuId":${may.id}%`]));
      assert.ok(!JSON.stringify(await db.query("SELECT chi_tiet FROM nhat_ky ORDER BY id DESC LIMIT 20")).includes(khoa), 'khóa không vào nhật ký');
      assert.ok(!JSON.stringify((await ad('get', '/api/admin/may-chu')).body).includes(khoa));
    });

    it('M2: dùng 1 lần: lần 2 bị từ chối; mã sai / sai máy / quá hạn / sai kiểu -> 401 cùng 1 thông báo chung; khóa cũ (hiện cho admin) mất hiệu lực sau khi ghép', async () => {
      const may = await taoMay();
      const g = ghep.giaiMaGhep(may.maGhep);
      const a = await doi(g.maMay, g.ma);
      assert.equal(a.status, 200, JSON.stringify(a.body));
      assert.equal(a.headers['cache-control'], 'no-store');
      const b = await doi(g.maMay, g.ma);
      assert.equal(b.status, 401);
      assert.ok(!('khoa' in b.body));
      const loiChung = b.body.loi;
      const may2 = await taoMay();
      const g2 = ghep.giaiMaGhep(may2.maGhep);
      for (const [mm, ma, ten] of [[g2.maMay, 'sai-' + g2.ma, 'mã sai'], [g.maMay, g2.ma, 'mã của máy khác'], [999999, g2.ma, 'máy không có'], ['abc', g2.ma, 'mã máy sai kiểu'], [g2.maMay, 5, 'mã sai kiểu'], [g2.maMay, null, 'null']]) {
        const r = await doi(mm, ma);
        assert.equal(r.status, 401, ten);
        assert.equal(r.body.loi, loiChung, `${ten}: không phân biệt lý do (không cho dò)`);
      }
      // quá hạn
      await db.query('UPDATE may_chu_ma_ghep SET het_han = NOW() - INTERVAL 1 SECOND WHERE may_chu_id = ?', [may2.id]);
      assert.equal((await doi(g2.maMay, g2.ma)).status, 401);
      assert.equal((await db.mot('SELECT khoa_bam FROM may_chu WHERE id = ?', [may2.id])).khoa_bam, crypto.createHash('sha256').update(may2.khoa).digest('hex'), 'đổi mã thất bại không đổi khóa');
      // khóa hiện cho admin lúc thêm máy (dành cho máy chủ trình duyệt) không còn dùng được sau khi máy Windows ghép
      await assert.rejects(ketNoiMayChu(mt.layDiaChi(), { maMay: may.id, khoa: may.khoa, games: [] }), /Sai mã máy hoặc khóa/);
    });

    it('M2: 10 yêu cầu đổi cùng 1 mã đồng thời -> đúng 1 thành công (đơn vị nguyên tử)', async () => {
      const may = await taoMay();
      const g = ghep.giaiMaGhep(may.maGhep);
      const kq = await Promise.all(Array.from({ length: 10 }, () => doi(g.maMay, g.ma)));
      assert.equal(kq.filter((r) => r.status === 200).length, 1);
      assert.equal(kq.filter((r) => r.status === 401).length, 9);
    });

    it('M2: cấp lại khóa -> mã mới; mã cũ chưa dùng bị thu hồi; máy đang nối bị ngắt; khóa cũ hết hiệu lực', async () => {
      const may = await taoMay();
      const cu = ghep.giaiMaGhep(may.maGhep);
      const dangNoi = await noi(may);
      const cap = await ad('post', `/api/admin/may-chu/${may.id}/cap-lai-khoa`);
      assert.equal(cap.status, 200);
      const moi = ghep.giaiMaGhep(cap.body.maGhep);
      assert.notEqual(moi.ma, cu.ma);
      assert.equal((await doi(cu.maMay, cu.ma)).status, 401, 'mã cũ chưa dùng đã bị thu hồi');
      assert.equal(await new Promise((x) => { if (dangNoi.socket.disconnected) x(true); dangNoi.socket.once('disconnect', () => x(true)); setTimeout(() => x(false), 2000); }), true);
      assert.equal((await doi(moi.maMay, moi.ma)).status, 200);
      assert.equal(await soHang('may_chu_ma_ghep', may), 2 - 1, 'chỉ còn bản ghi của mã mới (mã cũ chưa dùng đã xóa)');
    });

    it('M2: người chơi / khách không tạo được mã (403/401); endpoint đổi mã có giới hạn tần suất riêng và không nhận GET', async () => {
      const nc = await mt.taoNguoiChoi();
      assert.equal((await mt.api().post('/api/admin/may-chu').set('Authorization', `Bearer ${nc.token}`).send({ ten: tenMoi() })).status, 403);
      assert.equal((await mt.api().get('/api/may-chu/doi-ma-ghep')).status, 404);
    });
  });

  describe('M2 giới hạn tần suất đổi mã', () => {
    it('chỉ đếm yêu cầu THẤT BẠI theo IP: vượt hạn mức -> 429 cả với mã sai tiếp theo; yêu cầu đúng không bị đếm', async () => {
      const express = require('express');
      const supertest = require('supertest');
      const { taoGioiHanGhep } = require('../src/middlewares/gioi-han-ghep');
      const app = express();
      app.use(express.json());
      app.post('/x', taoGioiHanGhep(3), (req, res) => res.status(req.body.ok ? 200 : 401).json({ ok: !!req.body.ok }));
      for (let i = 0; i < 10; i++) assert.equal((await supertest(app).post('/x').send({ ok: true })).status, 200, 'đúng thì không bị đếm');
      for (let i = 0; i < 3; i++) assert.equal((await supertest(app).post('/x').send({ ok: false })).status, 401);
      const r = await supertest(app).post('/x').send({ ok: false });
      assert.equal(r.status, 429);
      assert.match(r.body.loi, /quá nhiều/);
    });
  });

  describe('M2 cấu hình production bắt buộc https', () => {
    const chay = (env) => require('child_process').spawnSync(process.execPath, ['-e', 'require(process.argv[1])', require('path').join(__dirname, '..', 'src', 'config.js')], {
      cwd: require('os').tmpdir(), encoding: 'utf8', // cwd ngoài dự án: không đọc nhầm file .env thật
      env: { PATH: process.env.PATH, SystemRoot: process.env.SystemRoot, JWT_SECRET: 'j'.repeat(40), PAYMENT_SECRET: 'p'.repeat(40), NODE_ENV: 'production', ...env },
    });
    it('production + PUBLIC_URL http (hoặc thiếu) bị từ chối khi khởi động, trừ khi đặt ALLOW_HTTP_PUBLIC_URL=1; https thì qua', () => {
      for (const env of [{ PUBLIC_URL: 'http://choi.vidu.vn' }, {}]) {
        const r = chay(env);
        assert.notEqual(r.status, 0, JSON.stringify(env));
        assert.match(r.stderr, /PUBLIC_URL/);
      }
      assert.equal(chay({ PUBLIC_URL: 'https://choi.vidu.vn' }).status, 0);
      assert.equal(chay({ PUBLIC_URL: 'http://choi.vidu.vn', ALLOW_HTTP_PUBLIC_URL: '1' }).status, 0);
    });
  });

  describe('AC1 chỉ admin', () => {
    it('AC1: mọi endpoint máy chủ mới -> chưa đăng nhập 401, người chơi 403, admin 2xx; người chơi không làm thay đổi dữ liệu', async () => {
      const may = await taoMay();
      const m = await noi(may);
      await baoQuet(m);
      const gid = await idGame('supertuxkart');
      const nc = await mt.taoNguoiChoi();
      const cacCa = [
        ['get', `/api/admin/may-chu/${may.id}`, undefined],
        ['put', `/api/admin/may-chu/${may.id}/game/${gid}`, { duongDan: EXE_A }],
        ['post', `/api/admin/may-chu/${may.id}/quet-lai`, undefined],
        ['put', `/api/admin/may-chu/${may.id}/ma-hoa`, { bitrate: '10M', fps: 30 }],
        ['delete', `/api/admin/may-chu/${may.id}/game/${gid}`, undefined],
      ];
      for (const [pt, duong, body] of cacCa) {
        const khach = await mt.api()[pt](duong).send(body);
        assert.equal(khach.status, 401, `khách ${pt} ${duong}`);
        const nguoi = await mt.api()[pt](duong).set('Authorization', `Bearer ${nc.token}`).send(body);
        assert.equal(nguoi.status, 403, `người chơi ${pt} ${duong}`);
      }
      assert.equal(await soHang('may_chu_game_exe', may), 0, 'người chơi/khách không gán được game');
      assert.deepEqual((await db.mot('SELECT bitrate, fps FROM may_chu WHERE id = ?', [may.id])), { bitrate: '15M', fps: 60 });
      for (const [pt, duong, body] of cacCa) {
        const r = await ad(pt, duong).send(body);
        assert.ok(r.status >= 200 && r.status < 300, `admin ${pt} ${duong} -> ${r.status} ${JSON.stringify(r.body)}`);
      }
    });
  });

  describe('Agent báo kết quả quét', () => {
    it('lưu danh sách exe (thay toàn bộ lần trước), ghi bộ nén, lọc phần tử rác; hiện ở chi tiết máy', async () => {
      const may = await taoMay();
      const m = await noi(may);
      const rac = [5, null, '', 'x'.repeat(401), 'C:\\Games\\a.txt', 'C:\\Games\\co\u0007control.exe', { a: 1 }, EXE_A, EXE_A.toUpperCase()];
      const kq = await baoQuet(m, [...rac, EXE_B], { maHoa: 'h264_amf' });
      assert.deepEqual(kq, { ok: true, soExe: 2 });
      const dong = await db.query('SELECT duong_dan FROM may_chu_exe WHERE may_chu_id = ? ORDER BY duong_dan', [may.id]);
      assert.deepEqual(dong.map((d) => d.duong_dan), [EXE_B, EXE_A].sort((a, b) => a.localeCompare(b)));
      const mc = await db.mot('SELECT ma_hoa, quet_luc FROM may_chu WHERE id = ?', [may.id]);
      assert.equal(mc.ma_hoa, 'h264_amf');
      assert.ok(mc.quet_luc);

      // lần quét sau thay thế hoàn toàn; bộ nén lạ bị bỏ
      await baoQuet(m, [EXE_B], { maHoa: "x'; DROP TABLE may_chu;--" });
      assert.deepEqual((await db.query('SELECT duong_dan FROM may_chu_exe WHERE may_chu_id = ?', [may.id])).map((d) => d.duong_dan), [EXE_B]);
      assert.equal((await db.mot('SELECT ma_hoa FROM may_chu WHERE id = ?', [may.id])).ma_hoa, null);

      const ct = (await ad('get', `/api/admin/may-chu/${may.id}`)).body;
      assert.deepEqual(ct.exes, [EXE_B]);
      assert.equal(ct.mayChu.online, true);
      assert.ok(ct.mayChu.quetLuc);
      assert.ok(!JSON.stringify(ct).includes(may.khoa));
      assert.ok(!('khoa_bam' in ct.mayChu) && !('khoaBam' in ct.mayChu));
    });

    it('quá 1000 mục -> chỉ nhận 1000; dữ liệu không phải mảng -> ok:true, 0 exe; máy A không ghi đè quét của máy B', async () => {
      const a = await taoMay();
      const b = await taoMay();
      const ma = await noi(a);
      const mb = await noi(b);
      await baoQuet(mb, [EXE_A]);
      const nhieu = Array.from({ length: 1500 }, (_, i) => `C:\\Games\\g${i}\\g${i}.exe`);
      assert.equal((await baoQuet(ma, nhieu)).soExe, 1000);
      assert.equal(await soHang('may_chu_exe', a), 1000);
      assert.equal((await goi(ma.socket, 'quet:ket-qua', { exes: 'khong-phai-mang' })).soExe, 0);
      assert.equal(await soHang('may_chu_exe', a), 0);
      assert.equal(await soHang('may_chu_exe', b), 1, 'quét của máy khác không bị đụng');
    });
  });

  describe('Kết quả quét gửi theo từng phần (tin nhắn socket tối đa 64 KB)', () => {
    it('1000 đường dẫn dài (> 64 KB) chia phần: phần đầu thay thế, phần sau cộng thêm; đủ 1000, thứ tự không quan trọng; phần sau không xóa phần trước', async () => {
      const may = await taoMay();
      const m = await noi(may);
      await baoQuet(m, [EXE_A]); // lần quét cũ phải bị thay bởi phần đầu
      const dai = (i) => `C:\\Games\\${'Thu-muc-rat-dai-'.repeat(5)}${i}\\${'ten-file-dai-'.repeat(3)}${i}.exe`;
      const tatCa = Array.from({ length: 1000 }, (_, i) => dai(i));
      assert.ok(JSON.stringify(tatCa).length > 64 * 1024, 'dữ liệu thử phải vượt giới hạn 1 tin nhắn');
      const phan = [tatCa.slice(0, 300), tatCa.slice(300, 600), tatCa.slice(600)];
      assert.equal((await goi(m.socket, 'quet:ket-qua', { exes: phan[0], maHoa: 'libx264' })).soExe, 300);
      assert.equal(await soHang('may_chu_exe', may), 300, 'phần đầu thay hẳn lần quét cũ');
      assert.equal((await goi(m.socket, 'quet:ket-qua', { exes: phan[1], tiepTuc: true })).soExe, 600);
      assert.equal((await goi(m.socket, 'quet:ket-qua', { exes: phan[2], tiepTuc: true })).soExe, 1000);
      assert.equal(await soHang('may_chu_exe', may), 1000);
      assert.equal((await db.mot('SELECT ma_hoa FROM may_chu WHERE id = ?', [may.id])).ma_hoa, 'libx264', 'phần tiếp không xóa bộ nén đã báo');
      // phần tiếp vượt 1000 -> bị cắt, và đường dẫn trùng không nhân đôi
      assert.equal((await goi(m.socket, 'quet:ket-qua', { exes: [dai(0), dai(5000)], tiepTuc: true })).soExe, 1000);
      assert.equal(await soHang('may_chu_exe', may), 1000);
      assert.equal(m.socket.connected, true, 'kết nối không bị ngắt');
    });

    it('L2: đường dẫn có ký tự bidi / rộng 0 / điều khiển bị loại (giả đuôi file, giả tên trùng)', async () => {
      const may = await taoMay();
      const m = await noi(may);
      const xau = ['C:\\Games\\a\\game\u202Eexe.exe', 'C:\\Games\\a\\ga\u200Bme.exe', 'C:\\Games\\a\\g\u2066ame.exe', 'C:\\Games\\a\\g\ufeffame.exe', 'C:\\Games\\a\\g\u0085ame.exe'];
      const tot = 'C:\\Games\\a\\game.exe';
      assert.equal((await baoQuet(m, [...xau, tot])).soExe, 1);
      assert.deepEqual((await db.query('SELECT duong_dan FROM may_chu_exe WHERE may_chu_id = ?', [may.id])).map((d) => d.duong_dan), [tot]);
    });

    it('L1: giới hạn: 1 lần quét tối đa 25 phần; tối đa 30 lần bắt đầu quét/phút/máy; kết nối vẫn sống', async () => {
      const may = await taoMay();
      const m = await noi(may);
      assert.equal((await goi(m.socket, 'quet:ket-qua', { exes: [EXE_A] })).ok, true);
      for (let i = 0; i < 24; i++) assert.equal((await goi(m.socket, 'quet:ket-qua', { exes: [`C:\\Games\\p${i}\\p${i}.exe`], tiepTuc: true })).ok, true, `phần ${i + 2}`);
      const qua = await goi(m.socket, 'quet:ket-qua', { exes: [EXE_B], tiepTuc: true });
      assert.equal(qua.ok, false);
      assert.equal(await soHang('may_chu_exe', may), 25, 'phần vượt giới hạn không được ghi');
      // đã dùng 1 lần bắt đầu ở trên; thêm 29 lần nữa là chạm trần 30
      for (let i = 0; i < 29; i++) assert.equal((await goi(m.socket, 'quet:ket-qua', { exes: [EXE_A] })).ok, true, `lần ${i + 2}`);
      assert.equal((await goi(m.socket, 'quet:ket-qua', { exes: [EXE_A] })).ok, false, 'lần thứ 31 trong 1 phút bị từ chối');
      assert.equal(m.socket.connected, true);
    });

    it('các phần gửi LIỀN NHAU không chờ trả lời (như agent thật) vẫn đủ: server xử lý tuần tự', async () => {
      const may = await taoMay();
      const m = await noi(may);
      const tatCa = Array.from({ length: 900 }, (_, i) => `C:\\Games\\g${i}\\game${i}.exe`);
      const acks = [0, 300, 600].map((tu, i) => goi(m.socket, 'quet:ket-qua', { exes: tatCa.slice(tu, tu + 300), tiepTuc: i > 0, maHoa: 'h264_qsv' }));
      const kq = await Promise.all(acks);
      assert.ok(kq.every((k) => k.ok), JSON.stringify(kq));
      assert.equal(await soHang('may_chu_exe', may), 900);
    });
  });

  describe('AC3 gán game: đường dẫn phải nằm trong kết quả quét của chính máy đó', () => {
    it('AC3: đường dẫn không có trong quét -> 400, không có dòng nào được ghi (cả may_chu_game_exe lẫn may_chu_game)', async () => {
      const may = await taoMay();
      const m = await noi(may);
      await baoQuet(m, [EXE_A]);
      const gid = await idGame('supertuxkart');
      for (const duongDan of ['C:\\Windows\\System32\\cmd.exe', 'C:\\Games\\SuperTuxKart\\..\\..\\Windows\\System32\\cmd.exe', EXE_B, `${EXE_A} `.trim() + 'x']) {
        const r = await ad('put', `/api/admin/may-chu/${may.id}/game/${gid}`).send({ duongDan });
        assert.equal(r.status, 400, duongDan);
        assert.match(r.body.loi, /quét/);
      }
      assert.equal(await soHang('may_chu_game_exe', may), 0);
      assert.equal(await soHang('may_chu_game', may), 0);
    });

    it('AC3: đường dẫn có trong quét của MÁY KHÁC nhưng không phải máy này -> 400', async () => {
      const a = await taoMay();
      const b = await taoMay();
      const ma = await noi(a);
      const mb = await noi(b);
      await baoQuet(ma, [EXE_A]);
      await baoQuet(mb, [EXE_B]);
      const gid = await idGame('supertuxkart');
      assert.equal((await ad('put', `/api/admin/may-chu/${a.id}/game/${gid}`).send({ duongDan: EXE_B })).status, 400);
      assert.equal((await ad('put', `/api/admin/may-chu/${a.id}/game/${gid}`).send({ duongDan: EXE_A })).status, 200);
    });

    it('H1 (PoC của SEC): gán node.exe / interpreter / công cụ hệ thống làm game -> 400 dù có trong kết quả quét; không có dòng nào được ghi', async () => {
      const may = await taoMay();
      const m = await noi(may);
      const NGUY = ['C:\\Games\\Evil\\node.exe', 'C:\\Games\\Evil\\python.exe', 'C:\\Games\\Evil\\powershell.exe', 'C:\\Games\\Evil\\cmd.exe',
        'C:\\Games\\Evil\\mshta.exe', 'C:\\Games\\Evil\\java.exe', 'C:\\Games\\Evil\\wsl.exe'];
      // máy khai bậy: agent thật đã lọc, nhưng trung tâm không được tin vào đó
      await baoQuet(m, NGUY);
      const gid = await idGame('supertuxkart');
      for (const duongDan of NGUY) {
        const r = await ad('put', `/api/admin/may-chu/${may.id}/game/${gid}`).send({ duongDan, thamSo: ['-e', "require('fs').writeFileSync('x','1')"] });
        assert.equal(r.status, 400, duongDan);
        const r2 = await ad('put', `/api/admin/may-chu/${may.id}/game/${gid}`).send({ duongDan });
        assert.equal(r2.status, 400, `${duongDan} không tham số`);
      }
      assert.equal(await soHang('may_chu_game_exe', may), 0);
      assert.equal(await soHang('may_chu_game', may), 0);
    });

    it('M1/L4: tienTrinh là tên 1 exe khác trong cùng thư mục game thì được; nhật ký ghi thamSo và tienTrinh', async () => {
      const may = await taoMay();
      const m = await noi(may);
      await baoQuet(m, [EXE_A, 'C:\\Games\\SuperTuxKart\\bin\\stk-launcher.exe']);
      const gid = await idGame('supertuxkart');
      const r = await ad('put', `/api/admin/may-chu/${may.id}/game/${gid}`).send({ duongDan: EXE_A, thamSo: ['--fullscreen'], tienTrinh: 'stk-launcher' });
      assert.equal(r.status, 200, JSON.stringify(r.body));
      const nk = await db.mot("SELECT chi_tiet FROM nhat_ky WHERE hanh_dong = 'admin_gan_game' AND chi_tiet LIKE ? ORDER BY id DESC LIMIT 1", [`%"mayChuId":${may.id}%`]);
      assert.deepEqual([JSON.parse(nk.chi_tiet).thamSo, JSON.parse(nk.chi_tiet).tienTrinh], [['--fullscreen'], 'stk-launcher']);
    });

    it('đầu vào sai: duongDan thiếu/sai kiểu, thamSo sai, tienTrinh lạ -> 400; máy/game không có -> 404; id sai -> 400', async () => {
      const may = await taoMay();
      const m = await noi(may);
      await baoQuet(m, [EXE_A]);
      const gid = await idGame('supertuxkart');
      const url = `/api/admin/may-chu/${may.id}/game/${gid}`;
      const hong = [
        {}, { duongDan: 5 }, { duongDan: null }, { duongDan: ['x'] }, { duongDan: 'x'.repeat(401) },
        { duongDan: EXE_A, thamSo: 'chuoi' }, { duongDan: EXE_A, thamSo: [1] }, { duongDan: EXE_A, thamSo: [null] }, { duongDan: EXE_A, thamSo: [['a']] },
        { duongDan: EXE_A, thamSo: Array(11).fill('--a') }, { duongDan: EXE_A, thamSo: ['--' + 'x'.repeat(60)] },
        // H1: tham số trần, có dấu cách/nháy/ký tự shell, cờ chạy mã -> 400
        { duongDan: EXE_A, thamSo: ['abc'] }, { duongDan: EXE_A, thamSo: ['--a b'] }, { duongDan: EXE_A, thamSo: ['--a="b"'] },
        { duongDan: EXE_A, thamSo: ['--a;calc'] }, { duongDan: EXE_A, thamSo: ['-e'] }, { duongDan: EXE_A, thamSo: ['--inspect=0.0.0.0:9229'] },
        { duongDan: EXE_A, thamSo: ["require('child_process')"] },
        // M1: tienTrinh không phải tên exe nằm trong thư mục game đã quét
        { duongDan: EXE_A, tienTrinh: 'explorer' }, { duongDan: EXE_A, tienTrinh: 'mindustry' }, { duongDan: EXE_A, tienTrinh: '-Command' }, { duongDan: EXE_A, tienTrinh: '..' },
        { duongDan: EXE_A, tienTrinh: "a'; calc; '" }, { duongDan: EXE_A, tienTrinh: 'a$(calc)' }, { duongDan: EXE_A, tienTrinh: 'x'.repeat(101) }, { duongDan: EXE_A, tienTrinh: 5 },
      ];
      for (const body of hong) assert.equal((await ad('put', url).send(body)).status, 400, JSON.stringify(body).slice(0, 80));
      assert.equal(await soHang('may_chu_game_exe', may), 0);
      assert.equal((await ad('put', `/api/admin/may-chu/99999/game/${gid}`).send({ duongDan: EXE_A })).status, 404);
      assert.equal((await ad('put', `/api/admin/may-chu/${may.id}/game/99999`).send({ duongDan: EXE_A })).status, 404);
      assert.equal((await ad('put', `/api/admin/may-chu/abc/game/${gid}`).send({ duongDan: EXE_A })).status, 400);
      assert.equal((await ad('get', '/api/admin/may-chu/99999')).status, 404);
    });
  });

  describe('AC2 gán game -> điều phối bật đúng file', () => {
    it('AC2: gán exe X cho game G trên máy H -> may_chu_game có (H,G); phiên xin G được cấp H; lệnh phien:bat-dau mang đúng đường dẫn/tham số/tiến trình/bitrate/fps', async () => {
      const may = await taoMay();
      const m = await noi(may, []);
      await baoQuet(m, [EXE_A, EXE_B]);
      const gid = await idGame('supertuxkart');
      const nc = await mt.taoNguoiChoi(3600);
      // chưa gán -> không máy nào chạy được game này (nếu không có máy khác khai)
      await db.query('DELETE FROM may_chu_game WHERE game_id = ?', [gid]);
      const truoc = await mt.api().post('/api/phien').set('Authorization', `Bearer ${nc.token}`).send({ gameId: gid });
      assert.equal(truoc.status, 409);

      const luu = await ad('put', `/api/admin/may-chu/${may.id}/game/${gid}`).send({ duongDan: EXE_A, thamSo: ['--fullscreen', '--lang=vi'], tienTrinh: 'supertuxkart' });
      assert.equal(luu.status, 200, JSON.stringify(luu.body));
      assert.ok(await db.mot('SELECT 1 FROM may_chu_game WHERE may_chu_id = ? AND game_id = ?', [may.id, gid]));
      const dong = await db.mot('SELECT duong_dan_exe, tham_so, tien_trinh FROM may_chu_game_exe WHERE may_chu_id = ? AND game_id = ?', [may.id, gid]);
      assert.equal(dong.duong_dan_exe, EXE_A);
      assert.deepEqual(JSON.parse(dong.tham_so), ['--fullscreen', '--lang=vi']);
      assert.equal(dong.tien_trinh, 'supertuxkart');
      assert.ok(await db.mot("SELECT id FROM nhat_ky WHERE hanh_dong = 'admin_gan_game' AND chi_tiet LIKE ?", [`%"mayChuId":${may.id}%`]));

      const res = await mt.api().post('/api/phien').set('Authorization', `Bearer ${nc.token}`).send({ gameId: gid });
      assert.equal(res.status, 201);
      const lenh = await m.cho('phien:bat-dau');
      assert.equal(lenh.phienId, res.body.phien.id);
      assert.equal(lenh.maChay, 'supertuxkart');
      assert.deepEqual(lenh.exe, { duongDan: EXE_A, thamSo: ['--fullscreen', '--lang=vi'], tienTrinh: 'supertuxkart' });
      assert.deepEqual(lenh.maHoa, { bitrate: '15M', fps: 60 });
      // lệnh do trung tâm gửi phải qua được bộ kiểm tra của agent
      const kt = anToan.kiemTraLenh(lenh, { quet: [EXE_A, EXE_B], goc: ['C:\\Games'], tonTai: () => true, thamSoChoPhep: { 'supertuxkart.exe': ['--fullscreen', '--lang=vi'] } });
      assert.equal(kt.ok, true, kt.loi);
      await mt.api().post(`/api/phien/${res.body.phien.id}/ket-thuc`).set('Authorization', `Bearer ${nc.token}`);
    });

    it('AC2: bitrate/fps sửa trên web được gửi theo phiên; tienTrinh/thamSo bỏ trống -> null / []', async () => {
      const may = await taoMay();
      const m = await noi(may);
      await baoQuet(m, [EXE_B]);
      const gid = await idGame('mindustry');
      await db.query('DELETE FROM may_chu_game WHERE game_id = ?', [gid]);
      assert.equal((await ad('put', `/api/admin/may-chu/${may.id}/ma-hoa`).send({ bitrate: '8M', fps: 30 })).status, 200);
      assert.deepEqual(await db.mot('SELECT bitrate, fps FROM may_chu WHERE id = ?', [may.id]), { bitrate: '8M', fps: 30 });
      assert.equal((await ad('put', `/api/admin/may-chu/${may.id}/game/${gid}`).send({ duongDan: EXE_B.toLowerCase() })).status, 200, 'chọn từ danh sách quét, không phân biệt hoa thường (Windows)');
      assert.equal((await db.mot('SELECT duong_dan_exe FROM may_chu_game_exe WHERE may_chu_id = ?', [may.id])).duong_dan_exe, EXE_B, 'lưu đúng chuỗi của kết quả quét');
      const nc = await mt.taoNguoiChoi(3600);
      const res = await mt.api().post('/api/phien').set('Authorization', `Bearer ${nc.token}`).send({ gameId: gid });
      assert.equal(res.status, 201);
      const lenh = await m.cho('phien:bat-dau');
      assert.deepEqual(lenh.exe, { duongDan: EXE_B, thamSo: [], tienTrinh: null });
      assert.deepEqual(lenh.maHoa, { bitrate: '8M', fps: 30 });
      await mt.api().post(`/api/phien/${res.body.phien.id}/ket-thuc`).set('Authorization', `Bearer ${nc.token}`);
    });

    it('bitrate/fps sai -> 400, giá trị cũ giữ nguyên; máy không có -> 404', async () => {
      const may = await taoMay();
      const url = `/api/admin/may-chu/${may.id}/ma-hoa`;
      for (const body of [{}, { bitrate: '15', fps: 60 }, { bitrate: '0M', fps: 60 }, { bitrate: '101M', fps: 60 }, { bitrate: '10M; calc', fps: 60 }, { bitrate: 10, fps: 60 },
        { bitrate: '10M', fps: 14 }, { bitrate: '10M', fps: 121 }, { bitrate: '10M', fps: 'abc' }, { bitrate: '10M', fps: 30.5 }, { bitrate: '10M' }]) {
        assert.equal((await ad('put', url).send(body)).status, 400, JSON.stringify(body));
      }
      assert.deepEqual(await db.mot('SELECT bitrate, fps FROM may_chu WHERE id = ?', [may.id]), { bitrate: '15M', fps: 60 });
      assert.equal((await ad('put', '/api/admin/may-chu/99999/ma-hoa').send({ bitrate: '10M', fps: 60 })).status, 404);
    });

    it('kết nối lại (agent khai games rỗng) không làm mất game đã gán; game không gán thì bị dọn như cũ', async () => {
      const may = await taoMay();
      const m = await noi(may, ['xonotic']);
      await baoQuet(m, [EXE_A]);
      const gid = await idGame('supertuxkart');
      assert.equal((await ad('put', `/api/admin/may-chu/${may.id}/game/${gid}`).send({ duongDan: EXE_A })).status, 200);
      m.socket.disconnect();
      await nghi(300);
      const lai = await noi(may, []);
      await lai.cho('chao');
      const co = await db.query('SELECT game_id FROM may_chu_game WHERE may_chu_id = ?', [may.id]);
      assert.deepEqual(co.map((d) => d.game_id), [gid], 'game đã gán còn; xonotic (khai cũ, chưa gán) đã bị dọn');
      assert.equal(await soHang('may_chu_game_exe', may), 1);
    });

    it('gỡ gán: xóa dòng gán và dòng may_chu_game; gỡ lần 2 -> 404; game khác của máy không bị đụng', async () => {
      const may = await taoMay();
      const m = await noi(may);
      await baoQuet(m, [EXE_A, EXE_B]);
      const g1 = await idGame('supertuxkart');
      const g2 = await idGame('mindustry');
      await ad('put', `/api/admin/may-chu/${may.id}/game/${g1}`).send({ duongDan: EXE_A });
      await ad('put', `/api/admin/may-chu/${may.id}/game/${g2}`).send({ duongDan: EXE_B });
      assert.equal((await ad('delete', `/api/admin/may-chu/${may.id}/game/${g1}`)).status, 200);
      assert.equal(await db.mot('SELECT 1 FROM may_chu_game WHERE may_chu_id = ? AND game_id = ?', [may.id, g1]), null);
      assert.equal(await db.mot('SELECT 1 FROM may_chu_game_exe WHERE may_chu_id = ? AND game_id = ?', [may.id, g1]), null);
      assert.ok(await db.mot('SELECT 1 FROM may_chu_game WHERE may_chu_id = ? AND game_id = ?', [may.id, g2]));
      assert.ok(await db.mot('SELECT 1 FROM may_chu_game_exe WHERE may_chu_id = ? AND game_id = ?', [may.id, g2]));
      assert.equal((await ad('delete', `/api/admin/may-chu/${may.id}/game/${g1}`)).status, 404);
    });

    it('gán lại cùng game đổi sang file khác = cập nhật (không tạo dòng thứ 2); chi tiết máy nói rõ file nào còn trong lần quét mới nhất', async () => {
      const may = await taoMay();
      const m = await noi(may);
      await baoQuet(m, [EXE_A, EXE_B]);
      const gid = await idGame('supertuxkart');
      await ad('put', `/api/admin/may-chu/${may.id}/game/${gid}`).send({ duongDan: EXE_A, thamSo: ['--a'] });
      await ad('put', `/api/admin/may-chu/${may.id}/game/${gid}`).send({ duongDan: EXE_B });
      assert.equal(await soHang('may_chu_game_exe', may), 1);
      const dong = await db.mot('SELECT duong_dan_exe, tham_so FROM may_chu_game_exe WHERE may_chu_id = ?', [may.id]);
      assert.equal(dong.duong_dan_exe, EXE_B);
      assert.deepEqual(JSON.parse(dong.tham_so || '[]'), [], 'tham số cũ không bị giữ lại');

      let ct = (await ad('get', `/api/admin/may-chu/${may.id}`)).body;
      const g = ct.games.find((x) => x.id === gid);
      assert.deepEqual({ ...g.gan }, { duongDan: EXE_B, thamSo: [], tienTrinh: null, conTrongQuet: true });
      assert.ok(ct.games.length >= 12, 'liệt kê cả thư viện để admin gán');
      assert.equal(ct.games.find((x) => x.id !== gid).gan, null);

      await baoQuet(m, [EXE_A]); // file đã gán biến mất khỏi máy
      ct = (await ad('get', `/api/admin/may-chu/${may.id}`)).body;
      assert.equal(ct.games.find((x) => x.id === gid).gan.conTrongQuet, false);
    });

    it('danh sách game của admin hiện đúng số máy cài sau khi gán', async () => {
      const a = await taoMay();
      const b = await taoMay();
      const ma = await noi(a);
      const mb = await noi(b);
      await baoQuet(ma, [EXE_A]);
      await baoQuet(mb, [EXE_A]);
      const gid = await idGame('0ad');
      const dem = async () => (await ad('get', '/api/admin/games')).body.games.find((g) => g.id === gid).so_may_cai;
      const truoc = await dem();
      await ad('put', `/api/admin/may-chu/${a.id}/game/${gid}`).send({ duongDan: EXE_A });
      await ad('put', `/api/admin/may-chu/${b.id}/game/${gid}`).send({ duongDan: EXE_A });
      assert.equal(await dem(), truoc + 2);
    });
  });

  describe('Quét lại', () => {
    it('máy online nhận quet:yeu-cau; máy offline -> 409; máy không có -> 404', async () => {
      const may = await taoMay();
      assert.equal((await ad('post', `/api/admin/may-chu/${may.id}/quet-lai`)).status, 409);
      const m = await noi(may);
      assert.equal((await ad('post', `/api/admin/may-chu/${may.id}/quet-lai`)).status, 200);
      await m.cho('quet:yeu-cau');
      assert.equal((await ad('post', '/api/admin/may-chu/99999/quet-lai')).status, 404);
    });
  });

  describe('AC6 migration 002 trên CSDL đã có dữ liệu', () => {
    it('AC6: chạy lại 002 trên CSDL đang có máy/game/phiên: dữ liệu cũ còn nguyên, bảng + cột mới có, chạy lần nữa không làm gì', async () => {
      const { chayMigration } = require('../src/db/migrate');
      // Đưa CSDL về trạng thái "mới có 001 + dữ liệu mẫu": gỡ đúng những gì 002 thêm rồi xóa dấu đã chạy
      await db.query('DROP TABLE may_chu_game_exe');
      await db.query('DROP TABLE may_chu_exe');
      await db.query('ALTER TABLE may_chu DROP COLUMN quet_luc, DROP COLUMN ma_hoa, DROP COLUMN fps, DROP COLUMN bitrate');
      await db.query("DELETE FROM schema_migrations WHERE ten = '002_may_chu_gan_game.sql'");
      const truoc = {
        may: await db.query('SELECT id, ten, khoa_bam FROM may_chu ORDER BY id'),
        mcg: await db.query('SELECT may_chu_id, game_id FROM may_chu_game ORDER BY may_chu_id, game_id'),
        phien: (await db.mot('SELECT COUNT(*) AS so FROM phien_choi')).so,
      };
      assert.ok(truoc.may.length >= 3 && truoc.mcg.length >= 13, 'dữ liệu mẫu 001 còn đó');

      await chayMigration({ imLang: true });

      assert.deepEqual(await db.query('SELECT id, ten, khoa_bam FROM may_chu ORDER BY id'), truoc.may);
      assert.deepEqual(await db.query('SELECT may_chu_id, game_id FROM may_chu_game ORDER BY may_chu_id, game_id'), truoc.mcg);
      assert.equal((await db.mot('SELECT COUNT(*) AS so FROM phien_choi')).so, truoc.phien);
      const mc = await db.mot('SELECT bitrate, fps, ma_hoa, quet_luc FROM may_chu WHERE id = 1');
      assert.deepEqual(mc, { bitrate: '15M', fps: 60, ma_hoa: null, quet_luc: null }, 'máy cũ nhận giá trị mặc định');
      assert.equal((await db.query('SELECT 1 FROM may_chu_exe')).length, 0);
      assert.equal((await db.query('SELECT 1 FROM may_chu_game_exe')).length, 0);
      await chayMigration({ imLang: true }); // idempotent
      assert.equal((await db.query("SELECT 1 FROM schema_migrations WHERE ten = '002_may_chu_gan_game.sql'")).length, 1);
    });

    it('L5: migration 002 và 004 chạy lại được khi đang ở trạng thái DỞ DANG (thiếu 1 cột + 1 bảng, đã mất dấu "đã chạy"); dữ liệu còn lại giữ nguyên', async () => {
      const { chayMigration } = require('../src/db/migrate');
      const may = await taoMay();
      const m = await noi(may);
      await baoQuet(m, [EXE_A]);
      await ad('put', `/api/admin/may-chu/${may.id}/game/${await idGame('luanti')}`).send({ duongDan: EXE_A });
      await db.query('ALTER TABLE may_chu DROP COLUMN fps');
      await db.query('DROP TABLE may_chu_exe');
      await db.query("DELETE FROM schema_migrations WHERE ten IN ('002_may_chu_gan_game.sql', '004_ma_ghep_mot_lan.sql')");
      await chayMigration({ imLang: true });
      assert.equal((await db.query("SHOW COLUMNS FROM may_chu LIKE 'fps'")).length, 1);
      assert.equal((await db.query("SHOW TABLES LIKE 'may_chu_exe'")).length, 1);
      assert.equal(await soHang('may_chu_game_exe', may), 1, 'dữ liệu gán game còn nguyên');
      assert.equal((await db.query("SELECT 1 FROM schema_migrations WHERE ten IN ('002_may_chu_gan_game.sql', '004_ma_ghep_mot_lan.sql')")).length, 2);
    });

    it('AC6: seed mẫu vẫn có máy kèm game (demo không rỗng); xóa máy kéo theo xóa dòng quét/gán (ON DELETE CASCADE)', async () => {
      const [{ so }] = await db.query('SELECT COUNT(DISTINCT may_chu_id) AS so FROM may_chu_game');
      assert.ok(so >= 3);
      const may = await taoMay();
      const m = await noi(may);
      await baoQuet(m, [EXE_A]);
      await ad('put', `/api/admin/may-chu/${may.id}/game/${await idGame('luanti')}`).send({ duongDan: EXE_A });
      assert.equal(await soHang('may_chu_exe', may), 1);
      const xoa = await ad('delete', `/api/admin/may-chu/${may.id}`);
      assert.equal(xoa.status, 200);
      for (const bang of ['may_chu_exe', 'may_chu_game_exe', 'may_chu_game']) assert.equal(await soHang(bang, may), 0, bang);
    });
  });
});
