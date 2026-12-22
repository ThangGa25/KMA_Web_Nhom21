# Hướng dẫn đưa Cloud Gaming lên hosting cPanel

Dành cho người không chuyên. Làm lần lượt từ Bước 1 đến Bước 10, **không cần sửa dòng code nào**.
Thời gian dự kiến: 45-60 phút cho lần đầu.

> Quy ước: chữ **in đậm** là tên nút/menu bạn sẽ thấy trên màn hình; `chữ như thế này` là nội dung bạn gõ hoặc dán nguyên văn.
> Tên menu của cPanel có thể khác đôi chút tùy nhà cung cấp hosting (xem mục "Những điều chưa được kiểm chứng" ở cuối).

## 0. Bạn cần có sẵn

| Thứ cần có | Ghi chú |
|---|---|
| Hosting cPanel có mục **Setup Node.js App** (Node 20, 22 hoặc 24) | Hỏi nhà cung cấp nếu không thấy mục này |
| Tên miền đã trỏ về hosting và đã bật **AutoSSL** (ổ khóa https) | Mở `https://ten-mien-cua-ban.vn` thấy trang của cPanel/trang trống mà không báo lỗi chứng chỉ là được |
| Máy tính của bạn có Node.js 20+ | Chỉ để tạo gói zip và sinh mật khẩu ngẫu nhiên |
| Tài khoản SePay (nhận tiền thật) | **Làm sau cùng** (Bước 9). Chưa có thì cứ để cổng thanh toán mô phỏng, không ảnh hưởng các bước trước |

## Bước 1. Tạo gói zip để tải lên

Trên máy bạn, mở Terminal/PowerShell trong thư mục dự án và chạy:

```
npm install
npm run dong-goi
```

Kết quả: file `dist/cloud-gaming-cpanel.zip` (vài trăm KB). Gói này **không chứa** `node_modules`, `tests`, `.env`, chứng chỉ (`certs`), bản sao lưu (`sao-luu`), ảnh người dùng tải lên (`uploads`), cấu hình máy chủ game. Nên không có bí mật nào bị lộ khi tải lên.

## Bước 2. Tạo cơ sở dữ liệu (CSDL) và tài khoản CSDL trong cPanel

1. Vào cPanel > **MySQL® Database Wizard** (hoặc **MySQL Databases**).
2. **Bước 1 - Tạo CSDL**: gõ tên `cloudgaming`. cPanel tự thêm tiền tố tài khoản nên tên thật sẽ giống `cpuser_cloudgaming`. **Ghi lại tên đầy đủ.**
3. **Bước 2 - Tạo người dùng**: gõ tên `app`, bấm **Password Generator** để sinh mật khẩu mạnh, bấm **Copy** và dán vào chỗ lưu tạm (ghi chú an toàn). Tên thật sẽ giống `cpuser_app`. Ghi lại.
4. **Bước 3 - Quyền**: tích **ALL PRIVILEGES** rồi **Next Step**.

Lưu ý: tên CSDL chỉ được gồm chữ, số, gạch dưới. Ứng dụng tự tạo bảng khi chạy lần đầu, bạn không cần nhập SQL nào.

### Kiểm tra phiên bản CSDL (quan trọng)

Hệ thống cần **MySQL 8.0 trở lên** hoặc **MariaDB 10.6 trở lên**.

1. cPanel > **phpMyAdmin**.
2. Ở trang đầu, khung bên phải ghi **Database server**: dòng `Server version: 10.6.x-MariaDB ...` hoặc `8.0.x - MySQL ...`. Đó là phiên bản.
3. Nếu thấp hơn (ví dụ MySQL 5.7, MariaDB 10.3/10.5): ứng dụng sẽ **từ chối chạy** và báo "CSDL ... quá cũ". Hãy nhờ nhà cung cấp hosting nâng phiên bản CSDL (hoặc đổi gói hosting), rồi làm lại từ đầu bước này. Đừng cố ép chạy.

## Bước 3. Tải mã nguồn lên

Chọn **một** trong hai cách.

