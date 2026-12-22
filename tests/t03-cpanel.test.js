// T-03: chuan bi cPanel/Passenger. Tests: PORT la duong dan socket, phien ban CSDL, polling-only, goi zip trien khai.
process.env.PORT = ''; // dat lai trong tung test con (child process)
process.env.TRUST_PROXY = '1'; // nhu tren cPanel

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { io } = require('socket.io-client');
const mt = require('./helpers/moi-truong');

const GOC = path.join(__dirname, '..');
const envCoBan = {
  ...process.env, NODE_ENV: 'test', PUBLIC_URL: '', PORT: '',
  JWT_SECRET: 'jwt-bi-mat-chi-dung-cho-kiem-thu-0123456789', PAYMENT_SECRET: 'thanh-toan-bi-mat-chi-dung-cho-kiem-thu-0123456789',
};

function docConfig(env) {
  const r = spawnSync(process.execPath, ['-e', "const c=require('./src/config');console.log(JSON.stringify({port:c.port,laSocket:c.laSocket,url:c.diaChiCongKhai}))"],
    { cwd: GOC, env: { ...envCoBan, ...env }, encoding: 'utf8' });
  return { ma: r.status, ra: r.stdout, loi: r.stderr };
}

describe('T-03 PORT cua Passenger', () => {
  it('PORT la so -> so; PORT la duong dan socket -> giu nguyen chuoi, khong crash', () => {
    assert.deepEqual(JSON.parse(docConfig({ PORT: '4567' }).ra), { port: 4567, laSocket: false, url: 'http://localhost:4567' });
    const r = docConfig({ PORT: '/home/u/passenger.sock' });
    assert.equal(r.ma, 0, r.loi);
    const c = JSON.parse(r.ra);
    assert.equal(c.port, '/home/u/passenger.sock');
    assert.equal(c.laSocket, true);
    assert.equal(c.url, 'http://localhost');
  });
  it('PORT rong -> 3000; PORT chu la (khong phai duong dan) van duoc coi la ten socket', () => {
    assert.equal(JSON.parse(docConfig({ PORT: '' }).ra).port, 3000);
    assert.equal(JSON.parse(docConfig({ PORT: 'passenger' }).ra).laSocket, true);
  });
  it('app.js o goc: file khoi dong cPanel nap duoc server', () => {
    const noiDung = fs.readFileSync(path.join(GOC, 'app.js'), 'utf8');
    assert.match(noiDung, /require\(['"]\.\/src\/server['"]\)/);
  });
});

describe('T-03 kiem tra phien ban CSDL', () => {
  const { phanTichPhienBan, kiemTraPhienBan } = require('../src/db/kiem-phien-ban');
  it('nhan dien MySQL va MariaDB (ke ca tien to 5.5.5-)', () => {
    assert.deepEqual(phanTichPhienBan('8.4.3'), { loai: 'mysql', so: [8, 4, 3] });
    assert.deepEqual(phanTichPhienBan('10.6.18-MariaDB-log'), { loai: 'mariadb', so: [10, 6, 18] });
    assert.deepEqual(phanTichPhienBan('5.5.5-10.11.6-MariaDB'), { loai: 'mariadb', so: [10, 11, 6] });
    assert.equal(phanTichPhienBan('rac'), null);
  });
  it('chap nhan MySQL >= 8.0 va MariaDB >= 10.6; tu choi ban cu bang tieng Viet', () => {
    for (const v of ['8.0.0', '8.4.3', '9.1.0', '10.6.0-MariaDB', '10.11.6-MariaDB', '11.4.2-MariaDB']) assert.equal(kiemTraPhienBan(v).ok, true, v);
    for (const v of ['5.7.44', '5.6.51', '10.5.25-MariaDB', '10.4.32-MariaDB', '10.2.0-MariaDB']) {
      const r = kiemTraPhienBan(v);
      assert.equal(r.ok, false, v);
      assert.match(r.thongBao, /quá cũ|cũ/);
      assert.match(r.thongBao, /8\.0/);
      assert.match(r.thongBao, /10\.6/);
    }
    assert.equal(kiemTraPhienBan('khong-ro').ok, true, 'khong nhan ra -> canh bao, khong chan');
  });
});

describe('T-03 Socket.IO chi polling (host khong chuyen tiep WebSocket)', () => {
  before(() => mt.batDau());
  after(() => mt.ketThuc());

  it('may chu game ket noi /may-chu bang polling va nhan tin', async () => {
    const db = require('../src/db/pool');
    const crypto = require('crypto');
    const khoa = 'khoa-polling-' + crypto.randomBytes(8).toString('hex');
    const { insertId } = await db.query("INSERT INTO may_chu (ten, khoa_bam) VALUES ('polling', ?)",
      [crypto.createHash('sha256').update(khoa).digest('hex')]);
    assert.ok(insertId, 'tao may chu thu');
    const s = io(`${mt.layDiaChi()}/may-chu`, { auth: { maMay: insertId, khoa, games: [] }, reconnection: false, transports: ['polling'] });
    const chao = await new Promise((xong, loi) => {
      s.on('chao', xong);
      s.on('connect_error', loi);
      setTimeout(() => loi(new Error('het gio')), 5000);
    });
    assert.ok(chao !== undefined);
    assert.equal(s.io.engine.transport.name, 'polling');
    s.disconnect();
  });

  it('nguoi choi ket noi / bang polling, goi su kien phien:vao va nhan phan hoi', async () => {
    const { token } = await mt.dangNhap(mt.TAI_KHOAN.nguoiChoi.email, mt.TAI_KHOAN.nguoiChoi.matKhau);
    const s = io(mt.layDiaChi(), { auth: { token }, reconnection: false, transports: ['polling'] });
    await new Promise((xong, loi) => { s.on('connect', xong); s.on('connect_error', loi); setTimeout(() => loi(new Error('het gio')), 5000); });
    assert.equal(s.io.engine.transport.name, 'polling');
    const tl = await new Promise((xong) => s.emit('phien:vao', { phienId: 999999 }, xong));
    assert.equal(typeof tl, 'object');
    s.disconnect();
  });
  it('Passenger qua socket: yeu cau khong co IP duoc gan IP du phong (de bo dem rate-limit khong bi undefined); co IP thi giu nguyen', () => {
    const { ipDuPhong } = require('../src/middlewares/ip-du-phong');
    const req = Object.create({ get ip() { return undefined; } });
    let goi = 0;
    ipDuPhong(req, {}, () => { goi++; });
    assert.equal(req.ip, '0.0.0.0');
    assert.equal(goi, 1);
    const coIp = Object.create({ get ip() { return '203.0.113.9'; } });
    ipDuPhong(coIp, {}, () => {});
    assert.equal(coIp.ip, '203.0.113.9');
  });
});

describe('T-03 goi zip trien khai', () => {
  const dg = require('../scripts/dong-goi-cpanel');
  it('danh sach file co ma nguon + huong dan, KHONG co node_modules/tests/docs-dieu-hanh/.env/certs/sao-luu/cau-hinh-may', () => {
    const ds = dg.lietKeFile();
    for (const can of ['app.js', 'package.json', 'package-lock.json', 'src/server.js', 'src/config.js', '.env.example', 'docs/ban-giao/HUONG_DAN_DEPLOY_CPANEL.md', 'public/index.html']) {
      assert.ok(ds.includes(can), `thieu ${can}`);
    }
    for (const f of ds) {
      assert.ok(!/(^|\/)(node_modules|tests|certs|sao-luu|uploads|\.git|\.claude|\.ai|\.agents|test-results)\//.test(f), `khong duoc dong goi: ${f}`);
      assert.ok(!f.startsWith('docs/dieu-hanh/'), `khong duoc dong goi: ${f}`);
      assert.ok(!/(^|\/)\.env($|\.)/.test(f) || f === '.env.example', `khong duoc dong goi: ${f}`);
      assert.ok(!f.endsWith('cau-hinh-may.json'), `khong duoc dong goi: ${f}`);
      assert.ok(!/\.(pem|key|log|sqlite|db)$/.test(f), `khong duoc dong goi: ${f}`);
    }
  });
  it('ghi ra file zip hop le (chu ky PK, thu muc trung tam liet ke dung ten)', () => {
    const ra = path.join(os.tmpdir(), `cg-t03-${Date.now()}.zip`);
    try {
      const { soFile } = dg.taoZip(ra);
      const buf = fs.readFileSync(ra);
      assert.equal(buf.readUInt32LE(0), 0x04034b50);
      const cuoi = buf.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
      assert.ok(cuoi > 0);
      assert.equal(buf.readUInt16LE(cuoi + 10), soFile);
      assert.equal(soFile, dg.lietKeFile().length);
    } finally { fs.rmSync(ra, { force: true }); }
  });
});

