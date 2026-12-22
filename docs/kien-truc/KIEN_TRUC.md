# KIEN_TRUC – Cloud Gaming architecture, ADRs, threat model

Audience: maintainers / examiners. API detail: `API_CONTRACT.md`. Schema: `src/db/migrations/001_khoi_tao.sql`.

## 1. Components

```
Browser (player/admin)  ──HTTPS REST + JWT──►  Central server (Node/Express 5)  ──►  MySQL 8
   │  ▲                 ──WSS Socket.IO "/"──►   ├ routes → controllers → services
   │  │                                           ├ dieu-phoi (queue, allocation, monitor 10s)
   │  │                                           ├ tinh-gio (per-second billing, ledger)
   │  │ WebRTC media (DTLS-SRTP)                   ├ thanh-toan (HMAC gateway, idempotent credit)
   │  │ + DataChannel "input"                      └ sockets: "/" (JWT)  "/may-chu" (host id + key)
   ▼  │                                                        ▲ WSS signaling only
Game host: host-agent (Node, Windows)  ───────────────────────┘
   ffmpeg gfxcapture → H.264 → RTP 127.0.0.1 → node-datachannel → player
   DataChannel input → agent-input.js (whitelist) → agent-input.ps1 (SendInput, foreground-guarded)
Alt host for demo: /may-chu.html (browser, canvas game, RTCPeerConnection)
```

Media never transits the central server; it relays signaling only (offer/answer/ICE). STUN/TURN (coturn, REST credentials) for NAT.

## 2. Session state machine

`cho_may` → (capMay) `dang_khoi_dong` → (host reports connected) `dang_choi` → `ket_thuc`
Side exits: `huy` (left queue / never played / queue >15 min / no tab joined 30 s after allocation), `loi` (host error, host offline, startup >180 s, server restart while playing).
Final state is decided inside the locked transaction (`tinh-gio.js`): never-played sessions end as `huy` with 0 s billed.

## 3. ADRs

