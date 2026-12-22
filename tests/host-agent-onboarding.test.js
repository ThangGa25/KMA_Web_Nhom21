// T-02 phía agent (thuần, không cần Windows/ffmpeg/game): ghép mã, quét game, kiểm tra lệnh của trung tâm, chọn bộ nén.
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { spawnSync } = require('child_process');

const ghep = require('../host-agent/ghep');
const { quetGame, thuMucGocMacDinh } = require('../host-agent/quet-game');
const anToan = require('../host-agent/an-toan-lenh');
const maHoa = require('../host-agent/ma-hoa');
const { thamSoFfmpeg } = require('../host-agent/stream');

const w = path.win32;
const khoaMau = 'k'.repeat(43);
const maMau = 'Ma-Mot-Lan-0123456789abcdefghij';
const maGhepMau = (o = {}) => Buffer.from(JSON.stringify({ trungTam: 'https://choi.vidu.vn', maMay: 7, ma: maMau, ...o })).toString('base64url');
const thuMucTam = () => fs.mkdtempSync(path.join(os.tmpdir(), 'cg-agent-'));

// ===== AC5: mã ghép (mã dùng 1 lần, không chứa khóa) =====
describe('AC5 mã ghép (--ghep)', () => {
  const doiMaGia = (khoa = khoaMau) => { const goi = []; const f = async (...a) => { goi.push(a); return khoa; }; f.goi = goi; return f; };

  it('AC5: giải mã đúng, bỏ khoảng trắng thừa, bỏ "/" cuối địa chỉ; mã KHÔNG chứa khóa bí mật', () => {
    const r = ghep.giaiMaGhep(`  ${maGhepMau({ trungTam: 'http://192.168.1.5:3000/' })}\n`);
    assert.deepEqual(r, { trungTam: 'http://192.168.1.5:3000', maMay: 7, ma: maMau });
    assert.ok(!Object.keys(r).includes('khoa'));
  });

  it('AC5: mã sai (rỗng, không phải base64/JSON, thiếu trường, sai kiểu, mã ngắn, giao thức lạ) -> lỗi tiếng Việt, không ném lỗi khác', () => {
    const hong = [
      '', '   ', undefined, null, 42, '***!!!', Buffer.from('khong phai json').toString('base64url'),
      Buffer.from('[1,2]').toString('base64url'),
      maGhepMau({ maMay: 0 }), maGhepMau({ maMay: 'abc' }), maGhepMau({ maMay: 1.5 }), maGhepMau({ ma: 'ngan' }),
      maGhepMau({ ma: 'x'.repeat(101) }), maGhepMau({ ma: 'co dau cach va ky tu la !!!!!!!!!!' }), maGhepMau({ trungTam: 'ftp://x.vn' }),
      maGhepMau({ trungTam: 'javascript:alert(1)' }), maGhepMau({ trungTam: undefined }), 'a'.repeat(5000),
    ];
    for (const m of hong) {
      assert.throws(() => ghep.giaiMaGhep(m), (e) => e instanceof ghep.LoiGhep && /^Mã ghép/.test(e.message), String(m).slice(0, 30));
    }
  });

  it('AC5: round-trip 50 bộ giá trị ngẫu nhiên: giải(tạo(x)) == x', () => {
    for (let i = 0; i < 50; i++) {
      const x = { trungTam: `https://may${i}.vidu.vn:${3000 + i}`, maMay: 1 + Math.floor(Math.random() * 1e6), ma: crypto.randomBytes(24).toString('base64url') };
      assert.deepEqual(ghep.giaiMaGhep(ghep.taoMaGhep(x)), x);
    }
  });

  it('M2: http chỉ được với localhost / mạng LAN riêng; địa chỉ công khai bắt buộc https', () => {
    for (const ok of ['http://localhost:3000', 'http://127.0.0.1:3000', 'http://[::1]:3000', 'http://192.168.1.5', 'http://10.1.2.3:3000', 'http://172.16.0.9', 'http://172.31.255.1', 'https://choi.vidu.vn', 'https://8.8.8.8']) {
      assert.doesNotThrow(() => ghep.kiemTraKenh(ok), ok);
    }
    for (const xau of ['http://choi.vidu.vn', 'http://8.8.8.8', 'http://172.32.0.1', 'http://172.15.0.1', 'http://192.169.1.1', 'http://localhost.evil.com', 'http://192.168.1.5.evil.com', 'http://10.0.0.1@evil.com']) {
      assert.throws(() => ghep.kiemTraKenh(xau), (e) => e instanceof ghep.LoiGhep && /https/.test(e.message), xau);
    }
    assert.throws(() => ghep.giaiMaGhep(maGhepMau({ trungTam: 'http://choi.vidu.vn' })), ghep.LoiGhep);
  });

  it('AC5/M2: --ghep đổi mã lấy khóa ĐÚNG 1 lần, ghi cấu hình cục bộ, lần sau không cần --ghep; .env đầy đủ thì ghi đè', async () => {
    const tep = path.join(thuMucTam(), 'cau-hinh-may.json');
    const doiMa = doiMaGia();
    const cauHinh = await ghep.docCauHinhKetNoi({ argv: ['--ghep', maGhepMau()], env: {}, tepCauHinh: tep, doiMa });
    assert.deepEqual(cauHinh, { trungTam: 'https://choi.vidu.vn', maMay: 7, khoa: khoaMau });
    assert.deepEqual(doiMa.goi, [['https://choi.vidu.vn', 7, maMau]]);
    assert.deepEqual(JSON.parse(fs.readFileSync(tep, 'utf8')), cauHinh);
    assert.ok(!fs.readFileSync(tep, 'utf8').includes(maMau), 'mã ghép dùng 1 lần không cần lưu lại');
    assert.deepEqual(await ghep.docCauHinhKetNoi({ argv: [], env: {}, tepCauHinh: tep, doiMa }), cauHinh);
    assert.equal(doiMa.goi.length, 1, 'chạy lại không gọi trung tâm nữa');
    const ghiDe = await ghep.docCauHinhKetNoi({ argv: [], env: { TRUNG_TAM: 'http://localhost:3000', MA_MAY: '3', KHOA_MAY: 'z'.repeat(30) }, tepCauHinh: tep, doiMa });
    assert.deepEqual(ghiDe, { trungTam: 'http://localhost:3000', maMay: 3, khoa: 'z'.repeat(30) });
    assert.deepEqual(ghep.taoAuth(cauHinh), { maMay: 7, khoa: khoaMau, games: [] });
  });

  it('AC5: mã hỏng hoặc trung tâm từ chối đổi mã -> lỗi, cấu hình đang dùng được KHÔNG bị ghi đè', async () => {
    const tep = path.join(thuMucTam(), 'cau-hinh-may.json');
    await ghep.docCauHinhKetNoi({ argv: ['--ghep', maGhepMau()], env: {}, tepCauHinh: tep, doiMa: doiMaGia() });
    const truoc = fs.readFileSync(tep, 'utf8');
    await assert.rejects(ghep.docCauHinhKetNoi({ argv: ['--ghep', 'hong!!'], env: {}, tepCauHinh: tep, doiMa: doiMaGia() }), ghep.LoiGhep);
    const tuChoi = async () => { throw new ghep.LoiGhep('Mã ghép không đúng hoặc đã hết hạn'); };
    await assert.rejects(ghep.docCauHinhKetNoi({ argv: ['--ghep', maGhepMau()], env: {}, tepCauHinh: tep, doiMa: tuChoi }), /hết hạn/);
    assert.equal(fs.readFileSync(tep, 'utf8'), truoc);
  });

  it('M2: không tự ý đổi sang trung tâm/máy khác (người vận hành dán nhầm mã của kẻ lạ); muốn đổi phải có --ghi-de; ghép lại đúng máy cũ (cấp lại khóa) thì được', async () => {
    const tep = path.join(thuMucTam(), 'cau-hinh-may.json');
    await ghep.docCauHinhKetNoi({ argv: ['--ghep', maGhepMau()], env: {}, tepCauHinh: tep, doiMa: doiMaGia() });
    const truoc = fs.readFileSync(tep, 'utf8');
    const doiMa = doiMaGia('m'.repeat(43));
    for (const khac of [{ trungTam: 'https://ke-la.vn' }, { maMay: 8 }]) {
      await assert.rejects(ghep.docCauHinhKetNoi({ argv: ['--ghep', maGhepMau(khac)], env: {}, tepCauHinh: tep, doiMa }), /--ghi-de/);
    }
    assert.equal(doiMa.goi.length, 0, 'bị từ chối TRƯỚC khi đổi mã (mã không bị đốt)');
    assert.equal(fs.readFileSync(tep, 'utf8'), truoc);
    const lai = await ghep.docCauHinhKetNoi({ argv: ['--ghep', maGhepMau()], env: {}, tepCauHinh: tep, doiMa });
    assert.equal(lai.khoa, 'm'.repeat(43));
    const moi = await ghep.docCauHinhKetNoi({ argv: ['--ghep', maGhepMau({ maMay: 8 }), '--ghi-de'], env: {}, tepCauHinh: tep, doiMa });
    assert.equal(moi.maMay, 8);
  });

  it('AC5: chưa ghép + không có .env -> lỗi nói rõ cách ghép', async () => {
    const tep = path.join(thuMucTam(), 'khong-co.json');
    await assert.rejects(ghep.docCauHinhKetNoi({ argv: [], env: {}, tepCauHinh: tep }), (e) => e instanceof ghep.LoiGhep && /npm run host-agent -- --ghep/.test(e.message));
  });

  it('M2: tệp cấu hình / .env trỏ http tới địa chỉ công khai cũng bị từ chối (khóa không đi qua mạng không mã hóa)', async () => {
    const tep = path.join(thuMucTam(), 'c.json');
    fs.writeFileSync(tep, JSON.stringify({ trungTam: 'http://choi.vidu.vn', maMay: 7, khoa: khoaMau }));
    await assert.rejects(ghep.docCauHinhKetNoi({ argv: [], env: {}, tepCauHinh: tep }), /https/);
    await assert.rejects(ghep.docCauHinhKetNoi({ argv: [], env: { TRUNG_TAM: 'http://choi.vidu.vn', MA_MAY: '3', KHOA_MAY: 'z'.repeat(30) }, tepCauHinh: path.join(thuMucTam(), 'x.json') }), /https/);
  });

  it('AC5: chạy agent thật với mã hỏng -> thoát mã 1, thông báo tiếng Việt, không treo', () => {
    const r = spawnSync(process.execPath, [path.join(__dirname, '..', 'host-agent', 'agent.js'), '--ghep', 'hong!!'], {
      encoding: 'utf8', timeout: 15000, env: { ...process.env, CAU_HINH_MAY_FILE: path.join(thuMucTam(), 'x.json') },
    });
    assert.equal(r.status, 1, r.stderr);
    assert.match(r.stderr, /Mã ghép/);
  });
});

