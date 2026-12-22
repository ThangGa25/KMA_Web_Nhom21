# API Contract – Cloud Gaming
<!-- Source of truth for routes: src/routes/index.js + src/routes/auth.routes.js. JSON in/out. Errors: { "loi": "<Vietnamese message>" } with HTTP status. -->

Conventions: auth = header `Authorization: Bearer <accessToken>`; refresh token in httpOnly cookie `cg_refresh` (path `/api/auth`). Times are UTC ISO strings. Money = integer VND. Play time = integer seconds. Pagination: `?trang=1&soDong=20` → `{ ..., tong, trang, soDong }`. Rate limits: `/api/*` 300/min/IP; login+register 10/15min/IP → 429.

## Auth `/api/auth`
| Method | Path | Auth | Body | 2xx | Errors |
|---|---|---|---|---|---|
| POST | /dang-ky | – | `{email, hoTen, matKhau}` | 201 `{accessToken, nguoiDung}` + cookie | 400 invalid, 409 email taken |
| POST | /dang-nhap | – | `{email, matKhau}` | 200 same | 400, 401 wrong creds, 403 locked |
| POST | /lam-moi | cookie | – | 200 same (rotated cookie) | 401 (reuse of revoked token revokes all) , 403 foreign Origin |
| POST | /dang-xuat | cookie | – | 200 `{ok}` | – |
| GET | /toi | bearer | – | `{nguoiDung:{id,email,hoTen,vaiTro,soDuGiay,taoLuc}}` | 401 |
| PUT | /toi | bearer | `{hoTen}` | `{ok}` | 400 |
| POST | /doi-mat-khau | bearer | `{matKhauCu, matKhauMoi}` | `{ok}` (other sessions revoked) | 400 |

## Public

`GET /api/suc-khoe` → `{trangThai:'ok', luc}` (checks DB; for uptime monitors and test runners).
| GET /api/games?q&theLoai&trang&soDong | `{games:[{id,ten,theLoai,moTa,nhaPhatHanh,namPhatHanh,anhBia,cheDoChuot,cauHinhGoiY,soMayOnline,soMayRanh}], tong,...}` (only `hien`) |
|---|---|
| GET /api/games/the-loai | `{theLoai:[{ten, so}]}` |
| GET /api/games/:id | `{game:{...same, soMayCai, dangCho}}`; 404 hidden/missing |
| GET /api/goi-gio | `{congThanhToan:'mo_phong'|'sepay', goiGio:[{id,ten,soPhut,giaVnd,moTa,noiBat}]}` (only `dang_ban`) |

## Sessions (bearer, owner-only; foreign id → 404; admin may read `GET /api/phien/:id` for monitoring, never `/ice`, `/ket-thuc`)
| POST /api/phien `{gameId}` | 201 `{phien}`; 402 balance < 60 s; 404 game; 409 already active / no host has game |
|---|---|
| GET /api/phien/hien-tai | `{phien|null}` |
| GET /api/phien/:id | `{phien}` |
| POST /api/phien/:id/ket-thuc | `{phien}` (cho_may/dang_khoi_dong → huy, dang_choi → ket_thuc + charge) |
| GET /api/phien/:id/ice | `{iceServers, thoiHanGiay}`; 409 if not allocated |

`phien` = `{id, trangThai: cho_may|dang_khoi_dong|dang_choi|ket_thuc|huy|loi, gameId, tenGame, cheDoChuot, tenMayChu, vaoHangLuc, batDauLuc, ketThucLuc, daChoiGiay, soDuGiay, conLaiGiay, soGiayTinhTien, lyDoKetThuc, viTri}`

## My history (bearer)
`GET /api/toi/phien`, `/api/toi/so-cai`, `/api/toi/don-hang` (paged), `GET /api/toi/thong-ke` → `{soDuGiay, soPhien, tongGiayDaChoi, topGame[], theoNgay[]}`

## Payment
Gateway is chosen by env `CONG_THANH_TOAN=mo_phong|sepay` (default `mo_phong`). With `sepay`: the simulated gateway routes (`/cong-mo-phong/*`, `/thanh-toan/ipn`, `/thanh-toan/ket-qua`) return 404; with `mo_phong`: `/thanh-toan/sepay-webhook` returns 404.

