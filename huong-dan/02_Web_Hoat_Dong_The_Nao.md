# 02 – Web hoạt động thế nào? (kiến thức nền tối thiểu)

## 1. Quán ăn: hình dung dễ nhất
| Ngoài đời | Trong web |
|---|---|
| Khách ngồi bàn, xem thực đơn | **Trình duyệt** (Chrome, Edge) – *client* |
| Thực đơn, bàn ghế, trang trí | **Frontend**: HTML, CSS, JavaScript chạy trong trình duyệt |
| Bồi bàn nhận món, mang ra | **Request / Response** (yêu cầu / trả lời) qua giao thức **HTTP** |
| Nhà bếp nấu | **Backend** (server): chương trình chạy trên máy chủ, xử lý logic |
| Kho nguyên liệu | **Cơ sở dữ liệu** (database): nơi lưu người dùng, danh sách game |

## 2. Ba ngôn ngữ của frontend
- **HTML** – *khung xương*: trang có những gì (tiêu đề, nút, ô nhập, video).
  `<button>Chơi ngay</button>`
- **CSS** – *quần áo*: màu, cỡ chữ, bố cục.
  `button { background: purple; color: white; }`
- **JavaScript (JS)** – *cơ bắp*: bấm nút thì làm gì, gọi server, bật video.
  `nut.addEventListener('click', () => alert('Bắt đầu!'))`

## 3. Backend làm gì?
- Nhận yêu cầu, ví dụ "cho tôi danh sách game" → trả lại dữ liệu dạng **JSON** (một kiểu viết dữ liệu: `{"ten": "Minecraft", "the_loai": "Phiêu lưu"}`).
- Kiểm tra đăng nhập, lưu dữ liệu vào database.
- Trong bài này còn làm **"tổng đài" (signaling server)**: giúp hai máy host và player tìm thấy nhau để mở kết nối WebRTC.

Các bạn sẽ viết backend bằng **Node.js** (chạy JavaScript ngoài trình duyệt) với thư viện **Express**. Một ngôn ngữ (JS) cho cả hai phía → học ít hơn.

## 4. API là gì?
API = "danh sách món bếp nhận làm". Ví dụ:
| Phương thức | Địa chỉ | Ý nghĩa |
|---|---|---|
| GET | `/api/games` | Lấy danh sách game |
| POST | `/api/dang-ky` | Gửi thông tin đăng ký |
| POST | `/api/dang-nhap` | Đăng nhập |
GET = lấy về; POST = gửi lên để tạo mới.

## 5. Địa chỉ và cổng
- `http://localhost:3000` = "máy của chính tôi, cửa số 3000". Chỉ máy bạn vào được.
- Máy khác trong cùng Wi-Fi vào bằng **IP nội bộ** của máy bạn, ví dụ `http://192.168.1.15:3000` (xem IP bằng lệnh `ipconfig`, dòng *IPv4 Address*).

## 6. HTTP không đủ cho game – vì sao cần WebSocket và WebRTC
- **HTTP**: hỏi một câu, trả lời một câu, xong cắt. Hợp với trang web thường.
- **WebSocket**: giữ đường dây mở, hai bên nói lúc nào cũng được. Hợp với chat, "tổng đài".
- **WebRTC**: hai trình duyệt nối **thẳng** với nhau, gửi video và dữ liệu rất nhanh. Hợp với stream game.

## 7. Luồng một lần "chơi game" trong bài của các bạn
```
1. Người chơi đăng nhập website  ──HTTP──▶  Backend (Express)
2. Chọn game, bấm "Chơi"          ──WebSocket──▶ Signaling server (Socket.IO)
3. Signaling server báo máy Host: "có người muốn vào phòng ABC"
4. Host và Player trao đổi "thông tin kết nối" qua signaling server
5. Host ◀════ WebRTC nối thẳng ════▶ Player
       video màn hình ──▶      ◀── phím bấm (DataChannel)
```

Đọc tiếp: `03_Cai_Dat_Cong_Cu.md`.
