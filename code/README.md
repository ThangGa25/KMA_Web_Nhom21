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
| `src/sockets/` | Socket.IO signaling cho stream |
| `src/services/` | Logic không thuộc riêng HTTP: `dieu-phoi.js` = bộ điều phối (bấm Chơi → máy chủ tự bật game) |
| `src/database/` | `db.js` mở CSDL + chạy migration; `migrations/` các file đổi cấu trúc đánh số; `session-store.js` lưu phiên đăng nhập; `seed.js` dữ liệu mẫu |
| `public/` | File trình duyệt tải về: `pages/`, `css/`, `js/`, `img/` |
| `tests/` | `*.test.js` kiểm thử tự động (`npm test`), `ca-thu.md` ca thử bằng tay |

Mỗi file có dòng chú thích đầu ghi **làm gì** và **ai làm**.

## Máy chủ tự bật game (chỉ máy làm máy chủ, Windows)
Người chơi bấm **▶ It Takes Two** ở trang Chơi ngay → server bật game → mở một Edge riêng tự chia sẻ cửa sổ game → người chơi tự vào phòng.
Cần làm 1 lần trên máy máy chủ:
```
cd code
copy may-chu-game.example.json may-chu-game.json
```
Mở `may-chu-game.json`, sửa đường dẫn Edge và file `.exe` của game theo máy bạn (trong JSON viết hai dấu `\\` thay cho một dấu `\`). File này không lên Git.
Máy không có file này vẫn chạy bình thường, chỉ là danh sách "máy chủ tự bật" trống.

**Điều khiển (QD-11):** khi đang chơi game máy chủ tự bật, phím/chuột trên trang Chơi ngay được gửi qua DataChannel → `host.js` → `src/sockets/input.socket.js` → `src/services/agent-input.js` (kiểm tra, chặn Alt+Tab/Alt+F4/phím Windows) → `scripts/agent-input.ps1` (gọi `SendInput` của Windows). Agent chỉ bấm khi cửa sổ game ở phía trước. Game 3D ghi `"chuot": "khoa"` trong `may-chu-game.json` để dùng chế độ khóa chuột.

## Kiểm thử tự động
```
cd code
npm test
```
Đúng khi cuối cùng ra `ℹ fail 0`. Test dùng CSDL tạm, không đụng dữ liệu thật. Chạy trước mỗi lần tạo Pull Request.

## Thêm / sửa bảng: migration
Tạo file mới trong `src/database/migrations/`, số tiếp theo: `006_...` (đã có `003_tao_games.sql`, `004_them_it_takes_two.sql`, `005_them_game_vat.sql`). Server tự chạy khi khởi động (Terminal hiện `[CSDL] Đã chạy migration ...`).
**Không sửa file migration đã có** (máy người khác đã chạy rồi). Thiết kế bảng: `du-an/THIET_KE_CSDL.md`.
