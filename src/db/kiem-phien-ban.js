// KIỂM TRA PHIÊN BẢN CSDL: lược đồ dùng cột sinh STORED + UNIQUE, CHECK, PREPARE -> cần MySQL >= 8.0 hoặc MariaDB >= 10.6.
// Hosting dùng chung hay có bản cũ (MySQL 5.7, MariaDB 10.3/10.5): dừng sớm với thông báo dễ hiểu thay vì lỗi SQL khó đọc.
const TOI_THIEU = { mysql: [8, 0, 0], mariadb: [10, 6, 0] };

// "8.4.3" | "10.6.18-MariaDB-log" | "5.5.5-10.11.6-MariaDB" (tiền tố 5.5.5- do giao thức) -> { loai, so } hoặc null
function phanTichPhienBan(chuoi) {
  let s = String(chuoi || '').trim();
  const laMaria = /mariadb/i.test(s);
  if (laMaria) s = s.replace(/^5\.5\.5-/, '');
  const m = /^(\d+)\.(\d+)\.(\d+)/.exec(s);
  if (!m) return null;
  return { loai: laMaria ? 'mariadb' : 'mysql', so: [Number(m[1]), Number(m[2]), Number(m[3])] };
}

function nhoHon(a, b) {
  for (let i = 0; i < 3; i++) {
    if (a[i] !== b[i]) return a[i] < b[i];
  }
  return false;
}

function kiemTraPhienBan(chuoi) {
  const p = phanTichPhienBan(chuoi);
  if (!p) return { ok: true, canhBao: `Không nhận ra phiên bản CSDL "${chuoi}" - cứ tiếp tục, nếu lỗi SQL hãy dùng MySQL 8.0+ hoặc MariaDB 10.6+.` };
  const ten = p.loai === 'mariadb' ? 'MariaDB' : 'MySQL';
  if (nhoHon(p.so, TOI_THIEU[p.loai])) {
    return {
      ok: false,
      loai: p.loai,
      thongBao: `CSDL ${ten} ${p.so.join('.')} quá cũ. Hệ thống cần MySQL 8.0 trở lên hoặc MariaDB 10.6 trở lên. `
        + 'Trong cPanel hãy chọn/nhờ nhà cung cấp hosting nâng phiên bản CSDL (xem mục "Kiểm tra phiên bản CSDL" trong docs/ban-giao/HUONG_DAN_DEPLOY_CPANEL.md).',
    };
  }
  return { ok: true, loai: p.loai, ten: `${ten} ${p.so.join('.')}` };
}

module.exports = { phanTichPhienBan, kiemTraPhienBan, TOI_THIEU };
