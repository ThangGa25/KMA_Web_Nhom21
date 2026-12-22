// KẾT NỐI MYSQL: dùng "pool" = bể kết nối có sẵn, mỗi truy vấn mượn 1 kết nối rồi trả lại (nhanh hơn mở mới mỗi lần).
// Luôn dùng dấu ? để truyền tham số -> thư viện tự thoát ký tự đặc biệt -> chống SQL Injection.
const mysql = require('mysql2/promise');
const config = require('../config');

let pool = null;

function layPool() {
  if (!pool) {
    pool = mysql.createPool({
      ...config.db,
      connectionLimit: 10,
      timezone: 'Z',          // đọc/ghi Date của JS theo UTC
      dateStrings: false,
      charset: 'utf8mb4',
      decimalNumbers: true,   // SUM() trả về số thay vì chuỗi
    });
    // Mỗi kết nối mới: đặt múi giờ UTC để NOW() trong SQL cũng là UTC
    pool.pool.on('connection', (ketNoi) => ketNoi.query("SET time_zone = '+00:00'"));
  }
  return pool;
}

// Chạy 1 câu SQL, trả về các dòng (SELECT) hoặc kết quả (INSERT/UPDATE)
// (pool.query thay từng ? bằng giá trị đã được thoát ký tự an toàn; dùng được cả với LIMIT ?)
async function query(sql, thamSo = []) {
  const [ketQua] = await layPool().query(sql, thamSo);
  return ketQua;
}

// Lấy 1 dòng (hoặc null)
async function mot(sql, thamSo = []) {
  const dong = await query(sql, thamSo);
  return dong[0] || null;
}

// TRANSACTION: nhiều câu SQL "cùng thành công hoặc cùng hủy".
// Ví dụ cộng giờ: cập nhật số dư + ghi sổ cái + đổi trạng thái đơn. Lỗi giữa chừng -> ROLLBACK, không mất/lệch tiền.
// Cách dùng: await giaoDich(async (kn) => { await kn.query(...); ... })
async function giaoDich(congViec) {
  const ketNoi = await layPool().getConnection();
  try {
    await ketNoi.beginTransaction();
    const ketQua = await congViec(ketNoi);
    await ketNoi.commit();
    return ketQua;
  } catch (err) {
    await ketNoi.rollback();
    throw err;
  } finally {
    ketNoi.release();
  }
}

async function dong() {
  if (pool) await pool.end();
  pool = null;
}

module.exports = { layPool, query, mot, giaoDich, dong };
