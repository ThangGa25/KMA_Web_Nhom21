# SỔ TAY CỦA MÂY (trí nhớ của trợ lý; Mây tự cập nhật, giữ dưới 80 dòng)

## 1. Thành viên

| Tên   | Vai chính | Bạn kèm | Mạnh | Đang yếu / cần kèm | Ghi chú |
| ----- | --------- | ------- | ---- | ------------------ | ------- |
| Thăng | Stream    | Thắng   |      |                    | Hay dùng Mây; thích được đưa lựa chọn, không thích bị chốt sẵn; Git (commit, push) luôn tự gõ, Mây chỉ hướng dẫn lệnh, kể cả khi được nhờ |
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
- 30/11: Wi-Fi máy Thăng từng ở chế độ **Public** → ĐÃ XỬ LÝ (kiểm 30/11 tối): Wi-Fi "Punpun" là Private, tường lửa cho phép Node.js (Private + Public). IP Wi-Fi lúc đó 192.168.1.119 (có thể đổi khi router cấp lại – xem dòng in ra khi `npm start`). Máy có card mạng ảo VMware (192.168.241.x, 192.168.218.x) – đừng đưa nhầm IP này cho Phúc.

- 30/11: Máy Thăng **không có Chrome, chỉ có Edge** (bản 158). Game It Takes Two ở `C:\APP\It Takes Two\...`. Cờ `--auto-select-desktop-capture-source` chỉ có tác dụng khi Edge mở bằng **hồ sơ riêng** (`--user-data-dir`); dùng chung hồ sơ với Edge đang mở thì cờ bị bỏ qua.
- Thử máy chủ tự bật game trên 1 máy chỉ được ~15 FPS (game + nén + giải nén tranh nhau) → số đo thật phải lấy trên 2 máy.

- 30/11: `@nut-tree-fork/nut-js` (cách B) có trong `package.json` dù đã chốt cách A – Thăng cài thử lúc 18:30. Không code nào dùng; nhắc gỡ (`npm uninstall @nut-tree-fork/nut-js`) trước khi tạo PR.
- 30/11: `C:\APP\GameVat\PvZ\plantsvszombies_..._en_3_1.exe` là **bộ cài** PopCap (có DRM), không phải game. Cài xong mới có `PlantsVsZombies.exe`; DRM có thể mở tiến trình con tên khác → nếu không tìm thấy cửa sổ thì điền `tienTrinh` trong may-chu-game.json.
- 30/11: Thăng đang dùng máy thì đừng tự chạy thử bấm phím giả (lần thử Notepad bị cắt ngang) → để Thăng tự thử.

- 30/11: Mây thử bằng Git Bash: `cmd &` rồi `kill $!` KHÔNG tắt được node.exe trên Windows (tiến trình sót lại) → dùng PowerShell `Start-Process -PassThru` + `Stop-Process -Id`. Sau khi thử luôn kiểm tra còn node.exe nào không.
- 30/11: Tên đăng nhập phải ≥ 3 ký tự (auth.controller của Phúc) – test dùng tên ngắn sẽ hỏng dây chuyền.

## 4. Nhật ký của Mây (mới nhất ở trên)

- 2026-11-30 | Thăng chốt làm mức 2 (trung tâm + nhiều máy chủ game) TRƯỚC 03/12 dù Mây khuyên để sau; Mây làm theo, ghi mốc an toàn trưa 02/12. Code xong, 33/33 test, chưa thử trình duyệt thật.

- 2026-11-30 | Thăng nhờ "làm hết mọi thứ" + thêm 4 game ở `C:\APP\GameVat`. Đã code xong điều khiển + 2 chế độ chuột (QD-12), 26/26 test; chưa thử tay.

- 2026-11-30 | Thăng không chịu "03/12 chỉ có video" (cloud gaming mà như xem YouTube thì vô nghĩa) → QD-11: điều khiển chuột + phím cơ bản trước 03/12, Thăng tự nhận làm trọn; tối ưu (bảo mật đầy đủ, nhiều máy chủ) để sau. Thăng muốn thử cả 2 cách agent rồi mới chọn.

- 2026-11-30 | Thăng hỏi bản chất cloud gaming (tưởng "nhiều người chung 1 bản game"); Mây giải thích 1 người = 1 phiên. Thăng chọn làm **máy chủ tự bật game kiểu tự động hẳn** ngay trước 03/12 (QD-10), chạy được với It Takes Two.

- 2026-11-30 | Thăng muốn làm xong phần Stream ngay trong ngày, không chờ lịch. Đã thêm FPS/ping, chỉ còn ghép 2 máy với Phúc.

- 2026-11-28 | Thắng vào phiên đầu, chạy được khung code. Thắng dùng terminal cmd.

- 2026-11-28 | Thăng chỉnh: 03/12 chỉ là báo cáo tiến độ, mục tiêu mức 1 + video mức 2, chưa cần truyền thao tác; làm từ số 0. Chốt MVC + chia việc speedrun. Đã dựng khung code/.

- 2026-11-27 | Nhóm chưa biết chia việc, đang phân vân "mỗi người một mảng" hay "ai cũng chạm mỗi phần". Mây đề xuất cách lai ở `CHIA_VIEC.md`. Hạn gần nhất: 03/12 báo cáo tiến độ (mức 2).
