# Cloud Gaming – Nhóm 21

Node.js + Express · HTML/CSS/JS thuần · SQLite · Socket.IO · WebRTC

## Chạy thử (lần đầu)
```
cd code
npm install
copy .env.example .env
npm start
```
Mở trình duyệt vào http://localhost:3000, thấy "Xin chào Nhóm 21" và "Server: OK lúc ..." là đúng.
Khi đang code dùng `npm run dev`: sửa file là server tự khởi động lại.

## Cấu trúc (kiểu MVC)
| Thư mục | Làm gì |
|---|---|
| `src/app.js` | Khởi động server, gắn các phần bên dưới vào |
| `src/config/` | Đọc cấu hình từ `.env` |
| `src/routes/` | Địa chỉ API: địa chỉ nào → gọi hàm nào |
| `src/controllers/` | Xử lý yêu cầu, trả kết quả |
| `src/models/` | Đọc/ghi database SQLite |
| `src/middlewares/` | Kiểm tra trước khi vào (ví dụ: đã đăng nhập chưa) |
| `src/sockets/` | Socket.IO: `room.socket.js` signaling, `may-chu.socket.js` kênh máy chủ game (trung tâm), `input.socket.js` phím/chuột (máy chủ game) |
| `src/services/` | Logic không thuộc riêng HTTP: `dieu-phoi.js` bộ điều phối trung tâm, `chay-game.js` bật game trên máy chủ game, `agent-input.js` bấm phím giả |
| `src/may-chu-game.js` | Chương trình máy chủ game (`npm run may-chu`) |
| `src/database/` | `db.js` mở CSDL + chạy migration; `migrations/` các file đổi cấu trúc đánh số; `session-store.js` lưu phiên đăng nhập; `seed.js` dữ liệu mẫu |
| `public/` | File trình duyệt tải về: `pages/`, `css/`, `js/`, `img/` |
| `tests/` | `*.test.js` kiểm thử tự động (`npm test`), `ca-thu.md` ca thử bằng tay |

Mỗi file có dòng chú thích đầu ghi **làm gì** và **ai làm**.

## Nhiều máy chủ game (mức 2, QD-14)
Có **2 loại chương trình**, cùng một bộ code:

| Lệnh | Là gì | Ai chạy |
|---|---|---|
| `npm start` | **Máy trung tâm** (`src/app.js`): web, CSDL, đăng nhập, signaling, bộ điều phối (`src/services/dieu-phoi.js`) chọn máy rảnh | Chỉ 1 máy (máy Thăng) |
| `npm run may-chu` | **Máy chủ game** (`src/may-chu-game.js`): kết nối về trung tâm, nhận lệnh bật game, chạy game + máy chủ stream (`src/services/stream-host.js`: ffmpeg + WebRTC, QD-15) + agent (`src/services/chay-game.js`). Chỉ Windows | Mỗi laptop cho mượn (máy trung tâm cũng chạy được, mở Terminal thứ 2) |

Người chơi bấm **▶ SuperTuxKart · 1/2 máy rảnh** → trung tâm chọn máy rảnh có game → máy đó bật game, ffmpeg quay **đúng cửa sổ game** (bị che vẫn ra đúng game) và nén bằng chip đồ họa → gửi WebRTC thẳng tới người chơi → người chơi tự vào phòng. Hết máy rảnh thì báo "Hết máy rảnh".

**Dựng một máy chủ game (làm 1 lần trên máy đó):**
1. `git pull`, `cd code`, `npm install`. Cài ffmpeg 8.0 trở lên: `winget install Gyan.FFmpeg` (rồi đóng mở lại Terminal).
2. `copy may-chu-game.example.json may-chu-game.json`, sửa đường dẫn `ffmpeg`, chọn `boNen` (`h264_qsv` nếu có chip Intel, `h264_nvenc` nếu card NVIDIA và driver từ 610) và file `.exe` theo máy đó (trong JSON viết `\\`). Game không có file exe thì tự bỏ qua.
3. Mở `.env`, thêm 3 dòng (xem `.env.example`): `MAY_CHU_KHOA=` **giống hệt máy trung tâm**, `TRUNG_TAM=http://<IP Wi-Fi máy trung tâm>:3000`. Máy trung tâm tự chạy máy chủ game thì để `TRUNG_TAM=http://localhost:3000`.
4. `npm run may-chu` → thấy `Đã kết nối trung tâm ...` và `ffmpeg OK (có gfxcapture)` là đúng. Thấy `Sai khóa máy chủ` = khóa khác nhau; thấy lỗi mạng = sai IP/tường lửa máy trung tâm.

`may-chu-game.json` và `.env` không lên Git. Khóa máy chủ gửi riêng cho nhau (tin nhắn riêng), không dán lên nhóm chung.

**Điều khiển (QD-11):** khi đang chơi game máy chủ tự bật, phím/chuột trên trang Chơi ngay được gửi qua DataChannel → `src/services/stream-host.js` (trên máy chủ game) → `chay-game.js` (đúng phiên?) → `src/services/agent-input.js` (kiểm tra, chặn Alt+Tab/Alt+F4/phím Windows) → `scripts/agent-input.ps1` (gọi `SendInput` của Windows). Agent chỉ bấm khi cửa sổ game ở phía trước: **trong lúc có người chơi, đừng dùng máy chủ game** (Windows không cho game giành focus, agent in `bo-lenh: ...`). Game 3D ghi `"chuot": "khoa"` trong `may-chu-game.json` để dùng chế độ khóa chuột.

## Kiểm thử tự động
```
cd code
npm test
```
Đúng khi cuối cùng ra `ℹ fail 0`. Test dùng CSDL tạm, không đụng dữ liệu thật. Chạy trước mỗi lần tạo Pull Request.

## Thêm / sửa bảng: migration
Tạo file mới trong `src/database/migrations/`, số tiếp theo: `006_...` (đã có `003_tao_games.sql`, `004_them_it_takes_two.sql`, `005_them_game_vat.sql`). Server tự chạy khi khởi động (Terminal hiện `[CSDL] Đã chạy migration ...`).
**Không sửa file migration đã có** (máy người khác đã chạy rồi). Thiết kế bảng: `du-an/THIET_KE_CSDL.md`.