describe('M3 agent phân loại lỗi kết nối bằng mã lỗi có cấu trúc, không dò chữ', () => {
  const kn = require('../host-agent/ket-noi');
  it('chỉ err.data.ma === "SAI_KHOA" mới thoát; BI_CHAN, lỗi mạng, câu chữ có "khóa" đều thử lại', () => {
    assert.equal(kn.phanLoaiLoi({ message: 'x', data: { ma: 'SAI_KHOA' } }).thoat, true);
    for (const e of [{ message: 'Sai khóa quá nhiều lần', data: { ma: 'BI_CHAN' } }, { message: 'Sai mã máy hoặc khóa' }, { message: 'xhr poll error' }, { message: 'khóa khóa khóa', data: {} }, null, undefined, { data: null }]) {
      assert.equal(kn.phanLoaiLoi(e).thoat, false, JSON.stringify(e));
    }
  });
  it('thời gian chờ tăng dần (backoff), tối đa 60 giây, luôn dương', () => {
    let truoc = 0;
    for (let lan = 1; lan <= 12; lan++) {
      const ms = kn.thoiGianCho(lan, () => 0.5);
      assert.ok(ms > 0 && ms <= 60000);
      assert.ok(ms >= truoc);
      truoc = ms;
    }
    assert.equal(kn.thoiGianCho(50, () => 1), 60000);
  });
});
// ===== Quét game =====
// Cây thư mục giả: { 'C:\\Games': { 'A': { 'a.exe': 1 } } } -> fs giả có readdirSync(withFileTypes)
function fsGia(cay) {
  // Khóa của cây = đường dẫn đầy đủ của thư mục gốc; bên trong là thư mục lồng nhau (object) hoặc file (số)
  const tim = (dir) => {
    const d = w.normalize(dir).replace(/\\+$/, '');
    const goc = Object.keys(cay).find((k) => d.toLowerCase().startsWith(k.toLowerCase()) && (d.length === k.length || d[k.length] === '\\'));
    if (!goc) return null;
    let nut = cay[goc];
    for (const p of d.slice(goc.length).split('\\').filter(Boolean)) {
      if (!nut || typeof nut !== 'object' || !(p in nut)) return null;
      nut = nut[p];
    }
    return nut && typeof nut === 'object' ? nut : null;
  };
  return {
    readdirSync(dir) {
      const nut = tim(dir);
      if (!nut) { const e = new Error('ENOENT'); e.code = 'ENOENT'; throw e; }
      return Object.entries(nut).map(([ten, v]) => ({ name: ten, isDirectory: () => typeof v === 'object', isFile: () => typeof v !== 'object' }));
    },
  };
}

