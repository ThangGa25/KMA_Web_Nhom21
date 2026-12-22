# Bàn giao sản phẩm – Cloud Gaming

Ngày bàn giao: 22/12/2026 · Cách chạy: xem [README.md](../../README.md) (`npm install` rồi `npm run demo`).

## 1. Đã làm được những gì

| Nhóm chức năng | Có trong sản phẩm |
|---|---|
| Tài khoản | Đăng ký, đăng nhập, đổi tên, đổi mật khẩu, đăng xuất; tài khoản bị khóa không vào được |
| Thư viện game | 12 game (11 game mã nguồn mở + 1 game demo chạy ngay trên trình duyệt), tìm kiếm, lọc thể loại, trang chi tiết, trạng thái máy rảnh/đông/offline theo thời gian thực |
| Gói giờ & thanh toán | 4 gói (1h 15.000đ, 5h 59.000đ, 20h 199.000đ, 50h 449.000đ), hai chế độ: **QR chuyển khoản SePay (thật)** tự cộng giờ khi ngân hàng báo tiền về, hoặc cổng mô phỏng kiểu VNPay để demo. Chống cộng giờ 2 lần; đơn tiền về lệch có cờ **Cần xem xét** cho quản trị đối chiếu |
| Chơi game | Bấm "Chơi ngay" → cấp máy rảnh hoặc xếp hàng có số thứ tự → hình truyền qua WebRTC → điều khiển bằng bàn phím/chuột/phím cảm ứng; hiển thị FPS, độ trễ, giờ còn lại; cảnh báo 5 phút trước khi hết giờ; mất mạng có 60 giây để vào lại; mở tab mới thì tab cũ nhường quyền điều khiển |
| Tính giờ | Theo từng giây thực chơi, không bao giờ âm số dư, sổ cái giờ chơi khớp số dư |
| Lịch sử & thống kê | Trang tài khoản: phiên đã chơi, giao dịch giờ, đơn hàng, biểu đồ 7 ngày, game chơi nhiều nhất |
| Quản trị | Tổng quan (doanh thu 14 ngày, máy online, phiên đang chạy), phiên & hàng chờ (kết thúc cưỡng bức), máy chủ (thêm/sửa/bảo trì/cấp lại khóa/xóa), game (thêm/sửa/ẩn, tải ảnh bìa), gói giờ, người dùng (khóa/mở), đơn hàng, nhật ký hệ thống; tự cập nhật qua Socket.IO |
| Máy chủ game | (a) Trang `/may-chu.html`: máy chủ ngay trong trình duyệt, dùng để demo/chấm bài; (b) chương trình `host-agent` cho PC Windows chạy game thật. Thêm máy và gán game làm hoàn toàn trên trang Quản trị (mã ghép, quét game, chọn file chạy), **không phải sửa file JSON** |
| Bảo mật | JWT 15 phút + refresh token xoay vòng (phát hiện token bị trộm), phân quyền, chống IDOR, giới hạn tần suất, CSP, kiểm tra ảnh theo nội dung file, khóa máy chủ băm + chống dò, TURN credential tạm thời, HTTPS/WSS (`npm run cert`), nhật ký sự kiện |
| Vận hành | Sao lưu/khôi phục CSDL (`npm run backup` / `restore`), kiểm tra sống `/api/suc-khoe`, tự dọn phiên dở dang khi server khởi động lại |

## 2. Bằng chứng kiểm thử (chạy trên máy phát triển ngày 22/12/2026)

