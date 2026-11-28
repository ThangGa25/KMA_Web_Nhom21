# 05 – Chọn phạm vi và kiến trúc (FILE QUAN TRỌNG NHẤT)

> Lỗi số 1 của nhóm mới: ôm quá nhiều, cuối kỳ không có gì chạy. Hãy chọn **mức** phù hợp, làm xong mức thấp rồi mới lên mức cao.

## 1. Ba mức của bài
| Mức | Làm được gì | Độ khó | Gợi ý |
|---|---|---|---|
| **Mức 1 – Website dịch vụ** | Trang chủ, danh sách game (có tìm kiếm, lọc thể loại), chi tiết game, đăng ký/đăng nhập, trang cá nhân, nút "Chơi" mở trang chờ | Dễ | **Bắt buộc**, làm trước |
| **Mức 2 – Stream thật trong LAN** | Máy host mở trang `host.html`, chia sẻ màn hình game; máy khác mở `player.html`, nhập mã phòng, xem video mượt; phím bấm từ player hiện lên ở host; hiển thị độ trễ, FPS | Trung bình | **Nên làm**, đây là điểm nhấn |
| **Mức 2.5 – Stream qua Internet** | Như mức 2 nhưng hai máy ở hai mạng khác nhau. Cần đưa server lên mạng có `https` và một máy chủ **TURN** chuyển tiếp video | Khó | Sau khi mức 2 ổn; phải có mật khẩu phòng |
| **Mức 3 – Điều khiển thật** | Một chương trình Node.js nhỏ chạy trên host nhận phím từ player và **bấm thật** vào game | Khó | Chỉ làm nếu còn ≥ 2 tuần và mức 2 đã ổn |

Ghi mức nhóm chọn vào `du-an/YEU_CAU.md`.

## 2. Công nghệ chọn sẵn (đừng đổi nếu không có lý do)
| Phần | Công nghệ | Vì sao |
|---|---|---|
| Giao diện | HTML + CSS + JavaScript thuần | Ít thứ phải học nhất, hiểu được từng dòng |
| Server | Node.js + **Express** | Cùng ngôn ngữ JS, tài liệu nhiều |
| Database | **SQLite** (thư viện `better-sqlite3`) | Một file duy nhất, không phải cài máy chủ CSDL. Cài lỗi thì tạm lưu file JSON |
| Đăng nhập | `bcrypt` để mã hóa mật khẩu + `express-session` | Không bao giờ lưu mật khẩu dạng chữ thường |
| Signaling | **Socket.IO** | WebSocket dễ dùng, tự kết nối lại |
| Stream | **WebRTC** có sẵn trong trình duyệt | Không cần cài gì thêm |
| Điều khiển (mức 3) | Node.js + thư viện điều khiển phím/chuột (ví dụ nhóm `nut.js`) | Hỏi AI bản còn được duy trì |

Đề bài bắt dùng công nghệ khác (React, PHP, Java...)? → Ghi vào `du-an/QUYET_DINH.md` và bảo AI theo đề bài.

## 3. Cấu trúc thư mục code
```
code/
├── package.json          ← danh sách thư viện, lệnh chạy (npm tạo ra)
├── server/
│   ├── index.js          ← khởi động Express + Socket.IO, cổng 3000
│   ├── db.js             ← kết nối SQLite, tạo bảng
│   ├── auth.js           ← API đăng ký, đăng nhập, đăng xuất
│   ├── games.js          ← API danh sách game
│   └── signaling.js      ← "tổng đài" WebRTC: phòng, chuyển tin giữa host và player
├── public/               ← mọi thứ trình duyệt tải về
│   ├── index.html        ← trang chủ
│   ├── games.html        ← danh sách game
│   ├── login.html / register.html / profile.html
│   ├── host.html + host.js      ← máy mạnh: chia sẻ màn hình
│   ├── player.html + player.js  ← máy yếu: xem và điều khiển
│   ├── css/style.css
│   └── img/              ← ảnh bìa game
└── agent/                ← (mức 3) chương trình bấm phím thật trên host
```