| POST /api/thanh-toan/tao-don `{goiId}` (bearer) | 201 `{maDon, soTien, urlThanhToan}` (`mo_phong`: signed link to the simulated gate; `sepay`: `/thanh-toan-qr.html?maDon=...`); 503 simulated gate disabled |
|---|---|
| GET /api/thanh-toan/don/:maDon (bearer, own only) | `{don:{ma_don,ten_goi,so_phut,so_tien,trang_thai,cong_thanh_toan,tao_luc,thanh_toan_luc,het_han_luc, thanhToanQr?}}` / 404. `thanhToanQr` (only `sepay` orders) = `{qrUrl, nganHang, soTaiKhoan, tenTaiKhoan, noiDung, soTien}`; `qrUrl` = `https://qr.sepay.vn/img?acc&bank&amount&des` |
| POST /api/thanh-toan/sepay-webhook (header `Authorization: Apikey <SEPAY_API_KEY>`; body = SePay payload `{id, transferType, transferAmount, content, code, ...}`) | 200 `{success:true}` for every authenticated well-formed delivery (credited, duplicate, wrong amount, unknown code, `transferType≠in` alike); 401 `{success:false, loi}` wrong/missing key (+ log `thanh_toan_webhook_sai_khoa`); 400 malformed payload; 404 when gateway is `mo_phong` |
| GET /api/thanh-toan/ket-qua?maDon&soTien&maGiaoDich&ketQua&chuKy (`mo_phong` only) | 302 → `/ket-qua-thanh-toan.html?maDon&trangThai` |
| GET /api/thanh-toan/ipn?same (`mo_phong` only) | `{ma: '00'|'01'|'02'|'04'|'97', thongBao}` |
| GET /api/cong-mo-phong/kiem-tra?maDon&soTien&noiDung&urlTraVe&hetHan&chuKy | mock gateway validates link |
| POST /api/cong-mo-phong/xac-nhan `{...link params, ketQua:'thanh_cong'|'huy'}` | `{chuyenHuong}` (sends IPN internally) |

Signature: `chuKy = hex(HMAC-SHA512(PAYMENT_SECRET, sortedQueryString(params without chuKy, empty values dropped)))` – see `src/services/thanh-toan.js#chuoiKy`. Result `ketQua='00'` = success; credited exactly once (row lock + UNIQUE `so_cai_gio.don_hang_id`).

SePay rules (`src/services/cong-sepay.js`, `thanh-toan.js#xuLyGiaoDichSepay`): key compared by `timingSafeEqual` over SHA-256 digests; only `transferType==='in'`; order code = `CG\d{13}[0-9A-F]{6}` found in `code` then `content` (case-insensitive); idempotency key = SePay `id` stored in `don_hang.ma_giao_dich_cong` (UNIQUE via generated column `ma_sepay`, migration 003). Amount ≠ order amount, order `that_bai`, or 2nd payment for a paid order → no credit, `don_hang.can_xem_xet=1` (or log `thanh_toan_trung_don`), still 200. Expired order (status `het_han`, or past `PAYMENT_EXPIRE_MINUTES`) + exact amount → credited (log `thanh_toan_don_het_han`) only if within `PAYMENT_LATE_GRACE_HOURS` (24) after expiry AND the pack is still `dang_ban` at the same price; else no credit, `can_xem_xet=1`, log `thanh_toan_tre_han_can_xem_xet`. SePay `id` is canonicalised (digits only, leading zeros stripped; non-digits → 400). The webhook is mounted in `src/app.js` before the `/api` limiter with its own limiter (only wrong-key calls counted). 401 logging: max 1 `nhat_ky` row per IP per minute. Unmatched-memo logs keep 40 chars with digit runs ≥6 masked. Docs: https://docs.sepay.vn/tich-hop-webhooks.html

