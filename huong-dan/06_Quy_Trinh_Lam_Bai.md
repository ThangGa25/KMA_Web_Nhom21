# 06 – Quy trình làm bài, từ con số 0 đến nộp

## Bức tranh tổng
```
① Hiểu đề → ② Chọn phạm vi → ③ Vẽ giao diện trên giấy → ④ Dựng khung dự án
→ ⑤ Làm từng tính năng (vòng lặp nhỏ) → ⑥ Kiểm thử → ⑦ Báo cáo + demo
```

## ① Hiểu đề (1 buổi)
- Chép nguyên đề vào `du-an/YEU_CAU.md`.
- Gạch ra: thầy/cô **bắt buộc** gì (database? đăng nhập? số trang tối thiểu? công nghệ?), **chấm** theo tiêu chí nào, **hạn nộp**, **nộp gì** (code, báo cáo, slide, video demo?).
- Không rõ thì hỏi thầy/cô ngay, đừng đoán.

## ② Chọn phạm vi (1 buổi)
- Đọc file 05, chọn mức 1/2/3. Viết danh sách tính năng, đánh dấu **Phải có / Nên có / Có thì tốt**.
- Ghi vào `du-an/YEU_CAU.md`. Từ đây AI sẽ bám theo danh sách này.

## ③ Vẽ giao diện trên giấy (1 buổi)
- Mỗi trang vẽ một ô chữ nhật: có nút gì, ô gì, bấm vào đi đâu. Chụp ảnh, để vào `du-an/phac-thao/`.
- Tìm cảm hứng: xem trang GeForce NOW, Steam (chỉ tham khảo bố cục, **không chép logo, tên, hình ảnh**).
- Có thể đưa ảnh phác thảo cho AI: "Làm trang này bằng HTML/CSS theo ảnh".

## ④ Dựng khung dự án (1 buổi, cả nhóm ngồi cùng)
Nói với AI (xem `mau/PROMPT_MAU.md` mục 2): tạo thư mục `code/`, `package.json`, server Express chạy được một trang "Hello Cloud Gaming".
Chạy:
```powershell
cd code
npm install
npm run dev        # hoặc: node server/index.js
```
Mở `http://localhost:3000` thấy chữ là xong. **Commit ngay.**

## ⑤ Vòng lặp cho MỖI tính năng (lặp nhiều lần)
```
  Chọn 1 tính năng nhỏ trong YEU_CAU
          ↓
  Nhờ AI: giải thích cách làm (3–5 dòng) → đồng ý → AI viết code
          ↓
  Chạy thử ngay ── lỗi? ──▶ chép lỗi (Terminal + F12 Console) đưa AI, hỏi "lỗi này nghĩa là gì"
          ↓ chạy được
  Đọc lại code, hỏi AI chỗ không hiểu
          ↓
  git add / commit / push   +   AI cập nhật du-an/TIEN_DO.md
```
Thứ tự tính năng khuyên dùng:
1. Trang chủ tĩnh + CSS chung + thanh menu.
2. Danh sách game lấy từ API `/api/games` (dữ liệu mẫu).
3. Trang chi tiết game, tìm kiếm, lọc thể loại.
4. Đăng ký, đăng nhập, đăng xuất, trang cá nhân.
5. *(Mức 2)* Signaling server + tạo phòng/nhập mã.
6. *(Mức 2)* Host chia sẻ màn hình → Player xem được (thử trên **cùng một máy**, hai tab, trước).
7. *(Mức 2)* Thử trên **hai máy** cùng Wi-Fi.
8. *(Mức 2)* DataChannel gửi phím; hiện FPS, độ trễ (lấy từ `getStats()`).
9. *(Mức 3)* Agent điều khiển phím thật.
10. Làm đẹp, xử lý lỗi (mất mạng, sai mã phòng), giao diện trên điện thoại.

## ⑥ Kiểm thử (liên tục + 1 tuần cuối)
- Mỗi tính năng có 2–3 "ca thử" viết trong `du-an/TIEN_DO.md`: làm gì → mong đợi gì → kết quả.
- Thử cả **trường hợp sai**: mật khẩu sai, ô trống, mã phòng không tồn tại, rút Wi-Fi giữa chừng.
- Nhờ một bạn **không làm phần đó** thử – họ sẽ tìm ra lỗi bạn không thấy.

## ⑦ Báo cáo và demo
- Báo cáo thường gồm: giới thiệu cloud gaming, mục tiêu, phân tích yêu cầu, thiết kế (kiến trúc, database, giao diện), cài đặt, kiểm thử, kết luận và hướng phát triển. Có thể nhờ AI dựng dàn ý, **nhưng tự viết nội dung**.
- Quay **video demo dự phòng** trước buổi bảo vệ (mạng ở phòng thi hay trục trặc).
- Tập trả lời câu hỏi: dùng `mau/PROMPT_MAU.md` mục 7 để AI đóng vai giảng viên hỏi thử.

Đọc tiếp: `07_Dung_AI_Dung_Cach.md`.
