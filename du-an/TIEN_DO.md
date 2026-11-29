# TIẾN ĐỘ (AI cập nhật sau mỗi việc xong; mới nhất ở trên cùng)

## Bây giờ
- 2026-11-29 | Phúc + Mây | Xong `src/database/db.js` và tạo bảng `users` trong `src/database/schema.sql` (SQLite + `better-sqlite3` và `bcrypt` chạy bình thường) | Thử: chạy `PRAGMA table_info(users)` thấy đủ 4 cột (`id`, `username`, `password_hash`, `created_at`), `git status` không lộ `cloudgaming.db` | Tiếp: viết `user.model.js` và API đăng ký
- **Đang ở bước:** ③ Code các tính năng lõi (Signaling của Phúc đã xong)
- **Việc tiếp theo:** Phúc báo Thăng chạy thử `room.socket.js` khi ghép `host.html`; Phúc xử lý lỗi cài `better-sqlite3` rồi làm bảng `users` và API đăng ký/đăng nhập. **Hạn gần nhất: 03/12 báo cáo tiến độ – mức 1 + video mức 2.**
- **Đang vướng:** Máy Phúc chạy Node v24 + Visual Studio 18 bị lỗi `node-gyp` khi biên dịch `better-sqlite3` (đang tạm dùng `npm install --ignore-scripts` để làm Socket.IO trước; cần xử lý trước khi làm SQLite).
## Nhật ký
- 2026-11-29 | Phúc + Mây | Xong user.model.js và API đăng ký POST /api/auth/dang-ky (mã hóa mật khẩu bằng bcrypt) | Thử: F12 Console đăng ký mới trả 201, trùng tên trả 409, mật khẩu ngắn trả 400 | Tiếp: gắn express-session và làm API đăng nhập
- 2026-11-28 | Phúc + Mây | Xong signaling Socket.IO trong `src/sockets/room.socket.js` (tao-phong, vao-phong, co-nguoi-vao, offer/answer, ice, roi-phong/disconnect) và gắn vào `src/app.js` | Thử: 2 tab trình duyệt qua Console tạo phòng, báo lỗi mã sai, vào mã đúng, chuyển offer/answer/ice 2 chiều, Player thoát giữ phòng, Host thoát xóa phòng | Tiếp: xử lý cài `better-sqlite3`, tạo bảng `users` và API đăng ký
- 2026-11-28 | Thăng + Mây | Dựng khung `code/` kiểu MVC (QD-04), cài express, socket.io, better-sqlite3, bcrypt, express-session, dotenv; chốt chia việc speedrun (QD-05) | Thử: trong `code` gõ `npm start`, mở http://localhost:3000 thấy "Xin chào Nhóm 21" + "Server: OK lúc..." | Tiếp: đẩy lên GitHub, mỗi người clone về chạy
- 2026-11-27 | Cả nhóm | Khởi tạo Git cho thư mục hướng dẫn, kiểm tra `.gitignore` và chuẩn bị đưa lên GitHub | Thử: `git status` thấy nhánh `main` và các file hướng dẫn | Tiếp: điền `du-an/YEU_CAU.md`
<!-- Mẫu một dòng:
- 2026-12-01 | B | Xong API đăng nhập (server/auth.js) | Thử: đăng nhập đúng → về trang cá nhân; sai → báo "Sai mật khẩu" | Tiếp: trang đăng ký
-->

## Ca thử đã chạy
| Ngày | Tính năng | Làm gì | Mong đợi | Kết quả |
|---|---|---|---|---|
| 2026-11-28 | Signaling (`room.socket.js`) | Dùng 2 tab Console: tạo phòng, nhập mã sai/đúng, gửi offer/answer/ice, F5 thoát Player rồi Host | Mã sai báo "Sai mã phòng", mã đúng báo Host, chuyển tin 2 chiều, Player rời giữ phòng, Host rời xóa phòng | Đạt |
| 2026-11-29 | Database (`db.js` + `users`) | Chạy `require('./src/database/db')` và kiểm tra `PRAGMA table_info(users)` + `git status` | Tự tạo `cloudgaming.db`, bảng `users` đủ 4 cột, `.gitignore` ẩn file `.db` | Đạt |

## Số đo stream (mức 2)
| Ngày | Mạng | Độ phân giải | FPS | Độ trễ (ms) | Ghi chú |
|---|---|---|---|---|---|
