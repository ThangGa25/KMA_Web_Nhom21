// TỰ TÌM FFMPEG VÀ TỰ CHỌN BỘ NÉN HÌNH: admin/người cài máy không phải sửa JSON.
//   - ffmpeg: biến FFMPEG -> PATH -> thư mục winget (Gyan.FFmpeg).
//   - Bộ nén: thử lần lượt h264_nvenc -> h264_qsv -> h264_amf -> libx264 bằng 1 khung hình thử; cái nào chạy được thì dùng.
const nodeFs = require('fs');
const { execFile } = require('child_process');
const path = require('path');

const THU_TU_BO_NEN = ['h264_nvenc', 'h264_qsv', 'h264_amf', 'libx264'];

// Chạy ffmpeg mã hóa đúng 1 khung đen 256x256 bằng bộ nén cần thử; thành công = mã thoát 0
function thuMaHoaThat(ffmpeg, boNen) {
  return new Promise((xong) => {
    execFile(ffmpeg, ['-hide_banner', '-loglevel', 'error', '-f', 'lavfi', '-i', 'color=c=black:s=256x256:r=30', '-frames:v', '1', '-c:v', boNen, '-f', 'null', '-'],
      { windowsHide: true, timeout: 15000 }, (err) => xong(!err));
  });
}

// boNho: object dùng để nhớ kết quả theo đường dẫn ffmpeg (lần chạy sau không phải thử lại)
async function chonBoMaHoa({ ffmpeg, chay = thuMaHoaThat, boNho = {} }) {
  if (Object.prototype.hasOwnProperty.call(boNho, ffmpeg)) return boNho[ffmpeg];
  let chon = null;
  for (const boNen of THU_TU_BO_NEN) {
    if (await chay(ffmpeg, boNen)) {
      chon = boNen;
      break;
    }
  }
  boNho[ffmpeg] = chon;
  return chon;
}

function chayThuFfmpeg(duongDan) {
  return new Promise((xong) => {
    execFile(duongDan, ['-version'], { windowsHide: true, timeout: 8000 }, (err) => xong(!err));
  });
}

function docThuMucThat(d) {
  try {
    return nodeFs.readdirSync(d);
  } catch {
    return [];
  }
}

// Trả đường dẫn/ lệnh ffmpeg dùng được, hoặc null
async function timFfmpeg({ env = process.env, tonTai = nodeFs.existsSync, chayThu = chayThuFfmpeg, docThuMuc = docThuMucThat } = {}) {
  if (env.FFMPEG && tonTai(env.FFMPEG)) return env.FFMPEG;
  if (await chayThu('ffmpeg')) return 'ffmpeg';
  const w = path.win32;
  if (env.LOCALAPPDATA) {
    const goc = w.join(env.LOCALAPPDATA, 'Microsoft', 'WinGet', 'Packages');
    for (const goi of docThuMuc(goc)) {
      if (!/^Gyan\.FFmpeg/i.test(goi)) continue;
      for (const con of docThuMuc(w.join(goc, goi))) {
        const ung = w.join(goc, goi, con, 'bin', 'ffmpeg.exe');
        if (tonTai(ung)) return ung;
      }
    }
  }
  return null;
}

module.exports = { chonBoMaHoa, timFfmpeg, THU_TU_BO_NEN };
