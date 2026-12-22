-- 005: DANH SÁCH THAM SỐ CHO PHÉP + CỜ "QUÉT BỊ CẮT" (T-04, SEC-T-02 R1 và RV L-5). Không sửa 001-004; dữ liệu cũ giữ nguyên.
--   may_chu.tham_so_cho_phep : JSON { "ten-file.exe": ["--co", ...] } do agent báo (danh sách nằm trên PC, web chỉ chọn trong đó). NULL = không có.
--   may_chu.quet_bi_cat      : 1 nếu lần quét gần nhất bị cắt ở giới hạn 1000 file (admin cần biết danh sách chưa đủ).
-- Chạy lại được (idempotent): chỉ thêm cột còn thiếu.
SET @sql = (SELECT IF(COUNT(*) = 0, 'ALTER TABLE may_chu ADD COLUMN tham_so_cho_phep TEXT NULL', 'DO 0') FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'may_chu' AND column_name = 'tham_so_cho_phep');
PREPARE st FROM @sql;
EXECUTE st;
DEALLOCATE PREPARE st;
SET @sql = (SELECT IF(COUNT(*) = 0, 'ALTER TABLE may_chu ADD COLUMN quet_bi_cat TINYINT(1) NOT NULL DEFAULT 0', 'DO 0') FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'may_chu' AND column_name = 'quet_bi_cat');
PREPARE st FROM @sql;
EXECUTE st;
DEALLOCATE PREPARE st;
