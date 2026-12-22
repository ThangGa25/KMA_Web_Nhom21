// TẠO ẢNH BÌA SVG cho game mẫu (chạy 1 lần: node scripts/tao-anh-bia.js -> public/img/bia/<ma_chay>.svg)
// Tự vẽ bằng hình khối đơn giản để không dùng ảnh có bản quyền. Admin có thể thay bằng ảnh thật trên trang quản trị.
const fs = require('fs');
const path = require('path');
const { games } = require('../src/db/du-lieu-mau.json');

// Mỗi game 1 cặp màu (nền, họa tiết) + 1 kiểu họa tiết
const MAU = [
  ['#10241c', '#3ddc97'], ['#1f1a10', '#ffb547'], ['#101c2b', '#6cb6ff'], ['#2a1414', '#ff6b6b'],
  ['#14232a', '#4fd1c5'], ['#1d1d10', '#e6d36a'], ['#18142a', '#a99cff'], ['#102419', '#7bd88f'],
  ['#2a1a10', '#ff9f5a'], ['#101a2a', '#5aa9ff'], ['#221022', '#f08bd6'], ['#142020', '#8ee3d8'],
];

function hoaTiet(kieu, mau) {
  switch (kieu % 4) {
    case 0: return [0, 1, 2, 3, 4].map((i) => `<circle cx="240" cy="210" r="${40 + i * 34}" fill="none" stroke="${mau}" stroke-opacity="${0.55 - i * 0.09}" stroke-width="3"/>`).join('');
    case 1: return [0, 1, 2, 3, 4, 5, 6].map((i) => `<line x1="${-60 + i * 70}" y1="420" x2="${140 + i * 70}" y2="40" stroke="${mau}" stroke-opacity="${0.15 + (i % 3) * 0.15}" stroke-width="18"/>`).join('');
    case 2: return [0, 1, 2, 3].map((i) => `<rect x="${70 + i * 26}" y="${70 + i * 26}" width="${220 - i * 52}" height="${220 - i * 52}" fill="none" stroke="${mau}" stroke-opacity="${0.6 - i * 0.12}" stroke-width="4" transform="rotate(${i * 9} 180 180)"/>`).join('');
    default: return [0, 1, 2, 3, 4, 5].map((i) => `<polygon points="${180 + i * 6},${60 + i * 30} ${300 - i * 10},${300 - i * 6} ${60 + i * 12},${300 - i * 6}" fill="none" stroke="${mau}" stroke-opacity="${0.6 - i * 0.08}" stroke-width="3"/>`).join('');
  }
}

function thoat(chu) {
  return chu.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

const thuMuc = path.join(__dirname, '..', 'public', 'img', 'bia');
fs.mkdirSync(thuMuc, { recursive: true });
games.forEach((g, i) => {
  const [nen, mau] = MAU[i % MAU.length];
  const ten = thoat(g.ten);
  const coChu = ten.length > 14 ? 30 : 38;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 480" role="img" aria-label="${ten}">
<rect width="360" height="480" fill="${nen}"/>
<g>${hoaTiet(i, mau)}</g>
<rect y="330" width="360" height="150" fill="${nen}" fill-opacity="0.85"/>
<text x="24" y="44" fill="${mau}" font-family="Segoe UI, Arial, sans-serif" font-size="15" font-weight="600" letter-spacing="2">${thoat(g.the_loai.toUpperCase())}</text>
<text x="24" y="400" fill="#f2f4f7" font-family="Segoe UI, Arial, sans-serif" font-size="${coChu}" font-weight="700">${ten}</text>
<text x="24" y="440" fill="#a3acb9" font-family="Segoe UI, Arial, sans-serif" font-size="15">${thoat(g.nha_phat_hanh)}</text>
</svg>
`;
  fs.writeFileSync(path.join(thuMuc, `${g.ma_chay}.svg`), svg);
});
console.log(`Đã tạo ${games.length} ảnh bìa trong ${thuMuc}`);