## Admin `/api/admin/*` (bearer + role admin; player → 403)
`GET /thong-ke` · `GET|POST /games`, `PUT /games/:id`, `POST /games/:id/anh-bia` (multipart field `anh`, PNG/JPEG/WebP by magic bytes, ≤ 2 MB) · `GET|POST /may-chu` (POST → `{id, khoa, maGhep}` shown once; list rows add `bitrate, fps, ma_hoa`), `PUT /may-chu/:id {ten, moTa, trangThai}`, `POST /may-chu/:id/cap-lai-khoa → {khoa, maGhep}`, `DELETE /may-chu/:id` (409 if history) · host onboarding (T-02, ADR-15): `GET /may-chu/:id` → `{mayChu:{id,ten,moTa,trangThai,online,onlineCuoi,diaChiIp,bitrate,fps,maHoa,quetLuc,phienDangChay}, exes:[path], games:[{id,ten,maChay,trangThai,gan:null|{duongDan,thamSo:[],tienTrinh,conTrongQuet}}]}` (404 unknown) · `PUT /may-chu/:id/game/:gameId {duongDan, thamSo?: string[<=10 flags /^--?[A-Za-z0-9][\w.-]{0,40}(=[\w.:\/-]{0,60})?$/, code-exec/debug flags denied], tienTrinh?: basename (no .exe) of a scanned exe inside the mapped game's folder}` → `{ok}`; 400 if `duongDan` is not (case-insensitive) a row of THAT host's last scan, is an interpreter/system tool (node, python, powershell, cmd...), or body invalid, 404 unknown host/game; writes `may_chu_game_exe` + `may_chu_game` in one transaction; audit `admin_gan_game` · `DELETE /may-chu/:id/game/:gameId` (404 if not mapped; audit `admin_go_gan_game`) · `POST /may-chu/:id/quet-lai` (409 if host offline; emits `quet:yeu-cau`) · `PUT /may-chu/:id/ma-hoa {bitrate: /^[1-9]\d{0,2}M$/ <= 100M, fps: 15..120}` (400 otherwise; audit `admin_sua_ma_hoa`). `maGhep` = base64url JSON `{trungTam, maMay, ma}`; `ma` = one-time token (no key inside; sha256 stored; 15 min; single use; re-issue revokes older codes): returned once, never listed. Public `POST /api/may-chu/doi-ma-ghep {maMay, ma}` → 200 `{khoa}` (Cache-Control no-store; ROTATES the host key, drops the live socket) | 401 `{loi}` identical for wrong/expired/used/other-host code | 429 after repeated failures per IP; audit `ghep_may_thanh_cong` / `ghep_may_that_bai`. Socket `/may-chu` auth errors carry `err.data.ma`: `SAI_KHOA` (wrong key) or `BI_CHAN` (too many bad tries for that IP+maMay; valid keys are never blocked) · `GET|POST /goi-gio`, `PUT /goi-gio/:id` · `GET /nguoi-dung?q`, `PUT /nguoi-dung/:id/trang-thai {trangThai}` (lock → revoke tokens + end session; self → 400) · `GET /phien?loai=dang-mo|lich-su`, `POST /phien/:id/ket-thuc {lyDo}` · `GET /nhat-ky?hanhDong&mucDo&tu&den` · `GET /don-hang?trangThai` (rows add `cong_thanh_toan, ma_giao_dich_cong, can_xem_xet, ghi_chu_xem_xet`) · `POST /don-hang/:maDon/xac-nhan-da-nhan-tien {maGiaoDichNganHang (4-64 chars [A-Za-z0-9._-], required, unique per order → 409 if reused), ghiChu?}` → `{don:{ma_don,trang_thai}}` (manual credit of a `sepay` order in `cho_thanh_toan|het_han`; 404 unknown, 409 already paid / failed / not a sepay order; audit log `admin_xac_nhan_don`)

Game body: `{ten, maChay(a-z0-9-), theLoai, moTa, nhaPhatHanh?, namPhatHanh?, cheDoChuot: tuyet_doi|khoa, cauHinhGoiY?, trangThai: hien|an}`. Plan body: `{ten, soPhut, giaVnd(>=1000), moTa?, noiBat?, trangThai: dang_ban|ngung_ban}`.

## Socket.IO
Namespace `/` – handshake `auth: {token}` (access JWT). Server → client: `phien:cap-nhat (phien)`, `phien:sap-het-gio {phienId, conLaiGiay}`, `phien:bi-thay-the {phienId}`, `tin-hieu {phienId, loai, duLieu}`, admin room: `admin:phien`, `admin:may-chu`. Client → server: `phien:vao {phienId} (ack {ok, loi})`, `tin-hieu {phienId, loai: answer|ice, duLieu}`.

