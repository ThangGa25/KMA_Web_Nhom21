# NGÂN HÀNG CÂU HỎI VẤN ĐÁP (ghi dần, gần báo cáo thì lấy ra tập)

Cách dùng: mỗi lần nhóm **chọn** một cách làm, ghi vào đây: đã chọn gì, ưu/nhược, cách bị bỏ, và câu thầy có thể hỏi.
Tập: một người đọc câu hỏi, người khác trả lời **bằng lời của mình**, không nhìn đáp án. Có thể nhờ Mây đóng vai thầy (`mau/PROMPT_MAU.md` mục 7).

---

## 1. Bấm phím/chuột giả trên máy chủ game (QD-11, chọn 30/11)

**Bối cảnh:** người chơi bấm phím trên máy mình → gửi qua DataChannel → trang host (Edge trên máy chủ) → server Node. Trình duyệt **không được** bấm phím hộ hệ điều hành, nên server Node phải làm **agent**: nhận lệnh rồi bảo Windows "giả vờ có người vừa bấm phím".

**Đã chọn: Cách A – PowerShell + một đoạn C# gọi `SendInput` (hàm của Windows, nằm trong `user32.dll`).**
Thử nhanh ở `code/scripts/thu-sendinput.ps1`.

| | Cách A: PowerShell + SendInput (CHỌN) | Cách B: thư viện npm (`@nut-tree-fork/nut-js`, `@jitsi/robotjs`) |
|---|---|---|
| Cài đặt | Không cài gì, Windows có sẵn PowerShell + .NET | Module **native** (viết bằng C++, phải khớp phiên bản Node) → dễ dính lỗi như `better-sqlite3` trên Node 26 |
| Hiểu được không | Gọi thẳng API Windows, giải thích được từng dòng | Hộp đen, chỉ biết gọi hàm |
| Hợp với game | Gửi **scan code** (mã phím vật lý), game Unreal/DirectInput nhận tốt; chuột di **tương đối** để xoay camera | Thiên về tự động hóa văn phòng (gõ chữ, di chuột tới tọa độ). Mây chưa chắc có scan code + chuột tương đối |
| Ngoài kia | Đúng cách Sunshine (máy chủ stream game mã nguồn mở) làm phím/chuột trên Windows | Hay dùng cho kiểm thử tự động, ít dùng cho cloud gaming |
| An toàn khi lỗi | Chạy ở **tiến trình riêng**: agent hỏng thì server vẫn sống | Chạy trong server: lỗi native có thể làm sập cả server |
| Đa nền tảng | ❌ Chỉ Windows | ✅ Windows/Mac/Linux |
| Tốc độ | Khởi động PowerShell + dịch C# mất ~1–2 giây → phải **mở 1 lần, giữ sống**, gửi lệnh qua stdin. Thêm 1 chặng Node → PowerShell (vài ms, chưa đo) | Gọi thẳng trong Node, không thêm chặng |
| Bảo trì | Không phụ thuộc ai | nut.js bản chính đã chuyển thu phí, phải dùng bản fork cộng đồng; robotjs ít được bảo trì |

**Nhược điểm chung của cả hai (nên tự nói ra trước khi thầy hỏi):**
- Phím giả có **cờ "injected"** (đánh dấu là do phần mềm gửi). Game có chống gian lận (anti-cheat) có thể nhận ra và lờ đi. Ngoài kia khắc phục bằng **driver bàn phím/chuột ảo** hoặc chạy game trong máy ảo có thiết bị ảo. Quá sức với bài này.
- `SendInput` chỉ gửi vào **cửa sổ đang ở phía trước**. Nếu có cửa sổ khác nhảy lên (thông báo, Alt+Tab) thì phím đi nhầm chỗ. Vì vậy agent phải kiểm tra cửa sổ game trước mỗi lần bấm.
- Chưa có tay cầm (gamepad). Muốn có thì cần driver tay cầm ảo (ViGEm). Để sau 03/12.

**Câu thầy có thể hỏi:**
1. *Sao không cho trang web bấm phím luôn mà phải có agent?*
   → Trình duyệt chạy trong sandbox (hộp cát, vùng cách ly). Nếu web bấm được phím hệ điều hành thì trang nào cũng chiếm được máy. Phải có chương trình ngoài trình duyệt (server Node) gọi `SendInput`.
2. *Sao gửi `e.code` chứ không phải `e.key`?*
   → `code` là phím vật lý (`KeyW`), không đổi theo Unikey hay kiểu bàn phím. `key` là ký tự (`w`, `ư`...) nên thay đổi. Game cần biết **phím nào** chứ không cần **chữ gì**.