## 4. Dữ liệu cần lưu (database)
| Bảng | Cột chính |
|---|---|
| `users` | id, username, email, password_hash, created_at |
| `games` | id, ten, the_loai, mo_ta, anh_bia, yeu_cau_cau_hinh |
| `sessions_choi` (phiên chơi) | id, user_id, game_id, ma_phong, bat_dau, ket_thuc |
Dữ liệu game: tự gõ 10–20 game mẫu (seed). Không lấy dữ liệu thật của người khác.

## 5. Kiến trúc mức 2 (stream)
```
           ┌─────────── Server Node.js (máy host hoặc máy bất kỳ trong LAN) ───────────┐
           │  Express: trả file HTML/CSS/JS, API đăng nhập, API game                   │
           │  Socket.IO: phòng "ABC123" → chuyển offer / answer / ICE giữa hai bên      │
           └──────────────▲──────────────────────────────────────▲─────────────────────┘
                          │ WebSocket                            │ WebSocket
                ┌─────────┴─────────┐                  ┌─────────┴─────────┐
                │ host.html         │   WebRTC thẳng   │ player.html       │
                │ getDisplayMedia() │ ═══ video ══════▶│ <video> hiện hình │
                │ RTCPeerConnection │ ◀══ DataChannel ═│ bắt phím, chuột   │
                └───────────────────┘   (phím bấm)     └───────────────────┘
```
Thứ tự kết nối WebRTC (cho AI và cho bạn hiểu khi vấn đáp):
1. Host tạo phòng, nhận mã phòng. Player nhập mã → server ghép hai bên.
2. Host tạo **offer** (lời mời: "tôi gửi video định dạng này") → gửi qua server → Player.
3. Player tạo **answer** (trả lời) → qua server → Host.
4. Hai bên trao đổi **ICE candidate** (các "địa chỉ" có thể nối tới nhau). STUN công khai: `stun:stun.l.google.com:19302`. Cùng Wi-Fi thì thường nối được ngay, không cần TURN.
5. Nối xong: video đi thẳng host → player, server không còn gánh video.

## 6. Bẫy kỹ thuật đã biết trước
- `getDisplayMedia()` chỉ chạy ở **`localhost` hoặc `https`**. Vì vậy: **trang host mở bằng `http://localhost:3000/host.html` ngay trên máy host**. Máy player mở bằng IP LAN (`http://192.168.x.x:3000/player.html`) – vẫn được vì player không cần chia sẻ màn hình.
- Windows Firewall hỏi cho Node.js truy cập mạng → bấm **Allow** (cả *Private network*). Không bấm thì máy khác không vào được.
- Wi-Fi trường học thường **chặn máy nối máy**. Demo bằng điểm phát Wi-Fi từ điện thoại, hoặc router riêng.
- Trình duyệt chặn tự phát video có tiếng: thẻ video thêm `autoplay muted playsinline`, có nút "Bật tiếng".
- Phím bắt ở player: dùng `keydown`/`keyup` và gửi `{type:'key', key:'w', down:true}` qua DataChannel. Nhớ `preventDefault()` cho phím mũi tên, Space để trang không cuộn.
- Mức 3: chương trình điều khiển máy **chỉ nhận lệnh khi có mã phòng đúng**, chỉ chạy trong lúc demo. Đây là điểm thầy/cô hay hỏi về **bảo mật**.

## 7. "Xong" nghĩa là gì (tiêu chí tự chấm)
- Mức 1: người mới vào đăng ký → đăng nhập → tìm game → bấm Chơi, không lỗi đỏ ở Console. Đăng xuất xong không vào trang cá nhân được.
- Mức 2: hai máy khác nhau cùng Wi-Fi, player thấy màn hình host trong < 5 giây sau khi nhập mã; video ≥ 24 FPS; bấm phím ở player thì host thấy trong < 200 ms; tắt host thì player hiện "Mất kết nối".
- Mức 3: bấm W ở player, nhân vật trong game trên host đi lên.

Đọc tiếp: `06_Quy_Trinh_Lam_Bai.md`.
