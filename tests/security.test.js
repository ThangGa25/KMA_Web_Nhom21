// Kiểm thử BẢO MẬT (AC-31, AC-32, AC-33): header, giới hạn tần suất, SQL injection, kích thước/định dạng body, socket, HTTPS.
// RATE_LIMIT_LOGIN phải đặt TRƯỚC khi bật hệ thống (middleware đọc giá trị lúc nạp).
process.env.RATE_LIMIT_LOGIN = '5';

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const https = require('https');
const path = require('path');
const jwt = require('jsonwebtoken');
const { io: ioClient } = require('socket.io-client');
const mt = require('./helpers/moi-truong');
const { ketNoiNguoiDung, ketNoiMayChu } = require('./helpers/may-chu-gia');

const LIMIT = 5;
let db;
let nc;
let tokenAdmin;
let tokenNguoiChoi;
// Số lần đã gọi /dang-nhap + /dang-ky (dùng chung 1 bộ đếm theo IP)
let soLanXacThuc = 0;
const dangNhap = (email, matKhau) => { soLanXacThuc++; return mt.api().post('/api/auth/dang-nhap').send({ email, matKhau }); };
const dangKy = (body) => { soLanXacThuc++; return mt.api().post('/api/auth/dang-ky').send(body); };
const kyToken = (sub, vaiTro, tuyChon = {}) => jwt.sign({ sub: String(sub), vaiTro }, process.env.JWT_SECRET, { algorithm: 'HS256', issuer: 'cloud-gaming', expiresIn: '15m', ...tuyChon });
const sockets = [];

