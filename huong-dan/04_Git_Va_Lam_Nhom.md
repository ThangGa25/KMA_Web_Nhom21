# 04 – Git và cách làm việc nhóm

## 1. Git là gì, tại sao bắt buộc dùng
- **Git** = "nút lưu game" cho code. Mỗi lần **commit** là một điểm lưu. AI làm hỏng → quay lại điểm lưu trước.
- **GitHub** = nơi để các điểm lưu trên mạng, cả nhóm cùng lấy về và gửi lên.
- Thầy/cô thường xem lịch sử commit để biết **ai làm gì**. Commit đều đặn = bằng chứng làm việc.

## 2. Năm lệnh dùng hằng ngày
```powershell
git status                     # xem đã sửa file nào
git add .                      # chọn tất cả thay đổi để lưu
git commit -m "Them trang dang nhap"   # tạo điểm lưu, có ghi chú
git pull                       # lấy code mới nhất của nhóm về
git push                       # gửi điểm lưu của mình lên GitHub
```
Thứ tự mỗi buổi: **`git pull` trước khi làm → làm → chạy thử OK → `add` → `commit` → `push`.**

VS Code có giao diện bấm nút thay lệnh: biểu tượng nhánh cây (Source Control) bên trái.

## 3. Tạo kho chung (nhóm trưởng làm một lần)
1. Trên github.com: **New repository** → đặt tên → chọn *Private* → Create.
2. Trong VS Code, Terminal tại thư mục dự án:
```powershell
git init
git add .
git commit -m "Khoi tao du an tu bo huong dan"
git branch -M main
git remote add origin https://github.com/<ten-tai-khoan>/<ten-kho>.git
git push -u origin main
```
3. GitHub → Settings → Collaborators → mời các thành viên.
4. Thành viên khác: `git clone https://github.com/<ten-tai-khoan>/<ten-kho>.git`.

## 4. Nhánh (branch) – để không giẫm chân nhau
- `main` là bản **luôn chạy được**. Không ai sửa trực tiếp vào `main`.
- Mỗi người làm một tính năng trên nhánh riêng:
```powershell
git checkout -b dang-nhap      # tạo nhánh mới tên "dang-nhap"
# ... làm, commit, rồi:
git push -u origin dang-nhap
```
- Lên GitHub bấm **Compare & pull request** → một bạn khác xem qua → **Merge** vào `main`.
- Mới quá thấy khó? Giai đoạn đầu cho phép làm thẳng trên `main`, nhưng **chia file rõ ràng** để hai người không sửa cùng một file.

## 5. Chia việc gợi ý cho nhóm 3–5 người
| Vai | Phụ trách | File chính |
|---|---|---|
| A – Giao diện | Trang chủ, danh sách game, CSS chung | `code/public/*.html`, `style.css` |
| B – Tài khoản | Đăng ký, đăng nhập, database | `code/server/auth.js`, `db.js` |
| C – Stream | Trang host, trang player, WebRTC | `code/public/host.*`, `player.*` |
| D – Signaling + điều khiển | Socket.IO, gửi phím, (nâng cao) agent điều khiển | `code/server/signaling.js` |
| E – Kiểm thử + báo cáo | Chạy thử mọi thứ, viết báo cáo, làm slide | `bao-cao/` |
Ai cũng phải **hiểu tổng thể** (đọc 01–05) và giải thích được phần mình.

## 6. Khi bị xung đột (conflict)
Hai người sửa cùng một dòng → Git báo *CONFLICT*. VS Code sẽ tô màu hai phiên bản, có nút *Accept Current / Accept Incoming / Accept Both*. Không chắc → hỏi AI: "Mình bị conflict ở file X, giải thích hai bên rồi giúp mình chọn".

## 7. Không bao giờ
- Không đưa mật khẩu, file `.env`, thư mục `node_modules` lên GitHub (file `.gitignore` đã chặn sẵn).
- Không `git push --force` khi chưa hiểu nó làm gì (có thể xóa code của bạn khác).

Đọc tiếp: `05_Chon_Pham_Vi_Va_Kien_Truc.md`.
