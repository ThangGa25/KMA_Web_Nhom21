// T-04 / SEC-T-02 R1: tham số chạy game chỉ lấy từ danh sách cho phép nằm trên chính PC (agent), web chỉ được chọn trong đó.
// Thuần logic (không cần CSDL): kiểm tra an-toan-lenh.js + ghep.js.
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const anToan = require('../host-agent/an-toan-lenh');
const ghep = require('../host-agent/ghep');

const EXE = 'C:\\Games\\SuperTuxKart\\supertuxkart.exe';
const EXE_KHAC = 'C:\\Games\\Mindustry\\Mindustry.exe';
const nguCoBan = { quet: [EXE, EXE_KHAC], goc: ['C:\\Games'], tonTai: () => true, thuMucNode: 'C:\\Program Files\\nodejs' };
const lenh = (thamSo, duongDan = EXE) => ({ phienId: 1, exe: { duongDan, thamSo } });

describe('R1 danh sách tham số cho phép (agent)', () => {
  it('mặc định RỖNG: có bất kỳ tham số nào cũng bị từ chối; không tham số thì chạy', () => {
    for (const thamSo of [['--fullscreen'], ['-w'], ['--lang=vi']]) {
      const r = anToan.kiemTraLenh(lenh(thamSo), nguCoBan);
      assert.equal(r.ok, false, JSON.stringify(thamSo));
      assert.match(r.loi, /danh sách cho phép/);
    }
    assert.equal(anToan.kiemTraLenh(lenh([]), nguCoBan).ok, true);
    assert.equal(anToan.kiemTraLenh({ phienId: 1, exe: { duongDan: EXE } }, nguCoBan).ok, true);
    assert.equal(anToan.kiemTraLenh(lenh(['--fullscreen']), { ...nguCoBan, thamSoChoPhep: {} }).ok, false);
  });

  it('chỉ cờ nằm trong danh sách của ĐÚNG file mới qua; cờ của file khác hay cờ chỉ khác hoa/thường thì không', () => {
    const ngu = { ...nguCoBan, thamSoChoPhep: { 'supertuxkart.exe': ['--fullscreen', '--lang=vi'], 'mindustry.exe': ['--windowed'] } };
    assert.equal(anToan.kiemTraLenh(lenh(['--fullscreen', '--lang=vi']), ngu).ok, true);
    assert.equal(anToan.kiemTraLenh(lenh(['--windowed']), ngu).ok, false, 'cờ của Mindustry không dùng cho SuperTuxKart');
    assert.equal(anToan.kiemTraLenh(lenh(['--windowed'], EXE_KHAC), ngu).ok, true);
    assert.equal(anToan.kiemTraLenh(lenh(['--FULLSCREEN']), ngu).ok, false);
    assert.equal(anToan.kiemTraLenh(lenh(['--lang=en']), ngu).ok, false);
    assert.equal(anToan.kiemTraLenh(lenh(['--fullscreen', '--lang=en']), ngu).ok, false, 'chỉ 1 cờ lạ cũng từ chối cả lệnh');
  });

  it('bất biến (100 lệnh ngẫu nhiên): lệnh được chấp nhận <=> MỌI cờ nằm trong danh sách của file đó', () => {
    const dsCo = ['--fullscreen', '--lang=vi', '-w', '--width=1280', '--a', '--b=1', '--vsync', '--no-intro', '--lang=en', '--x'];
    const choPhep = { 'supertuxkart.exe': dsCo.slice(0, 5), 'mindustry.exe': dsCo.slice(5) };
    const ngu = { ...nguCoBan, thamSoChoPhep: choPhep };
    let chap = 0;
    let tu = 0;
    for (let i = 0; i < 100; i++) {
      const soCo = Math.floor(Math.random() * 4);
      const thamSo = Array.from({ length: soCo }, () => dsCo[Math.floor(Math.random() * dsCo.length)]);
      const [duongDan, ten] = Math.random() < 0.5 ? [EXE, 'supertuxkart.exe'] : [EXE_KHAC, 'mindustry.exe'];
      const mong = thamSo.every((t) => choPhep[ten].includes(t));
      const r = anToan.kiemTraLenh(lenh(thamSo, duongDan), ngu);
      assert.equal(r.ok, mong, `${ten} ${JSON.stringify(thamSo)}`);
      if (r.ok) chap++; else tu++;
    }
    assert.ok(chap > 10 && tu > 10, `dữ liệu phải cho cả 2 kết quả (chấp nhận ${chap}, từ chối ${tu})`);
  });

  it('giá trị là đường dẫn / URL / địa chỉ bị từ chối KỂ CẢ khi ai đó nhét thẳng vào danh sách (không qua bộ lọc)', () => {
    const xau = ['--config=C:/Windows/System32/cmd.exe', '--url=http://evil.example/x', '--p=..\\..\\x', '--server=1.2.3.4:80', '--file=/etc/passwd', '--cfg=\\\\host\\share'];
    const ngu = { ...nguCoBan, thamSoChoPhep: { 'supertuxkart.exe': xau } };
    for (const co of xau) assert.equal(anToan.kiemTraLenh(lenh([co]), ngu).ok, false, co);
  });

  describe('docThamSoChoPhep (làm sạch danh sách agent đọc từ tệp / trung tâm nhận từ agent)', () => {
    it('giữ cờ hợp lệ, khóa viết thường; bỏ cờ nguy hiểm, giá trị đường dẫn/URL, trùng, quá 10 cờ, tên file có thư mục; rác -> {}', () => {
      const ra = anToan.docThamSoChoPhep({
        'SuperTuxKart.exe': ['--fullscreen', '--fullscreen', '--lang=vi', '--url=http://x', '--p=C:/x', '-e', '--inspect', 'x y', 5, ['a']],
        'a/b.exe': ['--ok'], '..\\c.exe': ['--ok'], 'khong-exe': ['--ok'], 'rong.exe': [], 'rac.exe': 'chuoi',
        'nhieu.exe': Array.from({ length: 30 }, (_, i) => `--f${i}`),
      });
      assert.deepEqual(Object.keys(ra).sort(), ['nhieu.exe', 'supertuxkart.exe']);
      assert.deepEqual(ra['supertuxkart.exe'], ['--fullscreen', '--lang=vi']);
      assert.equal(ra['nhieu.exe'].length, 10);
      for (const rac of [null, undefined, 5, 'x', [], [['a.exe', ['--a']]], true]) assert.deepEqual(anToan.docThamSoChoPhep(rac), {}, String(rac));
    });

    it('bất biến (100 danh sách ngẫu nhiên): kết quả luôn qua thamSoHopLe, không vượt 10 cờ/file, idempotent (làm sạch 2 lần = 1 lần)', () => {
      const mau = ['--fullscreen', '--lang=vi', '-e', '--url=http://x', '--a=C:/b', '--inspect=1', '--ok', 'x', '--a b', '--x=y,z', '--w=1280'];
      for (let i = 0; i < 100; i++) {
        const tho = {};
        for (let j = 0; j < 1 + Math.floor(Math.random() * 3); j++) {
          tho[`game${j}.exe`] = Array.from({ length: Math.floor(Math.random() * 14) }, () => mau[Math.floor(Math.random() * mau.length)]);
        }
        const ra = anToan.docThamSoChoPhep(tho);
        for (const ds of Object.values(ra)) {
          assert.ok(ds.length >= 1 && ds.length <= 10);
          assert.ok(anToan.thamSoHopLe(ds), JSON.stringify(ds));
          assert.equal(new Set(ds).size, ds.length);
        }
        assert.deepEqual(anToan.docThamSoChoPhep(ra), ra);
      }
    });
  });

  it('ghép lại / đổi khóa (--ghep) KHÔNG xóa thiết lập riêng của PC (thamSoChoPhep, thuMucGame)', async () => {
    const tep = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'cg-agent-t04-')), 'cau-hinh-may.json');
    const rieng = { thuMucGame: ['D:\\Games'], thamSoChoPhep: { 'supertuxkart.exe': ['--fullscreen'] } };
    fs.writeFileSync(tep, JSON.stringify({ trungTam: 'https://choi.vidu.vn', maMay: 7, khoa: 'k'.repeat(43), ...rieng }));
    const ma = ghep.taoMaGhep({ trungTam: 'https://choi.vidu.vn', maMay: 7, ma: 'm'.repeat(32) });
    const cauHinh = await ghep.docCauHinhKetNoi({ argv: ['--ghep', ma], env: {}, tepCauHinh: tep, doiMa: async () => 'n'.repeat(43) });
    assert.equal(cauHinh.khoa, 'n'.repeat(43));
    const tren = JSON.parse(fs.readFileSync(tep, 'utf8'));
    assert.equal(tren.khoa, 'n'.repeat(43), 'khóa mới được ghi');
    assert.deepEqual(tren.thuMucGame, rieng.thuMucGame);
    assert.deepEqual(tren.thamSoChoPhep, rieng.thamSoChoPhep);
    assert.deepEqual(Object.keys(cauHinh).sort(), ['khoa', 'maMay', 'trungTam'], 'cấu hình trả cho agent chỉ có 3 trường kết nối');
  });
});
