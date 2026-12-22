// KÊNH MÁY CHỦ CHƠI GAME (namespace "/may-chu")
//
// Máy chủ kết nối bằng: { maMay: id máy, khoa: khóa bí mật, games: ['supertuxkart', ...] (mã chạy game đã cài) }
// Xác thực:
//   - CSDL chỉ lưu sha256(khóa). So sánh bằng timingSafeEqual (thời gian so sánh không phụ thuộc đúng bao nhiêu ký tự).
//   - Sai quá 10 lần / 10 phút từ 1 (IP, mã máy) -> từ chối tiếp các lần sai (chống dò khóa). Khóa ĐÚNG luôn được nhận.
//   - Sai khóa -> ghi nhật ký cảnh báo "host_sai_khoa" (REQ-12, AC-10).
// Một máy chỉ 1 kết nối: kết nối mới (đúng khóa) thay kết nối cũ.
const crypto = require('crypto');
const config = require('../config');
const db = require('../db/pool');
const mayChuOnline = require('../services/may-chu-online');
const dieuPhoi = require('../services/dieu-phoi');
const thongBao = require('../services/thong-bao');
const nhatKy = require('../services/nhat-ky');
const { LOAI_TIN_HIEU } = require('./hang-so');
const { anToan, layPhienId } = require('./an-toan');
// Luật lọc danh sách tham số cho phép dùng CHUNG với agent (host-agent/an-toan-lenh.js)
const antoan = require('../../host-agent/an-toan-lenh');

// Đếm lần sai theo (IP + mã máy). KHÓA ĐÚNG LUÔN QUA: bộ đếm chỉ làm chậm/chặn người đoán sai, không khóa máy thật
// (nếu khóa theo IP mà bỏ qua việc khóa có đúng không, kẻ ngoài chỉ cần gõ sai 10 lần là cắt được mọi máy chủ cùng IP).
const SAI_TOI_DA = 10;
const CUA_SO_SAI_MS = 10 * 60 * 1000;
const TOI_DA_MUC_DEM = 5000; // chặn Map phình vô hạn khi bị quét từ nhiều IP/mã máy
const demSai = new Map(); // `${ip}|${maMay}` -> { lan, tuLuc }

const khoaDem = (ip, maMay) => `${ip}|${String(maMay).slice(0, 20)}`;

function biChan(khoa) {
  const d = demSai.get(khoa);
  if (!d) return false;
  if (Date.now() - d.tuLuc > CUA_SO_SAI_MS) {
    demSai.delete(khoa);
    return false;
  }
  return d.lan >= SAI_TOI_DA;
}

function ghiSai(khoa) {
  const d = demSai.get(khoa);
  if (!d || Date.now() - d.tuLuc > CUA_SO_SAI_MS) {
    if (demSai.size >= TOI_DA_MUC_DEM) {
      const cu = demSai.keys().next().value; // Map giữ thứ tự thêm vào -> bỏ mục cũ nhất
      demSai.delete(cu);
    }
    demSai.set(khoa, { lan: 1, tuLuc: Date.now() });
  } else d.lan++;
}

// IP thật của máy kết nối. Đứng sau reverse proxy (TRUST_PROXY=n): lấy phần tử thứ n TỪ PHẢI của X-Forwarded-For
// (phần bên trái do client tự khai nên giả được). Không có proxy thì dùng địa chỉ TCP.
function layIp(socket) {
  const n = config.trustProxy;
  const xff = socket.handshake.headers['x-forwarded-for'];
  if (n > 0 && typeof xff === 'string') {
    const ds = xff.split(',').map((s) => s.trim()).filter(Boolean);
    if (ds.length >= n) return ds[ds.length - n].slice(0, 45);
  }
  return socket.handshake.address;
}

function loiXacThuc(thongDiep, ma) {
  const err = new Error(thongDiep);
  err.data = { ma }; // agent dựa vào mã này (không dựa vào chữ) để quyết định thoát hay thử lại
  return err;
}

function bam(chuoi) {
  return crypto.createHash('sha256').update(chuoi).digest();
}