| Kiểm tra | Kết quả |
|---|---|
| Kiểm thử tự động (`npm test`, MySQL 8.4) | **340/340 đạt** (94 nhóm) |
| Kiểm thử trình duyệt thật (`npm run test:e2e` 18 bài + `npx playwright test -c playwright.sepay.config.js` 11 bài QR SePay): hành trình đăng ký → mua giờ → chơi qua WebRTC → bấm phím → thoát → xem lịch sử | **Đạt**, không lỗi console, không lỗi 500 |
| Khả năng truy cập WCAG 2.1 AA (axe) trên 18 trang, máy tính 1280×800 + điện thoại 375×812 | **0 vi phạm** |
| Chuẩn code (`npm run lint`) | 0 lỗi |
| Lỗ hổng thư viện (`npm audit --omit=dev`) | 0 |
| Diễn tập sao lưu → khôi phục vào CSDL khác, so từng dòng 11 bảng | Khớp 100%, khôi phục mất 0,3 giây |
| Chạy thật `host-agent` trên Windows 11 (ffmpeg 8 + WebRTC Node) với 1 cửa sổ game thử | Hình đúng cửa sổ game tới trình duyệt sau 6 giây, 30 FPS, trễ mạng 1 ms; thoát game dọn sạch tiến trình |
| Rà soát độc lập code (rv) và bảo mật (sec), 2 vòng | Mọi lỗi HIGH đã sửa và được reviewer xác nhận ở vòng 2; MEDIUM vòng 2 đã sửa (xem §6) |

**Lưu ý trung thực:** dự án chưa có kho Git từ xa nên **chưa chạy CI**; các kết quả trên là chạy trên máy phát triển. Đẩy code lên GitHub là sẽ có CI chạy lại (`.github/workflows/ci.yml`).

## 3. Phần MÔ PHỎNG (cần biết trước khi demo)

- **Cổng mô phỏng** (`CONG_THANH_TOAN=mo-phong`): bấm "Thanh toán" là được cộng giờ, không trừ tiền thật; ở `production` tự tắt. Muốn nhận tiền thật dùng cổng `sepay` (mục 3A).
- **Máy chủ mẫu PC-LAB-01/02** trong dữ liệu mẫu chỉ là dữ liệu demo (không có PC thật phía sau). Máy thật thêm bằng nút "Thêm máy chủ" rồi ghép mã trên PC.
- **Game demo "Né Thiên Thạch"** chạy trong trang `/may-chu.html` để thử toàn bộ luồng mà không cần PC Windows cài game.
- **Dữ liệu mẫu** (người chơi, đơn hàng, phiên chơi 14 ngày qua) chỉ để trang quản trị có số liệu khi chấm bài. Production không tự nạp (trừ khi `SEED_AUTO=1`).

## 3A. Thiết lập nhận tiền thật qua SePay (làm 1 lần, theo thứ tự)

Việc cần chủ dự án làm vì cần tài khoản ngân hàng thật. Hệ thống đã sẵn sàng phía mã nguồn.

- [ ] Đăng ký tài khoản SePay (sepay.vn) và **liên kết tài khoản ngân hàng nhận tiền** (MB, ACB, VietinBank...).
- [ ] Trong SePay, tạo **Webhook** trỏ tới `<PUBLIC_URL>/api/thanh-toan/sepay-webhook` (`PUBLIC_URL` là tên miền https của site), kiểu xác thực **API Key**, sự kiện: tiền vào.
- [ ] Đặt 5 biến trong `.env` trên hosting: `CONG_THANH_TOAN=sepay`, `SEPAY_API_KEY` (trùng khóa nhập ở SePay), `NGAN_HANG` (tên ngắn theo qr.sepay.vn/banks.json), `SO_TAI_KHOAN`, `TEN_TAI_KHOAN`.
- [ ] Chạy sau cPanel/Passenger/nginx: đặt `TRUST_PROXY=1` (là **số bước proxy** từ 0 đến 5; `true` được hiểu là 1, không bao giờ là "tin mọi địa chỉ"). Đặt sai số bước thì chống dò đăng nhập theo IP kém hiệu lực; chưa kiểm chứng số bước thật trên cPanel của khách `[NOT VERIFIED]`.
- [ ] Làm một giao dịch thử số tiền nhỏ rồi xem trang Quản trị > Đơn hàng: đơn chuyển sang "Đã thanh toán" và người mua được cộng giờ.

