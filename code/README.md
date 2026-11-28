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
| `src/database/` | Tạo bảng, dữ liệu mẫu |
| `public/` | File trình duyệt tải về: `pages/`, `css/`, `js/`, `img/` |
| `tests/` | Danh sách ca thử |

Mỗi file có dòng chú thích đầu ghi **làm gì** và **ai làm**.
