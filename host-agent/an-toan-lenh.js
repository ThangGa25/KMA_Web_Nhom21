// AGENT TỰ KIỂM TRA LỆNH CỦA TRUNG TÂM trước khi bật bất kỳ file nào (xem ADR-15 trong KIEN_TRUC.md).
//
// Mối đe dọa: trung tâm bị chiếm quyền (hoặc admin bị lừa) rồi gửi "phien:bat-dau" để chạy mã tùy ý trên PC máy chủ.
// Agent không tin lệnh, chỉ chạy khi TẤT CẢ đúng:
//   1. đường dẫn nằm trong KẾT QUẢ QUÉT MỚI NHẤT do chính agent tạo, và trong 1 thư mục gốc game (mặc định C:\Games + thư viện Steam),
//   2. file còn tồn tại, đuôi .exe,
//   3. KHÔNG phải trình thông dịch / công cụ hệ thống (node, python, powershell, cmd, java...) và KHÔNG nằm trong thư mục cài Node của agent
//      (kể cả khi admin đã thêm thư mục gốc rộng như Program Files: node.exe -e "<js>" là chạy mã tùy ý),
//   4. tham số: chỉ cờ dạng --ten hoặc --ten=giatri, giá trị KHÔNG chứa đường dẫn/URL/địa chỉ (không / \ :), tối đa 10, không thuộc nhóm cờ chạy mã,
//      VÀ phải nằm trong DANH SÁCH CHO PHÉP của chính file đó, lưu trên PC này (cau-hinh-may.json > thamSoChoPhep, mặc định rỗng = không tham số nào).
//      Trung tâm/web chỉ được CHỌN trong danh sách đó, không tự đặt thêm (SEC-T-02 R1: danh sách cấm không đếm hết được cờ nguy hiểm của từng game),
//   5. tên tiến trình (nếu trung tâm gửi) phải là tên 1 file .exe trong kết quả quét NẰM TRONG thư mục game của exe này.
// Đường dẫn Windows: dùng path.win32 để kết quả giống nhau dù chạy test ở hệ điều hành nào.
const path = require('path');

const w = path.win32;
const TOI_DA_THAM_SO = 10;
// Mẫu 1 cờ. Ví dụ hợp lệ: --fullscreen, --lang=vi, -w, --width=1280. Bị loại: --config=C:/x (đường dẫn), --url=http://x, --server=1.2.3.4:80 (có : / \), "a b" (dấu cách).
const MAU_CO = /^--?[A-Za-z0-9][\w.-]{0,40}(=[\w.,-]{0,60})?$/;
// Cờ chạy mã / mở cổng gỡ lỗi / chạy chương trình khác (chặn dù khớp mẫu trên). Ví dụ bị chặn: -e, --eval=1, --require=x, --inspect-brk,
// --remote-debugging-port=9222, --renderer-cmd-prefix=x, --gpu-launcher=x, --js-flags=..., --enable-features=... Cờ bình thường (--fullscreen) không khớp.
const CO_NGUY_HIEM =/^--?(e|eval|c|command|p|print|exec|require|import|loader|inspect[\w-]*|remote-debugging[\w-]*|[\w-]*cmd-prefix|gpu-launcher|utility-cmd-prefix|js-flags|user-data-dir|load-extension|enable-[\w-]*)(=|$)/i;
// Tên file (bỏ .exe) của trình thông dịch / công cụ hệ thống: node.exe, python3.exe, powershell.exe, cmd.exe, mshta.exe, java.exe, chrome.exe...
const TEN_NGUY_HIEM =/^(node|nodejs|npm|npx|python[\d.]*|pythonw[\d.]*|py|pyw|powershell|powershell_ise|pwsh|cmd|wscript|cscript|mshta|rundll32|regsvr32|msiexec|msbuild|installutil|certutil|bitsadmin|java|javaw|conhost|explorer|bash|sh|wsl|wslhost|ssh|curl|wget|ruby|perl|php|deno|bun|chrome|msedge|firefox|brave|opera|iexplore)$/i;

// Tên tiến trình được dùng với Get-Process / taskkill -> chữ, số, cách, chấm, gạch; phải bắt đầu bằng chữ/số (không phải "-Command", "..")
function tenTienTrinhHopLe(ten) {
  return typeof ten === 'string' && /^\w[\w .-]{0,99}$/.test(ten);
}

