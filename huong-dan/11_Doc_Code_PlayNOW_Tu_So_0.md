# Đọc code PlayNOW từ số 0

*Tài liệu học và tập vấn đáp cho Nhóm 21 · 02/12/2026 · đối chiếu với mã nguồn ở commit `05c8cec`.*

PlayNOW là một website có tài khoản, thư viện game và chức năng chơi từ xa. Khi bạn chơi, một máy Windows chạy game. Trình duyệt của bạn hiện hình từ máy đó và gửi ngược lại thao tác bàn phím, chuột.

Cả nhóm sẽ đi từ ba việc nhìn thấy được: **mở trang → đăng nhập và tìm game → bấm Chơi**. Sau đó, mỗi việc được tách thành các dòng code có thể lần theo trong VS Code. Bạn chỉ cần biết dùng trình duyệt và mở thư mục để bắt đầu.

## Lộ trình học

| Lượt | Đọc | Sau khi đọc, bạn tự làm được gì? |
| --- | --- | --- |
| 1 · 35 phút | Chương 1–3, bức tranh chung và nền tảng web | Vẽ ba vai trò, giải thích địa chỉ web, tìm file từ một nút trên trang |
| 2 · 60 phút | Chương 4–7, khởi động, dữ liệu, thư viện và tài khoản | Xem một yêu cầu API, lần đường từ trình duyệt tới SQLite, giải thích cookie |
| 3 · 60–90 phút | Chương 8–12, phòng, phiên chơi, stream, điều khiển | Truy dấu nút Chơi, một khung hình và một phím bấm |
| 4 · 45 phút | Chương 13–16, thực hành, gỡ lỗi, vấn đáp và tra file | Mở đúng file khi có lỗi, trình bày demo và nói rõ giới hạn |

Nếu học để báo cáo tiến độ ngày 03/12, ưu tiên sơ đồ ở chương 1, một API ở chương 6, nút Chơi ở chương 9, đường đi của phím ở chương 11 và bài giải thích lại ở chương 15.

## 1. PlayNOW làm gì?

Hãy tưởng tượng một bạn chạy game trên laptop của mình. Bạn đó gửi hình cho bạn xem. Mỗi khi bạn bấm phím, laptop kia nhận thao tác và cập nhật game. Bạn nhìn thấy kết quả ở những khung hình tiếp theo. PlayNOW tự động hóa vòng lặp này.

### Ba vai trò

| Vai trò | Chạy cái gì? | Việc chính |
| --- | --- | --- |
| Người chơi | Edge hoặc Chrome, mở trang PlayNOW | Đăng nhập, chọn game, nhận hình, gửi thao tác |
| Máy trung tâm | `npm start` | Trả trang và API, giữ tài khoản và thư viện, tạo phòng, chọn máy chủ game |
| Máy chủ game | `npm run may-chu` trên Windows | Đăng ký các game có sẵn, mở game, quay và gửi hình, nhận thao tác |

Ba vai trò là ba công việc. Một laptop có thể kiêm trung tâm và máy chủ game bằng hai Terminal. Trình duyệt người chơi cũng có thể nằm trên laptop đó khi thử. Khi thử LAN, tức mạng cục bộ như Wi-Fi chung, người chơi có thể dùng máy khác.

```mermaid
flowchart LR
    P["Trình duyệt người chơi"]
    T["Máy trung tâm<br/>Express và SQLite"]
    G["Máy chủ game<br/>Game, ffmpeg và agent"]
    P <-->|"Trang web, API và tin ghép phòng"| T
    G <-->|"Đăng ký máy, lệnh bật game và tin ghép phòng"| T
    G -->|"WebRTC: hình game"| P
    P -->|"WebRTC DataChannel: phím và chuột"| G
```

Nếu trình xem Markdown không hiện sơ đồ, hãy vẽ ba ô. Nối người chơi và máy game tới trung tâm. Vẽ riêng hai mũi tên giữa người chơi và máy game, một mũi cho hình và một mũi cho thao tác.

### Ba cách gửi dữ liệu

| Cách gửi | Trong bài dùng để làm gì? | Một ví dụ |
| --- | --- | --- |
| HTTP | Trình duyệt gửi yêu cầu và nhận câu trả lời | Lấy danh sách game hoặc bắt đầu phiên chơi |
| Socket.IO | Hai đầu trao đổi tin nhắn theo tên sự kiện, chủ động báo khi có việc | Trung tâm báo có người vào phòng, gửi lệnh bật game |
| WebRTC | Hai đầu thiết lập đường truyền cho dữ liệu thời gian thực | Hình game đi một chiều, thao tác đi theo chiều ngược lại |

Ở dịch vụ thương mại, ý tưởng chung cũng là giao một phiên cho máy có tài nguyên, nén hình gần nơi chạy game, rồi gửi tới thiết bị người chơi. Bản nhóm dùng laptop Windows thật, mỗi máy một phiên và chọn máy rảnh đầu tiên. Đó là mức phù hợp để nhóm quan sát trọn luồng trước khi nghiên cứu cách ly phiên và xếp hàng.

**Tự kiểm tra.** Nếu máy trung tâm bật và máy chủ game tắt, bạn có thể mở thư viện và đăng nhập. Danh sách máy chạy game tự động sẽ trống nếu không có máy chủ game nào khác kết nối. Phòng thủ công vẫn có thể hoạt động nếu có người tự chia sẻ.

## 2. Học web qua lần mở trang đầu tiên

### Địa chỉ web có những phần nào?

Ví dụ `http://localhost:3000/pages/games.html?genre=racing`.

| Đoạn | Nghĩa |
| --- | --- |
| `http://` | Giao thức, tức quy tắc gửi yêu cầu và trả lời |
| `localhost` | Chính máy đang mở trình duyệt |
| `:3000` | Cổng, tức số giúp hệ điều hành chuyển yêu cầu tới đúng chương trình |
| `/pages/games.html` | Đường dẫn trang cần lấy |
| `?genre=racing` | Tham số trên URL, ở đây chọn thể loại đua xe |

Khi bạn mở địa chỉ này, Edge gửi yêu cầu `GET` tới server. Express trả file HTML. Edge đọc HTML, gặp đường dẫn CSS, JavaScript và ảnh thì gửi thêm yêu cầu cho các file đó. JavaScript trong trang thư viện tiếp tục gọi API để lấy danh sách game. Một lần mở trang tạo ra nhiều yêu cầu.

`localhost` luôn chỉ máy đang gõ địa chỉ. Máy bạn cùng Wi-Fi muốn vào web của nhóm thì gõ IP Wi-Fi của máy chạy trung tâm, ví dụ `http://192.168.1.15:3000`. Số trong ví dụ cần thay bằng IP hiện trên Terminal.

### HTML, CSS và JavaScript đứng cạnh nhau thế nào?

Ví dụ rút gọn từ trang Chơi ngay:

```html
<span id="chu-trang-thai">Chưa vào phòng</span>
```

HTML tạo phần tử. `id` đặt tên cho phần tử để JavaScript tìm. `class` thường gom nhiều phần tử dùng chung kiểu CSS. Trình duyệt chuyển HTML thành **DOM**, tức cây các phần tử mà JavaScript có thể đọc và sửa.

```js
const chuTrangThai = document.getElementById('chu-trang-thai');
chuTrangThai.textContent = 'Đang vào phòng...';
```

Dòng đầu tìm phần tử trên trang. Dòng thứ hai thay chữ bên trong bằng văn bản. Trong file thật, `datTrangThai` còn đặt `dataset.loai` để CSS đổi màu chấm trạng thái. Mở [player.html](../code/public/pages/player.html) và tìm `chu-trang-thai`, rồi mở [player.js](../code/public/js/player.js) và tìm `datTrangThai`.

### Một yêu cầu API

**API** là giao diện để chương trình khác gọi. Ở đây trình duyệt gọi các địa chỉ như `/api/games`. `GET` dùng để lấy dữ liệu. `POST` gửi yêu cầu xử lý, chẳng hạn đăng nhập hoặc xin máy chơi. Hai phương thức có thể xuất hiện tại cùng một đường dẫn và được xử lý khác nhau.

```js
const res = await fetch('/api/games?genre=racing');
const data = await res.json();
```

`fetch` gửi yêu cầu. `await` chờ kết quả của thao tác bất đồng bộ trong hàm `async`. `res` chứa mã trả lời và nội dung. `res.json()` đọc nội dung JSON thành dữ liệu JavaScript. JSON là dạng chữ dùng để trao đổi dữ liệu, ví dụ `{"ok":true,"tong":1,"games":[{"ten":"SuperTuxKart"}]}`. Đây là ví dụ rút gọn.

