-- Migration 002: lưu phiên đăng nhập (session) vào CSDL thay vì RAM. Người làm: Thăng + Mây
-- Tắt/bật lại server thì người dùng KHÔNG bị đăng xuất nữa. Xem src/database/session-store.js
CREATE TABLE phien_dang_nhap (
  sid TEXT PRIMARY KEY,         -- mã phiên = giá trị trong cookie connect.sid
  du_lieu TEXT NOT NULL,        -- nội dung req.session dạng JSON
  het_han INTEGER NOT NULL      -- thời điểm hết hạn, tính bằng mili-giây
);

-- Index: server định kỳ xóa phiên hết hạn bằng "WHERE het_han < bây giờ".
-- Không có index thì SQLite phải đọc từng dòng; có index thì nhảy thẳng tới đúng chỗ (như mục lục sách).
CREATE INDEX idx_phien_dang_nhap_het_han ON phien_dang_nhap (het_han);
