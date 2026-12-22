// Kiểm thử THƯ VIỆN GAME + QUẢN TRỊ GAME + TẢI ẢNH BÌA (AC-07, AC-08).
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const mt = require('./helpers/moi-truong');

let db;
let tokenAdmin;
let tokenNguoiChoi;

const PNG_DAU = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const taoPng = (kichThuoc = 64) => Buffer.concat([PNG_DAU, crypto.randomBytes(kichThuoc - 8)]);
const taoJpg = () => Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), crypto.randomBytes(60)]);
const taoWebp = () => Buffer.concat([Buffer.from('RIFF'), Buffer.from([0x24, 0, 0, 0]), Buffer.from('WEBP'), crypto.randomBytes(40)]);

const ad = (pt, duong) => mt.api()[pt](duong).set('Authorization', `Bearer ${tokenAdmin}`);
const maMoi = () => `g-${crypto.randomBytes(5).toString('hex')}`;
const formGame = (rieng = {}) => ({
  ten: 'Game Thử Nghiệm', maChay: maMoi(), theLoai: 'Thử nghiệm', moTa: 'Mô tả game thử nghiệm',
  cheDoChuot: 'tuyet_doi', trangThai: 'hien', ...rieng,
});
async function taoGame(rieng) {
  const res = await ad('post', '/api/admin/games').send(formGame(rieng));
  assert.equal(res.status, 201, JSON.stringify(res.body));
  return res.body.id;
}
const thuMucBia = () => path.join(process.env.UPLOAD_DIR, 'bia');
const demFileBia = () => (fs.existsSync(thuMucBia()) ? fs.readdirSync(thuMucBia()).length : 0);

