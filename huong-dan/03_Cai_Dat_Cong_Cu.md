# 03 – Cài đặt công cụ (làm một lần, mỗi thành viên tự làm trên máy mình)

> Hướng dẫn cho Windows. Cài bản mới nhất từ trang chính thức. Nếu giao diện khác ảnh chụp trên mạng thì hỏi AI: "Mình đang cài X, màn hình hiện Y, bấm gì?"

## 1. Danh sách cần cài
| Công cụ | Để làm gì | Lấy ở đâu |
|---|---|---|
| **VS Code** | Chỗ viết code | code.visualstudio.com |
| **Node.js (bản LTS)** | Chạy JavaScript phía server, có kèm `npm` để cài thư viện | nodejs.org → nút *LTS* |
| **Git** | Lưu lịch sử code, làm nhóm | git-scm.com |
| **Tài khoản GitHub** | Kho code chung của nhóm trên mạng | github.com |
| **Google Chrome hoặc Edge** | Chạy thử web, có công cụ kiểm tra lỗi (F12) | đã có sẵn |
| **Claude Code** (hoặc AI khác) | Trợ lý viết code | Extension "Claude Code" trong VS Code |

## 2. Kiểm tra đã cài đúng
Mở VS Code → menu **Terminal → New Terminal** → gõ từng dòng, Enter:
```powershell
node -v      # phải ra số, ví dụ v24.x.x
npm -v       # phải ra số
git --version
```
Báo lỗi "không nhận ra lệnh" (*not recognized*) → đóng hẳn VS Code, mở lại. Vẫn lỗi → cài lại, nhớ tích ô "Add to PATH".

Lần đầu dùng Git, khai báo tên (dùng tên và email của bạn):
```powershell
git config --global user.name "Ten Cua Ban"
git config --global user.email "email@cua.ban"
```

## 3. Extension (tiện ích) nên cài trong VS Code
Bấm biểu tượng 4 ô vuông bên trái (Extensions), tìm và cài:
- **Claude Code** – trợ lý AI.
- **Live Server** – mở file HTML và tự tải lại khi lưu (dùng ở giai đoạn đầu).
- **Prettier** – tự căn chỉnh code cho đẹp.
- **Vietnamese Language Pack** (nếu muốn menu tiếng Việt).

## 4. Mở dự án
VS Code → **File → Open Folder** → chọn thư mục dự án (thư mục có file README.md này). Bấm *Yes, I trust the authors*.

## 5. Công cụ F12 trong trình duyệt – người bạn thân nhất
Mở trang web → bấm **F12**:
- Tab **Console**: lỗi JavaScript hiện chữ đỏ ở đây. **Gặp lỗi luôn chụp/chép chữ đỏ này đưa cho AI.**
- Tab **Network**: xem trang gọi server những gì, cái nào lỗi (màu đỏ).
- Tab **Elements**: xem HTML/CSS, sửa thử trực tiếp.
- Riêng WebRTC: mở `chrome://webrtc-internals` (Edge: `edge://webrtc-internals`) để xem kết nối, số khung hình, độ trễ.

Đọc tiếp: `04_Git_Va_Lam_Nhom.md`.
