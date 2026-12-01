# CHIA VIỆC NHÓM 21 (Mây soạn 27/11/2026 – nhóm sửa và chốt)

## Tóm tắt 3 dòng

- Mây khuyên **cách lai**: phần stream chia theo **chuyên môn** (cách 1, để hiểu sâu); phần website chia theo **tính năng trọn gói** (cách 2, để ai cũng chạm đủ frontend–backend–database).
- Nhược điểm "chỉ hiểu phần mình" được chữa bằng 3 luật: **bạn kèm**, **giải thích lại**, **giao ước chung**.
- Hạn 03/12 là báo cáo **tiến độ**: mục tiêu mức 1 + video stream mức 2 (xem mục 5, bản speedrun 28/11).

---

## 1. Mây nhận xét hai cách các bạn đưa ra

|             | Cách 1: mỗi người một mảng                                    | Cách 2: ai cũng chạm mỗi phần                                          |
| ----------- | ------------------------------------------------------------- | ---------------------------------------------------------------------- |
| Hợp với     | Phần **khó, sâu**: WebRTC, signaling, điều khiển              | Phần **dễ, lặp lại**: các trang web, đăng nhập, danh sách game         |
| Rủi ro thật | Vấn đáp: thầy hỏi Phúc về stream mà Phúc chỉ biết "ối dồi" 😅 | Hai người sửa cùng file → loạn Git; không ai chịu trách nhiệm phần nào |

Cả hai đều đúng một nửa. Vì vậy: **dùng mỗi cách cho đúng loại việc**.

## 2. Cách lai: "Chủ trì + Bạn kèm"

### 2a. Phần stream (lõi, khó) – chia theo chuyên môn

| Mảng                | Chủ trì | Bạn kèm | Gồm những gì                                                                                            | File                                     |
| ------------------- | ------- | ------- | ------------------------------------------------------------------------------------------------------- | ---------------------------------------- |
| **Stream** (hình)   | Thăng   | Thắng   | Host chia sẻ màn hình, Player hiện video, đo FPS/độ trễ                                                 | `public/host.*`, `public/player.*`       |
| **Kết nối**         | Phúc    | Thăng   | Server Express, Socket.IO, tạo phòng/mã phòng, chuyển offer/answer/ICE; sau này: đưa lên mạng (mức 2.5) | `server/index.js`, `server/signaling.js` |
| **Truyền thao tác** | Thắng   | Phúc    | Bắt phím/chuột ở Player, gửi qua DataChannel, host nhận; sau này: agent bấm phím thật (mức 3)           | `public/input.js`, `agent/`              |

**Chủ trì** = người viết chính, chịu trách nhiệm phần đó chạy.
**Bạn kèm** = đọc mọi thay đổi của chủ trì, chạy thử, và **phải tự demo + giải thích được** phần đó. Xoay vòng nên ai cũng hiểu sâu 2 mảng.

### 2b. Phần website (làm song song, xong trước 03/12) – chia theo tính năng trọn gói

Mỗi người làm **một tính năng từ đầu đến cuối**: trang HTML + CSS + API + bảng database.
| Tính năng | Người làm |
|---|---|
| Danh sách game + chi tiết + tìm kiếm/lọc (bảng `games`) | Thắng |
| Đăng ký / đăng nhập / đăng xuất (bảng `users`) | Phúc |
| Trang chủ, menu, CSS chung | Thắng |
| Trang cá nhân + lịch sử chơi (bảng `lich_su_choi`) – sau 03/12 | Thăng |
→ Ai cũng tự tay làm đủ một vòng web, đúng ý "vừa học vừa làm" của cách 2, mà không ai giẫm file của ai.

> Nhóm có người thứ 4: chủ trì **website + database** và kèm phần Kết nối. Người thứ 5: **kiểm thử + báo cáo**, kèm phần Truyền thao tác.

## 3. Ba luật chữa nhược điểm

1. **Bạn kèm duyệt trước khi gộp.** Không gộp vào `main` khi bạn kèm chưa chạy thử.
2. **Giải thích lại (15 phút, cuối mỗi tuần):** chủ trì giải thích phần mình → bạn kèm giải thích lại bằng lời của mình → người thứ ba hỏi 2 câu. Bạn kèm không giải thích lại được = phần đó **chưa xong**. (Mây có thể đóng vai người hỏi: `mau/PROMPT_MAU.md` mục 7.)
3. **Giao ước chung** (mục 4): các mảng nói chuyện với nhau bằng đúng tên tin nhắn và dạng dữ liệu đã thống nhất → mỗi người làm riêng vẫn ghép khớp, không "loạn".

## 4. Giao ước giữa các mảng (chốt trước khi code, đổi thì báo cả nhóm)

**Tin nhắn Socket.IO** (Phúc làm phía server, Thăng và Thắng dùng):
| Tên | Ai gửi → ai | Dữ liệu |
|---|---|---|
| `tao-phong` | Host → server | `{}` → server trả `{ maPhong: "AB12CD" }` |
| `vao-phong` | Player → server | `{ maPhong }` → trả `{ ok: true }` hoặc `{ ok: false, loi: "Sai mã phòng" }` |
| `co-nguoi-vao` | server → Host | `{ playerId }` |
| `offer` / `answer` | Host ↔ Player (qua server) | `{ sdp }` |
| `ice` | Host ↔ Player (qua server) | `{ candidate }` |
| `roi-phong` | server → bên còn lại | `{}` |