| Mã HTTP | Gặp ở đâu trong PlayNOW? |
| --- | --- |
| `200` | Đọc danh sách thành công hoặc đăng nhập đúng |
| `201` | Tạo tài khoản hoặc tạo phiên |
| `302` | Chưa đăng nhập mà mở trang Chơi ngay thì được chuyển tới trang đăng nhập |
| `400` | Dữ liệu thiếu, sai điều kiện hoặc chưa có máy cài game được yêu cầu |
| `401` | Chưa đăng nhập vào API cần quyền hoặc đăng nhập sai |
| `403` | Đã đăng nhập nhưng yêu cầu phiên chơi thuộc người khác |
| `404` | Không tìm thấy game được hỏi |
| `409` | Trùng tên tài khoản hoặc hết máy rảnh |
| `500` | Server gặp lỗi khi xử lý, đọc Terminal để biết nguyên nhân |

`res.ok` là kết quả kiểm tra của trình duyệt dựa vào mã HTTP. `data.ok` là trường JSON do nhóm đặt. Một lỗi HTTP như `404` vẫn cho `fetch` một phản hồi để đọc. Mất kết nối mới thường làm `fetch` ném lỗi.

**Tự kiểm tra.** Vì sao trang có thể hiện khung HTML nhưng thiếu danh sách game? HTML và dữ liệu game đến từ hai yêu cầu. Trang có thể tải xong trước khi yêu cầu API hoàn thành hoặc báo lỗi.

## 3. Tìm file và đọc JavaScript

Mở VS Code → **File → Open Folder** → chọn thư mục `BTL_Cloud_Gaming_Huong_Dan`. Bên trái, bấm **Explorer** để mở cây thư mục. Dùng **Ctrl+P** rồi gõ tên file để mở nhanh. Dùng **Ctrl+F** tìm trong file, **Ctrl+Shift+F** tìm toàn dự án.

| Chỗ | Đọc khi cần gì? |
| --- | --- |
| `huong-dan/` | Kiến thức nền, cài công cụ, Git và xử lý lỗi |
| `du-an/` | Đề bài, tiến độ, thiết kế và những quyết định của nhóm |
| `code/public/` | Các trang HTML, CSS, ảnh, JavaScript chạy trong trình duyệt |
| `code/src/` | JavaScript chạy bằng Node.js, gồm trung tâm và chương trình máy chủ game |
| `code/scripts/` | Việc phụ thuộc Windows và các lần thử từng thành phần |
| `code/tests/` | Các ca kiểm thử và tài liệu ca thử |
| `mau/` | Mẫu câu hỏi để làm việc với AI |

Các tên như `player.js` dùng trong bài là tên rút gọn. Đường dẫn đầy đủ có ở chương 16 và các liên kết trong từng chương.

### Cách nhận ra đoạn code chạy lúc nào

| Dấu hiệu | Cách đọc |
| --- | --- |
| `const x = ...`, `let x = ...` | Gán giá trị cho tên. `let` cho phép gán lại, `const` giữ cùng tham chiếu |
| `{ gameId: 7 }`, `[a, b]` | Object gom dữ liệu theo tên trường. Mảng giữ danh sách |
| `const { games } = data` | Lấy trường `games` ra từ object `data` |
| `function choiGame(id) {...}` | Khai báo hàm. Tìm chỗ gọi `choiGame(...)` để biết lúc chạy |
| `nut.addEventListener('click', fn)` | Đăng ký hàm để trình duyệt gọi khi bấm nút |
| `socket.on('offer', fn)` | Đăng ký hàm để Socket.IO gọi khi nhận tin `offer` |
| `socket.emit('vao-phong', data, fn)` | Gửi sự kiện và đưa một hàm để nhận phản hồi |
| `await`, `try/catch` | Chờ kết quả rồi tiếp tục, hoặc xử lý lỗi phát sinh |
| `require(...)`, `module.exports` | Node.js lấy hoặc công khai hàm, object giữa các file |
| `return` | Kết thúc hàm hiện tại, có thể gửi trả một giá trị |
| `new Map()`, `new Set()` | Map lưu cặp khóa và giá trị. Set lưu tập giá trị duy nhất |
| `?.`, `||` | Lấy trường khi đối tượng tồn tại, hoặc chọn giá trị thay thế khi vế trái là giá trị falsy |

**Cách lần một nút.** Tìm chữ của nút trong HTML. Ghi lại `id` hoặc `href`. Nếu có `href`, mở file của trang đích trước. Nếu là nút có `id`, tìm tên đó trong JS. Đọc đoạn `addEventListener`, sau đó tìm `fetch` hoặc `socket.emit`. Ghi ra giấy ba thứ: dữ liệu đi vào, hàm xử lý, dữ liệu trả ra.

**Cách đọc file dài.** Dùng `Ctrl+F` tìm tên hàm, đọc từ đầu hàm tới `return` chính. Khi gặp một hàm khác, ghi tên hàm và việc nó làm bằng một câu. Đọc tiếp hàm đang theo trước khi mở nhánh phụ. Áp dụng cách này cho `games.js` và `player.js` trước.

## 4. Từ lệnh npm tới server đang chạy

**Node.js** là chương trình chạy JavaScript bên ngoài trình duyệt. **npm** cài các gói thư viện và chạy lệnh đặt tên trong [package.json](../code/package.json). `npm start` gọi `node src/app.js`. `npm run may-chu` gọi `node src/may-chu-game.js`. `npm run dev` theo dõi thay đổi để khởi động lại server. `package-lock.json` ghi các phiên bản đã được chọn khi cài.

### Mở `app.js` và đọc đúng thứ tự

1. Đầu file nạp thư viện và cấu hình. Khi nạp `db.js`, SQLite mở và migration chạy.
2. `express.json()` đọc nội dung JSON của yêu cầu vào `req.body`.
3. `session(...)` đọc cookie để các tầng sau dùng được `req.session`.
4. Hai lệnh `app.get` kiểm tra đăng nhập trước khi trả `host.html` và `player.html`.
5. `express.static(...)` trả file trong `public`. Đường dẫn web `/js/auth.js` tương ứng `public/js/auth.js`.
6. `app.use('/api/auth', ...)` gắn nhóm URL tài khoản. Hai lệnh tiếp theo gắn game và phiên chơi.
7. `http.createServer(app)` tạo server HTTP, rồi Socket.IO dùng chung server và cổng. Hai file socket đăng ký sự kiện.
8. `server.listen(...)` bắt đầu nghe khi chạy trực tiếp. Test có thể `require` file và tự chọn cổng nhờ điều kiện `require.main === module`.

Đọc [app.js](../code/src/app.js) và [config/index.js](../code/src/config/index.js).

**Tại sao thứ tự quan trọng?** Các hàm xử lý trung gian hay **middleware** chạy theo thứ tự đăng ký. Phải đọc phiên trước khi hỏi “bạn đã đăng nhập chưa?”. Kiểm tra quyền truy cập trang cũng phải đứng trước tầng trả file HTML.

| Thư viện | Chức năng trong code |
| --- | --- |
| `express` | Định tuyến HTTP, middleware và trả file |
| `dotenv` | Đưa cấu hình từ `.env` vào `process.env` |
| `better-sqlite3` | Mở file SQLite, chuẩn bị và chạy câu SQL |
| `bcrypt` | Băm và so sánh mật khẩu |
| `express-session` | Quản lý phiên đăng nhập và cookie |
| `socket.io`, `socket.io-client` | Phía nhận kết nối và phía chủ động kết nối để gửi sự kiện |
| `node-datachannel` | Tạo đầu WebRTC phía máy chủ game bằng Node.js |

`ffmpeg` là chương trình riêng của máy chủ game. `.env.example` và `may-chu-game.example.json` là mẫu. Bản `.env` và `may-chu-game.json` thật là cấu hình riêng từng máy. `SESSION_SECRET` dùng cho cookie phiên, còn `MAY_CHU_KHOA` dùng khi máy chủ game kết nối về trung tâm. Giữ hai file cấu hình thật ngoài Git.

## 5. SQLite và những thứ được lưu ở đâu

SQLite lưu dữ liệu vào một file, mặc định `code/src/database/cloudgaming.db`. **Bảng** gồm các dòng và cột. `id` là số nhận diện một dòng. **Khóa ngoại** yêu cầu giá trị ở bảng này trỏ tới một dòng có thật ở bảng khác.

| Bảng | Dòng đại diện cho gì? |
| --- | --- |
| `users` | Một tài khoản, có `username`, `password_hash` và ngày tạo |
| `phien_dang_nhap` | Một mã phiên đăng nhập, dữ liệu phiên và hạn sử dụng |
| `games` | Một game và thông tin để hiển thị hoặc tra cứu khi mở game |
| `the_loai` | Một thể loại, ví dụ `racing` |
| `game_the_loai` | Một cặp game và thể loại |
| `migrations` | Tên một file migration đã thực hiện |