describe('Quét game trên máy (agent)', () => {
  const cay = {
    'C:\\Games': {
      SuperTuxKart: { 'supertuxkart.exe': 1, 'uninstall.exe': 1, 'unins000.exe': 1, 'readme.txt': 1, 'data': { 'cache.exe': 1 } },
      Mindustry: { 'Mindustry.exe': 1, 'CrashReporter.exe': 1, 'vc_redist.x64.exe': 1, 'Setup.exe': 1, 'UnityCrashHandler64.exe': 1 },
      Sau: { b: { c: { d: { 'o-do-sau-4.exe': 1, e: { 'o-do-sau-5.exe': 1 } } } } },
      'Dài.exe': 1,
    },
  };

  it('quét .exe tới độ sâu 4, bỏ setup/uninstall/crash/redist, bỏ file không phải exe; kết quả là đường dẫn đầy đủ', () => {
    const kq = quetGame({ goc: ['C:\\Games'], fs: fsGia(cay) });
    assert.deepEqual([...kq.exes].sort(), [
      'C:\\Games\\Dài.exe', 'C:\\Games\\Mindustry\\Mindustry.exe', 'C:\\Games\\Sau\\b\\c\\d\\o-do-sau-4.exe',
      'C:\\Games\\SuperTuxKart\\data\\cache.exe', 'C:\\Games\\SuperTuxKart\\supertuxkart.exe',
    ].sort());
    assert.equal(kq.biCat, false);
  });

  it('thư mục gốc không tồn tại / không đọc được -> bỏ qua, không ném lỗi', () => {
    const kq = quetGame({ goc: ['D:\\KhongCo', 'C:\\Games'], fs: fsGia(cay) });
    assert.ok(kq.exes.length > 0);
  });

  it('giới hạn 1000 mục: quét 1500 exe -> đúng 1000, biCat = true', () => {
    const nhieu = {};
    for (let i = 0; i < 1500; i++) nhieu[`g${i}.exe`] = 1;
    const kq = quetGame({ goc: ['C:\\Games'], fs: fsGia({ 'C:\\Games': nhieu }) });
    assert.equal(kq.exes.length, 1000);
    assert.equal(kq.biCat, true);
  });

  it('bỏ đường dẫn quá 400 ký tự (cột CSDL) và không trùng lặp khi 2 gốc lồng nhau', () => {
    const dai = 'x'.repeat(390);
    const kq = quetGame({ goc: ['C:\\Games', 'C:\\Games\\SuperTuxKart'], fs: fsGia({ 'C:\\Games': { [`${dai}.exe`]: 1, ...cay['C:\\Games'] } }) });
    assert.ok(kq.exes.every((p) => p.length <= 400));
    assert.equal(new Set(kq.exes.map((p) => p.toLowerCase())).size, kq.exes.length);
  });

  it('H1: thư mục gốc mặc định CHỈ gồm C:\\Games và thư viện Steam; KHÔNG có Program Files (nơi có node.exe, 7z.exe...)', () => {
    const env = { ProgramFiles: 'C:\\Program Files', 'ProgramFiles(x86)': 'C:\\Program Files (x86)' };
    const goc = thuMucGocMacDinh(env, { thuMucSteam: 'D:\\Steam', thuVienSteam: ['E:\\SteamLibrary\\steamapps\\common'] });
    assert.ok(goc.includes('C:\\Games'));
    assert.ok(goc.includes('D:\\Steam\\steamapps\\common'));
    assert.ok(goc.includes('E:\\SteamLibrary\\steamapps\\common'));
    for (const g of goc) assert.ok(!/^C:\\Program Files( \(x86\))?$/i.test(g) && !/nodejs/i.test(g), g);
    assert.ok(!goc.some((g) => /^C:\\Program Files$/i.test(g)));
    assert.equal(new Set(goc).size, goc.length);
    assert.ok(thuMucGocMacDinh({}, {}).every((g) => /^[A-Za-z]:\\/.test(g)));
  });

  it('H1: đọc các thư viện Steam từ libraryfolders.vdf (đường dẫn thoát \\\\), bỏ mục rác', () => {
    const { docThuVienSteam } = require('../host-agent/quet-game');
    const vdf = '"libraryfolders"\n{\n\t"0"\n\t{\n\t\t"path"\t\t"C:\\\\Program Files (x86)\\\\Steam"\n\t}\n\t"1"\n\t{\n\t\t"path"\t\t"E:\\\\SteamLibrary"\n\t\t"label"\t\t""\n\t}\n\t"2" { "path" "relative\\\\no" }\n\t"3" { "path" "\\\\\\\\server\\\\share" }\n}\n';
    const fsVdf = { readFileSync: (p) => { assert.match(p, /steamapps[\\/]libraryfolders\.vdf$/); return vdf; } };
    assert.deepEqual(docThuVienSteam('C:\\Program Files (x86)\\Steam', fsVdf), [
      'C:\\Program Files (x86)\\Steam\\steamapps\\common', 'E:\\SteamLibrary\\steamapps\\common',
    ]);
    assert.deepEqual(docThuVienSteam('C:\\Steam', { readFileSync: () => { throw new Error('ENOENT'); } }), []);
  });

  it('H1: quét bỏ qua interpreter/LOLBin (node, python, powershell, cmd, 7z không bị bỏ nhưng java, wsl...) ngay cả khi nằm trong thư mục gốc', () => {
    const kq = quetGame({ goc: ['C:\\Games'], fs: fsGia({ 'C:\\Games': { X: { 'Game.exe': 1, 'node.exe': 1, 'python3.12.exe': 1, 'PowerShell.exe': 1, 'cmd.exe': 1, 'javaw.exe': 1, 'wsl.exe': 1, 'mshta.exe': 1 } } }) });
    assert.deepEqual(kq.exes, ['C:\\Games\\X\\Game.exe']);
  });
});

