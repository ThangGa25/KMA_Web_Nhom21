# THIẾT KẾ CƠ SỞ DỮ LIỆU – Nhóm 21 (Mây soạn 30/11/2026, Thăng duyệt)

## Tóm tắt
- **15 bảng nghiệp vụ** + 1 bảng kỹ thuật `migrations`, chia 4 mảng: Tài khoản & phân quyền (7), Game (5), Stream (3).
- Mỗi bảng đều gắn với một tính năng có thật (cột "Dùng ở đâu"), không có bảng thêm cho đủ số.
- Làm theo **đợt** (mục 5). Báo cáo 03/12 trình bày đủ 15 bảng, code thật đợt 0 + đợt 1.

Trạng thái duyệt: [x] Thăng duyệt 30/11 · Ghi vào `QUYET_DINH.md` là QD-06 khi duyệt xong.

---

## 1. Sơ đồ quan hệ (ERD)
GitHub và VS Code (có extension Markdown Preview Mermaid) tự vẽ sơ đồ từ khối dưới.
Ký hiệu: `||--o{` = "một – nhiều" (một user có 0..n lượt chơi).

```mermaid
erDiagram
    users ||--o{ user_vai_tro : "có"
    vai_tro ||--o{ user_vai_tro : "gán cho"
    vai_tro ||--o{ vai_tro_quyen : "có"
    quyen ||--o{ vai_tro_quyen : "thuộc"

    games ||--o{ game_the_loai : "thuộc"
    the_loai ||--o{ game_the_loai : "gồm"
    users ||--o{ danh_gia : "viết"
    games ||--o{ danh_gia : "được chấm"
    users ||--o{ yeu_thich : "thích"
    games ||--o{ yeu_thich : "được thích"

    users ||--o{ phong_choi : "mở (host)"
    games |o--o{ phong_choi : "được chơi trong"
    phong_choi ||--o{ luot_choi : "có"
    users ||--o{ luot_choi : "vào (player)"
    luot_choi ||--o{ so_do_stream : "ghi"
```
Ba bảng đứng riêng (không có khóa ngoại): `phien_dang_nhap`, `nhat_ky_dang_nhap`, `migrations` (lý do ở mục 2).

## 2. Chi tiết từng bảng
Quy ước: **PK** = khóa chính (mỗi dòng một giá trị, không trùng). **FK** = khóa ngoại (trỏ sang khóa chính bảng khác).
Kiểu SQLite: `INTEGER` số nguyên, `TEXT` chữ, `REAL` số thực, `DATETIME` lưu dạng chữ `2026-11-30 08:00:00`.

### 2a. Tài khoản & phân quyền (7 bảng)

**`users`** – tài khoản *(đã có, Phúc)* · Dùng ở: đăng ký, đăng nhập
| Cột | Kiểu | Ràng buộc | Ghi chú |
|---|---|---|---|
| id | INTEGER | PK, tự tăng | |
| username | TEXT | NOT NULL, UNIQUE | UNIQUE tự tạo index → tìm theo tên nhanh |
| password_hash | TEXT | NOT NULL | chuỗi bcrypt, KHÔNG lưu mật khẩu gốc |
| created_at | DATETIME | mặc định lúc tạo | |

**`vai_tro`** – vai trò · Dùng ở: trang admin, chặn API
| Cột | Kiểu | Ràng buộc | Ghi chú |
|---|---|---|---|
| id | INTEGER | PK | |
| ma | TEXT | NOT NULL, UNIQUE | `admin`, `nguoi_choi` – code so sánh bằng `ma`, không bằng id |
| ten | TEXT | NOT NULL | "Quản trị viên", "Người chơi" – để hiện lên giao diện |

**`quyen`** – từng việc được phép làm
| Cột | Kiểu | Ràng buộc | Ghi chú |
|---|---|---|---|
| id | INTEGER | PK | |
| ma | TEXT | NOT NULL, UNIQUE | `game.them`, `game.sua`, `game.xoa`, `user.khoa`, `phong.mo` |
| mo_ta | TEXT | | |

