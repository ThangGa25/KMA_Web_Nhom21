# 01 – Cloud Gaming là gì? (hiểu cho đúng trước khi code)

## 1. Ý tưởng trong một câu
Game chạy trên **một máy mạnh** (máy chủ, gọi là *host*). Máy đó **quay hình màn hình game thành video** và gửi qua mạng tới **máy yếu** (máy khách, gọi là *client*). Người chơi bấm phím trên máy yếu, phím được **gửi ngược** về máy mạnh.

```
   MÁY MẠNH (host)                              MÁY YẾU (client)
 ┌──────────────────┐   ① video màn hình game   ┌──────────────────┐
 │  Game đang chạy  │ ────────────────────────▶ │  Trình duyệt web │
 │  + phần mềm quay │                           │  hiện video      │
 │    và nén video  │ ◀──────────────────────── │  + bắt phím/chuột│
 └──────────────────┘   ② phím, chuột, tay cầm  └──────────────────┘
```

Giống như **xem livestream**, nhưng người xem được **điều khiển** game, và phải **rất nhanh** (độ trễ thấp).

## 2. Ví dụ ngoài đời
- Dịch vụ thương mại: NVIDIA GeForce NOW, Xbox Cloud Gaming. Máy chủ ở trung tâm dữ liệu, người chơi trả phí.
- Tự làm ở nhà: phần mềm mã nguồn mở **Sunshine** (cài trên máy mạnh) + **Moonlight** (cài trên máy yếu). Nên thử để "cảm" được cloud gaming là gì.

## 3. Bốn bài toán kỹ thuật của cloud gaming
| Bài toán | Nói dễ hiểu | Trong bài của các bạn |
|---|---|---|
| **Quay màn hình** (capture) | Chụp màn hình liên tục 30–60 lần/giây | Trình duyệt có sẵn hàm `getDisplayMedia()` |
| **Nén video** (encode) | Ảnh gốc rất nặng, phải nén thành video | Trình duyệt tự làm khi dùng WebRTC |
| **Truyền qua mạng** (stream) | Gửi nhanh, chấp nhận mất vài khung hình | **WebRTC** – công nghệ gọi video trong trình duyệt (như Google Meet) |
| **Gửi điều khiển ngược** (input) | Phím bấm từ máy yếu → máy mạnh | WebRTC *DataChannel* hoặc WebSocket |

**Độ trễ** (latency): thời gian từ lúc bấm phím đến lúc thấy hình thay đổi. Dưới 50 ms là tốt, trên 150 ms là chơi khó chịu. Mạng LAN/Wi-Fi trong nhà thường cho 10–40 ms.

## 4. Sự thật cần biết sớm (để không vỡ kế hoạch)
- **Trình duyệt quay được màn hình, nhưng KHÔNG tự bấm phím vào game trên máy host được.** Đó là giới hạn an toàn của trình duyệt. Muốn điều khiển thật phải có thêm một chương trình nhỏ chạy trên máy host (Node.js + thư viện điều khiển chuột/phím). Đây là phần **nâng cao**, xem file 05.
- Làm một dịch vụ như GeForce NOW thật (nhiều người, nhiều máy chủ, tính tiền) là việc của cả công ty. Bài tập lớn **chỉ cần mô phỏng ý tưởng** và **demo được một luồng stream thật trong mạng LAN**. Thế là đã rất tốt.
- Đừng dùng game lậu để demo. Dùng game miễn phí (ví dụ game trên Steam miễn phí), game trình duyệt, hoặc một game nhỏ tự viết bằng HTML.

## 5. Một "trang web cloud gaming" gồm những gì?
Hai phần, có thể làm độc lập:
1. **Phần website dịch vụ** (giống trang của GeForce NOW): trang chủ giới thiệu, danh sách game, đăng ký/đăng nhập, trang cá nhân, chọn game để "chơi". → Đây là **web thông thường**, dễ, làm trước.
2. **Phần stream** (trái tim kỹ thuật): trang "host" chia sẻ màn hình, trang "player" xem và gửi phím. → Khó hơn, làm sau khi phần 1 chạy.

Đọc tiếp: `02_Web_Hoat_Dong_The_Nao.md`.