**Dữ liệu thao tác qua DataChannel tên `input`** (Thăng làm trọn từ 30/11, QD-11 – thay bản cũ):

```json
{ "type": "key",   "code": "KeyW", "down": true }
{ "type": "mouse", "button": 0, "down": true }
{ "type": "pos",   "x": 0.52, "y": 0.31 }
{ "type": "move",  "dx": 5, "dy": -3 }
{ "type": "wheel", "dy": 100 }
{ "type": "nha-het" }
{ "type": "fps",   "fps": 60 }
```

- `fps` (01/12): người chơi ghim 30 / 60 / 90 FPS. **Host tự xử lý** (đổi FPS quay màn hình + trần FPS bộ nén, quá tải thì hạ độ phân giải giữ FPS), không chuyển cho agent.

- `pos`: vị trí chuột, tỉ lệ 0–1 trên khung hình (chế độ **tuyệt đối**, mặc định – game 2D bấm vào ô). `move`: độ dịch (chế độ **khóa**, game 3D). Game nào dùng chế độ nào ghi ở `may-chu-game.json` (`"chuot": "khoa"`).
- `nha-het`: nhả mọi phím/nút đang giữ (người chơi Alt+Tab, rời phòng, mất kết nối).

- `code` là **phím vật lý** (`e.code`, vd `KeyW`, `Space`, `ShiftLeft`), không dùng `e.key` vì bật Unikey/đổi bàn phím là `key` đổi theo.
- `move` là **độ dịch chuột** (`e.movementX/Y`) khi khóa con trỏ (Pointer Lock) vào khung video – game 3D xoay camera theo độ dịch, không theo tọa độ.
- Đường đi: Player → DataChannel → Host (Edge trên máy chủ) → Socket.IO (cùng máy) → **agent** trong server Node → `SendInput` của Windows → cửa sổ game. Trình duyệt không tự bấm phím hộ hệ điều hành được nên bắt buộc có agent.

## 5. Kế hoạch tới 03/12 – bản 30/11 (QD-11, thay bản speedrun 28/11)

**Mục tiêu:** đến 03/12 có **cái khung cloud gaming chơi được**: mức 1 (website) + mức 2 (video LAN) + **mức 3 cơ bản (chuột + phím)**. Cloud gaming mà chỉ xem được thì không khác xem YouTube.
**Demo:** đăng nhập → tìm game → bấm Chơi → máy chủ tự bật game → máy thứ 2 thấy hình **và bấm phím/chuột điều khiển được**.
**Sau 03/12 là tối ưu:** bảo mật đầy đủ, online (mức 2.5), nhiều máy chủ.
**Cấu trúc code:** Express + MVC có `src/` (QD-04), xem `code/README.md`. Mỗi file có dòng ghi ai làm.

| Ngày | Thăng – Stream + **Điều khiển (trọn gói)** | Phúc – Kết nối + Tài khoản | Thắng – Giao diện + Game |
|---|---|---|---|
| T7–CN 28–29/11 | ✅ Khung `code/`, `host.html` | ✅ Signaling, tài khoản | ✅ Trang chủ, menu |
| T2 30/11 | ✅ WebRTC 2 tab, FPS, máy chủ tự bật game · **Tối: thử bấm phím giả cách A** (PowerShell + SendInput, đã chốt) với It Takes Two | IP LAN + tường lửa | Seed ~10 game + API `/api/games` + trang danh sách |
| T3 01/12 | Player bắt phím + chuột (Pointer Lock) → DataChannel `input` → host → agent → SendInput; chặn phím nguy hiểm; nhả hết phím khi người chơi rời | **Ghép 2 máy LAN** với Thăng; đọc code điều khiển (bạn kèm) | Chi tiết, tìm kiếm, lọc, nút Chơi → `player.html?game=<id>` |
| T4 02/12 | Cả nhóm: chạy đủ kịch bản demo trên 2 máy, đo độ trễ "bấm → thấy", quay video dự phòng, mỗi người 1–2 slide, tập giải thích chéo | | |
| T5 03/12 | 🎤 Báo cáo tiến độ | | |