// Kiểm tra mã máy + khóa. Trả dòng may_chu hoặc null.
async function xacThucMayChu(maMay, khoa) {
  const id = Number(maMay);
  if (!Number.isInteger(id) || id < 1 || typeof khoa !== 'string' || khoa.length < 16 || khoa.length > 200) return null;
  const may = await db.mot('SELECT id, ten, khoa_bam FROM may_chu WHERE id = ?', [id]);
  if (!may) return null;
  const dung = crypto.timingSafeEqual(bam(khoa), Buffer.from(may.khoa_bam, 'hex'));
  return dung ? may : null;
}

// Máy khai báo game đã cài (theo mã chạy) -> lưu bảng may_chu_game (chỉ game có trong thư viện)
async function capNhatGameDaCai(mayChuId, cacMaChay) {
  const maHopLe = (Array.isArray(cacMaChay) ? cacMaChay : [])
    .filter((m) => typeof m === 'string' && /^[a-z0-9-]{1,50}$/.test(m))
    .slice(0, 200);
  await db.giaoDich(async (kn) => {
    // Game admin đã gán trên web (may_chu_game_exe) luôn được giữ; chỉ dọn phần máy tự khai kiểu cũ (máy chủ trình duyệt)
    await kn.query(
      'DELETE FROM may_chu_game WHERE may_chu_id = ? AND game_id NOT IN (SELECT game_id FROM may_chu_game_exe WHERE may_chu_id = ?)',
      [mayChuId, mayChuId]
    );
    if (maHopLe.length) {
      await kn.query(
        'INSERT IGNORE INTO may_chu_game (may_chu_id, game_id) SELECT ?, id FROM game WHERE ma_chay IN (?)',
        [mayChuId, maHopLe]
      );
    }
  });
  const [dem] = await db.query('SELECT COUNT(*) AS so FROM may_chu_game WHERE may_chu_id = ?', [mayChuId]);
  return dem.so;
}

const BO_NEN = ['h264_nvenc', 'h264_qsv', 'h264_amf', 'libx264'];
const TOI_DA_EXE = 1000;
const TOI_DA_DO_DAI_DUONG_DAN = 400;
const KY_TU_CAM = /[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u2069\ufeff]/;
// Giới hạn tần suất báo kết quả quét (máy chủ bị chiếm / agent lỗi không được làm ngập CSDL)
const TOI_DA_HANG_QUET = 20;     // phần đang chờ xử lý tuần tự
const TOI_DA_LAN_QUET_PHUT = 30; // số lần BẮT ĐẦU quét mới / phút / máy
const TOI_DA_PHAN_MOI_LAN = 25;  // số phần tối đa của 1 lần quét (25 x ~48 KB đủ cho 1000 đường dẫn nhiều lần)

// Dữ liệu agent gửi là dữ liệu không tin cậy: chỉ giữ chuỗi .exe hợp lệ, không ký tự điều khiển, không trùng (không phân biệt hoa/thường)
function locDuongDanQuet(ds) {
  if (!Array.isArray(ds)) return [];
  const daCo = new Set();
  const kq = [];
  for (const p of ds) {
    if (kq.length >= TOI_DA_EXE) break;
    if (typeof p !== 'string' || !p || p.length > TOI_DA_DO_DAI_DUONG_DAN) continue;
    // Loại ký tự điều khiển, bidi (đảo chiều chữ: giả đuôi file) và ký tự rộng 0 (giả tên trùng khít)
    if (!/\.exe$/i.test(p) || KY_TU_CAM.test(p)) continue;
    const khoa = p.toLowerCase();
    if (daCo.has(khoa)) continue;
    daCo.add(khoa);
    kq.push(p);
  }
  return kq;
}