describe('Chia kết quả quét thành các tin nhắn nhỏ (server giới hạn 64 KB / tin)', () => {
  const { chiaPhan } = require('../host-agent/quet-game');

  it('mỗi phần < 48 KB khi mã hóa JSON, ghép lại đúng thứ tự và đủ phần tử, danh sách rỗng -> 1 phần rỗng', () => {
    const ds = Array.from({ length: 1000 }, (_, i) => `C:\\Games\\${'x'.repeat(300 + (i % 90))}\\${i}.exe`);
    const phan = chiaPhan(ds);
    assert.ok(phan.length > 1);
    for (const p of phan) assert.ok(JSON.stringify({ exes: p, tiepTuc: true, maHoa: 'h264_nvenc', coFfmpeg: true }).length < 48 * 1024);
    assert.deepEqual(phan.flat(), ds);
    assert.deepEqual(chiaPhan([]), [[]]);
  });

  it('đường dẫn dài nhất cho phép (400 ký tự, có ký tự cần thoát JSON) vẫn nằm gọn trong 1 phần', () => {
    const dai = `C:\\${'\\'.repeat(3)}${'a'.repeat(390)}.exe`;
    const ds = Array(200).fill(dai);
    for (const p of chiaPhan(ds)) assert.ok(JSON.stringify({ exes: p }).length < 48 * 1024);
  });
});

