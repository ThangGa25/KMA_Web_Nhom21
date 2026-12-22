// MÃ GHÉP: admin bấm "Thêm máy" trên web -> nhận 1 chuỗi (base64url của { trungTam, maMay, ma }).
// `ma` là MÃ DÙNG 1 LẦN (hết hạn sau 15 phút), KHÔNG chứa khóa bí mật. Trên PC máy chủ:
//   npm run host-agent -- --ghep <mã>
// Agent đổi mã lấy khóa thật qua POST /api/may-chu/doi-ma-ghep (đúng 1 lần), rồi ghi cấu hình cục bộ (cau-hinh-may.json,
// không đưa lên Git). Mã bị lộ (lịch sử PowerShell, clipboard, màn chiếu) sau khi đã dùng hoặc quá hạn thì vô dụng.
// Biến TRUNG_TAM / MA_MAY / KHOA_MAY trong .env (đủ cả 3) vẫn dùng được để ghi đè.
const fs = require('fs');
const path = require('path');

const TEP_MAC_DINH = path.join(__dirname, 'cau-hinh-may.json');
const TOI_DA_DO_DAI_MA = 2000;

class LoiGhep extends Error {}

// Khóa bí mật chỉ được đi qua https; http chỉ chấp nhận khi trung tâm ở chính máy này hoặc trong mạng LAN riêng.
function laDiaChiNoiBo(hostname) {
  if (hostname === 'localhost' || hostname === '[::1]') return true;
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(hostname);
  if (!m) return false;
  const [a, b] = [Number(m[1]), Number(m[2])];
  if (m.slice(1).some((x) => Number(x) > 255)) return false;
  return a === 127 || a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 169 && b === 254);
}

function kiemTraKenh(trungTam) {
  let url;
  try {
    url = new URL(trungTam);
  } catch {
    throw new LoiGhep('Địa chỉ trung tâm không hợp lệ.');
  }
  if (url.protocol === 'https:') return;
  if (url.protocol === 'http:' && laDiaChiNoiBo(url.hostname)) return;
  throw new LoiGhep('Địa chỉ trung tâm phải dùng https (http chỉ được khi trung tâm ở cùng máy hoặc trong mạng LAN riêng), vì khóa bí mật của máy đi qua đường này.');
}

function giaiMaGhep(ma) {
  if (typeof ma !== 'string' || !ma.trim()) throw new LoiGhep('Mã ghép bị trống. Hãy chép đủ mã ở trang Quản trị > Máy chủ.');
  const chuoi = ma.trim();
  if (chuoi.length > TOI_DA_DO_DAI_MA || !/^[A-Za-z0-9_-]+$/.test(chuoi)) throw new LoiGhep('Mã ghép không đúng định dạng. Hãy chép lại đầy đủ mã ở trang Quản trị > Máy chủ.');
  let doiTuong;
  try {
    doiTuong = JSON.parse(Buffer.from(chuoi, 'base64url').toString('utf8'));
  } catch {
    throw new LoiGhep('Mã ghép bị hỏng hoặc chép thiếu. Hãy chép lại đầy đủ mã ở trang Quản trị > Máy chủ.');
  }
  if (!doiTuong || typeof doiTuong !== 'object' || Array.isArray(doiTuong)) throw new LoiGhep('Mã ghép không đúng định dạng.');
  const { trungTam, maMay, ma: maMotLan } = doiTuong;
  if (typeof trungTam !== 'string' || !/^https?:\/\/[^\s/]+(\/.*)?$/i.test(trungTam)) throw new LoiGhep('Mã ghép thiếu hoặc sai địa chỉ trung tâm.');
  if (!Number.isSafeInteger(maMay) || maMay < 1) throw new LoiGhep('Mã ghép thiếu hoặc sai mã máy.');
  if (typeof maMotLan !== 'string' || !/^[A-Za-z0-9_-]{20,100}$/.test(maMotLan)) throw new LoiGhep('Mã ghép thiếu hoặc sai mã dùng một lần.');
  const sach = trungTam.replace(/\/+$/, '');
  try {
    kiemTraKenh(sach);
  } catch (e) {
    throw new LoiGhep(`Mã ghép bị từ chối: ${e.message}`);
  }
  return { trungTam: sach, maMay, ma: maMotLan };
}

// Dùng cho test và tài liệu; phía trung tâm tự tạo cùng định dạng (src/services/ma-ghep.js)
function taoMaGhep({ trungTam, maMay, ma }) {
  return Buffer.from(JSON.stringify({ trungTam, maMay, ma })).toString('base64url');
}

