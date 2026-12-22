# Cloud Gaming – chơi game trên máy chủ, xem qua trình duyệt

Người chơi mua giờ, chọn game trong thư viện, hệ thống cấp một máy chủ rảnh (hoặc xếp hàng), hình ảnh game truyền về trình duyệt bằng **WebRTC** (mã hóa DTLS-SRTP), bàn phím/chuột gửi ngược lại qua DataChannel. Tính tiền theo **từng giây** thực chơi. Admin quản lý game, máy chủ, gói giờ, người dùng, theo dõi phiên chơi và nhật ký hệ thống theo thời gian thực.

**Công nghệ:** Node.js 20+ · Express 5 · MySQL 8 · Socket.IO · HTML/CSS/JavaScript thuần (không framework) · JWT · WebRTC.

---

## 1. Chạy thử nhanh (1 lệnh, không cần cài MySQL)

```bash
npm install
npm run demo
```

Mở **http://localhost:3000**. Lệnh `demo` tự tạo file `.env`, bật một MySQL tạm (lần đầu tải MySQL về, mất vài phút), tạo bảng và nạp dữ liệu mẫu. Tắt bằng `Ctrl+C` – **dữ liệu mất khi tắt**.

### Tài khoản demo

| Vai trò | Email | Mật khẩu |
|---|---|---|
| Quản trị | `admin@cloudgaming.vn` | `Admin@2026` |
| Người chơi (đã có ~3 giờ chơi) | `nguoichoi@cloudgaming.vn` | `Choigame2026` |
| 12 người chơi mẫu khác | xem trang Quản trị > Người dùng | `Choigame2026` |

### Chơi thử ngay trên 1 máy (không cần PC Windows chạy game)

1. Mở tab 1: **http://localhost:3000/may-chu.html** → Mã máy `1`, Khóa = giá trị `DEMO_HOST_KEY` trong `.env` (mặc định `khoa-may-chu-demo-doi-ngay-2026`) → **Kết nối**. Tab này đóng vai máy chủ, chạy game demo *Né Thiên Thạch*.
2. Mở tab 2 (hoặc trình duyệt khác): đăng nhập người chơi → Thư viện → **Né Thiên Thạch** → **Chơi ngay**.
3. Hình game hiện trên tab 2, bấm phím mũi tên để điều khiển. Ô trên cùng hiện FPS, độ trễ, giờ còn lại. Bấm **Thoát game** → xem lịch sử ở trang Tài khoản (đã trừ đúng số giây).

Mua thêm giờ: trang **Gói giờ chơi** → chọn gói → cổng thanh toán **mô phỏng** → bấm *Thanh toán*.

---

## 2. Chạy với MySQL thật (XAMPP / MySQL 8)

```bash
cp .env.example .env      # Windows: copy .env.example .env
# sửa DB_HOST, DB_PORT, DB_USER, DB_PASSWORD trong .env
# đổi JWT_SECRET, PAYMENT_SECRET thành chuỗi ngẫu nhiên >= 32 ký tự:
node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
npm start
```

Server tự tạo CSDL `cloud_gaming`, tạo bảng (migration) và nạp dữ liệu mẫu nếu CSDL trống.

| Lệnh | Việc |
|---|---|
| `npm start` | Chạy server |
| `npm run dev` | Chạy, tự khởi động lại khi sửa code |
| `npm run demo` | Chạy thử với MySQL tạm |
| `npm run db:migrate` / `db:seed` | Chỉ tạo bảng / chỉ nạp dữ liệu mẫu |
| `npm run backup` | Sao lưu CSDL ra `sao-luu/*.json` |
| `npm run restore -- sao-luu/<file>.json` | Khôi phục (ghi đè – dừng server trước) |
| `npm run cert` | Tạo chứng chỉ HTTPS tự ký vào `certs/` |
| `npm run host-agent` | Chạy chương trình máy chủ game trên PC Windows |
| `npm test` | Kiểm thử tự động (tự bật MySQL tạm) |
| `npm run test:e2e` | Kiểm thử trên trình duyệt thật (Playwright + axe) |
| `npm run lint` | Kiểm tra chuẩn code |

### Thanh toán thật bằng chuyển khoản QR (SePay)

Mặc định (`CONG_THANH_TOAN=mo_phong`) hệ thống dùng cổng mô phỏng, không trừ tiền thật. Để nhận tiền thật:

