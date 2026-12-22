# PRD – Cloud Gaming (bài tập lớn môn Phát triển web)

> Tiêu chí nghiệm thu `AC-xx` viết dạng Cho/Khi/Thì.

## 1. Mục tiêu sản phẩm
Người chơi dùng **bất kỳ thiết bị nào có trình duyệt** (laptop yếu, điện thoại) để chơi game chạy trên một **máy chủ chơi game (host)** cấu hình cao. Hình ảnh game được nén và gửi về trình duyệt qua **WebRTC**; bàn phím/chuột của người chơi đi ngược lại qua **DataChannel**. Người chơi trả tiền theo **gói giờ chơi**.

Người dùng thật của mã nguồn là **nhóm sinh viên**: mọi phần phải đọc hiểu được để thi vấn đáp (HTML/CSS/JS thuần, Express, MySQL, chú thích tiếng Việt).

## 2. Vai trò
| Vai | Làm gì | Đăng nhập bằng |
|---|---|---|
| Khách (chưa đăng nhập) | Xem trang chủ, thư viện game, bảng giá | – |
| Người chơi (`player`) | Đăng ký, mua gói giờ, xếp hàng, chơi, xem lịch sử | Email + mật khẩu → JWT |
| Quản trị viên (`admin`) | Quản lý game, máy chủ, gói giờ, người dùng; giám sát phiên, hàng chờ, nhật ký, đơn hàng | Email + mật khẩu → JWT |
| Máy chủ chơi game (host) | Chạy game, phát hình, nhận phím/chuột | Mã máy + khóa bí mật (không phải JWT người dùng) |

## 3. Luồng chính (một ngày làm việc)
**Người chơi Minh:** đăng ký → được 0 phút → mua "Gói 5 giờ" qua cổng thanh toán (mô phỏng) → số dư 300 phút → vào Thư viện, lọc "Đua xe", mở SuperTuxKart → bấm **Chơi ngay** → nếu có máy rảnh: được cấp máy ngay; nếu hết máy: vào **hàng chờ**, thấy vị trí "Bạn đứng thứ 2" cập nhật theo thời gian thực → được cấp máy → trang chơi tự kết nối, thấy hình game, FPS, độ trễ, thời gian còn lại → chơi bằng bàn phím/chuột → bấm Thoát → hệ thống trừ đúng số giây đã chơi → xem Lịch sử phiên + Lịch sử giao dịch.

**Quản trị Lan:** đăng nhập → Bảng điều khiển (máy online, phiên đang chạy, hàng chờ, doanh thu 14 ngày) → thêm game mới (ảnh bìa) → tạo máy chủ mới, nhận khóa bí mật (hiện **một lần**) → đặt một máy sang "Bảo trì" → thấy một phiên bất thường, **kết thúc cưỡng bức** → khóa tài khoản vi phạm → xem nhật ký hệ thống lọc theo "đăng nhập thất bại".

**Máy chủ PC-01:** chạy chương trình máy chủ (`npm run host-agent`) hoặc trang `/may-chu.html` → xác thực bằng mã máy + khóa → khai báo game đã cài → chờ lệnh → nhận phiên → bật game, phát hình → khi phiên kết thúc thì tắt game, trở về rảnh.

## 4. Máy trạng thái phiên chơi (`phien_choi.trang_thai`)
```
cho_may ──cấp máy──> dang_khoi_dong ──WebRTC nối xong──> dang_choi ──thoát/hết giờ/admin──> ket_thuc
   │                       │                                │
   └─hủy / chờ quá 15 phút─┴─> huy        máy chủ lỗi/mất kết nối ─────────────> loi
```
- Mỗi người chơi tối đa **1** phiên ở trạng thái `cho_may|dang_khoi_dong|dang_choi` (ràng buộc UNIQUE trong CSDL).
- Mỗi máy chủ tối đa **1** phiên `dang_khoi_dong|dang_choi` (ràng buộc UNIQUE trong CSDL).
- Chỉ tính tiền thời gian ở trạng thái `dang_choi` (từ lúc nối xong đến lúc kết thúc), theo **giây**.