3. *Sao chuột gửi `dx, dy` mà không gửi tọa độ?*
   → Game 3D xoay camera theo **độ dịch** của chuột. Trình duyệt khóa con trỏ (Pointer Lock) vào khung video rồi trả `movementX/Y`.
4. *Sao chọn PowerShell + SendInput mà không dùng thư viện npm?* → Xem bảng trên: không cài module native, hiểu từng dòng, giống Sunshine, tiến trình riêng nên lỗi không sập server. Đánh đổi: chỉ chạy Windows.
5. *Cho người khác bấm phím trên máy mình có nguy hiểm không? Nhóm chặn thế nào?*
   → Có. Nhóm chặn bằng các cách sau:
   - chỉ người đã đăng nhập, đúng phiên chơi mới gửi được thao tác;
   - agent chỉ chạy khi có phiên;
   - chặn phím Windows, Alt+Tab, Alt+F4, Ctrl+Esc;
   - chỉ bấm khi cửa sổ game ở phía trước;
   - người chơi rời phòng thì nhả hết phím.

   Ngoài kia còn chạy game trong máy ảo, xong phiên thì xóa sạch.
6. *Nếu gói tin "nhả phím W" bị mất thì sao?*
   → Nhân vật chạy mãi (kẹt phím). Nhóm dùng DataChannel loại tin cậy, có thứ tự, và khi mất kết nối thì agent tự nhả hết phím đang giữ.
7. *Pikachu bấm vào ô, còn It Takes Two xoay camera – sao một hệ thống chơi được cả hai?* (QD-12)
   → Có 2 chế độ chuột. **Tuyệt đối**: gửi vị trí x, y theo tỉ lệ 0–1 trên khung hình. Agent nhân với kích thước cửa sổ game rồi đặt con trỏ ở đó, nên máy khác độ phân giải vẫn đúng. **Khóa**: Pointer Lock giữ con trỏ trong khung video và gửi độ dịch dx, dy. Game nào dùng chế độ nào thì ghi trong `may-chu-game.json`.
8. *Video hiện kiểu "contain" có viền đen, bấm vào thì tính vị trí thế nào?*
   → Tính khung hình thật bên trong thẻ `<video>`: tỉ lệ thu nhỏ = min(rộng khung / rộng video, cao khung / cao video), phần thừa chia đều hai bên. Bấm vào viền đen thì bỏ.
9. *Chuột di hàng trăm lần mỗi giây, gửi hết có nghẽn không?*
   → Gom lại, mỗi khung hình (`requestAnimationFrame`, khoảng 60 lần/giây) chỉ gửi 1 tin: vị trí mới nhất hoặc tổng độ dịch.
10. *Ai được gửi thao tác tới agent? Người lạ trong mạng LAN mở socket gửi `thao-tac` được không?*
   → Không. Server chỉ nghe `thao-tac` từ socket kết nối kèm **vé** bí mật, mà vé chỉ trình duyệt máy chủ (do bộ điều phối mở) mới có. Vé còn bị kiểm tra lại ở mỗi tin. Người chơi gửi qua DataChannel tới host, và chỉ vào được phòng nhờ mã phòng do API (có đăng nhập) trả về. **Lỗ hổng còn lại (sửa sau 03/12):** sự kiện `vao-phong` chưa kiểm tra đăng nhập, ai đoán trúng mã 6 ký tự thì vẫn vào được.
11. *Độ trễ từ lúc bấm đến lúc thấy hình là bao nhiêu, gồm những chặng nào?*
   → Gồm: bắt phím → DataChannel → host → Socket.IO → agent → game vẽ khung hình → nén → mạng → giải nén → hiện. Số đo: (điền sau khi đo 2 máy).

---

## 2. Vì sao 1 máy chủ chỉ chạy 1 phiên chơi? (Thăng hỏi 30/11)

**Câu hỏi gốc:** 4 game đều nhẹ, máy thừa sức chạy cả 4 cùng lúc. Vậy sao 4 người không chơi 4 game khác nhau trên cùng 1 máy chủ được?

**Trả lời ngắn:** đúng là máy **chạy** được cả 4 game. Cái nghẽn không nằm ở CPU/GPU mà ở **bàn phím, chuột và cửa sổ của Windows**:
- Mỗi màn hình Windows (desktop) chỉ có **1 con trỏ chuột** và **1 cửa sổ đang nhận phím** (cửa sổ ở phía trước). `SendInput` giả làm bàn phím thật, nên phím luôn đi vào đúng cửa sổ đó.
- 4 người cùng chơi thì 4 agent tranh nhau kéo game của mình lên trước. Con trỏ bị giật qua lại giữa 4 cửa sổ, phím của người A rơi vào game của người B.
- Nhiều game còn **tự dừng khi mất tập trung** (cửa sổ không ở phía trước).

