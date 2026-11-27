# 07 – Dùng AI (vibe code) đúng cách

"Vibe code" = nói cho AI biết muốn gì, AI viết code. Rất nhanh, nhưng **người mới hay bị 5 cái bẫy** dưới đây.

## 1. Năm cái bẫy
| Bẫy | Hậu quả | Cách tránh |
|---|---|---|
| Xin "làm cả web cloud gaming" một lần | AI viết hàng nghìn dòng, chạy lỗi, không ai hiểu | Mỗi lần **một tính năng nhỏ** |
| Không chạy thử ngay | Lỗi chồng lỗi, không biết lỗi từ đâu | Chạy thử sau **mỗi** lần AI sửa |
| Không commit | AI làm hỏng, mất code đang chạy | Chạy được là commit |
| Dán lỗi mà không đọc | AI sửa lung tung, vòng lặp sửa mãi không xong | Hỏi "lỗi này nghĩa là gì" trước, rồi mới "sửa đi" |
| Không hiểu code | Trượt vấn đáp | Hỏi "giải thích file này từng đoạn" |

## 2. Công thức một câu nhờ AI tốt
```
[Bối cảnh]   Mình đang làm tính năng X trong YEU_CAU. Đã xong Y.
[Yêu cầu]    Làm Z.
[Ràng buộc]  Chỉ sửa file A, B. Không thêm thư viện mới. Giữ code đơn giản.
[Kiểm tra]   Nói mình cách chạy thử và kết quả đúng trông thế nào.
```
Ví dụ xấu: *"làm đăng nhập"*.
Ví dụ tốt: *"Làm API POST /api/dang-nhap trong server/auth.js, kiểm tra username + mật khẩu bằng bcrypt với bảng users. Đúng thì lưu session, sai thì trả lỗi 401 kèm thông báo tiếng Việt. Sau đó nói mình cách thử bằng trang login.html."*

Nhiều câu mẫu hơn: `mau/PROMPT_MAU.md`.

## 3. Khi gặp lỗi – quy trình 4 bước
1. Chép **nguyên văn** lỗi: ở Terminal (server) và ở F12 → Console (trình duyệt). Chụp màn hình nếu là lỗi giao diện.
2. Nói rõ: "Mình làm A, mong đợi B, nhưng thấy C".
3. Hỏi AI giải thích nguyên nhân trước, rồi mới sửa.
4. Sửa 3 lần vẫn không được → **dừng**: `git checkout .` để quay về bản commit gần nhất (hỏi AI trước khi gõ), chia việc nhỏ hơn, thử lại.

## 4. Giữ "trí nhớ" cho AI
AI không nhớ gì giữa các lần mở chat mới. Vì vậy thư mục `du-an/` tồn tại:
- `YEU_CAU.md` – mục tiêu, phạm vi. Ít khi đổi.
- `TIEN_DO.md` – đang tới đâu. **AI cập nhật sau mỗi việc** (đã dặn trong AGENTS.md).
- `QUYET_DINH.md` – đã chọn gì và vì sao (ví dụ: "dùng SQLite vì không phải cài máy chủ").

Mở chat mới thì câu đầu tiên luôn là: *"Đọc CLAUDE.md và du-an/TIEN_DO.md rồi cho mình biết đang ở đâu."*

Chat quá dài (AI bắt đầu quên, trả lời chậm) → bảo AI cập nhật TIEN_DO.md → mở chat mới (trong Claude Code gõ `/clear`).

## 5. Kiểm tra AI có nói đúng không
- AI có thể **bịa** tên thư viện, tên hàm. Lệnh `npm install` báo *not found* → nói lại với AI.
- AI nói "đã chạy thử" → tự chạy lại để chắc.
- Câu hỏi lý thuyết quan trọng (cho báo cáo): hỏi AI nguồn, đối chiếu tài liệu chính thức (MDN Web Docs cho HTML/CSS/JS/WebRTC).

## 6. Liêm chính
Mỗi trường có quy định khác nhau về dùng AI. **Hỏi thầy/cô có được dùng không, có phải ghi rõ không.** Nên ghi vào báo cáo một mục "Công cụ hỗ trợ" – trung thực luôn an toàn hơn.

Đọc tiếp: `08_Ke_Hoach_Theo_Tuan.md`.