Namespace `/may-chu` – handshake `auth: {maMay, khoa, games:[maChay]}` (`games` only for the browser host; the Windows agent sends `[]`, its games come from the admin mapping, which a reconnect never deletes); transports `websocket` then `polling`; wrong key → connect_error "Sai mã máy hoặc khóa máy chủ" (+ log `host_sai_khoa`), 10 failures/10 min/IP → blocked. Server → host: `chao {id, ten, soGame}`, `phien:bat-dau {phienId, maChay, tenGame, cheDoChuot, exe: null|{duongDan, thamSo:[string], tienTrinh: null|string}, maHoa:{bitrate:"15M", fps:60}, ice}` (the agent re-validates `exe` before launching, see ADR-15; browser host ignores it), `quet:yeu-cau {}` (admin pressed "Quét lại game"), `phien:ket-thuc {phienId, lyDo}`, `tin-hieu:nguoi-choi-vao {phienId}`, `tin-hieu:nguoi-choi-roi {phienId}`, `tin-hieu {phienId, loai, duLieu}`. Host → server: `quet:ket-qua {exes:[path<=400, *.exe], tiepTuc?: bool, maHoa?: h264_nvenc|h264_qsv|h264_amf|libx264, coFfmpeg?}` (ack `{ok, soExe}`; first chunk replaces the previous scan, `tiepTuc:true` chunks append; chunks < 48 KB because socket messages are capped at 64 KB; server keeps <= 1000 unique rows, ignores non-`.exe`/control chars; processed in order), `phien:trang-thai {phienId, trangThai: dang_choi|loi, loi?}`, `tin-hieu {phienId, loai: offer|ice, duLieu}`.

DataChannel `input` (player → host, JSON): `{type:'key', code, down}`, `{type:'mouse', button 0-2, down}`, `{type:'move', dx, dy}` (±1000), `{type:'pos', x, y}` (0..1), `{type:'wheel', dy}`, `{type:'nha-het'}`, `{type:'ping', t}` → host echoes `{type:'pong', t}`.

## T-04 additions (review clean-up)

- `GET /api/thanh-toan/don/:maDon` and each row of `GET /api/toi/don-hang`: new `canXemXet` (boolean, true = money arrived but not auto-credited, admin must reconcile) and, on the first, `graceGio` (number, `PAYMENT_LATE_GRACE_HOURS`, default 24). The internal note `ghi_chu_xem_xet` is never returned to the payer.
- `GET /api/admin/don-hang?canXemXet=1` filters flagged orders (400 for any other value); response adds `canXemXetTong` (count of flagged, unaffected by the status filter). `GET /api/admin/thong-ke` adds `donCanXemXet`.
- SePay webhook: a memo carrying more than one distinct order code never auto-credits; all matching unpaid orders are flagged (log `thanh_toan_nhieu_ma_don`); still answers 200 so SePay does not retry.
- `POST /api/admin/don-hang/:maDon/xac-nhan-da-nhan-tien` on an already paid order answers 409 and consumes no bank reference.
- `GET /api/admin/may-chu/:id` adds `mayChu.quetBiCat` (boolean), `mayChu.thamSoChoPhep` (`{ "<exe basename lowercase>": ["--flag", ...] }`) and per game `cachCu` (true = only the legacy `may_chu_game` row exists, no exe mapping). `PUT /api/admin/may-chu/:id/game/:gameId` answers 400 when `thamSo` has a flag outside the host's allowlist.
- `POST /api/admin/may-chu/:id/quet-lai` answers 409 while a session runs on that host.
- Socket `/may-chu` event `quet:ket-qua`: new optional `biCat` (boolean, scan was truncated) on every chunk and `thamSoChoPhep` (object, sanitised by both sides) on chunk 0. After a scan the scheduler runs again; a host gets a game only if it reported an encoder and the mapped exe is in its latest scan (hosts with only the legacy row are unchanged).
- Env `TRUST_PROXY`: integer 0-5 proxy hops (`true` = 1); other values stop the server at boot.