Ví dụ một game thuộc cả **Phiêu lưu** và **Giải đố**. Bảng `games` có một dòng cho game. Bảng nối `game_the_loai` có hai dòng cùng `game_id` và khác `the_loai_id`. Cặp ID làm khóa chính để một liên kết không bị trùng. Đây là quan hệ **nhiều–nhiều**.

### Migration và seed

**Migration** là một thay đổi dữ liệu hoặc cấu trúc được đánh số. `chayMigration()` đọc thư mục migration, sắp xếp tên, bỏ qua file đã có trong bảng `migrations`. Mỗi file SQL và dòng ghi nhận của nó chạy trong cùng **transaction**, tức nhóm thao tác thành công cùng nhau hoặc bị hủy cùng nhau.

| Số | Việc làm |
| --- | --- |
| `001` | Tạo tài khoản với tên duy nhất |
| `002` | Tạo nơi lưu phiên đăng nhập, thêm mục lục tìm theo hạn |
| `003` | Tạo ba bảng thư viện game, thêm `ma_chay` |
| `004` | Thêm It Takes Two |
| `005` | Thêm bốn game cho luồng tự bật |
| `006` | Bổ sung cột chi tiết và mã thể loại, điền `slug` cho các game đã có |

**Seed** là nạp dữ liệu mẫu. Sau migration, `napDuLieuMau(db)` bổ sung 10 game danh mục và thể loại. Nó dùng `INSERT OR IGNORE` để tránh trùng, có cập nhật một số trường chi tiết cho game mẫu đã tồn tại và nối thể loại theo ID tra được. Cơ sở dữ liệu mới của test có 15 game. Đọc [db.js](../code/src/database/db.js), [migrations/](../code/src/database/migrations/) và [seed.js](../code/src/database/seed.js).

| Thứ cần biết | Thuộc về đâu? |
| --- | --- |
| Tài khoản và thông tin game | SQLite ở trung tâm |
| Phiên đăng nhập | Cookie giữ mã phía trình duyệt, SQLite giữ dữ liệu phiên |
| Phòng, máy đang rảnh, phiên chơi | RAM, tức bộ nhớ đang chạy của máy trung tâm |
| Sáng/tối, ngôn ngữ, FPS đã chọn, yêu thích, đã xem | `localStorage` trong trình duyệt theo địa chỉ web |
| Đường dẫn `.exe`, lựa chọn bộ nén | `may-chu-game.json` của từng máy chủ game |

Phiên đăng nhập, phiên chơi và mã phòng là ba thứ khác nhau. Sau khi khởi động lại trung tâm với cùng cơ sở dữ liệu và khóa phiên, phiên đăng nhập còn hạn có thể dùng tiếp. Phiên chơi và phòng phải được thiết lập lại. Game vừa xem lưu ở trình duyệt là lịch sử **xem trang chi tiết**. Lịch sử **chơi theo tài khoản** nằm trong phần thiết kế rộng hơn của nhóm. [Thiết kế CSDL](../du-an/THIET_KE_CSDL.md)

**Tự kiểm tra.** Đổi giao diện sáng trên Edge rồi mở PlayNOW bằng trình duyệt khác. Lựa chọn sáng tối không đi theo tài khoản vì nằm trong kho của trình duyệt đầu tiên.

## 6. Từ ô tìm kiếm đến danh sách game

Mở thư viện và gõ `tux`. Hãy lần theo yêu cầu theo thứ tự nó chạy.

### Bước 1. Trình duyệt lấy chữ bạn gõ

`games.html` tạo ô tìm kiếm, các nút lọc, vùng kết quả và hộp bộ lọc. Cuối trang nạp `games.js`. File đó lấy phần tử bằng `getElementById`, giữ bộ lọc trong object `trangThai` và nghe sự kiện `input`. Việc tải kết quả được hẹn sau một khoảng ngắn để hạn chế gọi API trên từng lần gõ liên tiếp.

`taiDanhSachGame()` đổi trạng thái thành chuỗi tham số bằng `URLSearchParams`, đồng bộ địa chỉ trang và gọi `fetch`. Khi bấm **Áp dụng** trong hộp lọc, bản chọn tạm trong hộp mới được đưa vào bộ lọc đang dùng. Khi tải trang, `taiDuLieuNen()` lấy danh sách thể loại và thông tin game dùng để dựng các lựa chọn năm, nhà phát hành.

### Bước 2. Server chuyển yêu cầu tới hàm xử lý

```text
GET /api/games?q=tux
  → app.js gắn nhóm /api/games
  → game.routes.js chọn router.get('/')
  → game.controller.js chạy layDanhSach(req, res)
  → game.model.js chạy layDanhSachGame({...})
```

**Route** là quy tắc ghép phương thức và đường dẫn với hàm. **Controller** đọc đầu vào rồi trả phản hồi. **Model** đọc hoặc ghi dữ liệu. Cách chia này thường được gọi là MVC trong bài. Các trang HTML và JS ở `public` đảm nhận phần hiển thị.

Trong controller, `req.query` chứa phần sau dấu `?`. Route `/:idOrSlug` thì lấy giá trị từ `req.params.idOrSlug`. Hai giá trị đến từ hai phần khác nhau của URL. `/the-loai` được đặt trước `/:idOrSlug` để Express chọn đúng route thể loại.

Đọc ba dòng thật trong `game.routes.js`:

```js
router.get('/the-loai', gameController.layTheLoai);
router.get('/', gameController.layDanhSach);
router.get('/:idOrSlug', gameController.layChiTiet);
```

`router.get` đăng ký cách xử lý yêu cầu GET. `'/'` trong router này là gốc của nhóm `/api/games` đã gắn trong `app.js`. `gameController.layDanhSach` được truyền vào dưới dạng hàm, nên bạn thấy không có dấu `()` ngay sau tên. Khi có yêu cầu khớp, Express mới gọi hàm và đưa `req`, `res` vào.

### Bước 3. Model hỏi SQLite

`layDanhSachGame()` xây mảng `dieuKien` và mảng `thamSo`. Ý tưởng rút gọn của tìm tên game như sau:

```sql
SELECT g.id, g.ten
FROM games g
WHERE LOWER(g.ten) LIKE LOWER(?)
```

`%tux%` được truyền vào dấu `?` khi chạy truy vấn. Dấu `%` nghĩa là có thể có chữ phía trước và sau từ khóa. Tham số truyền riêng giúp SQLite hiểu giá trị người dùng là dữ liệu. Code thật còn tìm trong mô tả, nhà phát hành, tên và mã thể loại.

- `genre=action,rpg&match=any` lấy game khớp ít nhất một thể loại. Model dùng `EXISTS` để hỏi có liên kết phù hợp hay không.
- `genre=action,rpg&match=all` lấy game khớp đủ hai. Model đếm các mã khớp khác nhau rồi so với số thể loại đã chọn.
- Các bộ lọc khác nhau được ghép bằng `AND`. Bộ lọc chữ đầu, năm, nhà phát hành và thể loại có thể cùng giới hạn kết quả.
- `ganTheLoaiChoGames()` dùng một truy vấn bổ sung để lấy thể loại cho cả danh sách, rồi dùng `Map` ghép theo ID.

`res.json({ ok: true, tong: games.length, games })` gửi kết quả. Trình duyệt gọi `veDanhSachGame(games)` để dựng lưới hoặc danh sách, và hiện trạng thái trống khi không có game phù hợp.

### Bước 4. Từ thẻ game tới chi tiết

Đường dẫn chi tiết có dạng `/pages/game.html?game=supertuxkart`. `game.js` đọc `game` từ URL và gọi `/api/games/supertuxkart`. `timGameTheoIdHoacSlug()` dùng ID nếu giá trị gồm toàn chữ số, dùng `slug` cho mã chữ như `supertuxkart`. Trang còn tải game cùng thể loại, lưu mục vừa xem và yêu thích trong trình duyệt.

| Trường | Công dụng |
| --- | --- |
| `id` | Số nhận diện trong SQLite. `player.html?game=<id>` dùng số này |
| `slug` | Tên gọn dùng cho đường dẫn chi tiết |
| `ma_chay` | Mã nối bản ghi ở trung tâm với cấu hình game ở laptop |
| `maPhong` | Mã dùng để ghép hai đầu WebRTC trong một phòng ở thời điểm chơi |

Nút Chơi tại chi tiết gắn ID khi game có `ma_chay`. Khi trường đó trống, nút tới trang Chơi ngay để chọn game khác hoặc nhập mã. Có `ma_chay` vẫn cần ít nhất một máy đã kết nối và có file chạy hợp lệ. Một game có thể xuất hiện trong thư viện cả khi các laptop chơi game đều tắt.

### Phần giao diện dùng chung