Hiểu nhầm hay gặp: "2 người chơi Pikachu thì phải nhân bản game". Chạy `.exe` 2 lần là có 2 bản rồi. Cái cần tách là **bàn phím, chuột và màn hình riêng cho từng người**.

**Ngoài kia làm thế nào:** cho mỗi người một "chiếc máy" riêng (bàn phím, chuột, màn hình ảo riêng):
| Cách | Ai dùng | Ghi chú |
|---|---|---|
| Máy ảo (VM), mỗi VM chia một phần card đồ họa | GeForce NOW, Shadow | Tốn RAM, cần card đồ họa chia được |
| Nhiều phiên đăng nhập Windows trên 1 máy (Remote Desktop Services) | Máy chủ Windows Server | Windows Home không cho nhiều phiên cùng lúc, cần bản quyền RDS |
| Container Linux, mỗi container có màn hình ảo + bàn phím ảo riêng | Dự án mã nguồn mở Wolf (Games on Whales) | Nhẹ nhất, nhưng game Windows phải chạy qua Wine/Proton |
| Game chạy **trong trang web** (HTML5), phím bắn thẳng vào trang chứ không qua hệ điều hành | Các cổng game web | Chỉ dùng được cho game web |

**Cách "mẹo" trên Windows:** không giả bàn phím thật mà **gửi tin nhắn thẳng vào từng cửa sổ** (`PostMessage` với WM_KEYDOWN, WM_LBUTTONDOWN). Cách này không cần cửa sổ ở phía trước, không đụng con trỏ chung. Nhược điểm: game đọc bàn phím trực tiếp (DirectInput, raw input) sẽ không nhận, và game tự dừng khi mất tập trung thì vẫn dừng. Hợp với game Flash/2D đơn giản, phải thử từng game.

**Câu thầy có thể hỏi:**
1. *Máy chủ mạnh vậy sao chỉ phục vụ 1 người?* → Xem trả lời ngắn ở trên: nghẽn ở bàn phím/chuột/cửa sổ của một desktop, không phải ở sức máy.
2. *Muốn nhiều người thì làm thế nào?* → Mỗi người một môi trường riêng (VM, phiên Windows, hoặc container) có thiết bị vào ảo riêng. Hoặc gửi tin nhắn thẳng vào cửa sổ, chấp nhận chỉ chạy với một số game.
3. *Tạo cả một máy ảo chỉ để có thêm bàn phím, chuột thì có phí không?* (Thăng hỏi 30/11)
   → Máy ảo không chỉ để lấy bàn phím. Nó tách **mọi thứ** mà một hệ điều hành máy bàn mặc định "chỉ có 1 người ngồi trước máy":
   - **Thiết bị:** bàn phím, chuột, màn hình, âm thanh, tay cầm.
   - **Dữ liệu:** file lưu game, cài đặt (`%APPDATA%`), tài khoản Steam/EA. Hai người cùng lưu một file là hỏng.
   - **Chạy nhiều bản:** nhiều game cấm mở bản thứ 2 trên cùng máy.
   - **An toàn:** người chơi Alt+Tab thoát game hoặc chạy mã độc thì chỉ phá được máy ảo của mình. Game sập không kéo theo người khác. Hết phiên thì xóa máy ảo, người sau nhận máy sạch.
   - **Mở rộng:** bộ điều phối chỉ việc "cấp 1 máy ảo", không cần biết máy thật nào đang chạy. Thiếu máy thì thêm máy thật.

   Chi phí cũng không lớn như mình tưởng: ảo hóa có phần cứng hỗ trợ chỉ tốn vài % CPU, tốn nhất là RAM. Ví dụ đời thường: quán net cho mỗi người một máy, không phải chỉ một bộ bàn phím. Nghi ngờ "phí quá" là có lý, nên ngoài kia mới có cách nhẹ hơn: **container** (Wolf trên Linux) dùng chung nhân hệ điều hành mà vẫn tách thiết bị và dữ liệu. Game Windows thì vẫn chủ yếu dùng máy ảo, vì Windows không có container cho ứng dụng có giao diện như Linux.