| # | Decision | Why | Rejected |
|---|---|---|---|
| ADR-01 | MySQL + mysql2 `pool.query` with `?` placeholders, no ORM | customer requirement; SQL readable for oral exam | Sequelize (hides SQL) |
| ADR-02 | One active session per user / per host enforced by STORED generated columns + UNIQUE (`khoa_nguoi_dung`, `khoa_may_chu`) | DB guarantees invariant even if app logic races | app-only locks |
| ADR-03 | `capMay()` serialized by a promise chain + conditional `UPDATE ... WHERE trang_thai='cho_may'` | single-process server; no double allocation; FIFO per game without head-of-line blocking | Redis queue (extra infra) |
| ADR-04 | Billing per second only in `dang_choi`; `min(played, balance)`; append-only ledger `so_cai_gio` with UNIQUE(don_hang_id), UNIQUE(phien_choi_id) | no negative balance, no double charge/credit; ledger sums = balance | per-minute rounding |
| ADR-05 | Heartbeat `nhip_cuoi_luc` every 10 s; on restart settle `dang_choi` up to last heartbeat | crash never overcharges more than 10 s | bill until restart |
| ADR-06 | JWT access 15 min in memory/sessionStorage + rotating refresh token (httpOnly, SameSite=Strict, path /api/auth, sha256 at rest); reuse ⇒ revoke all; cross-tab refresh serialized with `navigator.locks` | XSS cannot read refresh token; stolen refresh detected | long-lived JWT, server sessions |
| ADR-07 | Role/status read from DB on every request and socket handshake | lock/role change effective immediately | role in JWT claims only |
| ADR-08 | Payment = VNPay-style signed redirect + IPN, HMAC-SHA512 over sorted params, amount check, idempotent under `FOR UPDATE`; audit log written after commit | real gateway can replace mock with same contract | trusting return URL params |
| ADR-09 | Mock gateway in-app, on in dev, **off in production unless `CONG_MO_PHONG=1`** | coursework demo without merchant account (Q-01) | — |
| ADR-10 | Host = WebRTC offerer; server forwards signaling only between the allocated host and the single controlling tab | anti-hijack; new tab replaces old (`phien:bi-thay-the`) | broadcast to all user tabs |
| ADR-11 | Host agent: ffmpeg `gfxcapture` per-window capture, H.264 baseline, RTP → node-datachannel; input via separate PowerShell process with key whitelist and foreground check | other windows never leak into stream; agent crash ≠ server crash; salvaged from student draft | full-screen ddagrab, browser host for real games |
| ADR-12 | Every Socket.IO handler wrapped by `anToan()` + `process.on('unhandledRejection')` | malformed client message must not kill the process (review H-1) | per-handler try/catch by hand |
| ADR-13 | Vanilla HTML/CSS/JS, helmet CSP without inline scripts, DOM built with `textContent` (`tao()`) | customer constraint; XSS-safe by construction | innerHTML templates |
| ADR-14 | Backup = JSON dump via SQL (no mysqldump dependency); restore in one transaction | works on XAMPP and temp MySQL; drill measured | mysqldump (not always installed) |
| ADR-15 | Host onboarding and game mapping live in the admin web UI, not in files. (1) Pairing code = base64url `{trungTam, maMay, ma}` where `ma` is a random one-time token (sha256 stored in `may_chu_ma_ghep`, TTL 15 min, single use via atomic conditional UPDATE, re-issue revokes older codes). It contains no key: `host-agent --ghep` POSTs it once to `POST /api/may-chu/doi-ma-ghep` (public, failure-only rate limit), the centre ROTATES the host key and returns it; the agent writes it to git-ignored `host-agent/cau-hinh-may.json`. Agent refuses plain http unless the centre is loopback/private LAN; production config refuses a non-https `PUBLIC_URL` (override `ALLOW_HTTP_PUBLIC_URL=1`). Socket auth counts bad keys per (IP, maMay), a valid key always passes, errors carry `data.ma = SAI_KHOA|BI_CHAN`, the agent exits only on `SAI_KHOA`; real IP via `TRUST_PROXY` = NUMBER of proxy hops (0-5; `true` = 1, never "trust all"; anything else fails at boot), so an XFF hop beyond the configured count cannot spoof the counted IP (T-04 R3, `tests/t04-thanh-toan.test.js`). (2) Agent scans `.exe` (default roots only `C:\Games` + Steam library folders from `libraryfolders.vdf`; extra roots only from the PC's local config; NOT Program Files; depth <= 4; <= 1000; skips setup/uninstall/crash/redist and interpreter/system-tool names) and reports in <= 48 KB chunks (socket limit 64 KB) into `may_chu_exe`. (3) Admin maps (host, game) -> exe/args/process name in `may_chu_game_exe` (migration 002); path must equal a row of THAT host's scan (else 400); `may_chu_game` is written in the same transaction so the scheduler is unchanged. (4) `phien:bat-dau` carries `exe` + `maHoa{bitrate,fps}`; **the agent re-validates before `spawn`**: path in its own latest scan AND inside an allowed root AND exists AND `.exe` AND basename not an interpreter/shell/LOLBin (node, python*, powershell, pwsh, cmd, wscript, cscript, mshta, rundll32, regsvr32, msiexec, java(w), conhost, explorer, bash, wsl...) AND not under the agent's own Node dir; args = array of <= 10 flags that must each appear in the PER-EXE ALLOWLIST the PC owner keeps in its own `host-agent/cau-hinh-may.json` (`thamSoChoPhep`, default EMPTY = no args at all); a flag has shape `/^--?[A-Za-z0-9][\w.-]{0,40}(=[\w.,-]{0,60})?$/` so values can never carry `:` `/` `\` (no paths, URLs, drives, UNC), no positional args/spaces/quotes; passed without a shell. The agent reports the allowlist in the first scan chunk, the centre stores it in `may_chu.tham_so_cho_phep` and the admin UI only offers those flags as checkboxes (a free-text args field no longer exists); the centre answers 400 for anything outside the list and the agent re-checks at launch (T-04 R1: `tests/t04-agent.test.js`, `tests/t04-may-chu.test.js`); `tienTrinh` must be the basename of a scanned exe inside the mapped game's folder; session end kills the spawned PID tree and only same-named processes whose executable Path is inside that folder; bitrate `^[1-9]\d{0,2}M$` <= 100M, fps 15-120. (5) Agent auto-finds ffmpeg and picks encoder by a 1-frame test (NVENC -> QSV -> AMF -> x264); transports `websocket` then `polling` (shared hosting) | Threat: a compromised centre/DB/admin session sends `phien:bat-dau` with `C:\Windows\System32\cmd.exe` or `powershell` = remote code execution on every host PC. The host only launches files it discovered itself inside game folders (default roots exclude Program Files/System dirs) and never an interpreter or system tool, with flag-only arguments, so a hostile centre cannot start arbitrary code through a scanned `node.exe -e ...` (SEC-T-02 H1 PoC is a regression test). Residual risks, stated honestly: (a) a malicious or swapped `.exe` that already sits in a game folder or Steam library can be launched (mitigation: local ACL, only admins write `C:\Games`; the agent cannot verify code signatures); (b) flags are chosen by the PC owner, so a flag the owner allowlists is trusted (a game may itself act on flags like `--config`); the web/centre can only pick among them, never add one; (c) extra scan roots a PC owner adds locally widen the surface by choice; (d) anyone holding the pairing code within 15 min can take the host identity (single use, short TTL, rotation on use) | hand-edited JSON on each PC (the owner's complaint); trusting the centre's path; signing commands (does not help if the centre itself is the attacker) |

## 4. Threat model (STRIDE, condensed)

| Threat | Asset | Control | Evidence |
|---|---|---|---|
| Spoofing: fake host connects and claims games | sessions, billing | host id + 24-byte key, sha256 at rest, `timingSafeEqual`, 10 fails/10 min/IP block, admin re-key force-disconnects; production refuses sample `DEMO_HOST_KEY` | `tests/hosts.test.js`, `hoi-quy-review.test.js` |
| Spoofing: stolen refresh token | account | rotation + reuse detection revokes all; httpOnly SameSite=Strict; Origin check on refresh/logout | `tests/auth.test.js` AC-03 |
| Tampering: forged payment result / amount | money | HMAC-SHA512 signature, amount equality, idempotent credit, UNIQUE ledger | `tests/payments.test.js` (10 concurrent IPN) |
| Tampering: hijack another user's stream | privacy, control | signaling only between controlling socket of owner and allocated host; owner check on every `:id` | `tests/phien.test.js` AC-20 |
| Repudiation | admin actions, payments | `nhat_ky` audit log (login, payment, allocation, admin actions, host auth failures) | `tests/admin.test.js` AC-30 |
| Info disclosure: IDOR on sessions/orders | PII | owner-or-admin checks, 404 for foreign ids | `tests/security.test.js` |
| Info disclosure: internal errors | internals | central error handler, socket errors mapped to generic message | `xu-ly-loi.js`, `an-toan.js` |
| DoS: brute force / flooding | availability | rate limits (API 300/min, login+register 10/15 min), JSON 20 KB, socket message 64 KB, upload 2 MB | `tests/security.test.js` AC-31 |
| DoS: malformed socket payload crashes server | availability | `anToan()` + id validation + global rejection handler | `hoi-quy-review.test.js` H-1 |
| Elevation: player calls admin API / mass assignment | admin data | `canVaiTro('admin')`, field whitelists in controllers | `tests/admin.test.js` |
| Elevation: input injection on host | host PC | key whitelist (no Win/Alt+Tab/Alt+F4/Ctrl+Esc), process-name regex before PowerShell, keys only when game window is foreground | `tests/agent-input.test.js`, `tests/host-agent.test.js` |
| Elevation: centre tells a host PC to run an arbitrary file (RCE) | every host PC | agent re-validates `phien:bat-dau`: path in own latest scan + inside allowed roots + exists + `.exe`; args only from the PC-local per-exe allowlist (<= 10 flags, no `:` `/` `\` in values), no shell; centre accepts only paths from that host's own scan (ADR-15) | `tests/host-agent-onboarding.test.js` AC4, `tests/hosts-onboarding.test.js` AC3 |
| Malicious upload | server | magic-byte check (PNG/JPEG/WebP), random filename, 2 MB | `tests/games.test.js` AC-08 |

Known residual risks: see `docs/ban-giao/BAN_GIAO_KHACH.md` §5.