**`user_vai_tro`** – bảng nối user ↔ vai trò (nhiều–nhiều)
| Cột | Kiểu | Ràng buộc |
|---|---|---|
| user_id | INTEGER | FK → users.id, ON DELETE CASCADE |
| vai_tro_id | INTEGER | FK → vai_tro.id, ON DELETE CASCADE |
| | | **PK (user_id, vai_tro_id)** – khóa chính ghép 2 cột: một người không bị gán trùng một vai trò |

**`vai_tro_quyen`** – bảng nối vai trò ↔ quyền (nhiều–nhiều)
| Cột | Kiểu | Ràng buộc |
|---|---|---|
| vai_tro_id | INTEGER | FK → vai_tro.id, ON DELETE CASCADE |
| quyen_id | INTEGER | FK → quyen.id, ON DELETE CASCADE |
| | | **PK (vai_tro_id, quyen_id)** |

**`phien_dang_nhap`** – session lưu trong CSDL *(làm 30/11)* · Dùng ở: mọi request có cookie `connect.sid`
| Cột | Kiểu | Ràng buộc | Ghi chú |
|---|---|---|---|
| sid | TEXT | PK | mã phiên, chính là giá trị trong cookie |
| du_lieu | TEXT | NOT NULL | JSON của `req.session` (vd `{"user":{"id":1,...}}`) |
| het_han | INTEGER | NOT NULL, **INDEX** | thời điểm hết hạn (mili-giây). Index để xóa phiên hết hạn nhanh |

Không có FK sang `users`: thư viện express-session coi phiên là "túi dữ liệu" chung, có phiên của khách chưa đăng nhập.

**`nhat_ky_dang_nhap`** – nhật ký đăng nhập · Dùng ở: sai 5 lần trong 5 phút → khóa tạm
| Cột | Kiểu | Ràng buộc | Ghi chú |
|---|---|---|---|
| id | INTEGER | PK | |
| username | TEXT | NOT NULL | cố tình KHÔNG dùng FK: phải ghi cả lần đăng nhập vào tên không tồn tại (kẻ dò tài khoản) |
| thanh_cong | INTEGER | NOT NULL, CHECK (0 hoặc 1) | SQLite không có kiểu boolean |
| ip | TEXT | | |
| luc | DATETIME | mặc định lúc tạo | |
| | | **INDEX (username, luc)** | để đếm "5 phút qua sai mấy lần" mà không đọc cả bảng |

### 2b. Game (5 bảng)

**`games`** *(Thắng)* · Dùng ở: trang chủ, danh sách, chi tiết, admin
| Cột | Kiểu | Ràng buộc | Ghi chú |
|---|---|---|---|
| id | INTEGER | PK | |
| slug | TEXT | NOT NULL, UNIQUE | đường dẫn đẹp không dấu (`genshin-impact`) |
| ten | TEXT | NOT NULL, **INDEX** | tìm kiếm theo tên |
| mo_ta | TEXT | | |
| anh_bia | TEXT | | đường dẫn `/img/...` (lưu đường dẫn, không lưu ảnh vào CSDL) |
| nha_phat_hanh | TEXT | | |
| nha_phat_trien | TEXT | | studio phát triển |
| nam_phat_hanh | INTEGER | | |
| cau_hinh_toi_thieu | TEXT | | |
| do_tuoi | TEXT | mặc định `'12+'` | nhãn độ tuổi (7+, 12+, 16+, 18+) |
| dieu_khien | TEXT | mặc định `'Bàn phím & Chuột'` | phương thức điều khiển hỗ trợ |
| che_do_choi | TEXT | mặc định `'Chơi đơn'` | chơi đơn / nhiều người chơi / co-op |
| cua_hang | TEXT | mặc định `'Chính thức'` | Steam, Riot Client, HoYoverse... |
| trang_chu_url | TEXT | | link trang cửa hàng / trang chủ game |
| mo_ta_chi_tiet | TEXT | | đoạn giới thiệu đầy đủ |
| ma_chay | TEXT | UNIQUE, cho phép NULL | *(thêm 30/11)* biệt danh để máy chủ tự bật game, vd `it-takes-two`. Đường dẫn `.exe` KHÔNG lưu ở đây (mỗi máy một chỗ) mà ở `code/may-chu-game.json` |
| created_at | DATETIME | mặc định lúc tạo | |

