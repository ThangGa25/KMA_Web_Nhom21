// Kiểm thử HÀNG CHỜ + CẤP MÁY + TÍNH GIỜ (AC-12..16, AC-25) – dùng máy chủ giả kết nối Socket.IO thật.
const { describe, it, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const mt = require('./helpers/moi-truong');
const { ketNoiMayChu, ketNoiNguoiDung, goi } = require('./helpers/may-chu-gia');

let db;
let idGameDemo;
let idGameKhac;
const KHOA_DEMO = 'khoa-may-demo-kiem-thu-0123456789';
const cacSocket = [];

async function mayDemo() {
  const may = await ketNoiMayChu(mt.layDiaChi(), { maMay: 1, khoa: KHOA_DEMO, games: ['demo-ne-thien-thach'] });
  cacSocket.push(may.socket);
  return may;
}

async function tongSoCai(nguoiDungId) {
  const [d] = await db.query('SELECT COALESCE(SUM(so_giay), 0) AS tong FROM so_cai_gio WHERE nguoi_dung_id = ?', [nguoiDungId]);
  const [nd] = await db.query('SELECT so_du_giay FROM nguoi_dung WHERE id = ?', [nguoiDungId]);
  return { soCai: Number(d.tong), soDu: nd.so_du_giay };
}

describe('Hàng chờ và cấp máy', () => {
  before(async () => {
    await mt.batDau();
    db = require('../src/db/pool');
    idGameDemo = (await db.mot("SELECT id FROM game WHERE ma_chay = 'demo-ne-thien-thach'")).id;
    idGameKhac = (await db.mot("SELECT id FROM game WHERE ma_chay = 'supertuxkart'")).id;
  });
  after(async () => {
    cacSocket.forEach((s) => s.disconnect());
    await mt.ketThuc();
  });
  beforeEach(async () => {
    cacSocket.splice(0).forEach((s) => s.disconnect());
    await new Promise((r) => setTimeout(r, 150));
    await require('../src/services/dieu-phoi').doiCapMayXong();
    // Đóng mọi phiên còn mở của test trước
    await db.query("UPDATE phien_choi SET trang_thai = 'huy' WHERE trang_thai IN ('cho_may','dang_khoi_dong','dang_choi')");
  });

  it('AC-12: có máy rảnh -> cấp ngay, máy nhận lệnh bật đúng game', async () => {
    const may = await mayDemo();
    const nc = await mt.taoNguoiChoi(3600);
    const res = await mt.api().post('/api/phien').set('Authorization', `Bearer ${nc.token}`).send({ gameId: idGameDemo });
    assert.equal(res.status, 201);
    assert.equal(res.body.phien.trangThai, 'dang_khoi_dong');
    const lenh = await may.cho('phien:bat-dau');
    assert.equal(lenh.phienId, res.body.phien.id);
    assert.equal(lenh.maChay, 'demo-ne-thien-thach');
    const dong = await db.mot('SELECT may_chu_id, trang_thai FROM phien_choi WHERE id = ?', [res.body.phien.id]);
    assert.equal(dong.may_chu_id, 1);
  });

  it('AC-13: hết máy -> xếp hàng có vị trí; máy rảnh -> người đợi lâu nhất được cấp', async () => {
    const may = await mayDemo();
    const a = await mt.taoNguoiChoi(3600);
    const b = await mt.taoNguoiChoi(3600);
    const c = await mt.taoNguoiChoi(3600);
    const ra = await mt.api().post('/api/phien').set('Authorization', `Bearer ${a.token}`).send({ gameId: idGameDemo });
    const rb = await mt.api().post('/api/phien').set('Authorization', `Bearer ${b.token}`).send({ gameId: idGameDemo });
    const rc = await mt.api().post('/api/phien').set('Authorization', `Bearer ${c.token}`).send({ gameId: idGameDemo });
    assert.equal(ra.body.phien.trangThai, 'dang_khoi_dong');
    assert.equal(rb.body.phien.trangThai, 'cho_may');
    assert.equal(rb.body.phien.viTri, 1);
    assert.equal(rc.body.phien.viTri, 2);

    // B nghe socket để thấy mình được cấp (thời gian thực)
    const sb = await ketNoiNguoiDung(mt.layDiaChi(), b.token);
    cacSocket.push(sb.socket);
    // A thoát -> máy rảnh -> B (đến trước C) được cấp
    await mt.api().post(`/api/phien/${ra.body.phien.id}/ket-thuc`).set('Authorization', `Bearer ${a.token}`).expect(200);
    const capNhat = await new Promise((xong) => {
      const kiem = (p) => { if (p.id === rb.body.phien.id && p.trangThai === 'dang_khoi_dong') xong(p); };
      sb.nhanDuoc.filter((n) => n.suKien === 'phien:cap-nhat').forEach((n) => kiem(n.duLieu));
      sb.socket.on('phien:cap-nhat', kiem);
    });
    assert.equal(capNhat.trangThai, 'dang_khoi_dong');
    const pc = await mt.api().get(`/api/phien/${rc.body.phien.id}`).set('Authorization', `Bearer ${c.token}`);
    assert.equal(pc.body.phien.trangThai, 'cho_may');
    assert.equal(pc.body.phien.viTri, 1);
    assert.ok(may);
  });

  it('BR-05: người chờ game khác không bị chặn bởi hàng chờ game này', async () => {
    await mayDemo();
    const a = await mt.taoNguoiChoi(3600);
    const b = await mt.taoNguoiChoi(3600);
    const c = await mt.taoNguoiChoi(3600);
    // supertuxkart chỉ có ở PC-LAB-01/02 (offline) -> c xếp hàng trước
    const rc = await mt.api().post('/api/phien').set('Authorization', `Bearer ${c.token}`).send({ gameId: idGameKhac });
    assert.equal(rc.body.phien.trangThai, 'cho_may');
    const ra = await mt.api().post('/api/phien').set('Authorization', `Bearer ${a.token}`).send({ gameId: idGameDemo });
    assert.equal(ra.body.phien.trangThai, 'dang_khoi_dong');
    const rb = await mt.api().post('/api/phien').set('Authorization', `Bearer ${b.token}`).send({ gameId: idGameDemo });
    assert.equal(rb.body.phien.viTri, 1, 'vị trí chỉ tính người chờ cùng game');
  });

  it('AC-14: 2 người cùng xin 1 máy rảnh duy nhất cùng lúc -> đúng 1 người được cấp', async () => {
    await mayDemo();
    const nguoi = await Promise.all([1, 2, 3, 4].map(() => mt.taoNguoiChoi(3600)));
    const kq = await Promise.all(nguoi.map((n) => mt.api().post('/api/phien').set('Authorization', `Bearer ${n.token}`).send({ gameId: idGameDemo })));
    kq.forEach((r) => assert.equal(r.status, 201));
    const duocCap = kq.filter((r) => r.body.phien.trangThai === 'dang_khoi_dong');
    assert.equal(duocCap.length, 1);
    const [dem] = await db.query("SELECT COUNT(*) AS so FROM phien_choi WHERE may_chu_id = 1 AND trang_thai IN ('dang_khoi_dong','dang_choi')");
    assert.equal(dem.so, 1);
  });

  it('AC-15: đang có phiên -> 409; số dư < 60 giây -> 402', async () => {
    const nc = await mt.taoNguoiChoi(3600);
    await mt.api().post('/api/phien').set('Authorization', `Bearer ${nc.token}`).send({ gameId: idGameKhac }).expect(201);
    const lan2 = await mt.api().post('/api/phien').set('Authorization', `Bearer ${nc.token}`).send({ gameId: idGameDemo });
    assert.equal(lan2.status, 409);
    const ngheo = await mt.taoNguoiChoi(59);
    const r = await mt.api().post('/api/phien').set('Authorization', `Bearer ${ngheo.token}`).send({ gameId: idGameDemo });
    assert.equal(r.status, 402);
  });

  it('AC-16: rời hàng chờ -> huy, không trừ giờ', async () => {
    const nc = await mt.taoNguoiChoi(3600);
    const r = await mt.api().post('/api/phien').set('Authorization', `Bearer ${nc.token}`).send({ gameId: idGameKhac });
    const kt = await mt.api().post(`/api/phien/${r.body.phien.id}/ket-thuc`).set('Authorization', `Bearer ${nc.token}`);
    assert.equal(kt.body.phien.trangThai, 'huy');
    const { soDu, soCai } = await tongSoCai(nc.id);
    assert.equal(soDu, 3600);
    assert.equal(soCai, 3600);
  });

  it('AC-25: chơi rồi thoát -> trừ đúng số giây đã chơi, sổ cái khớp số dư', async () => {
    const may = await mayDemo();
    const nc = await mt.taoNguoiChoi(3600);
    const r = await mt.api().post('/api/phien').set('Authorization', `Bearer ${nc.token}`).send({ gameId: idGameDemo });
    const phienId = r.body.phien.id;
    await may.cho('phien:bat-dau');
    may.socket.emit('phien:trang-thai', { phienId, trangThai: 'dang_choi' });
    await new Promise((x) => setTimeout(x, 300));
    // Giả lập đã chơi 125 giây
    await db.query('UPDATE phien_choi SET bat_dau_luc = NOW() - INTERVAL 125 SECOND WHERE id = ?', [phienId]);
    const kt = await mt.api().post(`/api/phien/${phienId}/ket-thuc`).set('Authorization', `Bearer ${nc.token}`);
    assert.equal(kt.body.phien.trangThai, 'ket_thuc');
    assert.ok(kt.body.phien.soGiayTinhTien >= 125 && kt.body.phien.soGiayTinhTien <= 127);
    const { soDu, soCai } = await tongSoCai(nc.id);
    assert.equal(soDu, 3600 - kt.body.phien.soGiayTinhTien);
    assert.equal(soCai, soDu);
    // Kết thúc lần 2 không trừ thêm
    await mt.api().post(`/api/phien/${phienId}/ket-thuc`).set('Authorization', `Bearer ${nc.token}`);
    assert.equal((await tongSoCai(nc.id)).soDu, soDu);
  });

  it('AC-26: hết giờ khi đang chơi -> bộ giám sát kết thúc phiên, không trừ quá số dư', async () => {
    const may = await mayDemo();
    const nc = await mt.taoNguoiChoi(100);
    const r = await mt.api().post('/api/phien').set('Authorization', `Bearer ${nc.token}`).send({ gameId: idGameDemo });
    await may.cho('phien:bat-dau');
    may.socket.emit('phien:trang-thai', { phienId: r.body.phien.id, trangThai: 'dang_choi' });
    await new Promise((x) => setTimeout(x, 300));
    await db.query('UPDATE phien_choi SET bat_dau_luc = NOW() - INTERVAL 500 SECOND WHERE id = ?', [r.body.phien.id]);
    await require('../src/services/dieu-phoi').giamSat();
    const p = await db.mot('SELECT trang_thai, so_giay_tinh_tien, ly_do_ket_thuc FROM phien_choi WHERE id = ?', [r.body.phien.id]);
    assert.equal(p.trang_thai, 'ket_thuc');
    assert.equal(p.so_giay_tinh_tien, 100);
    assert.equal((await tongSoCai(nc.id)).soDu, 0);
    const lenh = await may.cho('phien:ket-thuc');
    assert.equal(lenh.phienId, r.body.phien.id);
  });

  it('AC-20: người khác không xem / không thoát / không lấy ICE được phiên không phải của mình', async () => {
    await mayDemo();
    const chu = await mt.taoNguoiChoi(3600);
    const la = await mt.taoNguoiChoi(3600);
    const r = await mt.api().post('/api/phien').set('Authorization', `Bearer ${chu.token}`).send({ gameId: idGameDemo });
    const id = r.body.phien.id;
    for (const [phuongThuc, duongDan] of [['get', `/api/phien/${id}`], ['post', `/api/phien/${id}/ket-thuc`], ['get', `/api/phien/${id}/ice`]]) {
      const res = await mt.api()[phuongThuc](duongDan).set('Authorization', `Bearer ${la.token}`);
      assert.equal(res.status, 404, `${phuongThuc} ${duongDan}`);
    }
    const s = await ketNoiNguoiDung(mt.layDiaChi(), la.token);
    cacSocket.push(s.socket);
    const traLoi = await goi(s.socket, 'phien:vao', { phienId: id });
    assert.equal(traLoi.ok, false);
    const ice = await mt.api().get(`/api/phien/${id}/ice`).set('Authorization', `Bearer ${chu.token}`);
    assert.equal(ice.status, 200);
    assert.ok(Array.isArray(ice.body.iceServers));
  });

  it('AC-20: tin hiệu WebRTC chỉ đi giữa chủ phiên và đúng máy; tab mới thay tab cũ', async () => {
    const may = await mayDemo();
    const chu = await mt.taoNguoiChoi(3600);
    const r = await mt.api().post('/api/phien').set('Authorization', `Bearer ${chu.token}`).send({ gameId: idGameDemo });
    const id = r.body.phien.id;
    const tab1 = await ketNoiNguoiDung(mt.layDiaChi(), chu.token);
    cacSocket.push(tab1.socket);
    assert.equal((await goi(tab1.socket, 'phien:vao', { phienId: id })).ok, true);
    await may.cho('tin-hieu:nguoi-choi-vao');
    may.socket.emit('tin-hieu', { phienId: id, loai: 'offer', duLieu: { type: 'offer', sdp: 'v=0' } });
    const offer = await tab1.cho('tin-hieu');
    assert.equal(offer.loai, 'offer');

    const tab2 = await ketNoiNguoiDung(mt.layDiaChi(), chu.token);
    cacSocket.push(tab2.socket);
    assert.equal((await goi(tab2.socket, 'phien:vao', { phienId: id })).ok, true);
    await tab1.cho('phien:bi-thay-the');
    // Tab cũ gửi answer -> không tới máy chủ
    const truoc = may.nhanDuoc.filter((n) => n.suKien === 'tin-hieu').length;
    tab1.socket.emit('tin-hieu', { phienId: id, loai: 'answer', duLieu: { type: 'answer', sdp: 'gia' } });
    await new Promise((x) => setTimeout(x, 300));
    assert.equal(may.nhanDuoc.filter((n) => n.suKien === 'tin-hieu').length, truoc);
    // Tab mới gửi -> tới máy chủ
    tab2.socket.emit('tin-hieu', { phienId: id, loai: 'answer', duLieu: { type: 'answer', sdp: 'that' } });
    await new Promise((x) => setTimeout(x, 300));
    const tin = may.nhanDuoc.filter((n) => n.suKien === 'tin-hieu');
    assert.equal(tin.length, truoc + 1);
    assert.equal(tin.at(-1).duLieu.duLieu.sdp, 'that');
  });

  it('AC-10: máy chủ sai khóa bị từ chối và ghi nhật ký', async () => {
    await assert.rejects(ketNoiMayChu(mt.layDiaChi(), { maMay: 1, khoa: 'sai-khoa-0123456789abcdef', games: [] }), /Sai mã máy/);
    const nk = await db.mot("SELECT COUNT(*) AS so FROM nhat_ky WHERE hanh_dong = 'host_sai_khoa'");
    assert.ok(nk.so >= 1);
  });

  it('BR-06: máy mất kết nối giữa phiên -> phiên lỗi, chỉ trừ phần đã chơi', async () => {
    const may = await mayDemo();
    const nc = await mt.taoNguoiChoi(3600);
    const r = await mt.api().post('/api/phien').set('Authorization', `Bearer ${nc.token}`).send({ gameId: idGameDemo });
    await may.cho('phien:bat-dau');
    may.socket.emit('phien:trang-thai', { phienId: r.body.phien.id, trangThai: 'dang_choi' });
    await new Promise((x) => setTimeout(x, 300));
    await db.query('UPDATE phien_choi SET bat_dau_luc = NOW() - INTERVAL 60 SECOND WHERE id = ?', [r.body.phien.id]);
    may.socket.disconnect();
    await new Promise((x) => setTimeout(x, 500));
    const p = await db.mot('SELECT trang_thai, so_giay_tinh_tien FROM phien_choi WHERE id = ?', [r.body.phien.id]);
    assert.equal(p.trang_thai, 'loi');
    assert.ok(p.so_giay_tinh_tien >= 60 && p.so_giay_tinh_tien <= 62);
  });
});