**Rủi ro nội dung chuyển khoản:** ngân hàng đôi khi tự sửa nội dung (xóa dấu cách, thêm tiền tố, cắt bớt). Hệ thống nhận mã đơn (dạng `CG...`) ở bất kỳ vị trí nào trong nội dung, nhưng nếu ngân hàng cắt mất mã thì đơn không tự khớp; người mua thấy "Đơn đang chờ kiểm tra" và quản trị đối chiếu sao kê rồi bấm "Xác nhận đã nhận tiền". Một số ngân hàng (ví dụ VietinBank) tự thêm tiền tố `SEVQR`; điều này vẫn nhận được. Quy tắc tự động:

| Tình huống | Kết quả |
|---|---|
| Đúng mã đơn, đủ tiền, trong hạn hoặc trễ tối đa 24 giờ sau khi hết hạn | Tự cộng giờ |
| Tiền thiếu, đơn đã hủy/quá 24 giờ, hoặc gói đã đổi giá | Không tự cộng, đơn gắn cờ **Cần xem xét** |
| Nội dung có **nhiều mã đơn khác nhau** | Không tự cộng, tất cả đơn liên quan gắn cờ **Cần xem xét** |
| Chuyển thiếu rồi chuyển bù | Không tự cộng dồn, quản trị xử lý tay |
| SePay gửi lại cùng giao dịch | Chỉ cộng một lần (mã giao dịch là duy nhất) |

## 3B. Thêm máy chủ và game (không sửa file JSON)

1. Quản trị > **Máy chủ** > "Thêm máy chủ" > sao chép **mã ghép** (chỉ hiện một lần, hết hạn sau 15 phút).
2. Trên PC Windows: `npm run host-agent -- --ghep <mã ghép>` (một lần). Máy chuyển sang **Online**.
3. Quản trị > Máy chủ > "Quản lý game" > "Quét lại game" > với mỗi game chọn file .exe (có nút "Gợi ý") > **Lưu**. Game chỉ được cấp cho máy khi máy đã báo bộ nén hình và file .exe nằm trong lần quét gần nhất.
4. **Tham số dòng lệnh** chỉ chọn được trong danh sách do **chủ PC** khai (`thamSoChoPhep` trong `host-agent/cau-hinh-may.json` trên PC, mặc định rỗng). Ví dụ: `{ "thamSoChoPhep": { "supertuxkart.exe": ["--fullscreen"] } }`. Web không tự thêm được cờ lạ; đây là chủ ý an toàn.
5. Thêm **game** mới (tên, ảnh, mô tả) ở Quản trị > Game, rồi gán file .exe cho từng máy như bước 3.

## 4. Giới hạn đã biết

| Giới hạn | Ảnh hưởng | Cách xử lý |
|---|---|---|
| Chơi khác mạng (4G, mạng nhà khác) cần máy chủ TURN | Không có TURN thì một số mạng không nối được hình | Thuê VPS cài coturn, điền `TURN_URLS`, `TURN_SECRET` (Q-02) |
| Bấm phím vào game thật chỉ khi cửa sổ game đang ở phía trước | Lần chạy thử, máy đang dùng VS Code nên agent **từ chối bấm** (đúng thiết kế an toàn); chưa thử trên PC dành riêng | PC máy chủ nên chỉ chạy game; thử lại trên máy phòng lab |
| Chưa truyền âm thanh | Chơi không có tiếng | Hướng phát triển: thêm luồng Opus trong ffmpeg + `ndc.Audio` |
| Mỗi máy chủ 1 người chơi cùng lúc | Đúng mô hình 1 desktop = 1 bàn phím/chuột | Thêm PC để phục vụ thêm người |
| Giới hạn 10 lần đăng nhập/đăng ký mỗi 15 phút mỗi IP | Cả phòng máy dùng chung 1 IP có thể bị chặn | Tăng `RATE_LIMIT_LOGIN` trong `.env` |
| Người chơi mở web qua địa chỉ IP mạng LAN bằng `http://` (không HTTPS) | Mở nhiều tab cùng lúc có rất ít khả năng bị đăng xuất (trình duyệt tắt tính năng khóa giữa các tab khi không có HTTPS; đã có khóa dự phòng) | Chơi qua mạng LAN/Internet nên bật HTTPS (`npm run cert` hoặc Nginx) |
| **L3** Tên file .exe chứa ký tự `( ) + '` | Agent từ chối chạy file đó (chống chèn lệnh) | Đổi tên file không có các ký tự đó, rồi quét lại |
| Phiên bản MySQL trên hosting | Mã được kiểm thử với MySQL 8.4; hosting cPanel thường 5.7/8.0/MariaDB `[NOT VERIFIED]` (kiểm tra khi triển khai) | Báo phiên bản MySQL của hosting trước khi triển khai |
| Server chạy 1 tiến trình | Đủ cho đồ án / vài chục người; không chạy nhiều bản song song | Mở rộng cần Redis cho hàng chờ (ghi trong KIEN_TRUC ADR-03) |

