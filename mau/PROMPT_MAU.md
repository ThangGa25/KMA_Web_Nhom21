# CÂU LỆNH MẪU ĐỂ NÓI VỚI AI (chép, sửa chữ trong <...>)

## 1. Mở đầu mỗi phiên
> Đọc CLAUDE.md, du-an/YEU_CAU.md và du-an/TIEN_DO.md. Cho mình biết: đang ở bước nào, việc tiếp theo là gì, mất khoảng bao lâu. Chưa viết code.

## 2. Dựng khung dự án (làm một lần)
> Tạo thư mục code/ theo cấu trúc ở huong-dan/05 mục 3. Chỉ cần: package.json, server/index.js chạy Express cổng 3000 nghe 0.0.0.0, phục vụ thư mục public/, và public/index.html hiện chữ "Hello Cloud Gaming". Thêm lệnh "dev" chạy server. Giải thích từng file rồi hướng dẫn mình chạy thử.

## 3. Làm một tính năng
> Làm tính năng #<số> trong du-an/YEU_CAU.md: <mô tả>. Trước khi viết code, nói kế hoạch 3–5 dòng: sửa/tạo file nào. Chỉ dùng thư viện đã có trong YEU_CAU mục 5. Xong thì: (1) giải thích code ngắn gọn, (2) cách mình chạy thử và kết quả đúng trông thế nào, (3) cập nhật du-an/TIEN_DO.md.

## 4. Báo lỗi
> Mình làm <bước>, mong đợi <kết quả>, nhưng thấy <hiện tượng>.
> Lỗi ở Terminal:
> ```
> <dán lỗi>
> ```
> Lỗi ở F12 Console:
> ```
> <dán lỗi>
> ```
> Giải thích lỗi này nghĩa là gì trước, rồi đề xuất cách sửa nhỏ nhất.

## 5. Hiểu code
> Giải thích file <đường dẫn> cho người mới học web: từng đoạn làm gì, dữ liệu đi từ đâu tới đâu. Dùng ví dụ đời thường.

> Vẽ sơ đồ (bằng chữ) luồng khi người dùng bấm nút <tên nút>: trình duyệt gọi gì, server làm gì, database lưu gì.

## 6. Phần stream (mức 2)
> Làm signaling server bằng Socket.IO trong server/signaling.js: host tạo phòng nhận mã 6 ký tự, player vào bằng mã; server chỉ chuyển tiếp các tin offer, answer, ice giữa hai bên trong cùng phòng; báo lỗi khi mã sai hoặc phòng đã có người. Chưa làm phần WebRTC.

> Làm host.html + host.js: nút "Bắt đầu chia sẻ" gọi getDisplayMedia (video 1280x720, 30–60 fps), tạo RTCPeerConnection với STUN stun:stun.l.google.com:19302, gửi offer qua signaling. Làm player.html + player.js nhận và hiện video (autoplay muted playsinline). Mình sẽ thử 2 tab trên cùng máy trước.

> Thêm DataChannel tên "input": player bắt keydown/keyup và chuột trong vùng video, gửi JSON; host hiện các phím nhận được lên màn hình. Thêm ô hiển thị FPS và độ trễ (RTT) lấy từ getStats() mỗi giây.

## 7. Tập vấn đáp
> Đóng vai giảng viên chấm bài tập lớn web. Hỏi mình 10 câu về dự án này (đọc code trong code/ và du-an/), từ dễ đến khó, mỗi lần một câu. Mình trả lời xong thì chấm, chỉ chỗ sai, rồi hỏi câu tiếp.

## 8. Rà lại trước khi nộp
> Rà toàn bộ code/: tìm lỗi bảo mật cơ bản (mật khẩu lưu dạng chữ, thiếu kiểm tra đăng nhập, chèn mã SQL, bí mật nằm trong code), code thừa, file không dùng. Chỉ liệt kê, chưa sửa.

## 9. Kết thúc phiên
> Cập nhật du-an/TIEN_DO.md: hôm nay xong gì, cách thử, việc tiếp theo, vấn đề còn tồn. Gợi ý mình câu commit.