// Chuẩn hóa để so sánh: "/" -> "\", bỏ ".." / ".", không phân biệt hoa thường (Windows)
function chuanHoa(p) {
  return w.normalize(String(p).replace(/\//g, '\\')).replace(/\\+$/, '').toLowerCase();
}

function trongThuMuc(duongDan, goc) {
  return chuanHoa(duongDan).startsWith(`${chuanHoa(goc)}\\`);
}

// Trình thông dịch / công cụ hệ thống: nhận cả đường dẫn lẫn tên file
function laExeNguyHiem(duongDanHoacTen) {
  return TEN_NGUY_HIEM.test(w.parse(String(duongDanHoacTen)).name);
}

// Danh sách tham số hợp lệ? (trung tâm dùng CHUNG hàm này khi nhận lệnh gán từ admin: 2 phía không lệch nhau)
function thamSoHopLe(thamSo) {
  return Array.isArray(thamSo) && thamSo.length <= TOI_DA_THAM_SO
    && thamSo.every((t) => typeof t === 'string' && MAU_CO.test(t) && !CO_NGUY_HIEM.test(t));
}

// Tên file .exe trong danh sách cho phép: chỉ tên (không có thư mục): "supertuxkart.exe", "Game (x64).exe"
const MAU_TEN_EXE = /^\w[\w .()+'-]{0,95}\.exe$/i;
const TOI_DA_EXE_CO_DANH_SACH = 200;

// Làm sạch danh sách cho phép (agent đọc từ cau-hinh-may.json; trung tâm nhận từ agent = dữ liệu KHÔNG tin cậy nên lọc lại bằng chính hàm này).
// Dạng vào: { "supertuxkart.exe": ["--fullscreen", "--lang=vi"] }. Ra: khóa viết thường, mỗi cờ phải qua thamSoHopLe (không đường dẫn/URL,
// không cờ chạy mã), không trùng, tối đa 10 cờ/file. Mục sai bị bỏ (không ném lỗi); rác -> {}.
function docThamSoChoPhep(tho) {
  const kq = {};
  if (!tho || typeof tho !== 'object' || Array.isArray(tho)) return kq;
  for (const [ten, ds] of Object.entries(tho).slice(0, TOI_DA_EXE_CO_DANH_SACH)) {
    if (!MAU_TEN_EXE.test(ten) || !Array.isArray(ds)) continue;
    const sach = [];
    for (const co of ds) {
      if (sach.length >= TOI_DA_THAM_SO) break;
      if (typeof co === 'string' && !sach.includes(co) && thamSoHopLe([co])) sach.push(co);
    }
    if (sach.length) kq[ten.toLowerCase()] = sach;
  }
  return kq;
}

// Mọi tham số có nằm trong danh sách cho phép của file này không? (so khớp nguyên chuỗi, phân biệt hoa thường; danh sách rỗng = chỉ [] được qua)
function thamSoTrongDanhSach(thamSo, duongDanExe, danhSach) {
  const duocPhep = (danhSach && danhSach[w.basename(String(duongDanExe)).toLowerCase()]) || [];
  return thamSo.every((t) => duocPhep.includes(t));
}

// tienTrinh hợp lệ với exe này? = tên file .exe (bỏ đuôi) có trong danh sách quét, nằm trong cây thư mục của exe đã gán
function tienTrinhHopLeVoiExe(tienTrinh, duongDanExe, dsQuet) {
  if (!tenTienTrinhHopLe(tienTrinh)) return false;
  const thuMuc = w.dirname(duongDanExe);
  return dsQuet.some((p) => trongThuMuc(p, thuMuc) && !laExeNguyHiem(p) && w.parse(p).name.toLowerCase() === tienTrinh.toLowerCase());
}

// ngu = { quet: [đường dẫn], goc: [thư mục gốc], tonTai: (đường dẫn) => boolean, thuMucNode?: thư mục cài Node của agent,
//         thamSoChoPhep?: danh sách cho phép đã qua docThamSoChoPhep (thiếu = rỗng = game chạy không tham số) }
// Trả { ok: true, duongDan, thamSo, tienTrinh, thuMucGame } hoặc { ok: false, loi }
function kiemTraLenh(lenh, ngu) {
  const exe = lenh && typeof lenh === 'object' ? lenh.exe : null;
  if (!exe || typeof exe !== 'object' || Array.isArray(exe)) return { ok: false, loi: 'Trung tâm chưa gán file chạy cho game này' };
  if (typeof exe.duongDan !== 'string' || !exe.duongDan.trim() || exe.duongDan.length > 400) return { ok: false, loi: 'Đường dẫn game không hợp lệ' };
  const duongDan = chuanHoa(exe.duongDan);
  if (!duongDan.endsWith('.exe')) return { ok: false, loi: 'Chỉ được chạy file .exe' };

  if (!ngu.goc.some((g) => trongThuMuc(duongDan, g))) return { ok: false, loi: 'Đường dẫn nằm ngoài các thư mục game được phép trên máy này' };
  const khop = ngu.quet.find((p) => chuanHoa(p) === duongDan);
  if (!khop) return { ok: false, loi: 'Đường dẫn không có trong kết quả quét game của máy này. Hãy bấm "Quét lại game"' };
  const thuMucNode = ngu.thuMucNode === undefined ? w.dirname(process.execPath) : ngu.thuMucNode;
  if (laExeNguyHiem(khop) || (thuMucNode && trongThuMuc(khop, thuMucNode))) {
    return { ok: false, loi: 'Đây là chương trình hệ thống/trình thông dịch, không được phép chạy như một game' };
  }
  if (!ngu.tonTai(khop)) return { ok: false, loi: 'File game không còn trên máy này' };

  const thamSo = exe.thamSo === undefined ? [] : exe.thamSo;
  if (!thamSoHopLe(thamSo)) return { ok: false, loi: 'Tham số chạy game không hợp lệ (chỉ nhận cờ dạng --ten hoặc --ten=giatri, tối đa 10)' };
  if (!thamSoTrongDanhSach(thamSo, khop, ngu.thamSoChoPhep)) {
    return { ok: false, loi: 'Tham số chạy game không nằm trong danh sách cho phép của máy này (thêm vào thamSoChoPhep trong host-agent/cau-hinh-may.json trên PC)' };
  }

  const tenMacDinh = w.parse(khop).name;
  let tienTrinh = tenMacDinh;
  if (exe.tienTrinh !== undefined && exe.tienTrinh !== null && exe.tienTrinh !== '') {
    if (!tienTrinhHopLeVoiExe(exe.tienTrinh, khop, ngu.quet)) return { ok: false, loi: 'Tên tiến trình phải là tên một file .exe nằm trong thư mục của game này' };
    tienTrinh = exe.tienTrinh;
  }
  if (!tenTienTrinhHopLe(tienTrinh)) return { ok: false, loi: 'Tên tiến trình game không hợp lệ' };

  return { ok: true, duongDan: khop, thamSo, tienTrinh, thuMucGame: w.dirname(khop) };
}

// Kiểm tra rồi mới bật game. spawnFn được truyền vào để test thay bằng hàm giả.
function khoiChayGame(lenh, ngu, spawnFn) {
  const kq = kiemTraLenh(lenh, ngu);
  if (!kq.ok) return kq;
  const tienTrinh = spawnFn(kq.duongDan, kq.thamSo, { cwd: kq.thuMucGame, detached: true, stdio: 'ignore' });
  return { ...kq, tienTrinhCon: tienTrinh };
}

// Cài đặt phát hình do trung tâm gửi: chỉ nhận giá trị trong khoảng an toàn (bitrate đi vào dòng lệnh ffmpeg)
function doiMaHoa(maHoa) {
  const mh = maHoa && typeof maHoa === 'object' ? maHoa : {};
  const m = typeof mh.bitrate === 'string' ? /^([1-9]\d{0,2})M$/.exec(mh.bitrate) : null;
  const bitrate = m && Number(m[1]) <= 100 ? mh.bitrate : '15M';
  const fps = Number.isInteger(mh.fps) && mh.fps >= 15 && mh.fps <= 120 ? mh.fps : 60;
  return { bitrate, fps };
}

module.exports = {
  kiemTraLenh, khoiChayGame, tenTienTrinhHopLe, doiMaHoa, chuanHoa, trongThuMuc,
  laExeNguyHiem, thamSoHopLe, tienTrinhHopLeVoiExe, docThamSoChoPhep, thamSoTrongDanhSach, TOI_DA_THAM_SO,
};
