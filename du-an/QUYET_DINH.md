# QUYẾT ĐỊNH CỦA NHÓM (ghi mỗi khi chọn một thứ quan trọng)

Mẫu: `QD-số | ngày | quyết định | vì sao | phương án đã bỏ`

- QD-01 | (ngày) | Dùng HTML/CSS/JS thuần + Node.js/Express | Ít thứ phải học, một ngôn ngữ cho cả hai phía | React (học thêm nhiều), PHP
- QD-02 | (ngày) | Dùng SQLite | Một file, không phải cài máy chủ CSDL | MySQL (phải cài, cấu hình)
- QD-03 | (ngày) | Stream bằng WebRTC + signaling Socket.IO | Có sẵn trong trình duyệt, độ trễ thấp | Gửi ảnh chụp qua WebSocket (chậm, giật)
- QD-04 | 28/11/2026 | Cấu trúc code: Express + MVC có `src/` (routes → controllers → models, public/ cho trình duyệt) | Kiểu phổ biến nhất với Express, nhiều tài liệu, thầy hay hỏi MVC | Chia theo tính năng (modules/), tách client/server, bản gọn server/+public/
- QD-05 | 28/11/2026 | Chia việc speedrun tới 03/12: Thăng–Stream, Phúc–Signaling + Tài khoản, Thắng–Giao diện + Game; mục tiêu mức 1 + video mức 2, chưa làm truyền thao tác | 03/12 chỉ là báo cáo tiến độ; mỗi người giữ file riêng, không giẫm nhau | Dồn hết sức cho stream, để website sau 03/12 (bản 27/11)
- QD-06 | 30/11/2026 | Thiết kế CSDL 15 bảng theo `du-an/THIET_KE_CSDL.md` (RBAC 5 bảng, thể loại nhiều–nhiều, phòng/lượt chơi/số đo stream), làm theo đợt | Mỗi bảng gắn một tính năng thật; học đúng cách ngoài kia (RBAC, chuẩn hóa, index) | 3 bảng (mỏng, không có gì để trình bày), 6 bảng · Thăng duyệt 30/11
- QD-07 | 30/11/2026 | Đổi cấu trúc CSDL bằng **migration** đánh số (`src/database/migrations/00X_*.sql`), bỏ `schema.sql` | `CREATE IF NOT EXISTS` không cập nhật được CSDL cũ trên máy từng người khi thêm cột/bảng | Giữ schema.sql + xóa file .db mỗi lần đổi; thư viện knex/Prisma (thêm thứ phải học)
- QD-08 | 30/11/2026 | Session lưu vào bảng `phien_dang_nhap` bằng store tự viết (`src/database/session-store.js`) | MemoryStore mất hết khi tắt server, tài liệu express-session cấm dùng cho web thật; tự viết ~50 dòng để hiểu cơ chế, không thêm thư viện | Cài `better-sqlite3-session-store`
- QD-09 | 30/11/2026 | Làm việc theo **nhánh + Pull Request**, không đẩy thẳng `main`; có `npm test` (node:test) chạy trước khi tạo PR | Đúng luật "bạn kèm duyệt trước khi gộp"; tránh làm hỏng code của nhau | Đẩy thẳng main như trước
