// Kiểm thử HỒI QUY cho các lỗi do reviewer độc lập (rv, sec) tìm ra – mỗi bài khóa đúng 1 lỗi để nó không quay lại.
//   sec H-1 / rv H-1 : tin Socket.IO rác làm sập server
//   rv H-2           : người đã bỏ đi vẫn giữ máy tới hết thời gian khởi động
//   rv MEDIUM        : admin kết thúc phiên chưa từng chơi bị lưu 'ket_thuc' thay vì 'huy'
//   sec M-1          : cổng thanh toán mô phỏng phải tắt được (mặc định tắt ở production)
//   sec H-2          : production không chấp nhận khóa máy demo công khai
//   sec LOW          : khóa tài khoản phải ngắt luôn các tab đang mở
const { describe, it, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('child_process');
const path = require('path');
const mt = require('./helpers/moi-truong');
const { ketNoiMayChu, ketNoiNguoiDung, goi } = require('./helpers/may-chu-gia');

const KHOA_DEMO = 'khoa-may-demo-kiem-thu-0123456789';
const cho = (ms) => new Promise((r) => setTimeout(r, ms));
let db;
let dieuPhoi;
let idGameDemo;
const cacSocket = [];
const loiChuaBat = [];
const ghiLoiChuaBat = (err) => loiChuaBat.push(err);

describe('Hồi quy sau review', () => {
  before(async () => {
    await mt.batDau();
    db = require('../src/db/pool');
    dieuPhoi = require('../src/services/dieu-phoi');
    idGameDemo = (await db.mot("SELECT id FROM game WHERE ma_chay = 'demo-ne-thien-thach'")).id;
    process.on('unhandledRejection', ghiLoiChuaBat);
  });
  after(async () => {
    process.off('unhandledRejection', ghiLoiChuaBat);
    cacSocket.forEach((s) => s.disconnect());
    await mt.ketThuc();
  });
  beforeEach(async () => {
    cacSocket.splice(0).forEach((s) => s.disconnect());
    await cho(150);
    await dieuPhoi.doiCapMayXong();
    await db.query("UPDATE phien_choi SET trang_thai = 'huy' WHERE trang_thai IN ('cho_may','dang_khoi_dong','dang_choi')");
  });

  it('H-1: tin socket rác (null, chữ thay số, mảng) từ người chơi và máy chủ KHÔNG làm sập server', async () => {
    const nc = await mt.taoNguoiChoi(600);
    const nguoi = await ketNoiNguoiDung(mt.layDiaChi(), nc.token);
    const may = await ketNoiMayChu(mt.layDiaChi(), { maMay: 1, khoa: KHOA_DEMO, games: ['demo-ne-thien-thach'] });
    cacSocket.push(nguoi.socket, may.socket);

    nguoi.socket.emit('tin-hieu', null);
    nguoi.socket.emit('tin-hieu', { phienId: 'abc', loai: 'answer' });
    nguoi.socket.emit('phien:vao', null);
    const traLoi = await goi(nguoi.socket, 'phien:vao', { phienId: [1] });
    may.socket.emit('tin-hieu', { phienId: 'abc', loai: 'offer', duLieu: {} });
    may.socket.emit('tin-hieu', null);
    may.socket.emit('phien:trang-thai', null);
    may.socket.emit('phien:trang-thai', { phienId: 'NaN', trangThai: 'dang_choi' });
    await cho(500);

    assert.equal(traLoi.ok, false);
    assert.equal(traLoi.loi, 'Mã phiên không hợp lệ');
    assert.deepEqual(loiChuaBat, [], `có lỗi không ai bắt: ${loiChuaBat.map((e) => e && e.message)}`);
    assert.equal((await mt.api().get('/api/suc-khoe')).status, 200);
    // Socket vẫn dùng được bình thường sau khi nhận rác
    assert.equal(nguoi.socket.connected, true);
    assert.equal(may.socket.connected, true);
  });

  it('H-1: lỗi hệ thống trong sự kiện socket không lộ chi tiết CSDL cho client', async () => {
    const { thongBaoLoi } = require('../src/sockets/an-toan');
    const { LoiHttp } = require('../src/utils/loi-http');
    assert.equal(thongBaoLoi(new Error("Unknown column 'NaN' in 'where clause'")), 'Lỗi hệ thống, vui lòng thử lại');
    assert.equal(thongBaoLoi(new LoiHttp(409, 'Phiên đã kết thúc')), 'Phiên đã kết thúc');
  });

  it('rv H-2: được cấp máy > 30 giây, không tab nào vào phiên và người chơi không mở trang -> hủy, máy về người chờ kế', async () => {
    const may = await ketNoiMayChu(mt.layDiaChi(), { maMay: 1, khoa: KHOA_DEMO, games: ['demo-ne-thien-thach'] });
    cacSocket.push(may.socket);
    const boDi = await mt.taoNguoiChoi(600);   // bấm Chơi rồi đóng tab (không có socket)
    const ra = await mt.api().post('/api/phien').set('Authorization', `Bearer ${boDi.token}`).send({ gameId: idGameDemo });
    assert.equal(ra.body.phien.trangThai, 'dang_khoi_dong');
    const conO = await mt.taoNguoiChoi(600);   // người chờ thật, đang mở trang
    const nguoi = await ketNoiNguoiDung(mt.layDiaChi(), conO.token);
    cacSocket.push(nguoi.socket);
    const rb = await mt.api().post('/api/phien').set('Authorization', `Bearer ${conO.token}`).send({ gameId: idGameDemo });
    assert.equal(rb.body.phien.trangThai, 'cho_may');

    // Mới 10 giây: chưa hủy (người chơi có thể đang tải trang)
    await db.query('UPDATE phien_choi SET cap_may_luc = NOW() - INTERVAL 10 SECOND WHERE id = ?', [ra.body.phien.id]);
    await dieuPhoi.giamSat();
    assert.equal((await db.mot('SELECT trang_thai FROM phien_choi WHERE id = ?', [ra.body.phien.id])).trang_thai, 'dang_khoi_dong');

    // Quá 30 giây: lượt giám sát đầu chỉ ghi nhận vắng mặt (có thể đang F5)...
    await db.query('UPDATE phien_choi SET cap_may_luc = NOW() - INTERVAL 31 SECOND WHERE id = ?', [ra.body.phien.id]);
    await dieuPhoi.giamSat();
    assert.equal((await db.mot('SELECT trang_thai FROM phien_choi WHERE id = ?', [ra.body.phien.id])).trang_thai, 'dang_khoi_dong');
    // ...lượt sau vẫn vắng -> hủy, không trừ giờ, máy cấp cho người đang chờ
    await dieuPhoi.giamSat();
    await dieuPhoi.doiCapMayXong();
    const a = await db.mot('SELECT trang_thai, so_giay_tinh_tien FROM phien_choi WHERE id = ?', [ra.body.phien.id]);
    assert.equal(a.trang_thai, 'huy');
    assert.equal(a.so_giay_tinh_tien, 0);
    assert.equal((await db.mot('SELECT trang_thai FROM phien_choi WHERE id = ?', [rb.body.phien.id])).trang_thai, 'dang_khoi_dong');
  });

  it('rv H-2: người được cấp vẫn đang mở trang (có socket) thì KHÔNG bị hủy sau 30 giây', async () => {
    const may = await ketNoiMayChu(mt.layDiaChi(), { maMay: 1, khoa: KHOA_DEMO, games: ['demo-ne-thien-thach'] });
    const nc = await mt.taoNguoiChoi(600);
    const nguoi = await ketNoiNguoiDung(mt.layDiaChi(), nc.token);
    cacSocket.push(may.socket, nguoi.socket);
    const r = await mt.api().post('/api/phien').set('Authorization', `Bearer ${nc.token}`).send({ gameId: idGameDemo });
    await db.query('UPDATE phien_choi SET cap_may_luc = NOW() - INTERVAL 40 SECOND WHERE id = ?', [r.body.phien.id]);
    await dieuPhoi.giamSat();
    assert.equal((await db.mot('SELECT trang_thai FROM phien_choi WHERE id = ?', [r.body.phien.id])).trang_thai, 'dang_khoi_dong');
  });

  it('rv MEDIUM: admin kết thúc phiên còn đang chờ -> lưu "huy" (chưa chơi), không phải "ket_thuc"', async () => {
    const nc = await mt.taoNguoiChoi(600); // không có máy online -> đứng chờ
    const r = await mt.api().post('/api/phien').set('Authorization', `Bearer ${nc.token}`).send({ gameId: idGameDemo });
    assert.equal(r.body.phien.trangThai, 'cho_may');
    const admin = await mt.dangNhap(mt.TAI_KHOAN.admin.email, mt.TAI_KHOAN.admin.matKhau);
    const kq = await mt.api().post(`/api/admin/phien/${r.body.phien.id}/ket-thuc`).set('Authorization', `Bearer ${admin.token}`).send({});
    assert.equal(kq.status, 200);
    const dong = await db.mot('SELECT trang_thai, so_giay_tinh_tien FROM phien_choi WHERE id = ?', [r.body.phien.id]);
    assert.equal(dong.trang_thai, 'huy');
    assert.equal(dong.so_giay_tinh_tien, 0);
  });

  it('sec LOW (BR-08): admin khóa tài khoản -> các tab đang mở của người đó bị ngắt ngay', async () => {
    const nc = await mt.taoNguoiChoi(0);
    const nguoi = await ketNoiNguoiDung(mt.layDiaChi(), nc.token);
    cacSocket.push(nguoi.socket);
    const biNgat = new Promise((xong) => nguoi.socket.on('disconnect', xong));
    const admin = await mt.dangNhap(mt.TAI_KHOAN.admin.email, mt.TAI_KHOAN.admin.matKhau);
    const kq = await mt.api().put(`/api/admin/nguoi-dung/${nc.id}/trang-thai`).set('Authorization', `Bearer ${admin.token}`).send({ trangThai: 'bi_khoa' });
    assert.equal(kq.status, 200);
    await Promise.race([biNgat, cho(2000).then(() => assert.fail('socket không bị ngắt sau 2 giây'))]);
  });

  it('sec M-1: tắt cổng mô phỏng -> không tạo đơn (503), API cổng trả 404', async () => {
    const config = require('../src/config');
    const truoc = config.thanhToan.congMoPhong;
    config.thanhToan.congMoPhong = false;
    try {
      const nc = await mt.taoNguoiChoi(0);
      const td = await mt.api().post('/api/thanh-toan/tao-don').set('Authorization', `Bearer ${nc.token}`).send({ goiId: 1 });
      assert.equal(td.status, 503);
      assert.equal((await mt.api().get('/api/cong-mo-phong/kiem-tra?maDon=x')).status, 404);
      assert.equal((await mt.api().post('/api/cong-mo-phong/xac-nhan').send({ maDon: 'x' })).status, 404);
    } finally {
      config.thanhToan.congMoPhong = truoc;
    }
  });

  it('sec H-2: production từ chối khởi động với khóa máy demo mẫu; cổng mô phỏng mặc định TẮT ở production', () => {
    const chay = (bien) => spawnSync(process.execPath, ['-e', "const c=require('./src/config');console.log(JSON.stringify({cong:c.thanhToan.congMoPhong}))"], {
      cwd: path.join(__dirname, '..'),
      env: {
        PATH: process.env.PATH, SystemRoot: process.env.SystemRoot, NODE_ENV: 'production',
        JWT_SECRET: 'x'.repeat(40), PAYMENT_SECRET: 'y'.repeat(40), PUBLIC_URL: 'https://choi.vidu.vn', ...bien, // production bắt buộc PUBLIC_URL https (T-02 M2)
      },
      encoding: 'utf8',
    });
    const biChan = chay({ DEMO_HOST_KEY: 'khoa-may-chu-demo-doi-ngay-2026' });
    assert.notEqual(biChan.status, 0);
    assert.match(biChan.stderr, /DEMO_HOST_KEY/);
    // Đặt khóa thật để không bị khóa mẫu trong file .env (nếu có) chen vào
    const hopLe = chay({ DEMO_HOST_KEY: 'khoa-that-cua-phong-lab-9f8e7d6c5b4a' });
    assert.equal(hopLe.status, 0, hopLe.stderr);
    assert.equal(JSON.parse(hopLe.stdout.trim().split('\n').pop()).cong, false);
  });
});