// Đổi mã dùng 1 lần lấy khóa thật. Trả khóa; lỗi -> LoiGhep (tiếng Việt)
async function doiMaThat(trungTam, maMay, ma) {
  let res;
  try {
    res = await fetch(`${trungTam}/api/may-chu/doi-ma-ghep`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ maMay, ma }),
      signal: AbortSignal.timeout(15000),
    });
  } catch (err) {
    throw new LoiGhep(`Không kết nối được trung tâm ${trungTam} để đổi mã ghép (${err.cause?.code || err.message}).`);
  }
  let body = null;
  try { body = await res.json(); } catch { /* không phải JSON */ }
  if (!res.ok || !body || typeof body.khoa !== 'string') throw new LoiGhep(`Mã ghép bị từ chối: ${(body && body.loi) || `HTTP ${res.status}`}`);
  return body.khoa;
}

function layThamSoGhep(argv) {
  const i = argv.indexOf('--ghep');
  return i === -1 ? null : argv[i + 1];
}

function docTep(tep) {
  try {
    return JSON.parse(fs.readFileSync(tep, 'utf8'));
  } catch {
    return null;
  }
}

function chuanCauHinh(c) {
  if (!c || typeof c !== 'object' || typeof c.trungTam !== 'string' || !Number.isSafeInteger(c.maMay) || c.maMay < 1
    || typeof c.khoa !== 'string' || c.khoa.length < 16 || c.khoa.length > 200) throw new LoiGhep('Cấu hình ghép máy bị hỏng. Hãy ghép lại bằng: npm run host-agent -- --ghep <mã ghép>');
  const trungTam = c.trungTam.replace(/\/+$/, '');
  kiemTraKenh(trungTam);
  return { trungTam, maMay: c.maMay, khoa: c.khoa };
}

// Thứ tự: --ghep (đổi mã, ghi tệp) > .env đầy đủ (TRUNG_TAM + MA_MAY + KHOA_MAY) > tệp đã ghép trước đó
async function docCauHinhKetNoi({ argv = [], env = {}, tepCauHinh = TEP_MAC_DINH, doiMa = doiMaThat } = {}) {
  const maGhep = layThamSoGhep(argv);
  if (maGhep !== null) {
    const { trungTam, maMay, ma } = giaiMaGhep(maGhep); // hỏng thì ném lỗi TRƯỚC khi đụng tới cấu hình đang dùng được
    // Không tự ý đổi sang trung tâm/máy khác (dán nhầm mã của người lạ): phải nói rõ bằng --ghi-de
    const hienCo = docTep(tepCauHinh);
    if (hienCo && (hienCo.trungTam !== trungTam || hienCo.maMay !== maMay) && !argv.includes('--ghi-de')) {
      throw new LoiGhep(`Máy này đang ghép với ${hienCo.trungTam} (máy #${hienCo.maMay}). Mã ghép này thuộc trung tâm ${trungTam} (máy #${maMay}). Nếu đúng là muốn đổi, chạy lại và thêm --ghi-de.`);
    }
    const khoa = await doiMa(trungTam, maMay, ma);
    const cauHinh = chuanCauHinh({ trungTam, maMay, khoa });
    // Giữ lại thiết lập riêng của PC (thuMucGame, thamSoChoPhep...): ghép lại / đổi khóa không được xóa chúng
    const rieng = hienCo && typeof hienCo === 'object' && !Array.isArray(hienCo) ? hienCo : {};
    fs.writeFileSync(tepCauHinh, `${JSON.stringify({ ...rieng, ...cauHinh }, null, 2)}\n`, { mode: 0o600 });
    return cauHinh;
  }
  if (env.TRUNG_TAM && env.MA_MAY && env.KHOA_MAY) {
    return chuanCauHinh({ trungTam: String(env.TRUNG_TAM), maMay: Number(env.MA_MAY), khoa: env.KHOA_MAY });
  }
  const tep = docTep(tepCauHinh);
  if (tep) return chuanCauHinh(tep);
  throw new LoiGhep('Máy này chưa được ghép với trung tâm. Vào trang Quản trị > Máy chủ, thêm máy rồi chạy lệnh: npm run host-agent -- --ghep <mã ghép>');
}

// Dữ liệu xác thực gửi trung tâm khi kết nối. Danh sách game do admin gán trên web, không khai ở đây nữa.
function taoAuth({ maMay, khoa }) {
  return { maMay, khoa, games: [] };
}

module.exports = { LoiGhep, giaiMaGhep, taoMaGhep, kiemTraKenh, doiMaThat, docCauHinhKetNoi, taoAuth, TEP_MAC_DINH };