4. *Game đòi card mạnh thì mỗi người thuê lại thêm một card RTX 5090 à?* (Thăng hỏi 30/11)
   → Không hẳn. Ngoài kia có 4 mẹo:
   - **Chia nhỏ card:** card máy chủ (dòng data center) cắt được thành nhiều phần cho nhiều máy ảo (NVIDIA vGPU). Gói rẻ thì nhiều người chung một card, gói đắt thì gần như mỗi người một card lớn.
   - **Không phải ai cũng chơi cùng lúc:** 1000 thuê bao thường chỉ vài trăm người online một lúc, nên chỉ cần đủ máy cho lúc đông nhất. Hết máy thì **xếp hàng chờ** (gói miễn phí GeForce NOW có hàng chờ).
   - **"Cấu hình đề nghị" là để chơi mức đồ họa cao nhất ở máy nhà.** Máy chủ cloud đặt mức đồ họa theo gói thuê.
   - **Card phổ thông (GeForce) bị nhà sản xuất hạn chế** chia cho máy ảo, nên máy chủ thật dùng card dòng data center.

   Nhóm mình: máy chủ là laptop, 16 GB RAM, RTX 3050 4 GB, Windows 11 Home. Home không có Hyper-V Manager, và máy ảo VMware/VirtualBox không dùng được card thật (chỉ có card ảo yếu). Vì vậy game nặng chạy trên máy thật, máy ảo (nếu làm) chỉ chạy game 2D nhẹ. **RAM là giới hạn chính**: mỗi máy ảo Windows cần khoảng 4 GB, nên tối đa 1 máy ảo.

---

## 3. Nhiều máy chủ game: trung tâm + máy chủ game (QD-14, chọn 30/11)

**Đã chọn:** 2 chương trình. `npm start` là **trung tâm**: web, CSDL, signaling, bộ điều phối. `npm run may-chu` là **máy chủ game**: bật game, Edge, agent. Máy chủ game kết nối về trung tâm qua kênh Socket.IO `/may-chu` bằng khóa chung.
**Đã bỏ:** mỗi máy chạy một web riêng (tài khoản riêng, người chơi tự chọn địa chỉ máy); máy chủ game hỏi trung tâm bằng `fetch` mỗi giây (chậm, tự lo việc nối lại).

**Câu thầy có thể hỏi:**
1. *Người chơi bấm Chơi thì chuyện gì xảy ra, qua những máy nào?*
   → Trình duyệt người chơi gọi API ở trung tâm. Bộ điều phối chọn máy rảnh có game, gửi lệnh `bat-game` kèm **vé** qua kênh `/may-chu`. Máy chủ game bật game, mở Edge ở `localhost` của nó, và Edge tạo phòng ở trung tâm. Máy chủ game báo `san-sang` kèm mã phòng. Trang người chơi (hỏi trạng thái mỗi giây) nhận mã và tự vào phòng. Từ đây video và phím đi **thẳng** giữa 2 máy qua WebRTC, không qua trung tâm.
2. *Người lạ trong mạng có giả làm máy chủ game được không?* → Không, vì kênh `/may-chu` đòi khóa `MAY_CHU_KHOA` trong `.env` (không lên Git). Khóa được so bằng `crypto.timingSafeEqual`, để kẻ gian không đo thời gian trả lời mà đoán dần từng ký tự. Ngoài ra máy chủ game chỉ được báo trạng thái cho **phiên của chính nó**.
3. *Vì sao trang host mở ở `localhost` của máy chủ game mà không mở thẳng từ trung tâm?* → `getDisplayMedia` (chia sẻ màn hình) chỉ chạy trên localhost hoặc https. Mở `http://IP-trung-tâm` là bị trình duyệt chặn.
4. *CORS là gì, sao phải bật?* → Trình duyệt mặc định cấm trang ở địa chỉ A gọi tới máy B. Trang host ở `localhost:3001` phải nối signaling tới trung tâm `IP:3000` (địa chỉ khác), nên trung tâm phải cho phép. Nhóm chỉ cho trang ở `localhost`/`127.0.0.1`, không mở cửa cho mọi trang web.
5. *Vì sao máy chủ game nghe ở `127.0.0.1` còn trung tâm nghe ở `0.0.0.0`?* → Trung tâm phải cho máy khác vào (người chơi). Phần web nhỏ của máy chủ game chỉ dành cho Edge trên chính máy đó. Nghe ở `127.0.0.1` thì máy khác không gọi được `bao-cao` hay `thao-tac`.
6. *Hết máy thì sao? Một máy chủ game rớt mạng thì sao?* → Hết máy: báo 409 "Hết máy rảnh" (ngoài kia có hàng đợi, nhóm chưa làm). Rớt mạng: trung tâm thấy `disconnect`, chuyển phiên trên máy đó sang lỗi "mất kết nối". Máy chủ game mất trung tâm thì tự tắt game cho sạch máy.
7. *Tắt trung tâm thì sao?* → Danh sách máy và phiên nằm trong RAM nên mất hết. Máy chủ game tự kết nối lại khi trung tâm bật lên. Ngoài kia lưu trạng thái vào CSDL hoặc Redis và chạy nhiều trung tâm dự phòng. Đây là điểm yếu thật, nên tự nói ra.