## 5. Quy tắc nghiệp vụ
- BR-01 Số dư giờ chơi lưu bằng **giây** (số nguyên). Mọi thay đổi số dư đi kèm **một dòng sổ cái** (`so_cai_gio`) trong cùng transaction; tổng sổ cái = số dư.
- BR-02 Tiền lưu bằng **đồng (VND) số nguyên**. Đơn hàng chỉ cộng giờ **một lần** dù cổng gọi lại nhiều lần (idempotent).
- BR-03 Kết quả thanh toán chỉ được tin khi **chữ ký HMAC-SHA512** đúng và **số tiền khớp** đơn hàng.
- BR-04 Muốn vào hàng chờ phải có số dư ≥ 60 giây. Hết số dư khi đang chơi → phiên tự kết thúc (cảnh báo trước 5 phút).
- BR-05 Hàng chờ FIFO theo game: máy rảnh có game X cấp cho người đợi X lâu nhất. Người chờ game Y không bị chặn bởi người chờ X.
- BR-06 Máy chủ "Bảo trì" hoặc mất kết nối không được cấp. Máy mất kết nối giữa phiên → phiên `loi`, chỉ trừ thời gian đã chơi.
- BR-07 Chỉ chủ phiên điều khiển phiên; cùng lúc chỉ **một** kết nối điều khiển (tab mới thay tab cũ). Admin không xem lén hình của người chơi.
- BR-08 Tài khoản bị khóa: mọi yêu cầu bị từ chối ngay (kể cả token còn hạn), phiên đang chơi bị kết thúc.
- BR-09 Không ai sửa tay số dư; chỉnh tay (nếu cần) là một dòng sổ cái `dieu_chinh` có ghi nhật ký.

