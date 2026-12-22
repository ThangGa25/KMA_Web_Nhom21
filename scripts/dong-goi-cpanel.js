// ĐÓNG GÓI ĐỂ ĐƯA LÊN cPanel: npm run dong-goi  ->  dist/cloud-gaming-cpanel.zip
// Chỉ lấy những gì server cần để chạy (danh sách TRẮNG) rồi loại thêm mọi thứ nhạy cảm/nặng (danh sách ĐEN).
// Không có node_modules (cPanel tự "NPM Install"), không có tests, docs/dieu-hanh, .env, certs, sao-luu, uploads.
// Không dùng thư viện ngoài: tự ghi file zip bằng zlib của Node (chạy được trên Windows/macOS/Linux).
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const GOC = path.join(__dirname, '..');
const LAY = ['app.js', 'package.json', 'package-lock.json', '.env.example', 'README.md', 'src', 'public', 'host-agent', 'scripts', 'docs/ban-giao'];
const LOAI_THU_MUC = new Set(['node_modules', 'tests', 'certs', 'sao-luu', '_sao_luu', 'uploads', 'dist', 'test-results', 'playwright-report', '.git', '.claude', '.ai', '.agents', 'data']);
const LOAI_FILE = [/(^|\/)\.env($|\.(?!example$))/, /cau-hinh-may\.json$/, /\.(pem|key|crt|log|sqlite|sqlite3|db)$/i, /(^|\/)(Thumbs\.db|\.DS_Store)$/];

function biLoai(tuongDoi) {
  if (tuongDoi.startsWith('docs/dieu-hanh/')) return true;
  if (tuongDoi.split('/').some((phan) => LOAI_THU_MUC.has(phan))) return true;
  return LOAI_FILE.some((re) => re.test(tuongDoi));
}

function duyet(tuongDoi, ra) {
  const day = path.join(GOC, tuongDoi);
  if (!fs.existsSync(day) || biLoai(tuongDoi)) return;
  if (fs.statSync(day).isDirectory()) {
    for (const ten of fs.readdirSync(day).sort()) duyet(`${tuongDoi}/${ten}`, ra);
  } else ra.push(tuongDoi);
}

function lietKeFile() {
  const ra = [];
  for (const muc of LAY) duyet(muc, ra);
  return ra;
}

const BANG_CRC = (() => {
  const b = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    b[n] = c >>> 0;
  }
  return b;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = BANG_CRC[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

// Ghi zip (deflate, tên UTF-8, dấu '/' làm phân cách để giải nén được trên Linux của cPanel)
function taoZip(duongRa) {
  const ds = lietKeFile();
  const phan = [];
  const thuMucTrungTam = [];
  let viTri = 0;
  for (const ten of ds) {
    const goc = fs.readFileSync(path.join(GOC, ten));
    const nen = zlib.deflateRawSync(goc);
    const tenBuf = Buffer.from(ten, 'utf8');
    const crc = crc32(goc);
    const dau = Buffer.alloc(30);
    dau.writeUInt32LE(0x04034b50, 0); dau.writeUInt16LE(20, 4); dau.writeUInt16LE(0x0800, 6); dau.writeUInt16LE(8, 8);
    dau.writeUInt16LE(0, 10); dau.writeUInt16LE(0x21, 12); // giờ 00:00, ngày 1980-01-01
    dau.writeUInt32LE(crc, 14); dau.writeUInt32LE(nen.length, 18); dau.writeUInt32LE(goc.length, 22); dau.writeUInt16LE(tenBuf.length, 26);
    const tt = Buffer.alloc(46);
    tt.writeUInt32LE(0x02014b50, 0); tt.writeUInt16LE(20, 4); tt.writeUInt16LE(20, 6); tt.writeUInt16LE(0x0800, 8); tt.writeUInt16LE(8, 10);
    tt.writeUInt16LE(0, 12); tt.writeUInt16LE(0x21, 14); tt.writeUInt32LE(crc, 16); tt.writeUInt32LE(nen.length, 20);
    tt.writeUInt32LE(goc.length, 24); tt.writeUInt16LE(tenBuf.length, 28); tt.writeUInt32LE(viTri, 42);
    thuMucTrungTam.push(tt, tenBuf);
    phan.push(dau, tenBuf, nen);
    viTri += 30 + tenBuf.length + nen.length;
  }
  const tm = Buffer.concat(thuMucTrungTam);
  const cuoi = Buffer.alloc(22);
  cuoi.writeUInt32LE(0x06054b50, 0); cuoi.writeUInt16LE(ds.length, 8); cuoi.writeUInt16LE(ds.length, 10);
  cuoi.writeUInt32LE(tm.length, 12); cuoi.writeUInt32LE(viTri, 16);
  fs.mkdirSync(path.dirname(duongRa), { recursive: true });
  fs.writeFileSync(duongRa, Buffer.concat([...phan, tm, cuoi]));
  return { soFile: ds.length, byte: viTri + tm.length + 22 };
}

if (require.main === module) {
  const ra = path.join(GOC, 'dist', 'cloud-gaming-cpanel.zip');
  const { soFile, byte } = taoZip(ra);
  console.log(`Đã tạo ${path.relative(GOC, ra)}: ${soFile} file, ${(byte / 1024).toFixed(0)} KB`);
  console.log('Bước tiếp theo: làm theo docs/ban-giao/HUONG_DAN_DEPLOY_CPANEL.md');
}

module.exports = { lietKeFile, taoZip, biLoai };