describe('Game', () => {
  before(async () => {
    await mt.batDau();
    db = require('../src/db/pool');
    tokenAdmin = (await mt.dangNhap(mt.TAI_KHOAN.admin.email, mt.TAI_KHOAN.admin.matKhau)).token;
    tokenNguoiChoi = (await mt.taoNguoiChoi()).token;
  });
  after(() => mt.ketThuc());

  describe('AC-07 thư viện công khai', () => {
    it('AC-07: khách (không token) xem danh sách; chỉ game "hien"; tổng khớp DB; đủ trường hợp đồng', async () => {
      const idAn = await taoGame({ ten: 'Game Đang Ẩn Kín', trangThai: 'an' });
      const res = await mt.api().get('/api/games?soDong=48');
      assert.equal(res.status, 200);
      const [{ so }] = await db.query("SELECT COUNT(*) AS so FROM game WHERE trang_thai = 'hien'");
      assert.equal(res.body.tong, so);
      assert.equal(res.body.games.length, so);
      assert.ok(!res.body.games.some((g) => g.id === idAn || g.ten === 'Game Đang Ẩn Kín'));
      const g = res.body.games[0];
      for (const truong of ['id', 'ten', 'theLoai', 'moTa', 'nhaPhatHanh', 'namPhatHanh', 'anhBia', 'cheDoChuot', 'cauHinhGoiY', 'soMayOnline', 'soMayRanh']) {
        assert.ok(truong in g, `thiếu trường ${truong}`);
      }
      assert.equal(typeof g.soMayOnline, 'number');
      // không lộ trường nội bộ
      assert.equal(g.ma_chay, undefined);
      assert.equal(g.maChay, undefined);
      assert.equal(res.body.trang, 1);
    });

    it('AC-07: tìm theo tên không phân biệt hoa/thường; không khớp -> danh sách rỗng', async () => {
      const a = await mt.api().get('/api/games').query({ q: 'tux' });
      assert.deepEqual(a.body.games.map((g) => g.ten).sort(), ['SuperTux', 'SuperTuxKart']);
      const b = await mt.api().get('/api/games').query({ q: 'XONOTIC' });
      assert.equal(b.body.tong, 1);
      const c = await mt.api().get('/api/games').query({ q: 'khong-co-game-nao-ten-vay' });
      assert.equal(c.status, 200);
      assert.equal(c.body.tong, 0);
      assert.deepEqual(c.body.games, []);
    });

    it('AC-07: ký tự đại diện LIKE (% _ \\) trong q KHÔNG khớp mọi thứ', async () => {
      const [{ so }] = await db.query("SELECT COUNT(*) AS so FROM game WHERE trang_thai = 'hien'");
      assert.ok(so > 3);
      for (const q of ['%', '_', '%%', '\\', 'S%x', '_uperTux', '\\%']) {
        const res = await mt.api().get('/api/games').query({ q });
        assert.equal(res.status, 200, `q=${q}`);
        assert.equal(res.body.tong, 0, `q=${JSON.stringify(q)} khớp ${res.body.tong} game`);
      }
    });

    it('AC-07: chuỗi SQL injection trong q/theLoai -> 200, không khớp gì, DB nguyên vẹn', async () => {
      for (const q of ["' OR '1'='1", "'; DROP TABLE game; --", '" OR ""="', "1' UNION SELECT * FROM nguoi_dung --"]) {
        const a = await mt.api().get('/api/games').query({ q });
        assert.equal(a.status, 200, q);
        assert.equal(a.body.tong, 0, q);
        const b = await mt.api().get('/api/games').query({ theLoai: q });
        assert.equal(b.status, 200, q);
        assert.equal(b.body.tong, 0, q);
      }
      const [{ so }] = await db.query('SELECT COUNT(*) AS so FROM game');
      assert.ok(so >= 12);
    });

    it('AC-07: q là mảng/đối tượng (?q[]=a) không gây 500', async () => {
      const res = await mt.api().get('/api/games?q[]=a&q[]=b&theLoai[x]=y');
      assert.ok(res.status < 500, `status ${res.status}`);
    });

    it('AC-07: lọc thể loại đúng số lượng như DB; thể loại không có -> rỗng; /the-loai đếm đúng và bỏ game ẩn', async () => {
      const [{ so }] = await db.query("SELECT COUNT(*) AS so FROM game WHERE trang_thai = 'hien' AND the_loai = 'Chiến thuật'");
      const res = await mt.api().get('/api/games').query({ theLoai: 'Chiến thuật' });
      assert.equal(res.body.tong, so);
      assert.ok(res.body.games.every((g) => g.theLoai === 'Chiến thuật'));
      assert.equal((await mt.api().get('/api/games').query({ theLoai: 'Không Có' })).body.tong, 0);
      await taoGame({ theLoai: 'Thể Loại Chỉ Có Game Ẩn', trangThai: 'an' });
      const tl = await mt.api().get('/api/games/the-loai');
      assert.equal(tl.status, 200);
      assert.ok(!tl.body.theLoai.some((t) => t.ten === 'Thể Loại Chỉ Có Game Ẩn'));
      const ct = tl.body.theLoai.find((t) => t.ten === 'Chiến thuật');
      assert.equal(ct.so, so);
      // kết hợp q + theLoai (AND)
      const ket = await mt.api().get('/api/games').query({ theLoai: 'Chiến thuật', q: 'mindustry' });
      assert.equal(ket.body.tong, 1);
      const khong = await mt.api().get('/api/games').query({ theLoai: 'Đua xe', q: 'mindustry' });
      assert.equal(khong.body.tong, 0);
    });

    it('AC-07: biên phân trang soDong 48 ok / 49, 1000, 0, -1, abc, 1.5 -> 400; trang 0, -1, 100001 -> 400', async () => {
      assert.equal((await mt.api().get('/api/games?soDong=48')).status, 200);
      assert.equal((await mt.api().get('/api/games?soDong=1')).status, 200);
      for (const soDong of ['49', '1000', '0', '-1', 'abc', '1.5']) {
        assert.equal((await mt.api().get(`/api/games?soDong=${soDong}`)).status, 400, `soDong=${soDong}`);
      }
      for (const trang of ['0', '-1', '100001', 'x']) {
        assert.equal((await mt.api().get(`/api/games?trang=${trang}`)).status, 400, `trang=${trang}`);
      }
    });

    it('AC-07: phân trang không trùng không sót; trang vượt quá -> rỗng nhưng tong giữ nguyên', async () => {
      const tatCa = (await mt.api().get('/api/games?soDong=48')).body;
      const t1 = (await mt.api().get('/api/games?soDong=5&trang=1')).body;
      const t2 = (await mt.api().get('/api/games?soDong=5&trang=2')).body;
      const t3 = (await mt.api().get('/api/games?soDong=5&trang=3')).body;
      assert.equal(t1.games.length, 5);
      assert.deepEqual([...t1.games, ...t2.games, ...t3.games].map((g) => g.id), tatCa.games.slice(0, t1.games.length + t2.games.length + t3.games.length).map((g) => g.id));
      assert.equal(t3.games.length, Math.min(5, tatCa.tong - 10));
      const xa = (await mt.api().get('/api/games?soDong=5&trang=9999')).body;
      assert.deepEqual(xa.games, []);
      assert.equal(xa.tong, tatCa.tong);
      assert.equal(xa.trang, 9999);
    });

    it('AC-07: không có máy online -> mọi game soMayOnline = 0 và soMayRanh = 0', async () => {
      const res = await mt.api().get('/api/games?soDong=48');
      assert.ok(res.body.games.every((g) => g.soMayOnline === 0 && g.soMayRanh === 0));
    });

    it('AC-07: chi tiết game hiện -> 200 có soMayCai/dangCho; game ẩn, không tồn tại -> 404; id sai dạng -> 400', async () => {
      const idHien = await taoGame();
      const ok = await mt.api().get(`/api/games/${idHien}`);
      assert.equal(ok.status, 200);
      assert.equal(ok.body.game.id, idHien);
      assert.equal(ok.body.game.soMayCai, 0);
      assert.equal(ok.body.game.dangCho, 0);
      const idAn = await taoGame({ trangThai: 'an' });
      assert.equal((await mt.api().get(`/api/games/${idAn}`)).status, 404);
      assert.equal((await mt.api().get('/api/games/99999999')).status, 404);
      for (const id of ['abc', '0', '-5', '1.5', '99999999999999']) {
        assert.equal((await mt.api().get(`/api/games/${id}`)).status, 400, `id=${id}`);
      }
      assert.equal((await mt.api().get('/api/games/1%20OR%201=1')).status, 400);
    });

    it('AC-07: soMayCai đếm đúng và dangCho đếm người đang xếp hàng đúng game', async () => {
      const idGame = (await db.mot("SELECT id FROM game WHERE ma_chay = 'supertuxkart'")).id; // seed: cài trên 2 máy, không máy nào online
      const nc = await mt.taoNguoiChoi(3600);
      const phien = await mt.api().post('/api/phien').set('Authorization', `Bearer ${nc.token}`).send({ gameId: idGame });
      assert.equal(phien.status, 201);
      assert.equal(phien.body.phien.trangThai, 'cho_may');
      const res = await mt.api().get(`/api/games/${idGame}`);
      assert.equal(res.body.game.soMayCai, 2);
      assert.equal(res.body.game.dangCho, 1);
      await mt.api().post(`/api/phien/${phien.body.phien.id}/ket-thuc`).set('Authorization', `Bearer ${nc.token}`);
      assert.equal((await mt.api().get(`/api/games/${idGame}`)).body.game.dangCho, 0);
    });
  });

  describe('AC-08 quản trị game', () => {
    it('AC-08: tạo game -> 201, DB đúng giá trị, có nhật ký; /admin/games thấy cả game ẩn', async () => {
      const form = formGame({ ten: '  Game Có Khoảng Trắng  ', nhaPhatHanh: 'Hãng X', namPhatHanh: 2024, cauHinhGoiY: 'GTX 1060', cheDoChuot: 'khoa' });
      const res = await ad('post', '/api/admin/games').send(form);
      assert.equal(res.status, 201);
      const dong = await db.mot('SELECT * FROM game WHERE id = ?', [res.body.id]);
      assert.equal(dong.ten, 'Game Có Khoảng Trắng');
      assert.equal(dong.ma_chay, form.maChay);
      assert.equal(dong.nam_phat_hanh, 2024);
      assert.equal(dong.che_do_chuot, 'khoa');
      assert.equal(dong.trang_thai, 'hien');
      assert.ok(await db.mot("SELECT id FROM nhat_ky WHERE hanh_dong = 'admin_them_game' AND chi_tiet LIKE ?", [`%"id":${res.body.id}%`]));
      const idAn = await taoGame({ trangThai: 'an' });
      const ds = await ad('get', '/api/admin/games');
      assert.ok(ds.body.games.some((g) => g.id === idAn));
      assert.ok(ds.body.games.some((g) => g.id === res.body.id));
    });

    it('AC-08: maChay trùng -> 409 (kể cả khác hoa/thường); mã chạy được hạ chữ thường', async () => {
      const ma = maMoi();
      await taoGame({ maChay: ma });
      const trung = await ad('post', '/api/admin/games').send(formGame({ maChay: ma }));
      assert.equal(trung.status, 409);
      const hoa = await ad('post', '/api/admin/games').send(formGame({ maChay: ma.toUpperCase() }));
      assert.equal(hoa.status, 409);
      const [{ so }] = await db.query('SELECT COUNT(*) AS so FROM game WHERE ma_chay = ?', [ma]);
      assert.equal(so, 1);
      const idMoi = await ad('post', '/api/admin/games').send(formGame({ maChay: 'ABC-Mixed-1' + crypto.randomBytes(2).toString('hex') }));
      assert.equal(idMoi.status, 201);
      const luu = await db.mot('SELECT ma_chay FROM game WHERE id = ?', [idMoi.body.id]);
      assert.equal(luu.ma_chay, luu.ma_chay.toLowerCase());
    });

    it('AC-08: maChay sai định dạng (dấu, khoảng trắng, _, ../, ký tự đặc biệt, quá dài, rỗng) -> 400', async () => {
      for (const maChay of ['có-dấu', 'a b', 'a_b', '../etc/passwd', 'a;rm -rf', 'a/b', "x'--", '', '   ', 'a'.repeat(51), 123, null, ['a']]) {
        const res = await ad('post', '/api/admin/games').send(formGame({ maChay }));
        assert.equal(res.status, 400, `maChay=${JSON.stringify(maChay)}`);
      }
      assert.equal((await ad('post', '/api/admin/games').send(formGame({ maChay: 'a'.repeat(50) }))).status, 201);
    });

    it('AC-08: biên các trường: tên 120/121, năm 1970/1969/2100/2101, cheDoChuot/trangThai sai, thiếu trường -> đúng mã', async () => {
      const thu = async (rieng, mong, nhan) => {
        const res = await ad('post', '/api/admin/games').send(formGame(rieng));
        assert.equal(res.status, mong, nhan);
      };
      await thu({ ten: 'T'.repeat(120) }, 201, 'ten 120');
      await thu({ ten: 'T'.repeat(121) }, 400, 'ten 121');
      await thu({ namPhatHanh: 1970 }, 201, 'nam 1970');
      await thu({ namPhatHanh: 1969 }, 400, 'nam 1969');
      await thu({ namPhatHanh: 2100 }, 201, 'nam 2100');
      await thu({ namPhatHanh: 2101 }, 400, 'nam 2101');
      await thu({ namPhatHanh: 'abc' }, 400, 'nam abc');
      await thu({ cheDoChuot: 'hacker' }, 400, 'chuot');
      await thu({ trangThai: 'xoa' }, 400, 'trang thai');
      await thu({ ten: '' }, 400, 'ten rong');
      await thu({ ten: undefined }, 400, 'thieu ten');
      await thu({ theLoai: undefined }, 400, 'thieu the loai');
      await thu({ moTa: undefined }, 400, 'thieu mo ta');
      await thu({ moTa: 'M'.repeat(3001) }, 400, 'mo ta 3001');
      const trong = await ad('post', '/api/admin/games').send({});
      assert.equal(trong.status, 400);
    });

    it('AC-08: sửa game -> DB đổi, bỏ qua trường lạ (id, anh_bia) gửi kèm; game không có -> 404; trùng mã -> 409', async () => {
      const id = await taoGame({ ten: 'Tên Cũ' });
      const khac = await taoGame();
      const maKhac = (await db.mot('SELECT ma_chay FROM game WHERE id = ?', [khac])).ma_chay;
      const form = formGame({ ten: 'Tên Mới', theLoai: 'Thể Loại Mới', id: 1, anh_bia: '/uploads/doc-hai.png', ma_chay: 'khong-dung' });
      const ok = await ad('put', `/api/admin/games/${id}`).send(form);
      assert.equal(ok.status, 200);
      const dong = await db.mot('SELECT * FROM game WHERE id = ?', [id]);
      assert.equal(dong.ten, 'Tên Mới');
      assert.equal(dong.the_loai, 'Thể Loại Mới');
      assert.equal(dong.ma_chay, form.maChay);
      assert.notEqual(dong.anh_bia, '/uploads/doc-hai.png');
      assert.equal((await db.mot('SELECT ten FROM game WHERE id = 1')).ten, 'Né Thiên Thạch');
      assert.equal((await ad('put', `/api/admin/games/${id}`).send(formGame({ maChay: maKhac }))).status, 409);
      assert.equal((await ad('put', '/api/admin/games/99999999').send(formGame())).status, 404);
      assert.equal((await ad('put', '/api/admin/games/abc').send(formGame())).status, 400);
      assert.equal((await ad('put', `/api/admin/games/${id}`).send(formGame({ maChay: 'sai ma' }))).status, 400);
    });

    it('AC-08: ẩn game -> biến mất khỏi danh sách/chi tiết/thể loại của người chơi và không xin chơi được; hiện lại -> trở lại', async () => {
      const ma = maMoi();
      const id = await taoGame({ maChay: ma, ten: 'Game Chớp Nhoáng Zzz' });
      assert.equal((await mt.api().get('/api/games').query({ q: 'Chớp Nhoáng Zzz' })).body.tong, 1);
      const form = formGame({ maChay: ma, ten: 'Game Chớp Nhoáng Zzz', trangThai: 'an' });
      assert.equal((await ad('put', `/api/admin/games/${id}`).send(form)).status, 200);
      assert.equal((await mt.api().get('/api/games').query({ q: 'Chớp Nhoáng Zzz' })).body.tong, 0);
      assert.equal((await mt.api().get(`/api/games/${id}`)).status, 404);
      const choi = await mt.api().post('/api/phien').set('Authorization', `Bearer ${tokenNguoiChoi}`).send({ gameId: id });
      assert.equal(choi.status, 404);
      assert.ok(await db.mot("SELECT id FROM nhat_ky WHERE hanh_dong = 'admin_sua_game' AND chi_tiet LIKE '%\"an\"%'"));
      form.trangThai = 'hien';
      assert.equal((await ad('put', `/api/admin/games/${id}`).send(form)).status, 200);
      assert.equal((await mt.api().get(`/api/games/${id}`)).status, 200);
    });

    it('AC-08: người chơi/khách gọi tạo-sửa-tải ảnh game -> 403/401 và không có game mới', async () => {
      const [{ truoc }] = await db.query('SELECT COUNT(*) AS truoc FROM game');
      const nc = await mt.api().post('/api/admin/games').set('Authorization', `Bearer ${tokenNguoiChoi}`).send(formGame());
      assert.equal(nc.status, 403);
      assert.equal((await mt.api().post('/api/admin/games').send(formGame())).status, 401);
      assert.equal((await mt.api().put('/api/admin/games/1').set('Authorization', `Bearer ${tokenNguoiChoi}`).send(formGame())).status, 403);
      const up = await mt.api().post('/api/admin/games/1/anh-bia').set('Authorization', `Bearer ${tokenNguoiChoi}`).attach('anh', taoPng(), 'a.png');
      assert.equal(up.status, 403);
      const upKhach = await mt.api().post('/api/admin/games/1/anh-bia').attach('anh', taoPng(), 'a.png');
      assert.equal(upKhach.status, 401);
      const [{ sau }] = await db.query('SELECT COUNT(*) AS sau FROM game');
      assert.equal(sau, truoc);
      assert.equal((await db.mot('SELECT anh_bia FROM game WHERE id = 1')).anh_bia, '/img/bia/demo-ne-thien-thach.svg');
    });
  });

  describe('AC-08 ảnh bìa (kiểm theo nội dung file)', () => {
    let idGame;
    before(async () => { idGame = await taoGame(); });
    const taiLen = (buf, ten = 'bia.png', truong = 'anh', game = idGame) =>
      mt.api().post(`/api/admin/games/${game}/anh-bia`).set('Authorization', `Bearer ${tokenAdmin}`).attach(truong, buf, ten);

    it('AC-08: PNG thật -> 200, file được ghi ĐÚNG byte, DB cập nhật, tải lại được qua /uploads', async () => {
      const png = taoPng(200);
      const truoc = demFileBia();
      const res = await taiLen(png);
      assert.equal(res.status, 200);
      assert.match(res.body.anhBia, /^\/uploads\/bia\/[0-9a-f]{24}\.png$/);
      const tenFile = path.basename(res.body.anhBia);
      assert.ok(fs.readFileSync(path.join(thuMucBia(), tenFile)).equals(png));
      assert.equal(demFileBia(), truoc + 1);
      assert.equal((await db.mot('SELECT anh_bia FROM game WHERE id = ?', [idGame])).anh_bia, res.body.anhBia);
      const tai = await mt.api().get(res.body.anhBia);
      assert.equal(tai.status, 200);
      assert.match(tai.headers['content-type'], /image\/png/);
      assert.ok(Buffer.from(tai.body).equals(png));
    });

    it('AC-08: JPEG và WebP thật được nhận, đuôi file theo nội dung thật chứ không theo tên người gửi', async () => {
      const jpg = await taiLen(taoJpg(), 'doi-ten.png');
      assert.equal(jpg.status, 200);
      assert.match(jpg.body.anhBia, /\.jpg$/);
      const webp = await taiLen(taoWebp(), 'doi-ten.jpg');
      assert.equal(webp.status, 200);
      assert.match(webp.body.anhBia, /\.webp$/);
    });

    it('AC-08: tên file chứa ../ không ghi ra ngoài thư mục bia', async () => {
      const res = await taiLen(taoPng(), '../../../evil.png');
      assert.equal(res.status, 200);
      assert.match(res.body.anhBia, /^\/uploads\/bia\/[0-9a-f]{24}\.png$/);
      assert.ok(!fs.existsSync(path.join(process.env.UPLOAD_DIR, '..', 'evil.png')));
    });

    it('AC-08: HTML / văn bản / script / SVG / GIF / PDF đổi tên .png -> 400, KHÔNG ghi file, ảnh cũ giữ nguyên', async () => {
      const anhCu = (await db.mot('SELECT anh_bia FROM game WHERE id = ?', [idGame])).anh_bia;
      const truoc = demFileBia();
      const mauGia = {
        html: Buffer.from('<html><script>alert(1)</script></html> pad pad pad'),
        text: Buffer.from('chi la van ban thuong, dai hon muoi hai ky tu'),
        svg: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'),
        gif: Buffer.concat([Buffer.from('GIF89a'), crypto.randomBytes(40)]),
        pdf: Buffer.concat([Buffer.from('%PDF-1.4\n'), crypto.randomBytes(40)]),
        exe: Buffer.concat([Buffer.from('MZ'), crypto.randomBytes(60)]),
        riffKhongWebp: Buffer.concat([Buffer.from('RIFF'), Buffer.from([1, 0, 0, 0]), Buffer.from('WAVE'), crypto.randomBytes(20)]),
        pngNuaChung: Buffer.concat([PNG_DAU.subarray(0, 4), crypto.randomBytes(40)]),
        rong: Buffer.alloc(0),
        ngan: Buffer.from([0x89, 0x50]),
      };
      for (const [ten, buf] of Object.entries(mauGia)) {
        const res = await mt.api().post(`/api/admin/games/${idGame}/anh-bia`).set('Authorization', `Bearer ${tokenAdmin}`)
          .attach('anh', buf, { filename: `${ten}.png`, contentType: 'image/png' });
        assert.equal(res.status, 400, `${ten} phải bị từ chối, nhận ${res.status} ${JSON.stringify(res.body)}`);
      }
      assert.equal(demFileBia(), truoc);
      assert.equal((await db.mot('SELECT anh_bia FROM game WHERE id = ?', [idGame])).anh_bia, anhCu);
    });

    it('AC-08: biên dung lượng: đúng 2 MB -> 200; 2 MB + 1 byte -> 400 và không ghi file', async () => {
      const bienTren = Buffer.concat([PNG_DAU, Buffer.alloc(2 * 1024 * 1024 - PNG_DAU.length)]);
      assert.equal(bienTren.length, 2 * 1024 * 1024);
      const dung = await taiLen(bienTren);
      assert.equal(dung.status, 200, `đúng 2 MB phải nhận: ${JSON.stringify(dung.body)}`);
      const truoc = demFileBia();
      const lon = await taiLen(Buffer.concat([bienTren, Buffer.from([0])]));
      assert.equal(lon.status, 400);
      assert.equal(demFileBia(), truoc);
      const rat = await taiLen(Buffer.concat([PNG_DAU, Buffer.alloc(5 * 1024 * 1024)]));
      assert.equal(rat.status, 400);
    });

    it('AC-08: không đính kèm file -> 400', async () => {
      const khong = await mt.api().post(`/api/admin/games/${idGame}/anh-bia`).set('Authorization', `Bearer ${tokenAdmin}`).send({});
      assert.equal(khong.status, 400);
    });

    it('AC-08: sai tên trường multipart (không phải "anh") -> 400, không được 500', async () => {
      const saiTruong = await taiLen(taoPng(), 'a.png', 'file');
      assert.equal(saiTruong.status, 400, `sai tên trường trả ${saiTruong.status} ${JSON.stringify(saiTruong.body)}`);
    });

    it('AC-08: gửi 2 file cùng lúc -> lỗi 4xx, không được 500', async () => {
      const nhieu = await mt.api().post(`/api/admin/games/${idGame}/anh-bia`).set('Authorization', `Bearer ${tokenAdmin}`)
        .attach('anh', taoPng(), 'a.png').attach('anh', taoPng(), 'b.png');
      assert.ok(nhieu.status >= 400 && nhieu.status < 500, `nhiều file trả ${nhieu.status}`);
    });

    it('AC-08: game không tồn tại -> 404, id sai dạng -> 400, và không ghi file mồ côi', async () => {
      const truoc = demFileBia();
      assert.equal((await taiLen(taoPng(), 'a.png', 'anh', 99999999)).status, 404);
      assert.equal((await taiLen(taoPng(), 'a.png', 'anh', 'abc')).status, 400);
      assert.equal(demFileBia(), truoc);
    });
  });
});
