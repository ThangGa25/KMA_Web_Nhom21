# SỔ TAY CỦA MÂY (trí nhớ của trợ lý; Mây tự cập nhật, giữ dưới 80 dòng)

## 1. Thành viên

| Tên   | Vai chính | Bạn kèm | Mạnh | Đang yếu / cần kèm | Ghi chú |
| ----- | --------- | ------- | ---- | ------------------ | ------- |
| Thăng | Stream    | Thắng   |      |                    | Hay dùng Mây; thích được đưa lựa chọn, không thích bị chốt sẵn |
| Phúc  | Signaling + Tài khoản | Thăng |  |                    |         |
| Thắng | Giao diện + Game | Phúc |   | Mới hoàn toàn (28/11 tự nhận chưa có kiến thức gì) → giải thích từ số 0, ví dụ đời thường | Dùng terminal cmd |

## 2. Sở thích của nhóm

- 30/11: Muốn Mây **nói bức tranh ngoài kia trước** rồi mới chọn mức tập; vì mới học nên muốn biết càng nhiều càng tốt; chịu bị chê thẳng.
- Muốn có **lựa chọn** (2–4 phương án, có xem trước) thay vì Mây chốt một kiểu. Thích "chuẩn như ngoài kia" (đã chọn MVC có src/).

## 3. Bẫy đã gặp

- Git báo "dubious ownership" trên máy Thăng (thư mục .git do tài khoản khác tạo) → `git config --global --add safe.directory ...`
- npm 11 cảnh báo bcrypt "install scripts not yet covered" – bcrypt vẫn chạy (đã thử 28/11).

- `npm install` lỗi `better-sqlite3 ... node-gyp ... Could not find Visual Studio` + `EPERM` (máy Thắng, Node 26) → cả lượt cài bị hủy nên `Cannot find module 'express'`. Gói 13.2.0 CÓ sẵn `prebuilds/win32-x64.node`; tắt/mở lại VS Code rồi `npm install` lại là được, không cần cài Visual Studio. Không chắc nguyên nhân gốc (có thể file bị khóa).
- PowerShell báo "running scripts is disabled" khi gõ `npm` → dùng `npm.cmd` hoặc terminal cmd.
- `git pull` báo "Your local changes ... would be overwritten" (29/11, Thắng): nhiều người cùng sửa `du-an/TIEN_DO.md`. Mẹo: **pull trước khi bắt đầu làm**, commit TIEN_DO ngay sau khi Mây cập nhật.
- `getDisplayMedia` (chia sẻ màn hình) chỉ chạy trên `localhost` hoặc `https` → khi ghép 2 máy, **máy chạy server phải làm Host**, máy kia chỉ làm Player qua `http://IP:3000` (player chỉ nhận video nên chạy được).
- 30/11: Wi-Fi máy Thăng ở chế độ **Public**, chưa có luật tường lửa cho Node → máy khác sẽ không vào được cổng 3000. Phải đổi sang Private + cho phép cổng 3000.

## 4. Nhật ký của Mây (mới nhất ở trên)

- 2026-11-30 | Thăng muốn làm xong phần Stream ngay trong ngày, không chờ lịch. Đã thêm FPS/ping, chỉ còn ghép 2 máy với Phúc.

- 2026-11-28 | Thắng vào phiên đầu, chạy được khung code. Thắng dùng terminal cmd.

- 2026-11-28 | Thăng chỉnh: 03/12 chỉ là báo cáo tiến độ, mục tiêu mức 1 + video mức 2, chưa cần truyền thao tác; làm từ số 0. Chốt MVC + chia việc speedrun. Đã dựng khung code/.

- 2026-11-27 | Nhóm chưa biết chia việc, đang phân vân "mỗi người một mảng" hay "ai cũng chạm mỗi phần". Mây đề xuất cách lai ở `CHIA_VIEC.md`. Hạn gần nhất: 03/12 báo cáo tiến độ (mức 2).