**`the_loai`** *(Thắng)* · Dùng ở: menu "Thể loại", bộ lọc
| Cột | Kiểu | Ràng buộc | Ghi chú |
|---|---|---|---|
| id | INTEGER | PK | |
| ma | TEXT | NOT NULL, UNIQUE | mã cố định khớp `?genre=...` (`fps`, `rpg`) |
| ten | TEXT | NOT NULL, UNIQUE | tên hiển thị ("Bắn súng FPS") |

**`game_the_loai`** – bảng nối game ↔ thể loại *(Thắng)*
| Cột | Kiểu | Ràng buộc |
|---|---|---|
| game_id | INTEGER | FK → games.id, ON DELETE CASCADE |
| the_loai_id | INTEGER | FK → the_loai.id, ON DELETE CASCADE, **INDEX** |
| | | **PK (game_id, the_loai_id)** |
Vì sao có INDEX riêng cho `the_loai_id`: PK ghép bắt đầu bằng `game_id` nên tra "game này thuộc thể loại nào" đã nhanh; chiều ngược lại "thể loại này có game nào" (bộ lọc) cần index riêng.

**`danh_gia`** · Dùng ở: trang chi tiết game (chấm sao, bình luận)
| Cột | Kiểu | Ràng buộc |
|---|---|---|
| id | INTEGER | PK |
| user_id | INTEGER | FK → users.id, ON DELETE CASCADE |
| game_id | INTEGER | FK → games.id, ON DELETE CASCADE |
| so_sao | INTEGER | NOT NULL, CHECK (so_sao BETWEEN 1 AND 5) |
| noi_dung | TEXT | |
| created_at | DATETIME | mặc định lúc tạo |
| | | **UNIQUE (user_id, game_id)** – mỗi người chấm mỗi game 1 lần |

**`yeu_thich`** · Dùng ở: nút ♥, trang cá nhân
| Cột | Kiểu | Ràng buộc |
|---|---|---|
| user_id | INTEGER | FK → users.id, ON DELETE CASCADE |
| game_id | INTEGER | FK → games.id, ON DELETE CASCADE |
| created_at | DATETIME | mặc định lúc tạo |
| | | **PK (user_id, game_id)** |

### 2c. Stream (3 bảng – Thăng)

**`phong_choi`** – mỗi lần host mở phòng · Dùng ở: trang host, lịch sử
| Cột | Kiểu | Ràng buộc | Ghi chú |
|---|---|---|---|
| id | INTEGER | PK | |
| ma_phong | TEXT | NOT NULL, **INDEX** | KHÔNG UNIQUE: mã 6 ký tự có thể được dùng lại ở phòng sau |
| host_id | INTEGER | FK → users.id, ON DELETE RESTRICT | không cho xóa user còn lịch sử → muốn chặn ai thì **khóa** tài khoản |
| game_id | INTEGER | FK → games.id, ON DELETE SET NULL, cho phép NULL | xóa game thì lịch sử vẫn còn, chỉ mất tên game |
| mo_luc | DATETIME | mặc định lúc tạo | |
| dong_luc | DATETIME | NULL = đang mở | |

**`luot_choi`** – mỗi lần một player vào phòng · Dùng ở: trang cá nhân, bảng "Thịnh hành"
| Cột | Kiểu | Ràng buộc | Ghi chú |
|---|---|---|---|
| id | INTEGER | PK | |
| phong_id | INTEGER | FK → phong_choi.id, ON DELETE CASCADE, **INDEX** | |
| player_id | INTEGER | FK → users.id, ON DELETE RESTRICT, **INDEX** | |
| vao_luc | DATETIME | mặc định lúc tạo | |
| roi_luc | DATETIME | NULL = đang chơi | |
| fps_tb | REAL | | trung bình, tính lúc rời phòng (xem mục 3) |
| ping_tb | REAL | | |

**`so_do_stream`** – FPS/ping mỗi 5 giây · Dùng ở: biểu đồ chất lượng của một lượt chơi
| Cột | Kiểu | Ràng buộc |
|---|---|---|
| id | INTEGER | PK |
| luot_choi_id | INTEGER | FK → luot_choi.id, ON DELETE CASCADE, **INDEX** |
| luc | DATETIME | mặc định lúc tạo |
| fps | REAL | |
| ping_ms | REAL | |
| rong | INTEGER | |
| cao | INTEGER | |

