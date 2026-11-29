# TIẾN ĐỘ (AI cập nhật sau mỗi việc xong; mới nhất ở trên cùng)

## Bây giờ
- **Đang ở bước:** ③ Code các tính năng lõi (Phúc đã xong 100% Signaling + trọn gói Tài khoản)
- **Việc tiếp theo:** Phúc đẩy code lên GitHub, nhắn Thăng + Thắng kéo về ghép; sau đó Phúc cấu hình IP mạng LAN + tường lửa Windows để chuẩn bị ghép stream 2 máy với Thăng. **Hạn gần nhất: 03/12 báo cáo tiến độ – mức 1 + video mức 2.**
- **Đang vướng:** (chưa có)
## Nhật ký
- 2026-11-29 | Phúc + Mây | Hoàn thành trọn gói mảng Tài khoản: API `/api/auth/*` (`bcrypt` + `express-session`), giao diện `register.html` + `login.html` + `auth.js` (kèm trạng thái đăng nhập và nút Đăng xuất), middleware chặn API `401` và chặn trang `host.html`/`player.html` về `login.html` | Thử: đăng ký mới/trùng/lệch mật khẩu, đăng nhập sai báo "Sai mật khẩu", chưa đăng nhập vào `host.html`/`player.html` bị đẩy về `login.html`, đăng nhập xong vào được và bấm Đăng xuất thì bị chặn lại | Tiếp: cấu hình IP LAN + tường lửa để ghép 2 máy cùng Thăng
- 2026-11-29 | Phúc + Mây | Xong toàn bộ backend tài khoản: `user.model.js`, API `/api/auth/dang-ky` (`bcrypt`), `/dang-nhap` (`express-session`), `/dang-xuat`, `/me` và `auth.middleware.js` | Thử: F12 Console thử đủ 5 bước (chưa đăng nhập bị chặn 401, đăng nhập sai báo "Sai mật khẩu", đăng nhập đúng có cookie `connect.sid` HttpOnly, gọi `/me` ra user, đăng xuất xong bị chặn lại 401) | Tiếp: kiểm tra khung `public/`, làm giao diện đăng ký/đăng nhập và chặn trang cần đăng nhập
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
| 2026-11-29 | Tài khoản API (`/api/auth/*` + middleware) | Dùng F12 Console thử đăng ký mới/trùng/ngắn, đăng nhập sai/đúng, gọi `/me` trước & sau đăng xuất | Trả đúng mã 201/409/400/401/200, báo đúng "Sai mật khẩu", cấp và xóa cookie `connect.sid` | Đạt |
| 2026-11-29 | Tài khoản trọn gói (Giao diện + Chặn trang + Đăng xuất) | Mở `register.html`, `login.html` và cửa sổ ẩn danh vào `host.html`/`player.html` trước & sau đăng nhập, bấm Đăng xuất | Đăng ký/đăng nhập báo lỗi và thành công đúng, chặn trang khi chưa đăng nhập, đăng xuất xóa phiên và khóa lại trang | Đạt |

## Số đo stream (mức 2)
| Ngày | Mạng | Độ phân giải | FPS | Độ trễ (ms) | Ghi chú |
|---|---|---|---|---|---|