**Xong khi:** Thăng – máy Phúc bấm W thì nhân vật trên máy Thăng đi tới, di chuột thì camera xoay · Phúc – mở được `http://<IP>:3000` từ máy mình, giải thích lại được đường đi của 1 phím bấm · Thắng – tìm "mario" chỉ hiện game có chữ mario, nút Chơi bật đúng game.
**Hết giờ thì bỏ từ cuối lên:** chuột xoay camera → chuột bấm → **giữ tối thiểu bàn phím**.
**Bảo mật tối thiểu KHÔNG được để sau** (vì cho người khác bấm phím trên máy mình): chỉ người đã đăng nhập + đúng phiên mới gửi được thao tác; agent chỉ chạy khi có phiên; chặn phím Windows, Alt+Tab, Alt+F4, Ctrl+Esc; người chơi rời/mất mạng thì nhả hết phím (tránh kẹt phím).
**Rủi ro:** chưa chắc It Takes Two nhận phím giả, và game này bắt buộc 2 người (1 bàn phím có thể không qua màn chọn nhân vật) → chuẩn bị thêm 1 game 1 người miễn phí để demo. Game demo phải là bản có bản quyền.
**Sau 03/12 chia lại (tối ưu):** mật khẩu phòng + https, mức 2.5 (online, TURN), **nhiều máy chủ game thật (QD-13: laptop Thăng, Phúc, Thắng; chưa dùng máy ảo)** + hàng đợi khi hết máy, tay cầm ảo, chạy game trong tài khoản Windows riêng hoặc máy ảo, trang cá nhân + lịch sử.

## 6. Bài khởi động
Bỏ trong bản speedrun: chạy được và đọc hiểu khung `code/` (ngày 28/11) thay cho bài khởi động.

## 7. Lời thẳng của Mây về phạm vi

Nhóm đã tích **cả mức 2.5 (online) và mức 3 (điều khiển thật)**. Làm được, vì hạn cuối là 31/12, nhưng:

- Mức 2.5 cần thêm: đưa server lên mạng có `https`, và một **máy chủ TURN** (máy chuyển tiếp video khi hai mạng không nối thẳng được). Cách và dịch vụ cụ thể: hỏi Mây sau 03/12, Mây sẽ tra bản mới nhất.
- Mức 2.5 + 3 = **cho người lạ điều khiển máy mình qua Internet**. Bắt buộc có mật khẩu phòng, agent chỉ bật lúc demo. Thầy rất hay hỏi điểm này.
- Thứ tự an toàn: **2 (03/12) → website (mức 1) → 3 → 2.5**. Hết giờ thì bỏ từ cuối lên, vẫn còn bài hoàn chỉnh.

## 8. Chốt

- [ ] Cả nhóm đồng ý cách lai (hoặc sửa bảng 2a, 2b rồi đồng ý)
- [ ] Điền tên vào cột "Người làm" trong `YEU_CAU.md` mục 6 và mục 1
- [ ] Ghi `QD-04 | 27/11 | Chia việc kiểu lai Chủ trì + Bạn kèm | ...` vào `QUYET_DINH.md`

## 9. Quy trình Git: nhánh + Pull Request (từ 30/11, QD-09)

**Ngoài kia:** gần như không công ty nào cho đẩy thẳng lên `main`. Mỗi việc làm trên một **nhánh** (branch, bản sao riêng của code), xong thì mở **Pull Request** (PR, "đơn xin gộp") trên GitHub để người khác đọc, chạy thử, góp ý, rồi mới gộp vào `main`.
Ví dụ đời thường: `main` là bản báo cáo chung đã nộp; nhánh là bản nháp riêng của bạn; PR là lúc đưa bản nháp cho bạn cùng nhóm soát trước khi chép vào bản chung.

**Luật của nhóm:** `main` lúc nào cũng phải chạy được. Tên nhánh: `ten/viec`, vd `thang/games`, `phuc/rbac`, `thang-stream/lich-su`.

**Các bước (gõ trong Terminal của VS Code, thư mục gốc dự án):**
```
git switch main
git pull                              # lấy bản mới nhất TRƯỚC khi làm
git switch -c thang/games             # tạo nhánh mới và chuyển sang
# ... code, chạy thử ...
cd code
npm test                              # phải ra "fail 0"
cd ..
git add <các file>
git commit -m "games: tao bang games + seed"
git push -u origin thang/games        # lần đầu đẩy nhánh lên GitHub
```
Lên GitHub → hiện nút **Compare & pull request** → bấm → viết: *làm gì, cách thử, ảnh chụp nếu có* → mục **Reviewers** chọn bạn kèm → **Create pull request**.

**Bạn kèm duyệt:**
```
git fetch
git switch thang/games
cd code && npm install && npm test && npm start
```
Chạy thử theo mô tả, góp ý trong tab **Files changed**, ổn thì **Review changes → Approve**. Người tạo PR bấm **Merge**, rồi **Delete branch**. Cả nhóm: `git switch main` + `git pull`.

**Xung đột (conflict):** hai nhánh cùng sửa một dòng → Git không biết giữ bản nào, đánh dấu `<<<<<<<` `=======` `>>>>>>>` trong file. Mở file trong VS Code, bấm *Accept Current / Incoming / Both*, chạy thử, commit. Hay gặp nhất ở `du-an/TIEN_DO.md` → commit nó riêng, ngắn.

**Khóa nhánh main (chủ repo làm, 1 lần):** trên GitHub vào Settings → Branches (hoặc Rules → Rulesets) → thêm luật cho `main`: *Require a pull request before merging*. Mây chưa chắc tên nút hiện tại trên GitHub có đổi không, thấy khác thì chụp màn hình hỏi Mây.