## 5. Rủi ro còn lại (đã đánh giá, chấp nhận cho đồ án)

- Cổng thanh toán mô phỏng nếu **cố ý bật** ở production thì ai cũng tự cộng giờ được → chỉ bật khi demo.
- SePay thật và ngân hàng thật chưa được thử trong dự án này (chỉ giả lập webhook) `[NOT VERIFIED]`: làm giao dịch thử số nhỏ ngay khi cấu hình xong.
- Tài khoản demo có mật khẩu công khai → đổi mật khẩu admin ngay khi chạy thật. Production mà đặt `SEED_AUTO=1` thì tài khoản này VẪN được tạo – chỉ dùng khi demo.

## 6. Lỗi rà soát độc lập đã sửa

| Lỗi | Mức | Đã sửa |
|---|---|---|
| Gửi 1 tin Socket.IO rỗng là sập cả server | HIGH | Bọc mọi sự kiện socket + lưới an toàn toàn tiến trình; test gửi tin rác |
| Production tự nạp admin mật khẩu công khai + khóa máy mẫu | HIGH | Production không tự nạp; từ chối khởi động nếu còn khóa mẫu |
| Người bấm Chơi rồi bỏ đi giữ máy tới 2 phút | HIGH | Hủy sau 30 giây nếu không có tab nào vào; máy về người chờ kế |
| 10 IPN thanh toán đồng thời làm kẹt CSDL, không cộng giờ | HIGH (QA) | Ghi nhật ký sau khi giao dịch xong; test 10 IPN đồng thời |
| Mở nhiều tab cùng làm mới token → bị đăng xuất mọi nơi | MEDIUM | Các tab xếp hàng làm mới (`navigator.locks`) |
| Chuyển hướng sau đăng nhập tới trang ngoài (`?tiep=/\evil.com`, `/.//evil.com`) | MEDIUM | Trình duyệt tự phân tích URL, chỉ nhận cùng tên miền; 7 ca kiểm thử E2E |
| Admin kết thúc phiên đang chờ bị ghi "kết thúc" thay vì "hủy" | MEDIUM | Quyết định trạng thái trong khóa giao dịch |
| Khóa tài khoản không ngắt tab đang mở | LOW | Ngắt socket ngay khi khóa |

## 7. Quyết định đã chốt

- Không dùng máy chủ TURN (người chơi và máy chủ game kết nối trực tiếp WebRTC).
- Triển khai trên hosting cPanel có tên miền HTTPS (xem `HUONG_DAN_DEPLOY_CPANEL.md`).
- Giữ nguyên giá các gói giờ trong dữ liệu mẫu.
- Thanh toán thật bằng QR chuyển khoản qua SePay; thêm máy chủ và gán game làm hoàn toàn trên trang quản trị.