// ===== AC4: kiểm tra lệnh "phien:bat-dau" =====
describe('AC4 agent tự kiểm tra lệnh của trung tâm (chặn trung tâm bị chiếm quyền)', () => {
  const quet = ['C:\\Games\\SuperTuxKart\\supertuxkart.exe', 'C:\\Games\\SuperTuxKart\\STK Main.exe', 'C:\\Games\\SuperTuxKart\\bin\\stk-helper-ui.exe',
    'C:\\Games\\Mindustry\\Mindustry.exe', 'C:\\Windows\\System32\\cmd.exe', 'C:\\Program Files\\nodejs\\node.exe', 'C:\\Program Files\\nodejs\\npm-game.exe', 'C:\\Program Files\\7-Zip\\7z.exe'];
  // goc có cả Program Files: mô phỏng admin đã tự thêm thư mục gốc rộng -> chỉ còn lớp chặn interpreter/tham số bảo vệ
  // thamSoChoPhep: danh sách do chủ PC khai trong cau-hinh-may.json (T-04 R1); không khai thì game chạy không tham số
  const thamSoChoPhep = { 'supertuxkart.exe': ['--fullscreen', '--lang=vi', '-w', '--width=1280', '--x'] };
  const ngu = { quet, goc: ['C:\\Games', 'C:\\Program Files'], tonTai: () => true, thuMucNode: 'C:\\Program Files\\nodejs', thamSoChoPhep };
  const lenhTot = (exe = {}) => ({ phienId: 1, maChay: 'x', exe: { duongDan: 'C:\\Games\\SuperTuxKart\\supertuxkart.exe', thamSo: ['--fullscreen'], tienTrinh: null, ...exe } });

  it('hợp lệ -> ok, tên tiến trình mặc định = tên file; có tienTrinh thì dùng nó', () => {
    const r = anToan.kiemTraLenh(lenhTot(), ngu);
    assert.equal(r.ok, true);
    assert.equal(r.duongDan, 'C:\\Games\\SuperTuxKart\\supertuxkart.exe');
    assert.deepEqual(r.thamSo, ['--fullscreen']);
    assert.equal(r.tienTrinh, 'supertuxkart');
    assert.equal(anToan.kiemTraLenh(lenhTot({ tienTrinh: 'STK Main' }), ngu).tienTrinh, 'STK Main');
  });

  it('so sánh đường dẫn không phân biệt hoa/thường (Windows) và chấp nhận "/" lẫn "\\"', () => {
    assert.equal(anToan.kiemTraLenh(lenhTot({ duongDan: 'c:\\GAMES\\supertuxkart\\SuperTuxKart.EXE' }), ngu).ok, true);
    assert.equal(anToan.kiemTraLenh(lenhTot({ duongDan: 'C:/Games/SuperTuxKart/supertuxkart.exe' }), ngu).ok, true);
  });

  it('AC4: đường dẫn NGOÀI thư mục cho phép bị từ chối dù có trong kết quả quét (cmd.exe)', () => {
    const r = anToan.kiemTraLenh(lenhTot({ duongDan: 'C:\\Windows\\System32\\cmd.exe' }), ngu);
    assert.equal(r.ok, false);
    assert.match(r.loi, /thư mục/);
  });

  it('AC4: đường dẫn trong thư mục cho phép nhưng KHÔNG nằm trong kết quả quét -> từ chối', () => {
    const r = anToan.kiemTraLenh(lenhTot({ duongDan: 'C:\\Games\\LaLam\\hack.exe' }), ngu);
    assert.equal(r.ok, false);
    assert.match(r.loi, /quét/);
  });

  it('AC4: thoát thư mục bằng ".." hoặc ghép đuôi (C:\\Games\\..\\Windows\\System32\\cmd.exe, "C:\\Gamesx\\a.exe") -> từ chối', () => {
    for (const p of ['C:\\Games\\..\\Windows\\System32\\cmd.exe', 'C:\\Games\\SuperTuxKart\\..\\..\\Windows\\System32\\cmd.exe']) {
      assert.equal(anToan.kiemTraLenh(lenhTot({ duongDan: p }), ngu).ok, false, p);
    }
    const nguLech = { ...ngu, quet: ['C:\\Gamesx\\a.exe'] };
    assert.equal(anToan.kiemTraLenh(lenhTot({ duongDan: 'C:\\Gamesx\\a.exe' }), nguLech).ok, false, 'tiền tố chuỗi giống nhưng không phải thư mục con');
  });

  it('AC4: file không còn tồn tại -> từ chối', () => {
    const r = anToan.kiemTraLenh(lenhTot(), { ...ngu, tonTai: () => false });
    assert.equal(r.ok, false);
    assert.match(r.loi, /không còn/);
  });

  it('H1: tham số chỉ nhận cờ dạng --ten hoặc --ten=giatri (không dấu cách, nháy, dấu chấm phẩy, đường dẫn Windows), tối đa 10', () => {
    const hong = ['--a', { x: 1 }, 5, null, 'chuoi', [1], ['--ok', 5], ['--ok', null], ['--ok', ['lồng']], Array(11).fill('--a'),
      ['positional'], ['C:\\Windows\\x.exe'], ['--a b'], ['--a;calc'], ["--a'b"], ['--a"b'], ['--a$(x)'], ['--a=b c'], ['--x=' + 'y'.repeat(61)], ['-' + 'z'.repeat(42)],
      ['--'], ['-'], ['---a'], ['--a=C:\\x'], ['-e'], ['--eval=1'], ['-c'], ['--require=x'], ['--inspect=9229'], ['--remote-debugging-port=9222'], ['--renderer-cmd-prefix=calc'], ['--gpu-launcher=calc']];
    for (const thamSo of hong) assert.equal(anToan.kiemTraLenh(lenhTot({ thamSo }), ngu).ok, false, JSON.stringify(thamSo));
    for (const tot of [[], ['--fullscreen'], ['--lang=vi', '-w', '--width=1280'], Array(10).fill('--x')]) {
      assert.equal(anToan.kiemTraLenh(lenhTot({ thamSo: tot }), ngu).ok, true, JSON.stringify(tot));
    }
    assert.equal(anToan.kiemTraLenh({ phienId: 1, exe: { duongDan: lenhTot().exe.duongDan } }, ngu).ok, true, 'thiếu thamSo = không tham số');
  });

  it('H1 (PoC của SEC): node.exe -e <js> trong Program Files bị từ chối dù ĐÃ có trong kết quả quét và trong thư mục gốc', () => {
    const payload = "require('fs').writeFileSync('x','RCE')";
    for (const thamSo of [['-e', payload], [], ['--fullscreen']]) {
      const r = anToan.kiemTraLenh({ exe: { duongDan: 'C:\\Program Files\\nodejs\\node.exe', thamSo } }, ngu);
      assert.equal(r.ok, false, JSON.stringify(thamSo));
    }
    let spawn = 0;
    assert.equal(anToan.khoiChayGame({ exe: { duongDan: 'C:\\Program Files\\nodejs\\node.exe', thamSo: ['-e', payload] } }, ngu, () => { spawn++; }).ok, false);
    assert.equal(spawn, 0);
  });

  it('H1: interpreter/LOLBin bị từ chối theo tên file dù ở trong thư mục game (kể cả đổi hoa/thường, đuôi lạ)', () => {
    const ten = ['node', 'NODE', 'python', 'python3.12', 'pythonw', 'powershell', 'pwsh', 'cmd', 'wscript', 'cscript', 'mshta', 'rundll32', 'regsvr32', 'msiexec', 'java', 'javaw', 'conhost', 'explorer', 'bash', 'wsl'];
    for (const t of ten) {
      const p = `C:\\Games\\X\\${t}.exe`;
      const r = anToan.kiemTraLenh({ exe: { duongDan: p, thamSo: [] } }, { ...ngu, quet: [p] });
      assert.equal(r.ok, false, p);
      assert.match(r.loi, /không được phép|chương trình hệ thống/);
    }
  });

  it('H1: file nằm trong thư mục cài Node của chính agent bị từ chối dù tên lạ (thay thế node.exe bằng tên khác)', () => {
    const p = 'C:\\Program Files\\nodejs\\npm-game.exe';
    assert.equal(anToan.kiemTraLenh({ exe: { duongDan: p } }, { ...ngu, quet: [p] }).ok, false);
  });

  it('H1: 7z.exe và exe lạ trong Program Files mà admin đã chủ động thêm thư mục gốc vẫn tuân quy tắc tham số (không nhận tham số tự do)', () => {
    const r = anToan.kiemTraLenh({ exe: { duongDan: 'C:\\Program Files\\7-Zip\\7z.exe', thamSo: ['x', 'evil.7z', '-oC:\\Windows'] } }, ngu);
    assert.equal(r.ok, false);
  });
  it('M1: tienTrinh chỉ được là tên file .exe (bỏ đuôi) có trong kết quả quét NẰM TRONG thư mục game của exe đã gán', () => {
    for (const t of ['supertuxkart', 'STK Main', 'stk-helper-ui', 'SUPERTUXKART']) {
      assert.equal(anToan.kiemTraLenh(lenhTot({ tienTrinh: t }), ngu).ok, true, t);
    }
    // PoC SEC: trỏ tới tiến trình của thứ khác để chụp cửa sổ / điều khiển / kill
    for (const t of ['WindowsTerminal', 'explorer', 'powershell', 'cmd', 'node', 'steam', 'chrome', 'Mindustry', '7z', '-Command', '..', '.', '...', 'khong-co-exe-nay']) {
      const r = anToan.kiemTraLenh(lenhTot({ tienTrinh: t }), ngu);
      assert.equal(r.ok, false, t);
    }
  });

  it('M1: tên tiến trình lạ (chèn lệnh PowerShell / sai kiểu / bắt đầu bằng dấu) -> từ chối', () => {
    for (const t of ["a'; calc; '", 'a$(calc)', 'x'.repeat(101), 5, '-x', '.hidden', ' x']) {
      assert.equal(anToan.kiemTraLenh(lenhTot({ tienTrinh: t }), ngu).ok, false, String(t));
    }
  });

  it('M1: kết quả trả thêm thuMucGame (thư mục của exe) để agent chỉ kill tiến trình có đường dẫn ảnh nằm trong đó', () => {
    const r = anToan.kiemTraLenh(lenhTot(), ngu);
    assert.equal(r.thuMucGame, 'C:\\Games\\SuperTuxKart');
    assert.equal(anToan.trongThuMuc('C:\\Games\\SuperTuxKart\\bin\\x.exe', r.thuMucGame), true);
    assert.equal(anToan.trongThuMuc('C:\\Games\\SuperTuxKart2\\x.exe', r.thuMucGame), false);
    assert.equal(anToan.trongThuMuc('C:\\Windows\\explorer.exe', r.thuMucGame), false);
  });

  it('AC4: lệnh thiếu exe / exe không phải object / đường dẫn không phải chuỗi / không phải .exe -> từ chối', () => {
    for (const l of [null, {}, { exe: null }, { exe: 'C:\\Games\\a.exe' }, { exe: { duongDan: 5 } }, { exe: { duongDan: 'C:\\Games\\SuperTuxKart\\readme.txt' } }, { exe: { duongDan: '' } }]) {
      assert.equal(anToan.kiemTraLenh(l, { ...ngu, quet: [...quet, 'C:\\Games\\SuperTuxKart\\readme.txt'] }).ok, false, JSON.stringify(l));
    }
  });

  it('AC4: khoiChayGame bị từ chối thì KHÔNG gọi spawn; hợp lệ thì gọi đúng 1 lần, tham số truyền dạng mảng, cwd = thư mục exe', () => {
    const goi = [];
    const spawnGia = (...a) => { goi.push(a); return { on() {}, unref() {} }; };
    const tu = anToan.khoiChayGame(lenhTot({ duongDan: 'C:\\Windows\\System32\\cmd.exe' }), ngu, spawnGia);
    assert.equal(tu.ok, false);
    assert.equal(goi.length, 0);
    const ok = anToan.khoiChayGame(lenhTot(), ngu, spawnGia);
    assert.equal(ok.ok, true);
    assert.equal(goi.length, 1);
    assert.equal(goi[0][0], 'C:\\Games\\SuperTuxKart\\supertuxkart.exe');
    assert.deepEqual(goi[0][1], ['--fullscreen']);
    assert.equal(goi[0][2].cwd, 'C:\\Games\\SuperTuxKart');
    assert.equal(goi[0][2].shell, undefined, 'không qua shell');
  });

  it('AC4 (ngẫu nhiên): 100 đường dẫn ngoài kết quả quét / ngoài gốc -> luôn bị từ chối, spawn không bao giờ được gọi', () => {
    let soLanSpawn = 0;
    const spawnGia = () => { soLanSpawn++; return { on() {}, unref() {} }; };
    const ten = () => crypto.randomBytes(4).toString('hex');
    for (let i = 0; i < 100; i++) {
      const p = [`C:\\Games\\${ten()}\\${ten()}.exe`, `C:\\Windows\\${ten()}.exe`, `D:\\${ten()}\\${ten()}.exe`, `\\\\may-la\\chia-se\\${ten()}.exe`, `C:\\Games\\..\\${ten()}.exe`][i % 5];
      assert.equal(anToan.khoiChayGame(lenhTot({ duongDan: p }), ngu, spawnGia).ok, false, p);
    }
    assert.equal(soLanSpawn, 0);
  });

  it('AC4: tên tiến trình hợp lệ giữ nguyên quy tắc cũ (tenTienTrinhHopLe)', () => {
    for (const ten of ['supertuxkart', 'ItTakesTwo', 'Game 2.exe-x']) assert.equal(anToan.tenTienTrinhHopLe(ten), true, ten);
    for (const ten of ["a'; Remove-Item C:\\ -Recurse; '", 'a$(calc)', '', null]) assert.equal(anToan.tenTienTrinhHopLe(ten), false, String(ten));
  });
});