1. Đăng ký [SePay](https://my.sepay.vn), liên kết tài khoản ngân hàng nhận tiền.
2. Tại SePay > **Tích hợp Webhooks** > thêm webhook: URL `https://<tên-miền-của-bạn>/api/thanh-toan/sepay-webhook`, kiểu xác thực **API Key** (SePay gửi header `Authorization: Apikey <khóa>`), gửi cho giao dịch **tiền vào**.
3. Trong `.env` đặt:
   ```
   CONG_THANH_TOAN=sepay
   PUBLIC_URL=https://<tên-miền-của-bạn>
   SEPAY_API_KEY=<khóa API ở bước 2>
   NGAN_HANG=MBBank            # tên ngắn theo https://qr.sepay.vn/banks.json
   SO_TAI_KHOAN=<số tài khoản nhận tiền>
   TEN_TAI_KHOAN=<tên chủ tài khoản>
   ```
   Thiếu biến nào server từ chối khởi động. Chọn `sepay` thì cổng mô phỏng bị tắt (các đường dẫn `/api/cong-mo-phong/*`, `/api/thanh-toan/ipn`, `/api/thanh-toan/ket-qua` trả 404).
4. Luồng: người chơi chọn gói → trang có mã QR (nội dung chuyển khoản = mã đơn) → quét bằng app ngân hàng → SePay gọi webhook → giờ chơi được cộng trong vài giây (đúng 1 lần dù webhook đến trùng).
5. Lệch số tiền, đơn đã thất bại, chuyển khoản 2 lần: hệ thống **không** tự cộng giờ, ghi nhật ký (`thanh_toan_sai_so_tien`, `thanh_toan_trung_don`...) và gắn cờ *Cần xem xét* ở Quản trị > Đơn hàng. Mất webhook: admin bấm **Xác nhận đã nhận tiền** ở đơn đó sau khi đối chiếu sao kê.
   Tiền về sau khi đơn hết hạn: tự cộng giờ nếu còn trong `PAYMENT_LATE_GRACE_HOURS` (mặc định 24 giờ) và gói còn bán đúng giá cũ; ngược lại đơn bị gắn cờ *Cần xem xét* để admin xử lý. Nút **Xác nhận đã nhận tiền** bắt buộc nhập *mã giao dịch ngân hàng* trên sao kê (mỗi mã chỉ dùng cho 1 đơn).
6. Chạy sau proxy (cPanel/Passenger, nginx): đặt `TRUST_PROXY=1` để server thấy đúng IP từng người dùng (nếu không, mọi người chung 1 bộ đếm giới hạn tần suất). Giá trị là **số bước proxy** đứng trước server (0 đến 5; `true` = 1, không bao giờ là "tin mọi địa chỉ"): có 2 proxy nối tiếp thì đặt 2. Đặt thiếu thì thấy IP của proxy; đặt thừa thì kẻ tấn công giả được IP bằng header `X-Forwarded-For`. Webhook SePay có bộ đếm riêng nên không bị người chơi chặn.
7. Máy chủ phải nhận được kết nối từ Internet (webhook do SePay gọi tới). Chạy thử trên máy cá nhân: dùng tunnel (ngrok/cloudflared) trỏ vào cổng của server.

### HTTPS / WSS

`npm run cert`, rồi trong `.env` đặt `HTTPS_CERT=certs/cert.pem`, `HTTPS_KEY=certs/key.pem` → server chạy `https://` và Socket.IO tự dùng `wss://`. Chạy thật trên Internet: dùng chứng chỉ Let's Encrypt qua Nginx/Caddy, đặt `TRUST_PROXY=1`.

---

## 3. Máy chủ game thật (PC Windows)

Mỗi PC cài game chạy chương trình `host-agent`: nhận lệnh từ trung tâm → bật game → quay **đúng cửa sổ game** bằng ffmpeg (Windows Graphics Capture) → nén H.264 → gửi WebRTC thẳng tới người chơi; phím/chuột của người chơi được bấm vào game bằng `SendInput`.

Thêm máy và thêm game đều làm **trên web**, không sửa file cấu hình nào:

1. Trên PC máy chủ: cài [Node.js 20+](https://nodejs.org), chạy `npm install`, cài ffmpeg 8.0+ (`winget install Gyan.FFmpeg`). Agent tự tìm ffmpeg và tự chọn bộ nén hình (NVIDIA → Intel → AMD → CPU).
2. Trang Quản trị > **Máy chủ** > **Thêm máy chủ** → hiện hộp **mã ghép** kèm lệnh sẵn. Mã chỉ **dùng được 1 lần** và **hết hạn sau 15 phút** (không chứa khóa bí mật).
3. Trên PC đó chép lệnh vào cửa sổ dòng lệnh, 1 lần duy nhất: `npm run host-agent -- --ghep <mã ghép>`. Agent đổi mã lấy khóa và lưu vào `host-agent/cau-hinh-may.json`; từ lần sau chỉ cần `npm run host-agent`. Trang Quản trị hiện máy **Online**. Địa chỉ trung tâm phải là `https://`, trừ khi là `localhost` hoặc IP mạng nội bộ (192.168.x, 10.x, 172.16-31.x). Muốn ghép lại sang trung tâm/máy khác với cùng PC: thêm `--ghi-de`.
4. Agent tự quét game (`C:\Games` và các thư mục thư viện Steam, tối đa 4 cấp thư mục, 1000 file .exe; **không** quét Program Files). Vào **Quản lý game** của máy: chọn mỗi game chạy bằng file nào, bấm **Lưu**. Game vừa gán là chơi được ngay. Cài thêm game trên PC thì bấm **Quét lại game**. Tham số chạy game **không gõ tự do trên web**: chỉ chọn được trong danh sách do chủ PC khai trong `host-agent/cau-hinh-may.json` (mặc định rỗng), ví dụ `"thamSoChoPhep": { "supertuxkart.exe": ["--fullscreen", "--lang=vi"] }`; mỗi cờ dạng `--ten` hoặc `--ten=giatri` (giá trị chỉ chữ, số, `. , _ -`; không có `:` `/` `\`), tối đa 10 cờ cho mỗi file. Dữ liệu mẫu có 2 máy PC-LAB-01/02 chỉ để demo giao diện (không có PC thật phía sau).
5. Game mới của thư viện: Quản trị > **Game** > Thêm game, rồi gán file chạy ở bước 4. Bitrate/fps của từng máy chỉnh ở **Cài đặt phát hình** (mặc định 15M, 60 fps).

Mất mã ghép hoặc mã hết hạn? Bấm **Cấp lại khóa** để lấy mã mới (khóa cũ hết hiệu lực, mã cũ chưa dùng bị thu hồi). Muốn quét thư mục khác (kể cả Program Files): thêm `"thuMucGame": ["D:\\Games"]` vào `host-agent/cau-hinh-may.json` **trên chính PC đó** (web không sửa được danh sách này, đó là chủ ý). Thư mục game nên chỉ cho quản trị viên ghi (ví dụ `C:\Games`: bỏ quyền ghi của nhóm Users), vì agent chạy mọi file .exe đã quét trong đó.

> Bảo mật: agent chỉ bật file nằm trong kết quả quét của chính nó và trong các thư mục game được phép, không bao giờ bật trình thông dịch/công cụ hệ thống (node, python, powershell, cmd...); lệnh lạ từ trung tâm bị từ chối (xem ADR-15 trong `docs/kien-truc/KIEN_TRUC.md`).
>
> PC máy chủ nên dành riêng cho việc này: agent chỉ bấm phím khi cửa sổ game đang ở phía trước (không bao giờ bấm nhầm vào cửa sổ khác).

---

## 4. Cấu trúc thư mục

```
src/
  server.js            khởi động: migration, dữ liệu mẫu, HTTP/HTTPS, Socket.IO, bộ giám sát
  app.js               Express: helmet (CSP), giới hạn tần suất, đọc JSON, route, xử lý lỗi
  config.js            đọc .env, kiểm tra cấu hình (sai là dừng ngay)
  routes/index.js      BẢNG TOÀN BỘ API (đọc file này là thấy hết)
  controllers/         nhận yêu cầu, kiểm tra dữ liệu, gọi service, trả JSON
  services/            nghiệp vụ: dieu-phoi (hàng chờ + cấp máy), tinh-gio (trừ giờ), thanh-toan, token, turn...
  sockets/             Socket.IO: người chơi (JWT) và máy chủ game (mã máy + khóa)
  db/                  kết nối, migration SQL, dữ liệu mẫu
public/                giao diện (HTML/CSS/JS thuần); js/admin/ cho trang quản trị
host-agent/            chương trình máy chủ game Windows (agent.js, stream.js, agent-input.js + .ps1)
tests/                 kiểm thử node:test + supertest; tests/e2e/ Playwright
docs/                  PRD, kiến trúc, API, báo cáo kiểm thử, bàn giao
```

Tài liệu: [Yêu cầu sản phẩm](docs/san-pham/PRD.md) · [Kiến trúc & bảo mật](docs/kien-truc/KIEN_TRUC.md) · [API](docs/kien-truc/API_CONTRACT.md) · [Bàn giao](docs/ban-giao/BAN_GIAO_KHACH.md)
