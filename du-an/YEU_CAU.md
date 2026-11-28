# YÊU CẦU DỰ ÁN (nhóm điền, AI đọc đầu mỗi phiên)

## 1. Thông tin nhóm

- Tên nhóm / lớp: Nhóm 21 Lớp Phát triển ứng dụng web
- Thành viên và vai (xem huong-dan/04 mục 5):
  - A – Giao diện: Thắng
  - B – Tài khoản: Phúc
  - C – Stream: Thăng
  - D – Signaling + điều khiển: Phúc (signaling) + Thắng (điều khiển, sau 03/12)
  - E – Kiểm thử + báo cáo: cả nhóm
- Giảng viên:
- Hạn nộp: 03/12/2026 - báo cáo tiến độ tốt nhất nên ở mức 2; 31/12/2026 - hạn nộp bài hoàn chỉnh

## 2. Đề bài (chép nguyên văn)

> cloud gaming (tự chọn)

## 3. Thầy/cô bắt buộc

- [x] Có cơ sở dữ liệu?
- [x] Có đăng nhập?
- [x] Công nghệ bắt buộc (ghi rõ, nếu có): backend là NodeJs forend là html, css, JS
- [ ] Số trang/chức năng tối thiểu:
- [x] Nộp những gì (code, báo cáo, slide, video): code (demo rồi hỏi đáp), báo cáo
- [x] Có được dùng AI không? Có phải ghi rõ không?: ngầm hiểu được dùng chứ sinh viên mà nhưng mà thầy bảo AI code xong mà mình hiểu thì đó là code mình không phải của AI

## 4. Mức đã chọn (xem huong-dan/05)

- [x] Mức 1 – Website dịch vụ (bắt buộc)
- [x] Mức 2 – Stream thật trong LAN
- [x] Mức 2.5 – Stream thật trong khác LAN (online)
- [x] Mức 3 – Điều khiển thật

## 5. Công nghệ (mặc định, đổi thì ghi lý do vào QUYET_DINH.md)

HTML/CSS/JS thuần · Node.js + Express · SQLite (better-sqlite3) · bcrypt + express-session · Socket.IO · WebRTC

## 6. Danh sách tính năng

| #   | Tính năng                                   | Ưu tiên (Phải/Nên/Có thì tốt) | Người làm | Trạng thái |
| --- | ------------------------------------------- | ----------------------------- | --------- | ---------- |
| 1   | Trang chủ + menu                            | Phải                          | Thắng | Chưa       |
| 2   | Danh sách game từ API                       | Phải                          | Thắng | Chưa       |
| 3   | Chi tiết game, tìm kiếm, lọc                | Phải                          | Thắng | Chưa       |
| 4   | Đăng ký / đăng nhập / đăng xuất             | Phải                          | Phúc | Chưa       |
| 5   | Trang cá nhân, lịch sử chơi                 | Nên                           | Thăng | Chưa       |
| 6   | Tạo phòng / nhập mã phòng                   | Nên                           | Phúc | Chưa       |
| 7   | Host chia sẻ màn hình → Player xem          | Nên                           | Thăng | Chưa       |
| 8   | Gửi phím qua DataChannel, hiện FPS + độ trễ | Nên                           | Thắng (phím) + Thăng (FPS) | Chưa       |
| 9   | Agent điều khiển phím thật                  | Có thì tốt                    | Thắng | Chưa       |
| 10  | Giao diện điện thoại, xử lý mất mạng        | Có thì tốt                    | (chưa) | Chưa       |