describe('Cài đặt phát hình do trung tâm gửi (bitrate / fps)', () => {
  it('chỉ nhận bitrate dạng "<số>M" (1-100) và fps 15-120, ngoài ra dùng mặc định 15M / 60', () => {
    assert.deepEqual(anToan.doiMaHoa({ bitrate: '8M', fps: 30 }), { bitrate: '8M', fps: 30 });
    for (const x of [null, {}, { bitrate: '999M', fps: 5 }, { bitrate: '10M; calc', fps: '60; calc' }, { bitrate: 15, fps: 1000 }, { bitrate: '0M' }]) {
      assert.deepEqual(anToan.doiMaHoa(x), { bitrate: '15M', fps: 60 }, JSON.stringify(x));
    }
  });
});

// ===== Chọn bộ nén + tìm ffmpeg =====
describe('Tự chọn bộ nén và tìm ffmpeg', () => {
  it('thử lần lượt nvenc -> qsv -> amf -> libx264, lấy cái đầu tiên mã hóa được 1 khung thử', async () => {
    const thu = [];
    const chay = async (_ff, boNen) => { thu.push(boNen); return boNen === 'h264_amf'; };
    assert.equal(await maHoa.chonBoMaHoa({ ffmpeg: 'ffmpeg', chay, boNho: {} }), 'h264_amf');
    assert.deepEqual(thu, ['h264_nvenc', 'h264_qsv', 'h264_amf']);
  });

  it('không card nào dùng được -> libx264; chạy được cả libx264 cũng hỏng -> null', async () => {
    assert.equal(await maHoa.chonBoMaHoa({ ffmpeg: 'f', chay: async (_f, b) => b === 'libx264', boNho: {} }), 'libx264');
    assert.equal(await maHoa.chonBoMaHoa({ ffmpeg: 'f', chay: async () => false, boNho: {} }), null);
  });

  it('lưu nhớ kết quả: lần 2 không chạy ffmpeg nữa; ffmpeg khác thì thử lại', async () => {
    let dem = 0;
    const chay = async () => { dem++; return true; };
    const boNho = {};
    await maHoa.chonBoMaHoa({ ffmpeg: 'a', chay, boNho });
    const sau1 = dem;
    assert.equal(await maHoa.chonBoMaHoa({ ffmpeg: 'a', chay, boNho }), 'h264_nvenc');
    assert.equal(dem, sau1);
    await maHoa.chonBoMaHoa({ ffmpeg: 'b', chay, boNho });
    assert.ok(dem > sau1);
  });

  it('thamSoFfmpeg hỗ trợ h264_amf (profile baseline, quay cửa sổ, đẩy RTP)', () => {
    const ts = thamSoFfmpeg({ boNen: 'h264_amf', fps: 60, vung: { hwnd: 5, rong: 1280, cao: 720 }, rong: 1280, cao: 720, bitrate: '8M', cong: 5000 });
    assert.ok(ts.includes('h264_amf'));
    assert.equal(ts[ts.indexOf('-profile:v') + 1], 'baseline');
    assert.equal(ts[ts.length - 1], 'rtp://127.0.0.1:5000');
  });

  it('timFfmpeg: ưu tiên biến FFMPEG, rồi PATH, rồi thư mục winget (Gyan.FFmpeg); không có -> null', async () => {
    const khongTim = async () => false;
    assert.equal(await maHoa.timFfmpeg({ env: { FFMPEG: 'D:\\ff\\ffmpeg.exe' }, tonTai: (p) => p === 'D:\\ff\\ffmpeg.exe', chayThu: khongTim, docThuMuc: () => [] }), 'D:\\ff\\ffmpeg.exe');
    assert.equal(await maHoa.timFfmpeg({ env: {}, tonTai: () => false, chayThu: async (p) => p === 'ffmpeg', docThuMuc: () => [] }), 'ffmpeg');
    const goc = 'C:\\Users\\a\\AppData\\Local\\Microsoft\\WinGet\\Packages';
    const docThuMuc = (d) => (d === goc ? ['Gyan.FFmpeg_Microsoft.Winget.Source_8wekyb3d8bbwe', 'Khac'] : d.endsWith('Source_8wekyb3d8bbwe') ? ['ffmpeg-8.0-full_build'] : []);
    const mong = `${goc}\\Gyan.FFmpeg_Microsoft.Winget.Source_8wekyb3d8bbwe\\ffmpeg-8.0-full_build\\bin\\ffmpeg.exe`;
    assert.equal(await maHoa.timFfmpeg({ env: { LOCALAPPDATA: 'C:\\Users\\a\\AppData\\Local' }, tonTai: (p) => p === mong, chayThu: khongTim, docThuMuc }), mong);
    assert.equal(await maHoa.timFfmpeg({ env: {}, tonTai: () => false, chayThu: khongTim, docThuMuc: () => [] }), null);
  });
});