## 6. Tiêu chí nghiệm thu (AC)
### Tài khoản & xác thực (REQ-01, REQ-09)
- AC-01 Cho email chưa dùng, mật khẩu ≥ 8 ký tự có chữ và số, Khi đăng ký, Thì tạo tài khoản `player`, mật khẩu băm bcrypt, đăng nhập luôn. Email trùng → 409; mật khẩu yếu → 400.
- AC-02 Khi đăng nhập đúng, Thì nhận access token JWT (15 phút) + refresh token trong cookie httpOnly (7 ngày). Sai → 401 với thông báo chung "Email hoặc mật khẩu không đúng".
- AC-03 Khi access token hết hạn, Thì trang tự gọi `/api/auth/refresh`, được cặp token mới; refresh token cũ bị thu hồi. Dùng lại refresh token đã thu hồi → thu hồi **tất cả** phiên đăng nhập của tài khoản (chống trộm token).
- AC-04 Khi đăng xuất, Thì refresh token bị thu hồi, cookie bị xóa.
- AC-05 Người chơi gọi API `/api/admin/*` → 403. Không token → 401.
- AC-06 Đổi mật khẩu cần mật khẩu cũ đúng; sau đổi, các phiên đăng nhập khác bị thu hồi.
### Thư viện game (REQ-02)
- AC-07 Khách xem danh sách game đang hiện, tìm theo tên, lọc thể loại, phân trang; mỗi game hiện số máy rảnh/online.
- AC-08 Admin thêm/sửa/ẩn game; ảnh bìa chỉ nhận PNG/JPEG/WebP ≤ 2 MB kiểm tra **theo nội dung file**; game ẩn không hiện với người chơi.
### Máy chủ (REQ-03, REQ-12)
- AC-09 Admin tạo máy chủ → nhận khóa bí mật hiện một lần (CSDL chỉ lưu mã băm). Cấp lại khóa → khóa cũ hết hiệu lực.
- AC-10 Máy chủ kết nối với khóa sai → bị từ chối và ghi nhật ký `host_sai_khoa`. Khóa đúng → online, khai báo game đã cài.
- AC-11 Admin đặt máy "Bảo trì" → không được cấp phiên mới.
### Hàng chờ & cấp phát (REQ-04)
- AC-12 Có máy rảnh có game → cấp ngay (`dang_khoi_dong`), máy nhận lệnh bật game.
- AC-13 Hết máy → vào hàng chờ, người chơi thấy vị trí cập nhật thời gian thực (Socket.IO); máy rảnh → người đợi lâu nhất được cấp.
- AC-14 Hai người cùng xin một máy rảnh duy nhất cùng lúc → đúng một người được cấp, người kia vào hàng chờ (không cấp trùng).
- AC-15 Người chơi đang có phiên mà xin phiên mới → 409. Số dư < 60 giây → 402.
- AC-16 Người chơi rời hàng chờ → phiên `huy`, không trừ tiền.
### Chơi game WebRTC (REQ-05, REQ-11, REQ-13)
- AC-17 Sau khi cấp máy, trang chơi nhận video qua WebRTC, hiện FPS, độ phân giải, độ trễ (RTT), thời gian còn lại.
- AC-18 Phím/chuột gửi qua DataChannel tới máy chủ; máy chủ chặn Alt+Tab, Alt+F4, phím Windows, Ctrl+Esc.
- AC-19 Server cấp cấu hình ICE gồm TURN credential tạm thời (HMAC theo chuẩn coturn REST, hết hạn sau TTL) chỉ cho chủ phiên.
- AC-20 Người khác (kể cả đã đăng nhập) không gửi được tín hiệu WebRTC/không lấy được ICE của phiên không phải của mình (403). Mở tab thứ hai → tab cũ bị ngắt điều khiển.
### Gói giờ & thanh toán (REQ-06, REQ-14)
- AC-21 Người chơi chọn gói → tạo đơn `cho_thanh_toan` → chuyển tới cổng thanh toán → thanh toán thành công → số dư tăng đúng số phút của gói, đơn `da_thanh_toan`, có dòng sổ cái `nap`.
- AC-22 Kết quả thanh toán sai chữ ký hoặc sai số tiền → không cộng giờ, ghi nhật ký cảnh báo.
- AC-23 Cổng gọi lại 2 lần (hoặc đồng thời) cùng một đơn → chỉ cộng giờ 1 lần.
- AC-24 Admin quản lý gói giờ (thêm/sửa/ngừng bán); giá thay đổi không ảnh hưởng đơn đã tạo.
### Lịch sử & thống kê (REQ-07)
- AC-25 Kết thúc phiên → trừ đúng số giây đã chơi (không vượt số dư), lưu lịch sử phiên; người chơi xem lịch sử phiên, giao dịch giờ, đơn hàng; thống kê tổng giờ chơi và game chơi nhiều nhất.
- AC-26 Hết giờ khi đang chơi → phiên tự kết thúc (`het_gio`), cảnh báo trước 5 phút.
### Quản trị & giám sát (REQ-08, REQ-15)
- AC-27 Admin thấy bảng điều khiển: số người dùng, máy online/tổng, phiên đang chạy, hàng chờ, doanh thu 14 ngày, top game.
- AC-28 Admin xem danh sách phiên đang chạy/hàng chờ cập nhật thời gian thực và kết thúc cưỡng bức một phiên (tính tiền đúng thời gian đã chơi).
- AC-29 Admin khóa/mở khóa tài khoản; tài khoản bị khóa bị từ chối ngay.
- AC-30 Nhật ký hệ thống ghi: đăng nhập (thành công/thất bại), thao tác quản trị, thanh toán, cấp máy, kết thúc phiên, máy chủ kết nối/sai khóa; admin lọc theo hành động, mức độ, thời gian.
### Bảo mật chung (REQ-10, REQ-11)
- AC-31 Đăng nhập quá 10 lần/15 phút/IP → 429; API chung giới hạn tần suất. Header bảo mật (CSP, HSTS khi HTTPS, X-Content-Type-Options…) có mặt.
- AC-32 Mọi truy vấn SQL dùng tham số (không ghép chuỗi); mọi dữ liệu người dùng hiển thị bằng `textContent`.
- AC-33 Server chạy được HTTPS/WSS khi cấu hình chứng chỉ (`npm run cert` tạo chứng chỉ thử).

## 7. Chất lượng
- Giao diện tiếng Việt, đủ 5 trạng thái (đang tải, rỗng, lỗi, thành công, một phần), desktop 1280×800 + mobile 375×812, axe WCAG AA không lỗi nghiêm trọng.
- Khởi động 2 lệnh (`npm install`, `npm start`), tự chạy migration, có dữ liệu mẫu và tài khoản demo.