### 2d. Bảng kỹ thuật
**`migrations`** – ghi file migration nào đã chạy (`ten` PK, `chay_luc`). `db.js` tự quản lý, không ai sửa tay.

## 3. Các quyết định thiết kế (thầy hay hỏi)
1. **Chuẩn hóa (normalization).** Thể loại tách bảng riêng thay vì cột `the_loai = "Hành động, Phiêu lưu"`. Một ô chứa nhiều giá trị là vi phạm **dạng chuẩn 1 (1NF)**: không lọc chính xác được, gõ sai chính tả là thành thể loại mới.
2. **Cố ý phi chuẩn hóa (denormalization).** `luot_choi.fps_tb` tính được từ `so_do_stream`, lưu lại là thừa. Nhưng trang lịch sử cần hiện ngay, không muốn mỗi lần mở trang phải tính trung bình hàng trăm dòng. Ngoài kia cũng làm vậy: **thừa có chủ đích, có ghi lý do**.
3. **ON DELETE khác nhau tùy ý nghĩa:** CASCADE (xóa theo) cho dữ liệu "phụ thuộc" (yêu thích, đánh giá); RESTRICT (cấm xóa) cho lịch sử cần giữ; SET NULL khi muốn giữ dòng nhưng bỏ liên kết.
4. **RBAC 5 bảng thay vì cột `la_admin`:** thêm vai trò mới (vd "kiểm duyệt") chỉ cần thêm dữ liệu, không sửa code.
5. **Index:** chỉ đặt ở cột hay **tìm/lọc/nối** (đã đánh dấu **INDEX** ở trên). Index làm đọc nhanh nhưng ghi chậm hơn và tốn chỗ, nên không đặt bừa.
6. **Khóa ngoại trong SQLite:** SQLite gốc mặc định TẮT, phải chạy `PRAGMA foreign_keys = ON` mỗi lần mở kết nối. `better-sqlite3` tự bật sẵn khi đóng gói, `db.js` vẫn ghi rõ dòng này. Công cụ ngoài (DB Browser for SQLite...) có thể đang tắt → sửa dữ liệu bằng tay ở đó không được kiểm tra khóa ngoại.
7. **Tên bảng:** `users`, `games` giữ tiếng Anh vì đã có code; bảng mới dùng tiếng Việt không dấu cho cả nhóm dễ đọc. Ngoài kia thường thống nhất một thứ tiếng; nhóm chấp nhận lệch để không phải sửa code đã chạy.

## 4. Cách thêm/sửa bảng: MIGRATION
- Mỗi thay đổi cấu trúc = **một file mới** trong `code/src/database/migrations/`, đánh số tăng dần: `003_tao_games.sql`, `004_...`.
- **Không sửa file migration đã chạy** (máy người khác đã chạy bản cũ, sửa thì họ không nhận được). Muốn đổi → viết file mới (`ALTER TABLE ...`).
- Server khởi động → `db.js` chạy các file chưa có trong bảng `migrations`, theo thứ tự tên.

## 5. Làm theo đợt
| Đợt | Bảng | Người | Khi nào |
|---|---|---|---|
| 0 | `migrations`, `phien_dang_nhap` (+ `users` chuyển sang migration 001) | Thăng + Mây | ✅ 30/11 |
| 1 | `games`, `the_loai`, `game_the_loai` + seed | Thắng (bảng: Thăng + Mây tạo sẵn ở migration 003, 30/11) | ✅ bảng · seed + API + trang: trước 03/12 |
| 2 | `vai_tro`, `quyen`, `user_vai_tro`, `vai_tro_quyen` + trang admin; `nhat_ky_dang_nhap` | Phúc (gợi ý) | sau 03/12 |
| 3 | `phong_choi`, `luot_choi`, `so_do_stream` + trang cá nhân/lịch sử | Thăng | sau 03/12 |
| 4 | `danh_gia`, `yeu_thich` | chia sau | nếu còn thời gian |

Biết là có nhưng **không làm** (tốn công cấu hình, ít học thêm về CSDL): `password_resets` (đổi mật khẩu qua email), `oauth_accounts` (đăng nhập bằng Google).
