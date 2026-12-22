-- 003: THANH TOÁN QR (SePay)
-- can_xem_xet: webhook báo tiền về nhưng KHÔNG tự cộng giờ được (sai số tiền, đơn đã thất bại...) -> admin xem và xử lý tay.
-- ma_sepay: cột "ảo" chỉ có giá trị với đơn của cổng sepay -> UNIQUE bảo đảm 1 giao dịch ngân hàng chỉ cộng giờ cho tối đa 1 đơn,
--   dù webhook đến trùng/đồng thời. Đơn của cổng mô phỏng có ma_sepay = NULL nên không bị ràng buộc.
-- Chạy lại được (idempotent, RV L-4): mỗi cột / chỉ mục chỉ được thêm khi còn thiếu, nên migration dở dang vẫn chạy tiếp được.
-- Cần MySQL >= 5.7 hoặc MariaDB >= 10.2 (cột sinh STORED). Cột sinh phải có TRƯỚC khi tạo chỉ mục UNIQUE.
SET @sql = (SELECT IF(COUNT(*) = 0, 'ALTER TABLE don_hang ADD COLUMN can_xem_xet TINYINT(1) NOT NULL DEFAULT 0', 'DO 0') FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'don_hang' AND column_name = 'can_xem_xet');
PREPARE st FROM @sql;
EXECUTE st;
DEALLOCATE PREPARE st;
SET @sql = (SELECT IF(COUNT(*) = 0, 'ALTER TABLE don_hang ADD COLUMN ghi_chu_xem_xet VARCHAR(255) NULL', 'DO 0') FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'don_hang' AND column_name = 'ghi_chu_xem_xet');
PREPARE st FROM @sql;
EXECUTE st;
DEALLOCATE PREPARE st;
SET @sql = (SELECT IF(COUNT(*) = 0, 'ALTER TABLE don_hang ADD COLUMN ma_sepay VARCHAR(64) AS (IF(cong_thanh_toan = ''sepay'', ma_giao_dich_cong, NULL)) STORED', 'DO 0') FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'don_hang' AND column_name = 'ma_sepay');
PREPARE st FROM @sql;
EXECUTE st;
DEALLOCATE PREPARE st;
SET @sql = (SELECT IF(COUNT(*) = 0, 'ALTER TABLE don_hang ADD UNIQUE KEY uq_don_hang_ma_sepay (ma_sepay)', 'DO 0') FROM information_schema.statistics WHERE table_schema = DATABASE() AND table_name = 'don_hang' AND index_name = 'uq_don_hang_ma_sepay');
PREPARE st FROM @sql;
EXECUTE st;
DEALLOCATE PREPARE st;
