-- 004: MÃ GHÉP MÁY CHỦ DÙNG 1 LẦN (T-02, sửa SEC-T-02 M2). Mã ghép không còn chứa khóa máy; chỉ là token ngẫu nhiên 1 lần.
-- CSDL chỉ giữ sha256(token). Chạy lại được (IF NOT EXISTS).
CREATE TABLE IF NOT EXISTS may_chu_ma_ghep (
  id          INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  may_chu_id  INT UNSIGNED NOT NULL,
  ma_bam      CHAR(64) NOT NULL,
  het_han     DATETIME NOT NULL,
  da_dung_luc DATETIME NULL,
  UNIQUE KEY uq_mcmg_ma_bam (ma_bam),
  KEY ix_mcmg_may_chu (may_chu_id),
  CONSTRAINT fk_mcmg_may_chu FOREIGN KEY (may_chu_id) REFERENCES may_chu (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