function ganMayChu(io) {
  const kenh = io.of('/may-chu');

  kenh.use(async (socket, next) => {
    const ip = layIp(socket);
    const { maMay, khoa } = socket.handshake.auth || {};
    const kd = khoaDem(ip, maMay);
    try {
      const may = await xacThucMayChu(maMay, khoa);
      if (!may) {
        // Khóa sai: đang bị chặn thì từ chối thẳng (không tốn truy vấn ghi nhật ký); chưa thì đếm thêm 1 lần sai
        if (biChan(kd)) return next(loiXacThuc('Sai khóa quá nhiều lần, thử lại sau 10 phút', 'BI_CHAN'));
        ghiSai(kd);
        await nhatKy.ghi('host_sai_khoa', { mucDo: 'canh_bao', ip, chiTiet: { maMay: String(maMay).slice(0, 20) } });
        return next(loiXacThuc('Sai mã máy hoặc khóa máy chủ', 'SAI_KHOA'));
      }
      demSai.delete(kd); // khóa đúng -> xóa bộ đếm của (IP, máy) này
      socket.data.mayChu = { id: may.id, ten: may.ten };
      next();
    } catch (err) {
      console.error('[Máy chủ] Lỗi xác thực:', err.message);
      next(new Error('Lỗi hệ thống'));
    }
  });

  kenh.on('connection', (socket) => {
    const { id, ten } = socket.data.mayChu;
    // Kết nối cũ của cùng máy (nếu còn) -> ngắt, kết nối mới thay thế
    const cu = mayChuOnline.layThongTin(id);
    if (cu && cu.socketId !== socket.id) {
      const socketCu = kenh.sockets.get(cu.socketId);
      if (socketCu) socketCu.disconnect(true);
    }
    socket.join(`mc:${id}`);
    mayChuOnline.them(id, socket.id, ten);

    // Đăng ký các sự kiện NGAY (trước mọi await) để không lỡ tin nào. Tất cả đi qua anToan() (xem an-toan.js).

    // Máy báo tiến độ phiên: { phienId, trangThai: 'dang_choi' | 'loi', loi }
    socket.on('phien:trang-thai', anToan('phien:trang-thai', async (duLieu) => {
      const pid = layPhienId(duLieu);
      if (pid) await dieuPhoi.mayChuBao(id, { ...duLieu, phienId: pid });
    }));

    // Máy gửi offer / ICE cho người chơi: chỉ phiên của chính máy này, chỉ tới tab đang điều khiển
    socket.on('tin-hieu', anToan('tin-hieu', async (duLieu) => {
      const pid = layPhienId(duLieu);
      if (!pid || !LOAI_TIN_HIEU.includes(duLieu.loai)) return;
      const p = await dieuPhoi.docPhien(pid);
      if (!p || p.may_chu_id !== id || !['dang_khoi_dong', 'dang_choi'].includes(p.trang_thai)) return;
      const socketNguoiChoi = dieuPhoi.socketDieuKhien(pid);
      if (socketNguoiChoi) thongBao.guiSocket(socketNguoiChoi, 'tin-hieu', { phienId: pid, loai: duLieu.loai, duLieu: duLieu.duLieu });
    }));

    // Agent báo danh sách .exe vừa quét: { exes: [đường dẫn], maHoa: 'h264_nvenc'|..., coFfmpeg }. Thay toàn bộ lần quét trước.
    // Các phần của 1 lần quét đến liên tiếp -> xử lý TUẦN TỰ (nếu chạy chồng nhau, phần sau có thể bị phần đầu xóa mất)
    let hangQuet = Promise.resolve();
    let dangCho = 0;
    let phanTrongLan = 0;
    const thoiDiemBatDau = []; // mốc thời gian các lần bắt đầu quét trong 1 phút gần nhất
    socket.on('quet:ket-qua', anToan('quet:ket-qua', (duLieu, traLoi) => {
      const tiep = !!duLieu && duLieu.tiepTuc === true;
      if (!tiep) {
        const bay = Date.now() - 60 * 1000;
        while (thoiDiemBatDau.length && thoiDiemBatDau[0] < bay) thoiDiemBatDau.shift();
        if (thoiDiemBatDau.length >= TOI_DA_LAN_QUET_PHUT) return traLoi({ ok: false, loi: 'Báo kết quả quét quá nhanh' });
        thoiDiemBatDau.push(Date.now());
        phanTrongLan = 1;
      } else if (++phanTrongLan > TOI_DA_PHAN_MOI_LAN) {
        return traLoi({ ok: false, loi: 'Một lần quét có quá nhiều phần' });
      }
      if (dangCho >= TOI_DA_HANG_QUET) return traLoi({ ok: false, loi: 'Máy chủ đang bận xử lý kết quả quét' });
      dangCho++;
      const viec = hangQuet.then(() => luuKetQuaQuet(duLieu, traLoi));
      hangQuet = viec.catch(() => {}).then(() => { dangCho--; });
      return viec;
    }));
    const luuKetQuaQuet = async (duLieu, traLoi) => {
      // Tin nhắn socket tối đa 64 KB -> agent chia kết quả quét thành nhiều phần; phần đầu thay lần quét cũ, phần sau (tiepTuc) cộng thêm
      const tiep = duLieu.tiepTuc === true;
      const maHoa = BO_NEN.includes(duLieu.maHoa) ? duLieu.maHoa : null;
      const exes = locDuongDanQuet(duLieu.exes);
      const agentBaoCat = duLieu.biCat === true;
      const soExe = await db.giaoDich(async (kn) => {
        if (!tiep) {
          await kn.query('DELETE FROM may_chu_exe WHERE may_chu_id = ?', [id]);
          // Danh sách tham số cho phép nằm trên PC (cau-hinh-may.json); trung tâm chỉ lưu bản đã lọc để admin CHỌN trong đó (SEC-T-02 R1)
          const choPhep = JSON.stringify(antoan.docThamSoChoPhep(duLieu.thamSoChoPhep));
          await kn.query('UPDATE may_chu SET ma_hoa = ?, quet_luc = NOW(), quet_bi_cat = 0, tham_so_cho_phep = ? WHERE id = ?',
            [maHoa, choPhep === '{}' ? null : choPhep, id]);
        }
        const [[{ so }]] = await kn.query('SELECT COUNT(*) AS so FROM may_chu_exe WHERE may_chu_id = ?', [id]);
        const them = exes.slice(0, Math.max(0, TOI_DA_EXE - so));
        // IGNORE: đường dẫn trùng (UNIQUE, không phân biệt hoa/thường) bị bỏ qua thay vì làm hỏng cả phần
        if (them.length) await kn.query('INSERT IGNORE INTO may_chu_exe (may_chu_id, duong_dan) VALUES ?', [them.map((p) => [id, p])]);
        const [[{ tong }]] = await kn.query('SELECT COUNT(*) AS tong FROM may_chu_exe WHERE may_chu_id = ?', [id]);
        // Báo "danh sách chưa đủ" khi agent nói đã cắt, hoặc đã chạm trần 1000 (không biết còn file nào bị bỏ ngoài không)
        if (agentBaoCat || tong >= TOI_DA_EXE) await kn.query('UPDATE may_chu SET quet_bi_cat = 1 WHERE id = ?', [id]);
        return tong;
      });
      thongBao.guiAdmin('admin:may-chu', { id, quet: true });
      traLoi({ ok: true, soExe });
      // Máy vừa báo xong bộ nén + danh sách file: người đang chờ game của máy này có thể được cấp ngay (RV M-3)
      await dieuPhoi.capMay();
    };

    socket.on('disconnect', anToan('disconnect', async () => {
      // Chỉ xử lý nếu đây vẫn là kết nối hiện tại của máy (không phải kết nối cũ vừa bị thay)
      if (mayChuOnline.layThongTin(id)?.socketId !== socket.id) return;
      mayChuOnline.bo(id, socket.id);
      console.log(`[Máy chủ] "${ten}" offline`);
      await nhatKy.ghi('host_mat_ket_noi', { mucDo: 'canh_bao', chiTiet: { mayChu: ten } });
      thongBao.guiAdmin('admin:may-chu', { id, online: false });
      await dieuPhoi.mayChuMatKetNoi(id);
    }));

    // Việc cần CSDL: lưu game đã cài, ghi log, chào máy, thử cấp máy cho hàng chờ
    anToan('connection', async () => {
      const soGame = await capNhatGameDaCai(id, socket.handshake.auth.games);
      const ip = layIp(socket); // đúng số bước proxy tin cậy, không phải địa chỉ proxy / địa chỉ client tự khai (SEC-T-02 R3)
      await db.query('UPDATE may_chu SET online_cuoi = NOW(), dia_chi_ip = ? WHERE id = ?', [ip, id]);
      await nhatKy.ghi('host_ket_noi', { ip, chiTiet: { mayChu: ten, soGame } });
      console.log(`[Máy chủ] "${ten}" online, ${soGame} game`);
      socket.emit('chao', { id, ten, soGame });
      thongBao.guiAdmin('admin:may-chu', { id, online: true });
      await dieuPhoi.capMay();
    })();
  });
}

module.exports = { ganMayChu, xacThucMayChu, capNhatGameDaCai };