**Cách A - File Manager (dễ nhất)**
1. cPanel > **File Manager** > vào thư mục gốc tài khoản (`/home/cpuser`).
2. Bấm **+ Folder**, tạo thư mục `cloud-gaming` (nằm **ngoài** `public_html`, để người lạ không tải được mã nguồn).
3. Vào `cloud-gaming`, bấm **Upload**, chọn `cloud-gaming-cpanel.zip`.
4. Chọn file zip > **Extract** > giải nén ngay trong `cloud-gaming`. Sau khi xong phải thấy `app.js`, `package.json`, thư mục `src`, `public` nằm trực tiếp trong `cloud-gaming`.
5. Xóa file zip đi cho gọn.

**Cách B - Git (nếu hosting có Git Version Control)**: cPanel > **Git™ Version Control** > **Create** > dán địa chỉ kho mã > Repository Path `/home/cpuser/cloud-gaming`. Cập nhật sau này bằng **Update from Remote**.

## Bước 4. Tạo ứng dụng Node.js

1. cPanel > **Setup Node.js App** > **Create Application**.
2. Điền:

| Ô | Giá trị |
|---|---|
| Node.js version | Bản cao nhất có (20, 22 hoặc 24 đều được) |
| Application mode | `Production` |
| Application root | `cloud-gaming` |
| Application URL | Chọn tên miền của bạn, để trống phần đường dẫn |
| Application startup file | `app.js` |

3. Bấm **Create**.

## Bước 5. Cài thư viện (npm install)

1. Trong trang ứng dụng vừa tạo, bấm **Run NPM Install** và đợi (1-3 phút). Báo thành công là được.
2. Nếu có thông báo vàng về `node-datachannel` thì **bỏ qua** (đó là thư viện chỉ dùng cho máy chủ game, không cần trên hosting).
3. Không thấy nút? Dùng Terminal của cPanel (nếu có): chạy lệnh `source` dòng "Enter to the virtual environment" mà cPanel hiển thị ở đầu trang ứng dụng, sau đó `cd ~/cloud-gaming && npm install --omit=dev`.

## Bước 6. Nhập biến môi trường

Hosting **không dùng file `.env`**. Trong trang ứng dụng, mục **Environment variables** > **Add Variable**, thêm từng dòng sau (tên bên trái, giá trị bên phải):

| Tên | Giá trị | Ghi chú |
|---|---|---|
| `NODE_ENV` | `production` | |
| `PUBLIC_URL` | `https://ten-mien-cua-ban.vn` | Phải là `https`, **không** có dấu `/` ở cuối. Mã ghép máy chủ và link thanh toán dùng địa chỉ này |
| `TRUST_PROXY` | `1` | Hosting đứng sau 1 lớp proxy. Đặt sai thì giới hạn tần suất và nhật ký ghi sai IP |
| `DB_HOST` | `localhost` | |
| `DB_PORT` | `3306` | |
| `DB_USER` | `cpuser_app` | Tên đầy đủ ở Bước 2 (không dùng `root`) |
| `DB_PASSWORD` | mật khẩu ở Bước 2 | |
| `DB_NAME` | `cpuser_cloudgaming` | Tên đầy đủ ở Bước 2 |
| `JWT_SECRET` | chuỗi ngẫu nhiên >= 32 ký tự | Sinh ở dưới |
| `PAYMENT_SECRET` | chuỗi ngẫu nhiên >= 32 ký tự, **khác** JWT_SECRET | Sinh ở dưới |
| `DEMO_HOST_KEY` | một chuỗi ngẫu nhiên khác | Chỉ để ứng dụng khỏi từ chối khởi động nếu còn giá trị mẫu; không dùng |
| `ADMIN_EMAIL` | email của bạn | **Chỉ cho lần chạy đầu** (xem Bước 7) |
| `ADMIN_MAT_KHAU` | mật khẩu >= 12 ký tự | **Chỉ cho lần chạy đầu**, sẽ xóa sau |
| `UPLOAD_DIR` | `/home/cpuser/cloud-gaming-uploads` | Thư mục ảnh tải lên, nằm ngoài thư mục mã để cập nhật code không làm mất. Tự tạo thư mục này trong File Manager |

Không đặt `PORT` (hosting tự cấp; có thể là đường dẫn socket, ứng dụng đã xử lý). Không đặt `HTTPS_CERT`/`HTTPS_KEY` (HTTPS do AutoSSL của hosting lo). Không đặt `SEED_AUTO` (production không nạp dữ liệu mẫu có mật khẩu công khai).