`main.js` phụ trách menu thể loại, cửa sổ tìm kiếm nổi, xúc sắc, đổi ngôn ngữ và sáng/tối. Trang chủ còn có cụm ảnh giới thiệu tự đổi slide. Tìm kiếm nổi lọc từ danh sách đã nạp và có dữ liệu dự phòng. Trang thư viện gửi bộ lọc tới server. `games-i18n.js` chứa bản dịch cho thư viện và chi tiết. Khi đổi ngôn ngữ, `main.js` cập nhật các mục có `data-i18n` và phát sự kiện `playnow:lang` để trang vẽ lại dữ liệu.

**Tự kiểm tra.** Vì sao `sort=top` hiện trống? `layDanhSachGame()` chủ động trả mảng rỗng cho `top` và `trending` vì bản hiện tại chưa tính xếp hạng từ đánh giá hay lượt chơi.

**Mở code.** [games.html](../code/public/pages/games.html) · [games.js](../code/public/js/games.js) · [game.routes.js](../code/src/routes/game.routes.js) · [game.controller.js](../code/src/controllers/game.controller.js) · [game.model.js](../code/src/models/game.model.js) · [game.js](../code/public/js/game.js) · [main.js](../code/public/js/main.js)

## 7. Từ form đăng nhập đến cookie

**Xác thực** trả lời “Bạn là ai?”. **Kiểm tra quyền** trả lời “Tài khoản này có được làm việc đó không?”. Đăng nhập xác thực tài khoản. Khi đọc trạng thái phiên chơi, máy trung tâm kiểm tra xem phiên có thuộc tài khoản đó hay không.

### Tạo tài khoản

1. `register.html` tạo form. `auth.js` bắt sự kiện `submit`. `e.preventDefault()` giữ trang để JS tự gửi form và hiện kết quả.
2. JS kiểm tra ô nhập lại mật khẩu, rồi gửi `POST /api/auth/dang-ky` với JSON chứa `username` và `password`.
3. `dangKy(req, res)` ở server kiểm tra tên có ít nhất 3 ký tự và mật khẩu có ít nhất 6 ký tự, kiểm tra trùng tên.
4. `bcrypt.hash(...)` tạo giá trị băm. `taoUser()` ghi `username` và `password_hash` vào SQLite.
5. API trả `201` với thông tin cơ bản của tài khoản. Người dùng tiếp tục sang đăng nhập.

**Băm mật khẩu** là tạo một giá trị phục vụ kiểm tra mật khẩu. `bcrypt.compare()` kiểm tra mật khẩu gõ vào với giá trị đã lưu. Mật khẩu gốc không được lưu trong bảng `users`. Kiểm tra ở trình duyệt giúp báo lỗi ngay. Server vẫn phải kiểm tra vì mọi yêu cầu gửi đến API đều đi qua server.

### Đăng nhập và lần mở trang tiếp theo

```text
login.html → auth.js → POST /api/auth/dang-nhap
  → timTheoUsername → bcrypt.compare
  → req.session.user = { id, username }
  → server gửi Set-Cookie
  → trình duyệt lưu cookie connect.sid

Lần sau: trình duyệt gửi cookie → session-store đọc SQLite
  → req.session.user có thông tin → yêu cầu tiếp tục
```

**Cookie** là một mẩu dữ liệu trình duyệt giữ và tự gửi trong các yêu cầu phù hợp. Ở đây nó mang mã phiên có chữ ký. **Session** là dữ liệu phiên đăng nhập mà server khôi phục theo mã đó. Cookie đặt `httpOnly` để JavaScript trên trang không trực tiếp đọc nó. Cấu hình tuổi tối đa của cookie là một ngày.

`SQLiteSessionStore` có `get` để lấy phiên còn hạn, `set` để lưu, `touch` để cập nhật hạn theo dữ liệu phiên và `destroy` để xóa. Hạn sử dụng được kiểm tra khi đọc, và phiên hết hạn được dọn định kỳ. `index` của cột hạn giúp SQLite tìm các dòng cần dọn, giống mục lục dẫn tới đúng phần.

`GET /api/auth/me` đọc người hiện tại. `auth.js` dùng kết quả để hiện tên và nút Đăng xuất. Khi bấm Đăng xuất, server xóa phiên, xóa cookie phía trình duyệt và trả kết quả. Với API, middleware trả JSON `401` nếu thiếu phiên. Với trang HTML cần bảo vệ, nó chuyển hướng tới `login.html`.

Đọc dòng thật trong router tài khoản:

```js
router.get('/me', yeuCauDangNhap, authController.layThongTinToi);
```

Express chạy `yeuCauDangNhap` trước. Khi middleware thấy `req.session.user`, nó gọi `next()` để đi tới `layThongTinToi`. Nếu thiếu, nó tự trả `401` và kết thúc yêu cầu. Như vậy controller có thể đọc `req.session.user.id` sau bước gác cổng.

**Tự kiểm tra.** Sau khi tạo tài khoản, tại sao vẫn có thể nhận `401` khi gọi `/api/auth/me`? Đăng ký ghi tài khoản. Đăng nhập mới tạo phiên dùng cho `/me`.

**Mở code.** [auth.js](../code/public/js/auth.js) · [auth.routes.js](../code/src/routes/auth.routes.js) · [auth.controller.js](../code/src/controllers/auth.controller.js) · [user.model.js](../code/src/models/user.model.js) · [auth.middleware.js](../code/src/middlewares/auth.middleware.js) · [session-store.js](../code/src/database/session-store.js)

## 8. Ghép phòng qua Socket.IO

Học đường thủ công trước để nhìn rõ việc tạo phòng. Người chia sẻ, gọi là **host**, đăng nhập, mở `/pages/host.html`, bấm **Chia sẻ màn hình** và chọn cửa sổ trong hộp thoại của trình duyệt. `host.js` dùng `getDisplayMedia()` để xin luồng hình và hiện xem trước. Player đăng nhập, mở trang Chơi ngay và nhập mã host gửi.

**Signaling** là trao đổi thông tin để hai bên thiết lập kết nối WebRTC. Socket.IO vận chuyển các tin này. File [room.socket.js](../code/src/sockets/room.socket.js) giữ `cacPhong` trong RAM, theo dạng mã phòng → ID kết nối host và player. ID kết nối Socket.IO nhận diện lần kết nối hiện tại. ID này khác ID tài khoản trong SQLite.

| Tin | Ai xử lý? | Kết quả |
| --- | --- | --- |
| `tao-phong` | Host gửi, trung tâm tạo mã 6 ký tự | Phòng có host và một chỗ chờ player |
| `vao-phong` | Player gửi mã, trung tâm kiểm tra | Sai mã hoặc hết chỗ thì báo lỗi, hợp lệ thì báo cho host |
| `co-nguoi-vao` | Trung tâm gửi cho host | Host bắt đầu thiết lập WebRTC |
| `offer`, `answer`, `ice` | Trung tâm chuyển cho đầu kia trong phòng | Hai đầu trao đổi khả năng gửi, nhận và đường mạng |
| `roi-phong`, `disconnect` | Trung tâm cập nhật phòng và báo đầu còn lại | Host rời thì đóng phòng. Player rời thì chỗ chơi trống lại |

`socket.join(maPhong)` nhóm các kết nối để gửi đúng nơi. `socket.to(maPhong).emit(...)` gửi tới phần còn lại trong phòng. Hàm phản hồi cuối sự kiện, chẳng hạn `traLoi({ ok: true })`, trả kết quả cho bên vừa gửi.

### WebRTC bắt tay thế nào?

1. Host chuẩn bị một **PeerConnection**, tức đối tượng quản lý kết nối giữa hai đầu.
2. Host gửi **offer**, lời đề nghị chứa **SDP**, bản mô tả kiểu luồng và khả năng kết nối.
3. Player ghi nhận offer vào `setRemoteDescription`, tạo **answer** bằng `createAnswer`, ghi bản của mình và gửi lại.
4. **ICE** tìm đường mạng phù hợp dựa trên các địa chỉ và cổng mà hai bên có thể thử. Trao đổi ICE có thể diễn ra cùng lúc với offer/answer. Host tự động gửi offer sau khi đã gom các địa chỉ của nó.
5. Khi kết nối được, player nhận sự kiện `track` và đặt luồng nhận vào `videoGame.srcObject`. `track` là một đường dữ liệu media, ở đây là hình ảnh.

Trong bài, cấu hình `iceServers: []` dùng các đường trực tiếp có sẵn, hướng tới LAN. **STUN** giúp một máy biết địa chỉ mà phía ngoài mạng nhìn thấy. **TURN** có thể chuyển tiếp dữ liệu khi hai máy không kết nối trực tiếp được. Phần khác mạng cần cấu hình và kiểm thử riêng. Để thử chia sẻ thủ công, mở trang host trên `localhost` của máy trung tâm để trình duyệt cho dùng tính năng chia sẻ màn hình.

**Tự kiểm tra.** Tạo được mã phòng chứng minh điều gì? Server đã giữ thông tin ghép phòng. Còn xem được video cần thêm WebRTC kết nối và nhận được khung hình.

