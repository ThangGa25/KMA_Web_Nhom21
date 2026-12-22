// QUÉT GAME TRÊN PC: tìm file .exe trong các thư mục gốc được phép, tối đa 4 cấp thư mục, tối đa 1000 mục.
// Kết quả gửi lên trung tâm để admin chọn "game nào chạy bằng file nào". Đồng thời là DANH SÁCH TRẮNG:
// agent chỉ bật file có trong lần quét mới nhất (xem an-toan-lenh.js).
const nodeFs = require('fs');
const path = require('path');
const { laExeNguyHiem } = require('./an-toan-lenh');

const w = path.win32;
const DO_SAU_TOI_DA = 4;
const SO_MUC_TOI_DA = 1000;
const DO_DAI_TOI_DA = 400; // khớp cột duong_dan trong CSDL

// Bỏ trình gỡ cài đặt, trình cài đặt, báo lỗi, gói chạy kèm... (không phải file để chơi game)
const TEN_BO_QUA = /(unins|uninstall|setup|install|crash|redist|dxwebsetup|dotnet|helper|updater|vcredist|vc_redist|ue4prereq|prereq)/i;
// Thư mục hệ thống/rác: không đi vào (Program Files rất lớn, quét hết sẽ chậm và toàn phần mềm không phải game)
const THU_MUC_BO_QUA = /^(windows|windowsapps|\$recycle\.bin|system volume information|common files|_commonredist|redist|node_modules|microsoft.*|windows.*|internet explorer|dotnet)$/i;

function quetGame({ goc, fs = nodeFs, doSau = DO_SAU_TOI_DA, toiDa = SO_MUC_TOI_DA }) {
  const ketQua = [];
  const daThay = new Set();
  let biCat = false;

  function duyet(thuMuc, cap) {
    if (biCat) return;
    let muc;
    try {
      muc = fs.readdirSync(thuMuc, { withFileTypes: true });
    } catch {
      return; // không tồn tại / không có quyền -> bỏ qua
    }
    // Đi file trước rồi mới vào thư mục con: exe nằm gần gốc được ưu tiên khi bị cắt ở 1000
    for (const m of muc) {
      if (!m.isFile() || !/\.exe$/i.test(m.name) || TEN_BO_QUA.test(m.name) || laExeNguyHiem(m.name)) continue;
      const day = w.join(thuMuc, m.name);
      if (day.length > DO_DAI_TOI_DA) continue;
      const khoa = day.toLowerCase();
      if (daThay.has(khoa)) continue;
      if (ketQua.length >= toiDa) {
        biCat = true;
        return;
      }
      daThay.add(khoa);
      ketQua.push(day);
    }
    if (cap >= doSau) return;
    for (const m of muc) {
      if (m.isDirectory() && !THU_MUC_BO_QUA.test(m.name)) duyet(w.join(thuMuc, m.name), cap + 1);
    }
  }

  for (const g of goc) duyet(g, 0);
  return { exes: ketQua, biCat };
}

// Socket.IO của trung tâm giới hạn 64 KB / tin nhắn -> chia kết quả quét thành nhiều phần, mỗi phần < 48 KB (dư chỗ cho các trường kèm theo).
// Phần đầu gửi bình thường (trung tâm thay lần quét cũ), các phần sau gửi kèm tiepTuc: true (trung tâm cộng thêm).
function chiaPhan(exes, toiDaByte = 48 * 1024) {
  const phan = [];
  let hienTai = [];
  let byte = 256; // chừa chỗ cho phần bọc ngoài { exes, tiepTuc, maHoa, coFfmpeg }
  for (const p of exes) {
    const kichThuoc = JSON.stringify(p).length + 1;
    if (hienTai.length && byte + kichThuoc > toiDaByte) {
      phan.push(hienTai);
      hienTai = [];
      byte = 256;
    }
    hienTai.push(p);
    byte += kichThuoc;
  }
  phan.push(hienTai);
  return phan;
}

// Các thư viện Steam của máy (mỗi ổ có thể có 1 thư viện riêng) từ <Steam>\steamapps\libraryfolders.vdf.
// Chỉ nhận đường dẫn tuyệt đối dạng ổ đĩa (bỏ đường dẫn tương đối / UNC). Đọc lỗi -> [] (agent vẫn có thư mục Steam mặc định).
function docThuVienSteam(thuMucSteam, fs = nodeFs) {
  let noiDung;
  try {
    noiDung = fs.readFileSync(w.join(thuMucSteam, 'steamapps', 'libraryfolders.vdf'), 'utf8');
  } catch {
    return [];
  }
  const kq = [];
  const daCo = new Set();
  const goc = [thuMucSteam, ...[...String(noiDung).matchAll(/"path"\s+"([^"\r\n]+)"/gi)].map((m) => m[1].replace(/\\\\/g, '\\'))];
  for (const g of goc) {
    if (!/^[A-Za-z]:\\/.test(g)) continue;
    const day = `${g.replace(/[\\/]+$/, '')}\\steamapps\\common`;
    if (daCo.has(day.toLowerCase())) continue;
    daCo.add(day.toLowerCase());
    kq.push(day);
  }
  return kq;
}

// Thư mục gốc mặc định = C:\Games + thư viện Steam. KHÔNG gồm Program Files (nơi có node.exe, 7z.exe, trình duyệt...: SEC H1).
// Muốn quét thêm thư mục khác: ghi "thuMucGame" vào host-agent/cau-hinh-may.json trên chính PC đó (trung tâm không can thiệp được).
// thuMucSteam = thư mục cài Steam (registry); thuVienSteam = các thư mục ...\steamapps\common đọc từ libraryfolders.vdf
function thuMucGocMacDinh(env = process.env, { thuMucSteam = null, thuVienSteam = [] } = {}) {
  const ds = ['C:\\Games'];
  const them = (p) => { if (p && /^[A-Za-z]:\\/.test(p) && !ds.some((x) => x.toLowerCase() === p.toLowerCase())) ds.push(p); };
  for (const g of [thuMucSteam, env['ProgramFiles(x86)'] && `${env['ProgramFiles(x86)']}\\Steam`, 'C:\\Program Files (x86)\\Steam']) {
    if (g) them(`${g.replace(/[\\/]+$/, '')}\\steamapps\\common`);
  }
  for (const g of thuVienSteam) them(g);
  return ds;
}

module.exports = { quetGame, chiaPhan, docThuVienSteam, thuMucGocMacDinh, SO_MUC_TOI_DA, DO_SAU_TOI_DA };