**Sinh chuỗi ngẫu nhiên** (chạy trên máy bạn, 2 lần, mỗi lần dán 1 kết quả):

```
node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
```

Bấm **Save** sau khi nhập xong.

## Bước 7. Chạy lần đầu và tạo quản trị viên

1. Bấm **Restart** trong trang ứng dụng.
2. Mở `https://ten-mien-cua-ban.vn/api/suc-khoe`. Thấy `{"trangThai":"ok",...}` là ứng dụng và CSDL đang chạy tốt.
3. Mở `https://ten-mien-cua-ban.vn/dang-nhap.html`, đăng nhập bằng `ADMIN_EMAIL` và `ADMIN_MAT_KHAU` đã nhập. Lần chạy đầu ứng dụng tự tạo bảng và tạo đúng 1 tài khoản quản trị này (không có dữ liệu mẫu).
4. **Đổi mật khẩu ngay**: vào **Tài khoản** > đổi mật khẩu (đặt mật khẩu mới chưa từng dùng ở nơi khác).
5. Quay lại cPanel, **xóa biến `ADMIN_MAT_KHAU`** (và `ADMIN_EMAIL`), **Save**, **Restart**. Từ giờ không còn mật khẩu nằm trong cấu hình.
6. Vào **Quản trị** thêm game, gói giờ, máy chủ theo `README.md`.

> Cảnh báo: **đừng** đặt `SEED_AUTO=1` trên hosting thật. Dữ liệu mẫu kèm tài khoản `admin@cloudgaming.vn / Admin@2026` ai cũng biết.

## Bước 8. Giữ ứng dụng luôn chạy (rất nên làm)

Cloud Gaming nhớ một số thứ **trong bộ nhớ** của tiến trình: tab nào đang điều khiển phiên chơi, máy chủ game nào đang online, bộ đếm chống dò mật khẩu. Hosting dùng Passenger có thể **tắt ứng dụng khi lâu không có người truy cập** hoặc khởi động lại khi bạn bấm Restart. Hệ quả:

| Khi ứng dụng khởi động lại | Điều gì xảy ra |
|---|---|
| Phiên đang chơi | Bị đóng khi ứng dụng khởi động lại (hệ thống tự dọn các phiên dở dang). Người chơi phải xin chơi lại |
| Máy chủ game (host agent) | Tự kết nối lại sau vài giây, không cần làm gì |
| Bộ đếm giới hạn đăng nhập/webhook | Về 0 (không nghiêm trọng) |
| Người chơi lần đầu mở trang sau thời gian ngủ | Trang chậm vài giây (ứng dụng đang khởi động) |

Để hạn chế, làm **cả hai** việc sau:

1. **Chỉ 1 bản chạy**: hệ thống chỉ đúng khi có **1** tiến trình. Nếu cPanel/hosting cho chọn số bản chạy (Passenger "max instances"/"min instances"), đặt **cả hai bằng 1** (`PassengerMinInstances 1`, `PassengerMaxPoolSize 1` nếu bạn có quyền sửa cấu hình, thường phải nhờ nhà cung cấp). Chạy 2 bản sẽ làm người chơi và máy chủ game "không thấy nhau".
2. **Gọi định kỳ để ứng dụng không bị ngủ**: cPanel > **Cron Jobs** > **Add New Cron Job**: chọn **Once Per Five Minutes** (`*/5 * * * *`), ô Command điền:

```
curl -fsS https://ten-mien-cua-ban.vn/api/suc-khoe > /dev/null
```

Không có cách nào là tuyệt đối trên hosting dùng chung: nhà cung cấp vẫn có thể khởi động lại ứng dụng khi bảo trì hoặc vượt giới hạn tài nguyên. Nếu cần chạy ổn định cho nhiều người chơi cùng lúc, nên dùng VPS.

## Bước 9. Thanh toán thật bằng SePay (làm sau cùng)

1. Có tài khoản SePay và liên kết ngân hàng xong, ở `my.sepay.vn` > **Tích hợp Webhooks** > thêm webhook:
   - URL: `https://ten-mien-cua-ban.vn/api/thanh-toan/sepay-webhook`
   - Kiểu xác thực: **API Key**, tạo một khóa >= 16 ký tự và sao chép.
