-- 002: ADMIN GÁN GAME CHO MÁY CHỦ NGAY TRÊN WEB (T-02). Không sửa 001; dữ liệu cũ giữ nguyên.
--   may_chu_exe       : danh sách .exe do agent quét trên PC (làm "danh sách chọn" cho admin; cũng là danh sách trắng ở trung tâm)
--   may_chu_game_exe  : mỗi (máy, game) chạy bằng file nào, tham số nào, tên tiến trình nào
--   may_chu.bitrate/fps/ma_hoa : cài đặt phát hình của máy (admin sửa) + bộ nén agent tự chọn (agent báo)
-- may_chu_game (máy nào chạy được game nào) vẫn là bảng mà bộ điều phối đọc; mỗi dòng trong may_chu_game_exe
-- luôn có dòng tương ứng trong may_chu_game (do controller ghi trong cùng 1 giao dịch).

CREATE TABLE IF NOT EXISTS may_chu_exe (
  id            INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  may_chu_id    INT UNSIGNED NOT NULL,
  duong_dan     VARCHAR(400) NOT NULL,
  quet_luc      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_may_chu_exe (may_chu_id, duong_dan),
  CONSTRAINT fk_mce_may_chu FOREIGN KEY (may_chu_id) REFERENCES may_chu (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS may_chu_game_exe (
  may_chu_id    INT UNSIGNED NOT NULL,
  game_id       INT UNSIGNED NOT NULL,
  duong_dan_exe VARCHAR(400) NOT NULL,
  tham_so       TEXT NULL,                             -- JSON: mảng chuỗi (<= 10 cờ dạng --ten[=giatri] (xem host-agent/an-toan-lenh.js); TEXT vì JSON thoát ký tự làm dài hơn)
  tien_trinh    VARCHAR(100) NULL,                     -- NULL = lấy theo tên file exe
  cap_nhat_luc  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (may_chu_id, game_id),
  CONSTRAINT fk_mcge_may_chu FOREIGN KEY (may_chu_id) REFERENCES may_chu (id) ON DELETE CASCADE,
  CONSTRAINT fk_mcge_game FOREIGN KEY (game_id) REFERENCES game (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Chạy lại được (idempotent): chỉ thêm cột còn thiếu, nên migration dở dang giữa chừng vẫn chạy tiếp được.
SET @sql = (SELECT IF(COUNT(*) = 0, 'ALTER TABLE may_chu ADD COLUMN bitrate VARCHAR(8) NOT NULL DEFAULT ''15M'' AFTER dia_chi_ip', 'DO 0') FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'may_chu' AND column_name = 'bitrate');
PREPARE st FROM @sql;
EXECUTE st;
DEALLOCATE PREPARE st;
SET @sql = (SELECT IF(COUNT(*) = 0, 'ALTER TABLE may_chu ADD COLUMN fps SMALLINT UNSIGNED NOT NULL DEFAULT 60 AFTER bitrate', 'DO 0') FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'may_chu' AND column_name = 'fps');
PREPARE st FROM @sql;
EXECUTE st;
DEALLOCATE PREPARE st;
SET @sql = (SELECT IF(COUNT(*) = 0, 'ALTER TABLE may_chu ADD COLUMN ma_hoa VARCHAR(20) NULL AFTER fps', 'DO 0') FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'may_chu' AND column_name = 'ma_hoa');
PREPARE st FROM @sql;
EXECUTE st;
DEALLOCATE PREPARE st;
SET @sql = (SELECT IF(COUNT(*) = 0, 'ALTER TABLE may_chu ADD COLUMN quet_luc DATETIME NULL AFTER ma_hoa', 'DO 0') FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'may_chu' AND column_name = 'quet_luc');
PREPARE st FROM @sql;
EXECUTE st;
DEALLOCATE PREPARE st;