## 9. Theo nút Chơi tới laptop rảnh

Đường tự động dùng cùng cơ chế ghép phòng, cộng thêm việc cấp máy, mở game và dọn máy. Đây là luồng chính của bản hiện tại. Lấy ví dụ An đã đăng nhập, bấm Chơi SuperTuxKart.

### Trước khi An bấm

`may-chu-game.js` đọc cấu hình, lấy tên máy và các game có đường dẫn `.exe` tồn tại. Nó kết nối ra trung tâm tại kênh riêng `/may-chu`. [may-chu.socket.js](../code/src/sockets/may-chu.socket.js) kiểm tra khóa chung rồi đưa máy vào `dieuPhoi.themMayChu()`.

`cacMayChu` là Map theo ID kết nối, mỗi máy giữ tên, danh sách mã game và `phienId`. `phienId: null` nghĩa là máy rảnh. Khi trình duyệt gọi `GET /api/phien-choi/games`, trung tâm ghép danh mục game với các máy đã khai báo. Đây là nơi sinh số `1/2 máy rảnh`. `player.js` làm mới danh sách khoảng 5 giây khi đang ở trạng thái chờ.

### Lúc An bấm

| Bước | File và hàm | Diễn ra |
| --- | --- | --- |
| 1 | `game.js` hoặc `games.js` | Nút tới `player.html?game=<id>`. Người chơi cũng có thể chọn game ngay trong trang Chơi ngay |
| 2 | `player.js` → `choiGame` | Gửi `POST /api/phien-choi` với `{ gameId }`, khóa các nút game lúc chờ |
| 3 | `phien-choi.routes.js` và controller | Kiểm tra đăng nhập, đọc ID số rồi gọi bộ điều phối |
| 4 | `dieu-phoi.js` → `batDau` | Tìm bản ghi game, chọn máy rảnh có đúng `ma_chay`, đánh dấu máy bận và lưu phiên |
| 5 | `may-chu-game.js` nhận `bat-game` | Gọi `chay-game.js` và xác nhận nhận lệnh |
| 6 | `chay-game.js` → `chayPhien` | Mở game, đợi cửa sổ, lấy thông tin cửa sổ và bật `stream-host.js` |
| 7 | `chay-game.js` báo `san-sang` | Gửi mã phòng về trung tâm để người chơi nhận ở API trạng thái |
| 8 | `player.js` → `hoiTrangThai` | Hỏi mỗi giây. Khi sẵn sàng, tự điền mã và gọi `requestSubmit()` để vào phòng |
| 9 | Hai đầu thiết lập WebRTC | Hình được gửi tới trình duyệt và kênh thao tác mở |

Trung tâm trả `201` và `phienId` sau khi ghi nhận yêu cầu cấp máy. Mã trả về này chưa bảo đảm game đã mở. Máy game có khoảng 5 giây để xác nhận nhận lệnh. Thời gian chờ cửa sổ game có giới hạn riêng tối đa 90 giây trong `chay-game.js`. **Polling** là cách client hỏi trạng thái lặp lại. Phần này dùng polling để dễ theo dõi bằng Network.

Đọc đoạn thật trong `hoiTrangThai()` của `player.js`:

```js
if (ketQua.trangThai === 'san-sang') {
  cheDoChuot = ketQua.cheDoChuot === 'khoa' ? 'khoa' : 'tuyet-doi';
  oMaPhong.value = ketQua.maPhong;
  formVaoPhong.requestSubmit();
  return;
}
```

`===` kiểm hai giá trị bằng nhau. Mẫu `điều_kiện ? A : B` chọn A khi điều kiện đúng, B khi sai. `oMaPhong.value` là nội dung của ô nhập mã. `requestSubmit()` kích hoạt form, vì vậy đoạn nghe sự kiện `submit` dùng chung cho cả nhập tay và vào tự động. `return` kết thúc lượt hỏi hiện tại trước khi tới dòng hẹn hỏi tiếp.

### Các nhánh cần đọc trong `dieu-phoi.js`

- Người dùng đã có phiên đang chạy thì API trả lại phiên đó. Một tài khoản chỉ được cấp một phiên đang chạy.
- Game không tồn tại → `404`. Chưa có máy kết nối khai báo game đó → `400`. Có máy nhưng tất cả bận → `409`. Hiện tại người chơi có thể thử lại khi máy rảnh.
- Máy gửi trạng thái chỉ được cập nhật phiên gắn với kết nối của nó. Người chơi chỉ được đọc và kết thúc phiên theo ID tài khoản đã đăng nhập.
- Nếu player bấm **Thoát**, API kết thúc ra lệnh dọn. Nếu không ai vào phòng sau khoảng 60 giây kể từ lúc máy báo sẵn sàng, máy tự dọn. Nếu người chơi rời và không quay lại trong khoảng 30 giây, máy cũng tự dọn.
- Khi dọn, máy chủ game dừng agent, đóng đường stream rồi tắt game. Máy game mất kết nối trung tâm cũng dọn phiên tại chỗ. Trung tâm có thể giữ lý do lỗi để player đọc.

**Phân biệt ba trạng thái.** `dang-bat-game` là đang đợi game. `dang-mo-may-chu` là đang khởi động phần stream. `san-sang` là đã có mã phòng. `connected` xuất hiện sau đó ở kết nối WebRTC khi hai đầu nối được.

**Mở code.** [phien-choi.routes.js](../code/src/routes/phien-choi.routes.js) · [phien-choi.controller.js](../code/src/controllers/phien-choi.controller.js) · [phien-choi.model.js](../code/src/models/phien-choi.model.js) · [dieu-phoi.js](../code/src/services/dieu-phoi.js) · [may-chu-game.js](../code/src/may-chu-game.js) · [chay-game.js](../code/src/services/chay-game.js)

## 10. Theo một khung hình từ game đến trình duyệt

```text
Game vẽ cửa sổ
  → ffmpeg quay đúng cửa sổ và nén H.264
  → ffmpeg đóng gói RTP, gửi UDP nội bộ trong laptop game
  → stream-host.js nhận gói và đưa vào đường video WebRTC
  → trình duyệt giải mã, vẽ lên thẻ video
```

### Lấy hình và nén

`chay-game.js` mở tiến trình game bằng `spawn`, rồi chờ nó có cửa sổ. **Tiến trình** là một chương trình đang chạy. [vi-tri-cua-so.ps1](../code/scripts/vi-tri-cua-so.ps1) hỏi Windows lấy `hwnd`, mã nhận diện cửa sổ, và kích thước phần nội dung tính theo điểm ảnh.

Trong [stream-host.js](../code/src/services/stream-host.js), `kichThuocGui()` tính kích thước giữ tỉ lệ, tối đa 1920×1080 và làm tròn về số chẵn. Ví dụ cửa sổ 2560×1440 được thu về 1920×1080. `thamSoFfmpeg()` tạo danh sách tham số để quay theo cửa sổ đã chọn, dùng bộ nén đã cấu hình như QSV hoặc NVENC và tạo gói hình.

**H.264** là cách nén video. Nén giảm lượng dữ liệu phải gửi. **Bitrate** là lượng dữ liệu mỗi giây. **FPS** là số khung hình mỗi giây. Độ phân giải, số khung hình và bitrate là ba đại lượng riêng.

### Đưa gói hình vào WebRTC

**RTP** mang dữ liệu media theo gói để phía nhận ghép lại. **UDP** là cách gửi gói ở tầng mạng. Trong đoạn giữa ffmpeg và Node, địa chỉ `127.0.0.1` giữ việc trao đổi gói ở cùng laptop. Bộ đệm nhận giúp tránh mất gói khi nhiều gói tới dồn một lúc.

`taoMayChuStream()` mở nơi nhận UDP, bật ffmpeg, tạo phòng qua Socket.IO và đợi sự kiện có người vào. Sau đó nó tạo PeerConnection bằng `node-datachannel`, khai báo đường video chỉ gửi và mở DataChannel cho thao tác. Khi nhận gói từ ffmpeg, nó gửi gói lên đường video nếu đường đó đã mở.

**Keyframe** là khung hình có thể giải mã độc lập. Các khung sau có thể dựa vào khung trước để nén nhẹ hơn. Khi người chơi kết nối, phần quay cửa sổ có thể đang đứng ở một màn hình tĩnh. Code khởi động lại ffmpeg khi đường video mở để có khung đầy đủ đầu tiên.

### Hai cách phát hình chung một Player

| | Chia sẻ thủ công | Máy chủ tự bật |
| --- | --- | --- |
| Ai lấy hình? | Trình duyệt chạy `host.js` sau khi người dùng chọn chia sẻ | `ffmpeg` trên laptop game |
| Ai tạo đầu WebRTC gửi hình? | Trình duyệt của host | Node.js qua `node-datachannel` |
| Ai vào phòng? | Player nhập mã | `player.js` tự điền mã từ API phiên |
| Ai bấm phím vào Windows? | Phòng tay không có agent | Agent gắn với phiên chơi tự động |
| Âm thanh | `audio: false` | ffmpeg có `-an` |

