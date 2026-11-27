# 09 – Lỗi thường gặp và cách xử lý

| Thấy lỗi gì | Nghĩa là | Làm gì |
|---|---|---|
| `'node' is not recognized` | Máy chưa biết Node.js ở đâu | Đóng mở lại VS Code; cài lại Node, tích "Add to PATH" |
| `Cannot find module 'express'` | Chưa cài thư viện | Vào đúng thư mục `code`, chạy `npm install` |
| `npm ERR! ENOENT ... package.json` | Đang đứng sai thư mục | `cd code` rồi chạy lại |
| `EADDRINUSE :::3000` | Cổng 3000 đang bị server cũ chiếm | Tìm Terminal đang chạy server, bấm `Ctrl + C`; hoặc đóng hết Terminal |
| Sửa code mà web không đổi | Server chưa khởi động lại / trình duyệt lưu bản cũ | `Ctrl + C` rồi chạy lại server; trình duyệt bấm `Ctrl + F5` |
| `404 Not Found` | Sai đường dẫn file hoặc API | Kiểm tra tên file, chữ hoa/thường, `express.static('public')` |
| `500 Internal Server Error` | Server bị lỗi khi xử lý | Xem Terminal chạy server – lỗi chi tiết nằm ở đó |
| `CORS policy` | Trang và API khác địa chỉ | Để Express phục vụ luôn file HTML (cùng cổng 3000) thì hết |
| `Unexpected token '<'` khi đọc JSON | API trả về trang HTML lỗi thay vì JSON | Mở thẳng địa chỉ API trong trình duyệt để xem nó trả gì |
| `getDisplayMedia is not a function` / `undefined` | Trang host không mở bằng `localhost` hoặc `https` | Mở host bằng `http://localhost:3000/host.html` trên chính máy host |
| Player màn hình đen | Video chưa tự phát hoặc chưa nhận track | Thẻ video có `autoplay muted playsinline`; xem `chrome://webrtc-internals` |
| Máy khác không vào được `192.168.x.x:3000` | Firewall chặn, hoặc server chỉ nghe `localhost` | Cho Node qua Firewall (Private); `server.listen(3000, '0.0.0.0')`; kiểm cùng Wi-Fi |
| Cùng Wi-Fi vẫn không nối WebRTC | Wi-Fi trường bật "cách ly máy khách" | Dùng điểm phát Wi-Fi điện thoại |
| `better-sqlite3` cài lỗi (build failed) | Thiếu công cụ biên dịch trên Windows | Hỏi AI cách cài bản dựng sẵn; không được thì tạm dùng file JSON |
| Git: `rejected ... fetch first` | Trên GitHub có code mới của bạn khác | `git pull` trước rồi `git push` |
| Git: `CONFLICT` | Hai người sửa cùng chỗ | Xem file 04 mục 6 |

## Khi không có trong bảng
1. Đọc dòng lỗi **đầu tiên** màu đỏ (thường là dòng quan trọng nhất), kèm tên file và số dòng.
2. Đưa cho AI theo mẫu ở `mau/PROMPT_MAU.md` mục 4.
3. Sửa được rồi thì **thêm một dòng vào bảng này** – nhóm sau đỡ khổ.
