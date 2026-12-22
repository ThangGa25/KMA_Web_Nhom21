-- 001: TẠO TOÀN BỘ BẢNG LẦN ĐẦU (MySQL 8 / MariaDB 10.6+)
-- Quy ước: tên bảng/cột tiếng Việt không dấu, kiểu snake_case. Giờ lưu theo UTC.
-- Không sửa file này sau khi đã chạy: muốn đổi cấu trúc thì tạo file 002_..., 003_...

-- ===== NGƯỜI DÙNG =====
CREATE TABLE nguoi_dung (
  id            INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  email         VARCHAR(190) NOT NULL,
  ho_ten        VARCHAR(100) NOT NULL,
  mat_khau_bam  VARCHAR(100) NOT NULL,                 -- bcrypt, KHÔNG lưu mật khẩu thật
  vai_tro       ENUM('player', 'admin') NOT NULL DEFAULT 'player',
  trang_thai    ENUM('hoat_dong', 'bi_khoa') NOT NULL DEFAULT 'hoat_dong',
  so_du_giay    INT UNSIGNED NOT NULL DEFAULT 0,       -- số dư giờ chơi, tính bằng GIÂY (không âm)
  tao_luc       DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  dang_nhap_cuoi DATETIME NULL,
  UNIQUE KEY uq_nguoi_dung_email (email)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Refresh token: chỉ lưu MÃ BĂM sha256 của token. Lộ CSDL cũng không dùng được token.
CREATE TABLE refresh_token (
  id            INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  nguoi_dung_id INT UNSIGNED NOT NULL,
  token_bam     CHAR(64) NOT NULL,
  het_han_luc   DATETIME NOT NULL,
  thu_hoi_luc   DATETIME NULL,                         -- NULL = còn dùng được
  tao_luc       DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  ip            VARCHAR(45) NULL,
  trinh_duyet   VARCHAR(255) NULL,
  UNIQUE KEY uq_refresh_token_bam (token_bam),
  KEY ix_refresh_nguoi_dung (nguoi_dung_id),
  CONSTRAINT fk_refresh_nguoi_dung FOREIGN KEY (nguoi_dung_id) REFERENCES nguoi_dung (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ===== GAME =====
CREATE TABLE game (
  id            INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  ten           VARCHAR(120) NOT NULL,
  ma_chay       VARCHAR(50) NOT NULL,                  -- mã máy chủ dùng để biết bật file game nào (vd "supertuxkart")
  the_loai      VARCHAR(50) NOT NULL,
  mo_ta         TEXT NOT NULL,
  nha_phat_hanh VARCHAR(120) NOT NULL DEFAULT '',
  nam_phat_hanh SMALLINT UNSIGNED NULL,
  anh_bia       VARCHAR(255) NULL,                     -- đường dẫn ảnh, vd /uploads/bia/abc.webp
  che_do_chuot  ENUM('tuyet_doi', 'khoa') NOT NULL DEFAULT 'tuyet_doi', -- 2D bấm theo vị trí / 3D khóa chuột
  cau_hinh_goi_y VARCHAR(255) NOT NULL DEFAULT '',     -- vd "GTX 1060, 8 GB RAM"
  trang_thai    ENUM('hien', 'an') NOT NULL DEFAULT 'hien',
  tao_luc       DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_game_ma_chay (ma_chay),
  KEY ix_game_the_loai (the_loai)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ===== MÁY CHỦ CHƠI GAME (HOST) =====
CREATE TABLE may_chu (
  id            INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  ten           VARCHAR(80) NOT NULL,
  mo_ta         VARCHAR(255) NOT NULL DEFAULT '',
  khoa_bam      CHAR(64) NOT NULL,                     -- sha256 của khóa bí mật; khóa thật chỉ hiện 1 lần lúc tạo
  trang_thai    ENUM('hoat_dong', 'bao_tri') NOT NULL DEFAULT 'hoat_dong',
  online_cuoi   DATETIME NULL,                         -- lần cuối kết nối (online thật thì xem bộ nhớ của server)
  dia_chi_ip    VARCHAR(45) NULL,
  tao_luc       DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_may_chu_ten (ten)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Máy nào cài game nào (máy chủ tự khai mỗi lần kết nối)
CREATE TABLE may_chu_game (
  may_chu_id    INT UNSIGNED NOT NULL,
  game_id       INT UNSIGNED NOT NULL,
  PRIMARY KEY (may_chu_id, game_id),
  CONSTRAINT fk_mcg_may_chu FOREIGN KEY (may_chu_id) REFERENCES may_chu (id) ON DELETE CASCADE,
  CONSTRAINT fk_mcg_game FOREIGN KEY (game_id) REFERENCES game (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ===== GÓI GIỜ & ĐƠN HÀNG =====
CREATE TABLE goi_gio (
  id            INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  ten           VARCHAR(80) NOT NULL,
  so_phut       INT UNSIGNED NOT NULL,
  gia_vnd       INT UNSIGNED NOT NULL,                 -- tiền: số nguyên đồng, không dùng số thực
  mo_ta         VARCHAR(255) NOT NULL DEFAULT '',
  noi_bat       TINYINT(1) NOT NULL DEFAULT 0,
  trang_thai    ENUM('dang_ban', 'ngung_ban') NOT NULL DEFAULT 'dang_ban',
  tao_luc       DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT ck_goi_gio_duong CHECK (so_phut > 0 AND gia_vnd > 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Đơn hàng CHỤP LẠI số phút + giá lúc mua: admin đổi giá gói sau đó không ảnh hưởng đơn cũ
CREATE TABLE don_hang (
  id            INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  ma_don        VARCHAR(32) NOT NULL,                  -- mã gửi cho cổng thanh toán
  nguoi_dung_id INT UNSIGNED NOT NULL,
  goi_gio_id    INT UNSIGNED NOT NULL,
  ten_goi       VARCHAR(80) NOT NULL,
  so_phut       INT UNSIGNED NOT NULL,
  so_tien       INT UNSIGNED NOT NULL,
  trang_thai    ENUM('cho_thanh_toan', 'da_thanh_toan', 'that_bai', 'het_han') NOT NULL DEFAULT 'cho_thanh_toan',
  cong_thanh_toan VARCHAR(30) NOT NULL,
  ma_giao_dich_cong VARCHAR(64) NULL,                  -- mã giao dịch phía cổng
  tao_luc       DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  thanh_toan_luc DATETIME NULL,
  UNIQUE KEY uq_don_hang_ma (ma_don),
  KEY ix_don_hang_nguoi_dung (nguoi_dung_id, tao_luc),
  CONSTRAINT fk_don_nguoi_dung FOREIGN KEY (nguoi_dung_id) REFERENCES nguoi_dung (id),
  CONSTRAINT fk_don_goi FOREIGN KEY (goi_gio_id) REFERENCES goi_gio (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ===== PHIÊN CHƠI (gồm cả HÀNG CHỜ: phiên ở trạng thái cho_may) =====
CREATE TABLE phien_choi (
  id            INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  nguoi_dung_id INT UNSIGNED NOT NULL,
  game_id       INT UNSIGNED NOT NULL,
  may_chu_id    INT UNSIGNED NULL,                     -- NULL khi còn đang chờ máy
  trang_thai    ENUM('cho_may', 'dang_khoi_dong', 'dang_choi', 'ket_thuc', 'huy', 'loi') NOT NULL DEFAULT 'cho_may',
  vao_hang_luc  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  cap_may_luc   DATETIME NULL,
  bat_dau_luc   DATETIME NULL,                         -- lúc WebRTC nối xong = bắt đầu tính giờ
  nhip_cuoi_luc DATETIME NULL,                         -- bộ giám sát cập nhật mỗi 10 giây (để tính tiền nếu server sập)
  ket_thuc_luc  DATETIME NULL,
  so_giay_tinh_tien INT UNSIGNED NOT NULL DEFAULT 0,
  ly_do_ket_thuc VARCHAR(100) NULL,
  -- Cột "ảo" để CSDL tự chặn: 1 người chỉ 1 phiên chưa xong; 1 máy chỉ 1 phiên đang chạy.
  -- Phiên đã xong -> cột = NULL -> không vướng UNIQUE (UNIQUE cho phép nhiều NULL).
  khoa_nguoi_dung INT UNSIGNED AS (IF(trang_thai IN ('cho_may', 'dang_khoi_dong', 'dang_choi'), nguoi_dung_id, NULL)) STORED,
  khoa_may_chu    INT UNSIGNED AS (IF(trang_thai IN ('dang_khoi_dong', 'dang_choi'), may_chu_id, NULL)) STORED,
  UNIQUE KEY uq_phien_mot_nguoi (khoa_nguoi_dung),
  UNIQUE KEY uq_phien_mot_may (khoa_may_chu),
  KEY ix_phien_trang_thai (trang_thai, vao_hang_luc),
  KEY ix_phien_nguoi_dung (nguoi_dung_id, vao_hang_luc),
  CONSTRAINT fk_phien_nguoi_dung FOREIGN KEY (nguoi_dung_id) REFERENCES nguoi_dung (id),
  CONSTRAINT fk_phien_game FOREIGN KEY (game_id) REFERENCES game (id),
  -- Không dùng ON DELETE SET NULL: MySQL cấm với cột dùng trong cột ảo ở trên. Máy đã có lịch sử thì không xóa được.
  CONSTRAINT fk_phien_may_chu FOREIGN KEY (may_chu_id) REFERENCES may_chu (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ===== SỔ CÁI GIỜ CHƠI (chỉ THÊM, không sửa/xóa) =====
-- Mỗi lần số dư thay đổi = 1 dòng. Cộng tất cả so_giay của 1 người = số dư của người đó.
CREATE TABLE so_cai_gio (
  id            INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  nguoi_dung_id INT UNSIGNED NOT NULL,
  loai          ENUM('nap', 'tru', 'dieu_chinh') NOT NULL,
  so_giay       INT NOT NULL,                          -- dương = cộng, âm = trừ
  so_du_sau     INT UNSIGNED NOT NULL,
  don_hang_id   INT UNSIGNED NULL,
  phien_choi_id INT UNSIGNED NULL,
  ghi_chu       VARCHAR(255) NOT NULL DEFAULT '',
  tao_luc       DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_so_cai_don_hang (don_hang_id),         -- 1 đơn hàng chỉ được cộng giờ 1 lần
  UNIQUE KEY uq_so_cai_phien (phien_choi_id),          -- 1 phiên chỉ bị trừ giờ 1 lần
  KEY ix_so_cai_nguoi_dung (nguoi_dung_id, tao_luc),
  CONSTRAINT fk_so_cai_nguoi_dung FOREIGN KEY (nguoi_dung_id) REFERENCES nguoi_dung (id),
  CONSTRAINT fk_so_cai_don FOREIGN KEY (don_hang_id) REFERENCES don_hang (id),
  CONSTRAINT fk_so_cai_phien FOREIGN KEY (phien_choi_id) REFERENCES phien_choi (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ===== NHẬT KÝ HỆ THỐNG =====
CREATE TABLE nhat_ky (
  id            BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  thoi_gian     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  muc_do        ENUM('thong_tin', 'canh_bao', 'loi') NOT NULL DEFAULT 'thong_tin',
  hanh_dong     VARCHAR(50) NOT NULL,                  -- vd dang_nhap, dang_nhap_that_bai, cap_may, host_sai_khoa
  nguoi_dung_id INT UNSIGNED NULL,
  ip            VARCHAR(45) NULL,
  chi_tiet      VARCHAR(1000) NOT NULL DEFAULT '',     -- chuỗi JSON nhỏ
  KEY ix_nhat_ky_thoi_gian (thoi_gian),
  KEY ix_nhat_ky_hanh_dong (hanh_dong, thoi_gian)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