Các đoạn tự mở Edge trong chú thích ở `host.js`, `app.js` hay README cũ mô tả cách triển khai trước. Bản này gọi `stream-host.js` từ `chay-game.js`. Máy game chủ động kết nối trung tâm và không khởi động trang host trên một cổng web riêng. [host.js](../code/public/js/host.js) · [chay-game.js](../code/src/services/chay-game.js) · [stream-host.js](../code/src/services/stream-host.js)

**Tự kiểm tra.** Tại sao tắt trung tâm làm phiên đang chạy bị dọn dù video đi giữa laptop game và player? Code máy game nhận sự kiện mất trung tâm và gọi `huyKhiMatTrungTam()` để kết thúc phiên do trung tâm quản lý.

## 11. Theo một phím W và một cú bấm chuột

**DataChannel** là kênh gửi dữ liệu ứng dụng trong kết nối WebRTC. Phía máy chủ game tạo kênh có tên `input`. Phía player nhận kênh qua sự kiện `datachannel`. Trình duyệt chỉ bật gửi thao tác khi có `phienId` và kênh đã ở trạng thái `open`.

### Phím W

1. `player.js` nghe `keydown` và `keyup`. `xuLyPhim` bỏ qua khi đang gõ vào ô nhập. Nó cũng bỏ các lần `keydown` lặp do trình duyệt phát khi giữ phím.
2. Khi bấm W, `e.code` cho `KeyW`. Đó là tên của vị trí phím vật lý. JS gửi JSON `{"type":"key","code":"KeyW","down":true}`. Lúc thả, trường `down` là `false`.
3. `stream-host.js` đọc JSON nhận qua kênh. Tin chỉnh FPS được xử lý ở đó. Tin bàn phím và chuột đi tới `chay-game.js` qua `onThaoTac`.
4. `chay-game.js` chỉ chuyển thao tác khi đối tượng phiên vẫn là phiên hiện tại và trạng thái là `san-sang`.
5. `agent-input.js` dùng `chuyenThanhLenh` để kiểm tra và chuyển tên phím sang **scan code**, mã mà Windows dùng cho phím vật lý. Bảng phím và tập phím đang giữ giúp lọc một số tổ hợp chuyển hoặc đóng cửa sổ.
6. Node gửi lệnh dạng văn bản qua **stdin**, luồng dữ liệu đầu vào của tiến trình PowerShell con. `agent-input.ps1` dùng đoạn C# để gọi `SendInput` của Windows. Script kiểm tra cửa sổ ở trước thuộc tiến trình game đích trước khi gửi thao tác thông thường.
7. Game xử lý thao tác rồi vẽ khung hình mới. Vòng truyền hình ở chương 10 đưa kết quả về cho player.

Khi một bên đóng kết nối, agent cần nhả các phím đang giữ. Nếu người chơi giữ W rồi chuyển tab, sự kiện nhả W có thể tới cửa sổ khác. Vì vậy giao diện gửi `nha-het` khi mất tập trung, và phần máy chủ có bước nhả khi đóng kết nối hoặc dọn phiên.

### Chuột trên video

| Chế độ | Dữ liệu gửi | Ví dụ lý do dùng |
| --- | --- | --- |
| Tuyệt đối | Vị trí `x, y` từ 0 đến 1 trên vùng hình thật | Bấm đúng ô giữa bàn Pikachu dù hai màn hình khác kích thước |
| Khóa chuột | Độ dịch `dx, dy` kể từ lần di trước, khi con trỏ đã khóa vào video | Xoay camera game 3D |

Ví dụ video hiện 800×450. Bấm chính giữa thì vị trí chuẩn hóa là `(0.5, 0.5)`. Máy game đổi vị trí đó về giữa vùng nội dung game của nó. `viTriTiLe()` loại phần viền đen do video giữ tỉ lệ. Khi bấm, player gửi vị trí trước rồi gửi nút chuột để phía game có điểm bấm đúng. `henGuiChuot()` gom các lần di chuột trước khi gửi theo nhịp vẽ của trình duyệt.

**Tự kiểm tra.** Hình chạy nhưng bấm phím không tác dụng thì nên mở file nào? Xem `player.js` để kiểm trạng thái `phienId` và `kenhInput`, sau đó xem Terminal máy game và `agent-input.js` để biết agent có chạy và cửa sổ game có đang ở trước hay không.

**Mở code.** [player.js](../code/public/js/player.js) · [stream-host.js](../code/src/services/stream-host.js) · [agent-input.js](../code/src/services/agent-input.js) · [agent-input.ps1](../code/scripts/agent-input.ps1)

## 12. Đọc FPS, ping và giới hạn của bản hiện có

`player.js` gọi `getStats()` mỗi giây sau khi kết nối. `doSo()` lấy hai nhóm số liệu:

- **Video nhận được** ở `inbound-rtp`. Lấy hiệu số `framesDecoded` chia cho thời gian giữa hai lần đo. Nếu số khung tăng từ 200 lên 259 trong một giây, màn hình hiện khoảng 59 FPS. Chiều rộng và chiều cao đến từ khung nhận được.
- **Đường mạng đang dùng** ở `candidate-pair`. `currentRoundTripTime` là thời gian đi và về của đường mạng tính bằng giây. Nhân 1000 để ra mili giây.

Độ trễ bấm → thấy hình gồm thời gian gửi thao tác, game xử lý và vẽ, thu hình, nén, truyền, giải mã và hiển thị. Muốn đo con số đó, phải quan sát cả đầu vào và hình phản hồi. Giá trị ping riêng chỉ mô tả phần thời gian đi và về của đường mạng.

Nút 30, 60, 90 lưu lựa chọn và gửi qua DataChannel. Host thủ công thử chỉnh giới hạn thu hình và bộ gửi của trình duyệt. Máy chủ tự động chạy lại ffmpeg với giá trị mới nếu giá trị thay đổi. Số đang chọn là giá trị cấu hình. FPS đo được phụ thuộc số khung game thay đổi, bộ nén, mạng và phía giải mã.

### Phạm vi nên nói khi demo

| Phần | Hiện trạng |
| --- | --- |
| Thư viện và tài khoản | Có trang và API. Top/Thịnh hành để trống. Yêu thích và vừa xem lưu trong trình duyệt |
| Phiên tự bật và điều khiển | Có bộ điều phối nhiều máy, mỗi máy một phiên, giới hạn một phiên đang chạy mỗi tài khoản. Hết máy báo `409` |
| Ghép phòng | API phiên kiểm tra tài khoản. Kênh `/may-chu` có khóa riêng. Socket ghép phòng hiện dựa vào mã phòng, chưa ràng buộc trực tiếp vào chủ tài khoản của phiên |
| Phạm vi mạng | Bản hiện tại hướng tới LAN. Chơi qua hai mạng khác nhau là phần cần cấu hình và kiểm thử tiếp |
| Âm thanh và lịch sử chơi | Stream trong hai chế độ hiện tắt âm thanh. Thiết kế CSDL có thêm phần lịch sử nhưng bản hiện tại chưa triển khai lịch sử chơi theo tài khoản |

Nhật ký 30/11 ghi có thử stream thủ công qua LAN từ laptop sang điện thoại. Nhật ký 01/12 ghi luồng tự động mới được thử trên cùng một máy, có mở được Pikachu và ghi nhận SuperTuxKart khoảng 59–61 FPS trong 2,5 phút. Hai kết quả đến từ hai kịch bản khác nhau. Lượt 02/12 chạy `npm.cmd test` đạt 40/40 ca. Kết quả này xác nhận các ca tự động trong chương 13. [Nhật ký của nhóm](../du-an/TIEN_DO.md)

## 13. Thực hành từ dễ tới khó

### Bài A · Nhìn server trả JSON

1. Mở VS Code ở thư mục gốc. Bấm **Terminal → New Terminal**. Nếu máy chưa có Node.js, xem [hướng dẫn cài công cụ](03_Cai_Dat_Cong_Cu.md).
2. Gõ `cd code`. Lần đầu chưa có thư viện thì gõ `npm.cmd install` trong PowerShell. Chuẩn bị `.env` từ `.env.example` theo README nếu máy chưa có cấu hình. Giữ cấu hình riêng đã có trên máy.
3. Gõ `npm.cmd start`. Chờ Terminal in địa chỉ server, mặc định `http://localhost:3000`. Nếu dùng Command Prompt có thể gõ `npm start`.
4. Mở địa chỉ vừa in. Bạn sẽ thấy trang chủ PlayNOW. Sau đó gõ `http://localhost:3000/api/ping` vào thanh địa chỉ. Thay cổng nếu máy dùng cổng khác. Trình duyệt hiện JSON có `ok: true` và giờ.
5. Thử tiếp `/api/games?q=tux` trên cùng địa chỉ. Tìm `SuperTuxKart` trong phản hồi. Mở `game.controller.js` và tìm câu tạo `ok`, `tong`, `games`.