2. Trong cPanel thêm các biến: `CONG_THANH_TOAN` = `sepay`, `SEPAY_API_KEY` = khóa ở trên, `NGAN_HANG` = tên ngắn ngân hàng (ví dụ `MBBank`, danh sách ở `https://qr.sepay.vn/banks.json`), `SO_TAI_KHOAN`, `TEN_TAI_KHOAN` (không dấu). **Save** > **Restart**.
3. Thiếu bất kỳ biến nào thì ứng dụng không khởi động và ghi rõ biến thiếu (xem Bước 11 để xem log).
4. Thử: tạo đơn nạp giờ nhỏ nhất bằng một tài khoản người chơi, quét mã QR chuyển đúng số tiền, đợi vài giây thấy giờ được cộng. Khi chọn `sepay`, nút "đã trả" của cổng mô phỏng bị tắt hẳn.

## Bước 10. Nối máy chủ game (PC chạy game) vào hosting

Máy chủ game là chiếc PC Windows có card đồ họa chạy game thật. Nó **không** nằm trên hosting mà tự kết nối ra ngoài.

1. Trên web, đăng nhập quản trị: **Quản trị > Máy chủ > Thêm máy**. Web hiện một lệnh có **mã ghép** (dùng 1 lần, hết hạn sau 15 phút).
2. Trên PC máy chủ game (đã cài theo `README.md`: Node.js, ffmpeg, thư mục `host-agent`), mở Terminal và dán đúng lệnh vừa hiện:

```
npm run host-agent -- --ghep <mã ghép>
```

3. Agent đổi mã lấy khóa rồi tự lưu vào `host-agent/cau-hinh-may.json` (không đưa lên Git). Lần sau chỉ cần `npm run host-agent`.
4. Trang **Quản trị > Máy chủ** chuyển máy sang **online**. Mã ghép chỉ đúng khi `PUBLIC_URL` (Bước 6) đúng, nếu agent báo không tìm thấy trung tâm thì kiểm tra lại biến này.
5. Nếu hosting không chuyển tiếp WebSocket, trình duyệt và agent **tự chuyển sang chế độ thăm dò (polling)** và vẫn dùng được. Hơi chậm hơn một chút ở khâu báo tin, hình ảnh đi trực tiếp giữa máy chủ game và người chơi nên không bị ảnh hưởng.
6. Không có TURN: người chơi và máy chủ ở hai mạng quá khác nhau có thể không nối được hình (đã ghi trong `BAN_GIAO_KHACH.md`).

## Bước 11. Kiểm tra sức khỏe và xem lỗi

| Việc | Cách làm |
|---|---|
| Ứng dụng có sống không | Mở `https://ten-mien-cua-ban.vn/api/suc-khoe`: thấy `"trangThai":"ok"` là tốt |
| Xem lỗi khởi động | File Manager > thư mục ứng dụng > `stderr.log` hoặc `logs/`; hoặc trang **Setup Node.js App** > liên kết log (tên có thể khác tùy hosting) |
| Xem phiên bản CSDL mà ứng dụng đang dùng | Dòng `[CSDL] Máy chủ CSDL: ...` ở đầu log mỗi lần khởi động |
| Sao lưu | cPanel > **Backup** hoặc **phpMyAdmin > Export** (CSDL) + thư mục `UPLOAD_DIR` (ảnh). Thử khôi phục thật một lần |

## Bước 12. Cập nhật phiên bản sau này

1. Tạo zip mới (Bước 1), tải lên, giải nén **đè** (không xóa `UPLOAD_DIR`).
2. **Run NPM Install** nếu `package.json` đổi.
3. **Restart**. Bảng CSDL tự cập nhật khi khởi động, dữ liệu cũ giữ nguyên.

## Bảng xử lý sự cố