describe('Bảo mật', () => {
  before(async () => {
    await mt.batDau();
    db = require('../src/db/pool');
    nc = await mt.taoNguoiChoi(); // 1 lần đăng ký
    soLanXacThuc = 1;
    tokenNguoiChoi = nc.token;
    tokenAdmin = kyToken(1, 'admin'); // id 1 = admin seed; ký thẳng để khỏi tốn lượt đăng nhập
  });
  after(async () => {
    sockets.forEach((s) => s.disconnect());
    await new Promise((x) => setTimeout(x, 500));
    await mt.ketThuc();
  });

  describe('AC-31 header bảo mật', () => {
    const kiemHeader = (res, nhan) => {
      const csp = res.headers['content-security-policy'];
      assert.ok(csp, `${nhan}: thiếu CSP`);
      assert.match(csp, /default-src 'self'/, nhan);
      assert.match(csp, /script-src 'self'(;|$)/, `${nhan}: script-src chỉ 'self'`);
      assert.match(csp, /frame-ancestors 'none'/, nhan);
      assert.match(csp, /object-src 'none'/, nhan);
      assert.match(csp, /base-uri 'self'/, nhan);
      assert.ok(!csp.includes('unsafe-inline'), `${nhan}: CSP chứa unsafe-inline: ${csp}`);
      assert.ok(!csp.includes('unsafe-eval'), `${nhan}: CSP chứa unsafe-eval`);
      assert.ok(!/(^|[ ;])\*($|[ ;])/.test(csp), `${nhan}: CSP chứa ký tự đại diện *`);
      assert.equal(res.headers['x-content-type-options'], 'nosniff', nhan);
      assert.equal(res.headers['x-powered-by'], undefined, `${nhan}: lộ X-Powered-By`);
      assert.ok(res.headers['referrer-policy'], `${nhan}: thiếu Referrer-Policy`);
      assert.ok(res.headers['x-frame-options'], `${nhan}: thiếu X-Frame-Options`);
    };

    it('AC-31: header có mặt trên trang HTML, API JSON, lỗi 404, lỗi 401 và file tĩnh; không có HSTS khi chạy HTTP', async () => {
      kiemHeader(await mt.api().get('/'), 'trang chủ');
      kiemHeader(await mt.api().get('/api/games'), 'API');
      kiemHeader(await mt.api().get('/api/khong-co'), 'API 404');
      kiemHeader(await mt.api().get('/api/auth/toi'), 'API 401');
      kiemHeader(await mt.api().get('/khong-co-trang-nay'), 'trang 404');
      const hsts = (await mt.api().get('/')).headers['strict-transport-security'];
      assert.equal(hsts, undefined, 'HSTS chỉ bật khi chạy HTTPS');
    });

    it('AC-31: trang HTML của giao diện không dùng script/style nội tuyến (CSP sẽ chặn mất)', async () => {
      const thuMuc = path.join(__dirname, '..', 'public');
      if (!fs.existsSync(thuMuc)) return;
      const cacHtml = fs.readdirSync(thuMuc).filter((f) => f.endsWith('.html'));
      assert.ok(cacHtml.length > 0, 'public/ chưa có trang HTML nào');
      for (const f of cacHtml) {
        const noiDung = fs.readFileSync(path.join(thuMuc, f), 'utf8');
        const scriptNoiTuyen = [...noiDung.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)].filter(([, thuocTinh, ruot]) => !/\bsrc=/.test(thuocTinh) && ruot.trim() && !/type=["']application\/json/.test(thuocTinh));
        assert.deepEqual(scriptNoiTuyen.map((m) => m[0].slice(0, 60)), [], `${f}: có <script> nội tuyến`);
        assert.ok(!/<style\b/i.test(noiDung), `${f}: có <style> nội tuyến`);
        assert.ok(!/\son[a-z]+\s*=\s*["']/i.test(noiDung), `${f}: có thuộc tính sự kiện nội tuyến (onclick=...)`);
        assert.match(noiDung, /<html[^>]*\slang=["']vi["']/i, `${f}: thiếu <html lang="vi">`);
      }
    });

    it('AC-31: không có CORS cho nguồn lạ (không trả Access-Control-Allow-Origin)', async () => {
      const res = await mt.api().get('/api/games').set('Origin', 'http://evil.example');
      assert.equal(res.headers['access-control-allow-origin'], undefined);
      const pre = await mt.api().options('/api/games').set('Origin', 'http://evil.example').set('Access-Control-Request-Method', 'GET');
      assert.equal(pre.headers['access-control-allow-origin'], undefined);
    });

    it('AC-32: file nhạy cảm ngoài thư mục public không tải được (.env, package.json, src, ../, mã hóa %2e%2e)', async () => {
      for (const duong of ['/.env', '/package.json', '/src/config.js', '/../package.json', '/%2e%2e/package.json', '/..%2fpackage.json',
        '/uploads/../package.json', '/uploads/%2e%2e/%2e%2e/.env', '/.git/config', '/node_modules/express/package.json']) {
        const res = await mt.api().get(duong);
        assert.notEqual(res.status, 200, duong);
        assert.ok(!/"name":\s*"cloud|JWT_SECRET|PAYMENT_SECRET/i.test(res.text || ''), `${duong} lộ nội dung`);
      }
    });
  });

  describe('AC-32 SQL injection và dữ liệu lạ', () => {
    const CHUOI_TAN_CONG = ["' OR '1'='1", "'; DROP TABLE nguoi_dung; --", '" OR 1=1 --', "1' UNION SELECT email, mat_khau_bam FROM nguoi_dung --", "admin@cloudgaming.vn'--", '%00', '\\', '${7*7}', '{{7*7}}'];

    it('AC-32: SQL injection qua q / theLoai / id / phân trang -> không 500, không lộ dữ liệu, bảng còn nguyên', async () => {
      for (const s of CHUOI_TAN_CONG) {
        for (const duong of ['/api/games', '/api/games/the-loai']) {
          const res = await mt.api().get(duong).query({ q: s, theLoai: s });
          assert.ok(res.status < 500, `${duong} ${JSON.stringify(s)} -> ${res.status}`);
          assert.ok(!/mat_khau_bam|\$2[aby]\$/.test(res.text), 'lộ dữ liệu bảng khác');
        }
        const ct = await mt.api().get(`/api/games/${encodeURIComponent(s)}`);
        assert.ok([400, 404].includes(ct.status), `chi tiết ${JSON.stringify(s)} -> ${ct.status}`);
        const pt = await mt.api().get('/api/games').query({ trang: s, soDong: s });
        assert.equal(pt.status, 400);
      }
      assert.ok((await db.mot('SELECT COUNT(*) AS so FROM nguoi_dung')).so >= 2);
      assert.ok((await db.mot('SELECT COUNT(*) AS so FROM game')).so >= 12);
    });

    it('AC-32: SQL injection qua email đăng nhập -> 401 chung (không 500, không đăng nhập được)', async () => {
      for (const email of ["' OR '1'='1' --", "admin@cloudgaming.vn' --"]) {
        const res = await dangNhap(email, "' OR '1'='1");
        assert.equal(res.status, 401, email);
        assert.equal(res.body.loi, 'Email hoặc mật khẩu không đúng');
        assert.equal(res.body.accessToken, undefined);
      }
    });

    it('AC-32: SQL injection qua tham số admin (q người dùng, hanhDong nhật ký, trạng thái đơn, mã đơn) -> không 500', async () => {
      const ad = (duong, qs) => mt.api().get(duong).query(qs).set('Authorization', `Bearer ${tokenAdmin}`);
      for (const s of CHUOI_TAN_CONG) {
        const a = await ad('/api/admin/nguoi-dung', { q: s });
        assert.equal(a.status, 200, `q=${s}`);
        assert.equal(a.body.tong, 0, `q=${s} khớp ${a.body.tong}`);
        const b = await ad('/api/admin/nhat-ky', { hanhDong: s });
        assert.equal(b.status, 200);
        assert.equal(b.body.tong, 0);
        assert.equal((await ad('/api/admin/don-hang', { trangThai: s })).status, 400);
        assert.ok((await mt.api().get(`/api/thanh-toan/don/${encodeURIComponent(s.slice(0, 30))}`).set('Authorization', `Bearer ${tokenNguoiChoi}`)).status < 500);
      }
      assert.ok((await db.mot('SELECT COUNT(*) AS so FROM nhat_ky')).so > 0);
    });

    it('AC-32: XSS lưu làm hoTen được trả về nguyên văn như DỮ LIỆU JSON (không bị biến đổi, content-type json, nosniff)', async () => {
      const payload = '<img src=x onerror=alert(document.cookie)><script>alert(1)</script>';
      const email = `xss_${Date.now()}@test.vn`;
      const dk = await dangKy({ email, hoTen: payload, matKhau: 'Matkhau123' });
      assert.equal(dk.status, 201);
      const toi = await mt.api().get('/api/auth/toi').set('Authorization', `Bearer ${dk.body.accessToken}`);
      assert.equal(toi.body.nguoiDung.hoTen, payload);
      assert.match(toi.headers['content-type'], /^application\/json/);
      assert.equal(toi.headers['x-content-type-options'], 'nosniff');
      const ds = await mt.api().get('/api/admin/nguoi-dung').query({ q: 'xss_' }).set('Authorization', `Bearer ${tokenAdmin}`);
      assert.match(ds.headers['content-type'], /^application\/json/);
      assert.equal(ds.body.nguoiDung[0].ho_ten, payload);
    });

    it('AC-32: email chứa thẻ HTML -> hoặc bị từ chối 400, hoặc (nếu nhận) chỉ trả lại như dữ liệu JSON thuần, không 500', async () => {
      const email = '"<script>alert(1)</script>"@test.vn';
      const res = await dangKy({ email, hoTen: 'Tên Thường', matKhau: 'Matkhau123' });
      assert.ok([201, 400].includes(res.status), `status ${res.status}`);
      if (res.status === 201) {
        assert.equal(res.body.nguoiDung.email, email);
        assert.match(res.headers['content-type'], /^application\/json/);
      }
    });
  });

  describe('AC-31 kích thước và định dạng body', () => {
    const goi = (thanBody, kieu = 'application/json') =>
      mt.api().post('/api/thanh-toan/tao-don').set('Authorization', `Bearer ${tokenNguoiChoi}`).set('Content-Type', kieu).send(thanBody);

    it('AC-31: JSON > 20 KB -> 413 (gửi JSON hợp lệ 21 KB, 1 MB); dưới giới hạn (19 KB) vẫn được xử lý bình thường', async () => {
      const lon = JSON.stringify({ goiId: 1, rac: 'x'.repeat(21 * 1024) });
      const r1 = await goi(lon);
      assert.equal(r1.status, 413);
      assert.ok(r1.body.loi);
      assert.equal((await goi(JSON.stringify({ goiId: 1, rac: 'x'.repeat(1024 * 1024) }))).status, 413);
      const vua = await goi(JSON.stringify({ goiId: 1, rac: 'x'.repeat(19 * 1024) }));
      assert.equal(vua.status, 201, 'body 19 KB là hợp lệ');
    });

    it('AC-31: biên đúng 20 KB: 20480 byte nhận, 20481 byte -> 413', async () => {
      const taoBody = (soByte) => {
        const khung = JSON.stringify({ goiId: 1, rac: '' });
        return JSON.stringify({ goiId: 1, rac: 'x'.repeat(soByte - khung.length) });
      };
      const dung = taoBody(20 * 1024);
      assert.equal(Buffer.byteLength(dung), 20480);
      assert.equal((await goi(dung)).status, 201, 'đúng 20 KB phải nhận');
      const hon = taoBody(20 * 1024 + 1);
      assert.equal(Buffer.byteLength(hon), 20481);
      assert.equal((await goi(hon)).status, 413);
    });

    it('AC-31: JSON hỏng -> 400 có thông báo JSON tiếng Việt, không 500, không lộ stack', async () => {
      for (const thanBody of ['{"goiId": 1,', '{bad json}', "{'goiId': 1}", '{"a":}', 'null', '"chuoi"', '123', '[']) {
        const res = await goi(thanBody);
        assert.equal(res.status, 400, thanBody);
        assert.match(res.headers['content-type'], /json/);
        assert.ok(typeof res.body.loi === 'string' && res.body.loi.length > 0);
        assert.ok(!/SyntaxError|at .*\.js|node_modules/.test(res.text), `lộ chi tiết nội bộ: ${res.text.slice(0, 200)}`);
      }
      const mang = await goi('[]');
      assert.ok(mang.status >= 400 && mang.status < 500, `body mảng -> ${mang.status}`);
    });

    it('AC-31: Content-Type lạ / thiếu / body trống ở MỌI route đọc req.body -> lỗi 4xx có kiểm soát, không 500', async () => {
      // Quét cả lớp route (không chạm đăng nhập/đăng ký để khỏi tốn lượt giới hạn tần suất)
      const dichDen = [
        ['post', '/api/thanh-toan/tao-don', tokenNguoiChoi], ['put', '/api/auth/toi', tokenNguoiChoi], ['post', '/api/auth/doi-mat-khau', tokenNguoiChoi],
        ['post', '/api/phien', tokenNguoiChoi], ['post', '/api/cong-mo-phong/xac-nhan', null],
        ['post', '/api/admin/games', tokenAdmin], ['put', '/api/admin/games/1', tokenAdmin], ['post', '/api/admin/may-chu', tokenAdmin],
        ['put', '/api/admin/may-chu/1', tokenAdmin], ['post', '/api/admin/goi-gio', tokenAdmin], ['put', '/api/admin/goi-gio/1', tokenAdmin],
        ['put', '/api/admin/nguoi-dung/2/trang-thai', tokenAdmin], ['post', '/api/admin/phien/1/ket-thuc', tokenAdmin],
      ];
      const loi500 = [];
      for (const [pt, duong, token] of dichDen) {
        for (const kieu of ['text/plain', 'application/x-www-form-urlencoded', null]) {
          let r = mt.api()[pt](duong);
          if (token) r = r.set('Authorization', `Bearer ${token}`);
          if (kieu) r = r.set('Content-Type', kieu).send('goiId=1');
          const res = await r;
          if (res.status >= 500) loi500.push(`${pt.toUpperCase()} ${duong} [${kieu || 'không body'}] -> ${res.status}`);
        }
      }
      assert.deepEqual(loi500, [], 'route trả 500 khi body không phải JSON (req.body undefined)');
    });

    it('AC-31: đường dẫn /api không có -> 404 JSON {loi}; phương thức lạ trên đường có sẵn -> 404 JSON; admin không token -> 401', async () => {
      for (const [pt, duong] of [['get', '/api/khong-co'], ['post', '/api/games/1/xoa'], ['delete', '/api/games'], ['patch', '/api/auth/toi'], ['get', '/api/']]) {
        const res = await mt.api()[pt](duong);
        assert.equal(res.status, 404, `${pt} ${duong}`);
        assert.match(res.headers['content-type'], /^application\/json/);
        assert.equal(typeof res.body.loi, 'string');
      }
      assert.equal((await mt.api().get('/api/admin/khong-co')).status, 401);
      const adm = await mt.api().get('/api/admin/khong-co').set('Authorization', `Bearer ${tokenAdmin}`);
      assert.equal(adm.status, 404);
      assert.equal(typeof adm.body.loi, 'string');
    });
  });

  describe('Socket.IO xác thực', () => {
    it('AC-20/AC-31: kết nối không token / token rác / token hết hạn / sai khóa ký / alg none -> bị từ chối (connect_error)', async () => {
      const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
      const algNone = `${b64({ alg: 'none', typ: 'JWT' })}.${b64({ sub: '1', vaiTro: 'admin', iss: 'cloud-gaming', exp: Math.floor(Date.now() / 1000) + 600 })}.`;
      const cacCa = {
        'không token': undefined,
        'token rỗng': '',
        'token rác': 'khong.phai.jwt',
        'token hết hạn': kyToken(nc.id, 'player', { expiresIn: -30 }),
        'ký bằng khóa khác': jwt.sign({ sub: String(nc.id), vaiTro: 'player' }, 'khoa-khac-0123456789-0123456789-abcdef', { issuer: 'cloud-gaming' }),
        'alg none': algNone,
        'người dùng không tồn tại': kyToken(99999999, 'admin'),
      };
      for (const [ten, token] of Object.entries(cacCa)) {
        await assert.rejects(ketNoiNguoiDung(mt.layDiaChi(), token), (err) => err instanceof Error && err.message.length > 0, ten);
      }
    });

    it('AC-29/AC-31: token hợp lệ nối được; sau khi tài khoản bị khóa thì kết nối MỚI bị từ chối', async () => {
      // tạo người dùng thẳng vào DB để không tốn lượt giới hạn đăng ký
      const kq = await db.query("INSERT INTO nguoi_dung (email, ho_ten, mat_khau_bam) VALUES (?, 'Khách Socket', 'x')", [`sk_${Date.now()}@test.vn`]);
      const khach = { id: kq.insertId, token: kyToken(kq.insertId, 'player') };
      const ok = await ketNoiNguoiDung(mt.layDiaChi(), khach.token);
      sockets.push(ok.socket);
      assert.equal(ok.socket.connected, true);
      await db.query("UPDATE nguoi_dung SET trang_thai = 'bi_khoa' WHERE id = ?", [khach.id]);
      await assert.rejects(ketNoiNguoiDung(mt.layDiaChi(), khach.token), /khóa/);
    });

    it('AC-31: gói tin > 64 KB làm ngắt kết nối (giới hạn maxHttpBufferSize), server vẫn sống', async () => {
      const kn = await ketNoiNguoiDung(mt.layDiaChi(), tokenNguoiChoi);
      sockets.push(kn.socket);
      const ngat = new Promise((xong) => kn.socket.once('disconnect', xong));
      kn.socket.emit('tin-hieu', { phienId: 1, loai: 'answer', duLieu: 'x'.repeat(200 * 1024) });
      const lyDo = await Promise.race([ngat, new Promise((x) => setTimeout(() => x('khong-ngat'), 3000))]);
      assert.notEqual(lyDo, 'khong-ngat', 'gói tin quá lớn phải bị ngắt kết nối');
      assert.equal((await mt.api().get('/api/games')).status, 200);
    });

    it('AC-10/AC-31: kênh /may-chu không nhận access token của người dùng thay cho khóa máy', async () => {
      await assert.rejects(ketNoiMayChu(mt.layDiaChi(), { maMay: 1, khoa: tokenAdmin, games: [] }), /Sai mã máy/);
      await assert.rejects(ketNoiMayChu(mt.layDiaChi(), { maMay: 1, khoa: undefined, games: [] }), /Sai mã máy/);
    });

    it('AC-31: socket bị từ chối Origin lạ không được CORS (không có header Access-Control-Allow-Origin ở handshake polling)', async () => {
      const res = await mt.api().get('/socket.io/?EIO=4&transport=polling').set('Origin', 'http://evil.example');
      assert.equal(res.headers['access-control-allow-origin'], undefined);
    });
  });

  describe('AC-33 HTTPS / WSS', () => {
    it('AC-33: lệnh `npm run cert` trỏ tới script tồn tại (scripts/tao-chung-chi.js)', () => {
      const goc = path.join(__dirname, '..');
      const pkg = JSON.parse(fs.readFileSync(path.join(goc, 'package.json'), 'utf8'));
      const lenh = pkg.scripts.cert;
      assert.ok(lenh, 'package.json thiếu script cert');
      const tep = lenh.split(/\s+/).find((t) => t.endsWith('.js'));
      assert.ok(fs.existsSync(path.join(goc, tep)), `script cert trỏ tới ${tep} nhưng file không tồn tại`);
    });

    it('AC-33: chạy HTTPS với chứng chỉ tự ký -> có HSTS + upgrade-insecure-requests, API và Socket.IO (WSS) hoạt động', async () => {
      const selfsigned = require('selfsigned');
      const pems = await selfsigned.generate([{ name: 'commonName', value: 'localhost' }], { days: 1, keySize: 2048 });
      const { taoApp } = require('../src/app');
      const { taoSocket } = require('../src/sockets');
      const server = https.createServer({ cert: pems.cert, key: pems.private }, taoApp({ dungHttps: true }));
      taoSocket(server);
      await new Promise((x) => server.listen(0, '127.0.0.1', x));
      const cong = server.address().port;
      try {
        const res = await new Promise((xong, loi) => {
          https.get({ host: '127.0.0.1', port: cong, path: '/api/games', rejectUnauthorized: false }, (r) => {
            let d = '';
            r.on('data', (c) => { d += c; });
            r.on('end', () => xong({ status: r.statusCode, headers: r.headers, body: d }));
          }).on('error', loi);
        });
        assert.equal(res.status, 200);
        assert.match(res.headers['strict-transport-security'], /max-age=\d{7,}/);
        assert.match(res.headers['content-security-policy'], /upgrade-insecure-requests/);
        const s = ioClient(`https://127.0.0.1:${cong}`, { auth: { token: tokenNguoiChoi }, transports: ['websocket'], rejectUnauthorized: false, reconnection: false });
        sockets.push(s);
        await new Promise((xong, loi) => { s.on('connect', xong); s.on('connect_error', loi); });
        assert.equal(s.connected, true);
        assert.equal(s.io.engine.transport.name, 'websocket');
        s.disconnect();
      } finally {
        server.closeAllConnections?.();
        await new Promise((x) => server.close(x));
      }
    });
  });

  // PHẢI chạy cuối: sau khi hết lượt, mọi lần đăng nhập/đăng ký từ IP này đều bị chặn
  describe('AC-31 giới hạn tần suất đăng nhập', () => {
    it('AC-31: vượt giới hạn (5 lần cấu hình) -> lần thứ 6 trả 429 có thông báo + header RateLimit; ngay cả mật khẩu ĐÚNG cũng bị chặn', async () => {
      assert.ok(soLanXacThuc < LIMIT + 1, `test ngoài đã tiêu ${soLanXacThuc} lượt`);
      const ketQua = [];
      while (soLanXacThuc < LIMIT) ketQua.push((await dangNhap('khong-co@test.vn', 'SaiMatKhau99')).status);
      assert.ok(ketQua.every((s) => s === 401), `các lần trong giới hạn phải 401: ${ketQua}`);
      const lan6 = await dangNhap('khong-co@test.vn', 'SaiMatKhau99');
      assert.equal(lan6.status, 429, `lần thứ ${soLanXacThuc} phải bị chặn`);
      assert.equal(typeof lan6.body.loi, 'string');
      assert.ok(lan6.headers['ratelimit'] || lan6.headers['ratelimit-policy'] || lan6.headers['retry-after'], 'thiếu header RateLimit/Retry-After');
      const dung = await dangNhap(mt.TAI_KHOAN.admin.email, mt.TAI_KHOAN.admin.matKhau);
      assert.equal(dung.status, 429, 'mật khẩu đúng cũng phải bị chặn khi hết lượt');
      assert.equal(dung.body.accessToken, undefined);
      assert.equal(dung.headers['set-cookie'], undefined);
      const dk = await dangKy({ email: `quota_${Date.now()}@test.vn`, hoTen: 'Hết Lượt', matKhau: 'Matkhau123' });
      assert.equal(dk.status, 429, 'đăng ký chung bộ đếm với đăng nhập');
      assert.equal(await db.mot("SELECT id FROM nguoi_dung WHERE email LIKE 'quota_%'"), null);
    });

    it('AC-31: giới hạn đăng nhập KHÔNG chặn API đọc thường (/api/games, /api/auth/toi) của cùng IP', async () => {
      assert.equal((await mt.api().get('/api/games')).status, 200);
      assert.equal((await mt.api().get('/api/auth/toi').set('Authorization', `Bearer ${tokenNguoiChoi}`)).status, 200);
      assert.equal((await mt.api().post('/api/auth/lam-moi')).status, 401);
    });
  });
});