### Bài B · Bắt yêu cầu khi dùng giao diện

1. Mở trang **Thư viện game**. Bấm **F12 → Network**. Nếu bảng trống, tải lại trang. Có thể chọn loại **Fetch/XHR** để dễ thấy API.
2. Gõ `tux` vào ô tìm kiếm của thư viện. Bấm vào dòng yêu cầu có `q=tux`. Xem **Headers** để đọc URL và status, **Response** để đọc dữ liệu.
3. Bấm **Chi tiết** của kết quả. Tìm yêu cầu lấy chi tiết theo slug. Đối chiếu với `fetch` trong `game.js`.
4. Mở `/api/auth/me` trước khi đăng nhập. Kết quả là thông báo cần đăng nhập. Đăng ký một tài khoản demo, đăng nhập, rồi mở lại `/me` trên cùng địa chỉ. Lúc này sẽ thấy tên tài khoản vừa dùng.
5. Trong Network, chọn phản hồi đăng nhập để xem có header `Set-Cookie` và chọn yêu cầu `/me` để xem trình duyệt có gửi cookie. Chỉ cần xem trên máy của mình. Khi chụp ảnh hoặc chia sẻ màn hình, che nội dung cookie và dữ liệu đăng nhập.

**Ghi lại.** Mỗi bạn chọn một yêu cầu, viết một dòng dạng `thao tác → HTTP → hàm → dữ liệu`. Ví dụ `Tìm tux → GET /api/games?q=tux → layDanhSach → mảng games`.

### Bài C · Thấy WebRTC hoạt động trong phòng tay

1. Trên máy chạy trung tâm, đăng nhập rồi mở `http://localhost:3000/pages/host.html`. Bấm **Chia sẻ màn hình**. Chọn một cửa sổ demo của nhóm, ví dụ cửa sổ trình chiếu có nội dung mẫu. Host thấy hình xem trước và mã phòng.
2. Mở tab khác cùng trình duyệt và địa chỉ, vào `/pages/player.html`. Hoặc dùng một máy khác trong LAN, mở URL theo IP Wi-Fi của trung tâm và đăng nhập trên máy đó.
3. Nhập mã, bấm **Vào phòng**. Đợi hình và chỉ số hiện. Trên host, bấm **Dừng**. Player phải nhận thông báo đóng phòng.
4. Nói theo thứ tự `tạo phòng → player vào → offer/answer/ICE → track video`. Mở `room.socket.js` và chỉ được thứ tự ấy trong các sự kiện.

### Bài D · Thấy luồng tự động trên hai máy

Thực hành trên LAN của nhóm, với máy chủ Windows và game được phép dùng. [Cấu hình máy chủ game](../code/README.md)

1. Terminal thứ nhất chạy `npm.cmd start` trên trung tâm. Trên máy chủ game đã có ffmpeg, game và cấu hình đúng, mở Terminal ở `code` và chạy `npm.cmd run may-chu`. Nếu kiêm hai vai trò trên cùng laptop, dùng hai Terminal.
2. Kiểm Terminal máy game có báo kết nối trung tâm và kiểm tra ffmpeg. Kiểm cả danh sách game mà máy khai báo. Cảnh báo ffmpeg có thể xuất hiện dù máy đã kết nối.
3. Trên máy người chơi, mở địa chỉ trung tâm, đăng nhập và bấm **Chơi ngay**. Chọn một game có máy rảnh. Quan sát trạng thái chờ, lúc tự vào phòng và lúc thấy hình.
4. Thử một thao tác có kết quả nhìn thấy được trong game. Để cửa sổ game ở trước trên máy chủ. Ghi số FPS và ping, sau đó bấm **Thoát** và quan sát máy trở lại rảnh.
5. Ghi rõ máy nào chạy vai nào, game gì, cùng máy hay hai máy, đã thử phím hay chuột, ghi số trong khoảng bao lâu. Nếu chỉ thử trên một máy, ghi rõ điều đó trong kết quả.

### Bài E · Đọc một ca kiểm thử

Trong thư mục `code`, gõ `npm.cmd test`. Kiểm thử tự động dùng chương trình để kiểm đầu ra. Các ca web dùng SQLite tạm và cổng được hệ điều hành chọn, nên có thể thấy dòng migration chạy lại trong Terminal.

| File | Các ca tiêu biểu |
| --- | --- |
| [auth.test.js](../code/tests/auth.test.js) | Tạo bảng, băm mật khẩu, nhận cookie, đọc phiên còn hạn, đăng xuất |
| [games.test.js](../code/tests/games.test.js) | Tìm kiếm, thể loại, chi tiết theo slug hoặc ID, bộ lọc |
| [phien-choi.test.js](../code/tests/phien-choi.test.js) | Máy giả đăng ký, chọn máy rảnh, từ chối người không có quyền, trả máy khi kết thúc |
| [agent-input.test.js](../code/tests/agent-input.test.js) | Đổi lệnh, lọc phím, nhả phím và kiểm tra agent PowerShell trong ca Windows |

Mở ca “người khác không đọc được phiên của An”. Tìm bước gọi API và điều kiện `assert`. Sau đó mở `layTrangThai()` để thấy dòng kiểm tra `userId` tạo phản hồi `403`. Kết quả `40 pass` mô tả bộ test này. Chất lượng hình, độ trễ bấm → thấy và hành vi trên hai máy cần bài D.

## 14. Gỡ lỗi theo điều cuối cùng còn hoạt động

| Bạn thấy gì? | Xem ở đâu trước? | Cách kiểm tra |
| --- | --- | --- |
| Không mở được web trên máy trung tâm | Terminal chạy `app.js` | Mở `/api/ping`, kiểm đúng cổng và thông báo khởi động |
| Máy trung tâm mở được, máy khác không mở được | IP Wi-Fi, cùng LAN, tường lửa của trung tâm | Dùng địa chỉ in cạnh tên card Wi-Fi. Thử `/api/ping` từ máy kia |
| Trang mở, thư viện trống | Network của `/api/games` | Kiểm trạng thái, tham số lọc và nội dung JSON. Top/Thịnh hành hiện trống theo thiết kế |
| Đăng nhập xong vẫn bị chuyển lại | Cookie và URL | Kiểm `/api/auth/me`. Đăng nhập qua `localhost` và mở qua IP là hai địa chỉ khác |
| Thư viện có game, Chơi ngay không có máy | Terminal của `npm run may-chu` | Xem máy đã kết nối đúng trung tâm, có khai báo game và đường dẫn file chạy hay chưa |
| Bấm Chơi thấy hết máy | API phiên và số máy rảnh | `409` nghĩa là các máy có game đó đều đang được cấp phiên |
| Dừng ở đang bật game | Terminal máy game, `chay-game.js` | Xem game có mở cửa sổ, tên tiến trình có khớp cấu hình không |
| Có mã phòng mà chưa thấy hình | `player.js`, `stream-host.js`, log ffmpeg | Xem đã vào đúng phòng chưa, WebRTC có `connected` không, ffmpeg có báo lỗi không |
| Thấy hình mà phím chưa chạy | Kênh input và log agent | Xác định đây là phiên tự động, kênh đã mở và cửa sổ game đang ở trước |
| FPS thấp nhưng ping thấp | Video đang thay đổi và máy game | Phân biệt cảnh đứng yên với cảnh chuyển động. Kiểm FPS đã chọn, tải game và bộ nén |

Mỗi lần ghi lỗi, chép **nguyên văn thông báo** cùng bước thao tác ngay trước đó. Khi có lỗi từ Node.js, đọc dòng báo lỗi đầu tiên và tên file trong danh sách vị trí bên dưới. [Lỗi thường gặp](09_Loi_Thuong_Gap.md)

## 15. Học theo nhóm và tập vấn đáp

### Buổi học 45 phút trước báo cáo

1. **10 phút.** Mỗi bạn tự vẽ sơ đồ ba vai trò. Ghi HTTP, Socket.IO và WebRTC lên mũi tên.
2. **10 phút.** Một bạn mở DevTools và trình bày yêu cầu tìm game. Một bạn khác mở model, chỉ điều kiện SQL.
3. **15 phút.** Một bạn bấm Chơi. Hai bạn còn lại lần theo Terminal và code, luân phiên kể đường đi của hình và phím.
4. **10 phút.** Đổi vai, hỏi nhau bốn câu dưới đây và yêu cầu mỗi người chỉ được ít nhất một hàm có thật trong code.

### Câu hỏi thường gặp và đáp án ngắn