| Dấu hiệu | Nguyên nhân thường gặp | Cách xử lý |
|---|---|---|
| Trang báo `503` / `Incomplete response received from application` | Ứng dụng chết lúc khởi động | Xem `stderr.log`; thường do thiếu/sai biến ở Bước 6 |
| Log: `Cấu hình sai ... JWT_SECRET phải dài ít nhất 32 ký tự` | Bí mật quá ngắn hoặc chưa nhập | Sinh lại bằng lệnh ở Bước 6 |
| Log: `production mà PUBLIC_URL không phải https` | `PUBLIC_URL` đang là `http://` | Sửa thành `https://...` |
| Log: `production mà ... vẫn là giá trị mẫu` | Còn để giá trị mẫu của `.env.example` | Đổi bí mật và `DEMO_HOST_KEY` |
| Log: `CSDL ... quá cũ` | MySQL < 8.0 hoặc MariaDB < 10.6 | Nhờ nhà cung cấp nâng CSDL (Bước 2) |
| Log: `Sai DB_USER/DB_PASSWORD` (`ER_ACCESS_DENIED_ERROR`) | Sai tên/mật khẩu CSDL, hoặc quên cấp quyền | Kiểm tra tên có đủ tiền tố `cpuser_`, cấp lại ALL PRIVILEGES ở **MySQL Databases** |
| Log: `Unknown database` hoặc `ER_DBACCESS_DENIED_ERROR` | `DB_NAME` sai/chưa gán cho người dùng | Tạo CSDL trước, gán người dùng vào CSDL |
| Log: `ECONNREFUSED` | `DB_HOST`/`DB_PORT` sai | Dùng `localhost` và `3306` |
| Trang chạy nhưng đăng nhập lỗi sau vài phút | Có hơn 1 bản chạy, hoặc ứng dụng bị khởi động lại | Xem Bước 8 |
| Đăng nhập thành công rồi lại bị đăng xuất liên tục | `PUBLIC_URL` không phải https hoặc `TRUST_PROXY` sai | Kiểm tra Bước 6 |
| Mọi người dùng bị tính chung 1 giới hạn đăng nhập ("thao tác quá nhanh") | `TRUST_PROXY` thiếu (đang là 0) | Đặt `TRUST_PROXY=1` |
| Chơi game: kết nối chậm / chỉ thấy "đang chờ" | Hosting không chuyển WebSocket, đang dùng polling | Bình thường, vẫn chạy; kiểm tra thêm TURN nếu không lên hình |
| Máy chủ game không online | Sai mã ghép, mã hết hạn (15 phút), `PUBLIC_URL` sai, PC chặn tường lửa ra ngoài | Tạo mã ghép mới ở Bước 10 |
| Ảnh bìa game mất sau khi cập nhật | `UPLOAD_DIR` nằm trong thư mục mã | Đặt `UPLOAD_DIR` ra ngoài (Bước 6) rồi tải ảnh lại |
| Webhook SePay báo lỗi 401 | `SEPAY_API_KEY` ở cPanel khác khóa đặt ở SePay | Đặt hai nơi giống hệt |
| Nạp tiền xong không thấy cộng giờ | Chưa nhận webhook, số tiền khác gói, đơn đã hết hạn | Xem **Quản trị > Đơn hàng** đơn có nhãn cần xem xét và xác nhận tay |
| `npm install` lỗi hết bộ nhớ/thời gian | Giới hạn tài nguyên hosting | Thử lại; hoặc nhờ nhà cung cấp tăng giới hạn |

## Những điều chưa được kiểm chứng

Các mục sau chưa chạy thử trên hosting thật của bạn (chỉ được kiểm thử trên máy phát triển với MySQL 8.4 và MariaDB 10.6.21):

- Tên chính xác của các menu cPanel và cách xem log tùy nhà cung cấp.
- Cài đặt Passenger (số bản chạy, thời gian chờ trước khi tắt): có chỉnh được hay không do nhà cung cấp quyết định.
- Proxy của hosting có gửi `X-Forwarded-For` hay không. Nếu không, ứng dụng vẫn chạy nhưng nhật ký ghi IP `0.0.0.0` và mọi người dùng chung một bộ đếm giới hạn. Kiểm tra: đăng nhập thử, xem **Quản trị > Nhật ký hệ thống**, cột IP.
- Tốc độ polling thay cho WebSocket khi có nhiều người chơi.

Sau khi triển khai xong, ghi kết quả thật vào `docs/ban-giao/BAN_GIAO_KHACH.md`.