| Câu hỏi | Câu trả lời để tự diễn đạt lại |
| --- | --- |
| 1. Game chạy ở máy nào? | Laptop chạy chương trình máy chủ game. Trình duyệt người chơi giải mã và hiện hình |
| 2. Máy trung tâm làm gì khi bấm Chơi? | Xác thực yêu cầu, tìm máy rảnh có game, tạo phiên và gửi lệnh bật |
| 3. Vì sao vừa dùng Socket.IO vừa dùng WebRTC? | Socket.IO ghép phòng và chuyển thông tin thiết lập. WebRTC truyền hình và thao tác sau khi nối |
| 4. Tại sao cần SQLite? | Cần lưu tài khoản, danh mục và phiên đăng nhập qua lần khởi động lại. SQLite lưu dưới dạng file, phù hợp với một máy trung tâm |
| 5. Vì sao cần bảng nối thể loại? | Một game có thể nằm ở nhiều thể loại và một thể loại chứa nhiều game. Mỗi dòng bảng nối là một cặp |
| 6. Giá trị băm khác phiên đăng nhập thế nào? | Giá trị băm giúp kiểm mật khẩu. Phiên lưu việc người dùng đã xác thực để các yêu cầu sau nhận ra họ |
| 7. Có mã phòng là đã xem được game chưa? | Mã phòng dùng để ghép. Hai đầu còn cần thiết lập WebRTC và có khung hình gửi sang |
| 8. Tại sao có game trong thư viện nhưng không thấy nút chọn ở Chơi ngay? | Thư viện hiện dữ liệu SQLite. Danh sách tự bật còn yêu cầu có một máy kết nối và khai báo game |
| 9. Bấm W đi đâu? | Player → DataChannel → xử lý phiên trên máy game → agent Windows → game. Hình mới truyền về qua WebRTC |
| 10. Vì sao một máy chủ chỉ một phiên? | Cách cài hiện tại dùng một ứng dụng game ở trước trên cùng màn hình Windows và bộ bàn phím, chuột. Code đánh dấu máy bận khi đã cấp phiên |
| 11. Ping 1 ms cho biết gì? | Thời gian đi và về ước lượng trên đường mạng WebRTC. Độ trễ từ phím tới hình còn có nhiều công đoạn |
| 12. Đưa lên Internet cần nghiên cứu gì? | HTTPS cho website, ICE với STUN/TURN khi cần, quyền vào phòng gắn với tài khoản và phiên, cách ly game khỏi máy cá nhân, và kiểm thử thực tế |

### Ba câu nên tự mở code để trả lời

- Trong `app.js`, chỉ vị trí gắn middleware phiên đăng nhập và vị trí trả file. Giải thích thứ tự.
- Trong `dieu-phoi.js`, tìm chỗ máy rảnh được đánh dấu bận. Dự đoán lần bấm tiếp theo từ một tài khoản khác nếu chỉ có một máy.
- Trong `player.js`, chỉ dòng gắn luồng hình vào video và dòng gửi phím. Vẽ hai chiều mũi tên tương ứng.

**Bài nói thử một phút.** “PlayNOW là website chơi game từ xa. Express trả giao diện và API, SQLite lưu tài khoản và game. Khi người dùng bấm Chơi, máy trung tâm chọn laptop đã cài game và đang rảnh. Laptop mở game và quay cửa sổ bằng ffmpeg. Socket.IO giúp hai bên vào cùng phòng để thiết lập WebRTC. Người chơi nhận hình qua WebRTC và gửi phím, chuột qua DataChannel. Agent trên laptop đưa thao tác vào cửa sổ game. Bản demo hiện tập trung vào LAN.”

## 16. Bảng tra file khi cần sửa một chỗ cụ thể

Các đường dẫn dưới đây bắt đầu từ thư mục `code/`. Tìm tên file bằng **Ctrl+P**. Ký hiệu `*` trong bảng là phần tên thay đổi theo tính năng.

| File hoặc nhóm file | Bắt đầu đọc ở đâu? |
| --- | --- |
| `package.json`, `package-lock.json` | `scripts` để biết lệnh chạy, `dependencies` để biết thư viện. File lock giữ bản đã chọn |
| `.env.example`, `may-chu-game.example.json` | Mẫu cấu hình. File mẫu mô tả giá trị theo máy |
| `public/index.html`, `public/css/main.css`, `public/img/` | Trang chủ, kiểu dùng chung và ảnh minh họa |
| `public/css/stream.css` | File hiện chỉ có chú thích. Hai trang stream đang nạp `main.css` |
| `public/pages/login.html`, `register.html`, `public/js/auth.js` | Form và sự kiện submit, `hienTrangThaiTaiKhoan` |
| `public/pages/games.html`, `game.html` | Khung thư viện, bộ lọc, khung thông tin chi tiết |
| `public/js/main.js`, `games-i18n.js` | Menu chung, từ điển giao diện, sự kiện đổi ngôn ngữ |
| `public/js/games.js`, `game.js` | `taiDanhSachGame` để lấy thư viện, `khoiTao` để lấy chi tiết |
| `public/pages/host.html`, `public/js/host.js` | `batDauChiaSe` để quay thủ công, `co-nguoi-vao` để bắt tay |
| `public/pages/player.html`, `public/js/player.js` | `choiGame`, `hoiTrangThai`, sự kiện `offer`, `doSo` và `xuLyPhim` |
| `src/app.js`, `src/config/index.js` | Hai khối gắn API và Socket.IO, các giá trị lấy từ môi trường |
| `src/routes/*.routes.js` | Tra URL sang controller theo phương thức |
| `src/controllers/*.controller.js` | Tìm hàm nhận yêu cầu, đọc `req` và tạo `res` |
| `src/models/user.model.js`, `game.model.js`, `phien-choi.model.js` | SQL tài khoản, thư viện và phần tra game phục vụ điều phối |
| `src/middlewares/auth.middleware.js` | `yeuCauDangNhap` cho API, `yeuCauDangNhapTrang` cho HTML |
| `src/database/db.js`, `migrations/`, `seed.js`, `session-store.js` | Khởi tạo file dữ liệu, tạo bảng, nạp mẫu, quản lý phiên đăng nhập |
| `src/sockets/room.socket.js`, `may-chu.socket.js` | Phòng người chơi và kênh riêng cho máy game |
| `src/services/dieu-phoi.js` | `batDau`, `layTrangThai`, `ketThuc` và hai Map trung tâm |
| `src/may-chu-game.js`, `src/services/chay-game.js` | Nhận `bat-game`, chạy game, chờ cửa sổ, dọn phiên |
| `src/services/stream-host.js` | `thamSoFfmpeg` và `taoMayChuStream`, đường hình và kênh thao tác |
| `src/services/agent-input.js`, `scripts/agent-input.ps1` | Kiểm tra, chuyển thao tác và gọi Windows |
| `scripts/vi-tri-cua-so.ps1` | Lấy mã và kích thước cửa sổ game |
| `scripts/thu-stream.js`, `scripts/thu-sendinput.ps1` | Script thử riêng từng thành phần. Buổi học dùng các bước ở chương 13 |
| `tests/` | Các ca tự động và file ghi ca thử tay |

### Khi nhóm bắt đầu chỉnh code

Chọn một việc nhỏ và chỉ ra đường đi trước khi sửa. Ví dụ thêm một lựa chọn lọc sẽ chạm giao diện, tham số API và truy vấn. Đổi màu chấm trạng thái có thể chỉ cần CSS. Sau thay đổi, thử đúng hành động người dùng vừa sửa. Nếu đổi cấu trúc bảng, tạo migration số kế tiếp sau khi đối chiếu các file hiện có.

**Git** là công cụ lưu các mốc thay đổi. **Commit** ghi một mốc có mô tả. **Nhánh** cho phép làm một việc riêng. **Pull Request** là yêu cầu cho nhóm duyệt và gộp thay đổi. Dùng `git status --short` để xem file nào đã đổi và `git diff` để đọc lại phần sửa trước khi commit. Làm theo quy trình của nhóm. [Git và làm nhóm](04_Git_Va_Lam_Nhom.md) · [Quy trình chia việc](../du-an/CHIA_VIEC.md)

### Phiếu tự giải thích

Chọn một hành động và điền năm dòng. Sau đó nhờ một bạn kiểm lại bằng code.

1. Người dùng bấm hoặc gõ gì?
2. File nào bắt sự kiện, hàm nào chạy?
3. Dữ liệu gửi đi bằng HTTP, Socket.IO hay WebRTC? Tên trường nào đi cùng?
4. Phần nào quyết định kết quả? Dữ liệu nằm ở đâu?
5. Thành công trông như thế nào? Nếu thất bại, bạn kiểm tra thông báo ở đâu?

Nếu giải thích được cả **tìm game**, **đăng nhập** và **bấm Chơi rồi nhấn W** bằng năm dòng này, bạn đã lần qua đủ giao diện, API, cơ sở dữ liệu, điều phối và luồng chơi.
