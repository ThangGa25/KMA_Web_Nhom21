# ĐỌC FILE NÀY ĐẦU TIÊN

Đây là "thư viện" cho nhóm làm bài tập lớn **Web Cloud Gaming**, dành cho người **chưa từng làm web**.
Nó có hai việc:
1. Dạy các bạn hiểu mình đang làm gì (đọc thư mục `huong-dan/`).
2. Dặn AI (Claude, ChatGPT, Copilot...) cách giúp các bạn cho đúng (file `CLAUDE.md` và `AGENTS.md`).
   Khi các bạn mở thư mục này bằng Claude Code, AI sẽ **tự đọc** các quy tắc này.

---

## Cách dùng trong 5 bước

1. **Chép cả thư mục này** thành thư mục dự án của nhóm (đổi tên thoải mái, ví dụ `cloud-gaming-nhom5`).
2. Đọc lần lượt `huong-dan/01` → `huong-dan/05` (mất khoảng 1–2 buổi). **Cả nhóm đều đọc**, không chỉ một người.
3. Mở `du-an/YEU_CAU.md`, chép đề bài của thầy/cô vào, điền tên thành viên.
4. Cài công cụ theo `huong-dan/03_Cai_Dat_Cong_Cu.md`.
5. Mở thư mục bằng VS Code, bật Claude Code, gõ câu đầu tiên:
   > Đọc CLAUDE.md, du-an/YEU_CAU.md và du-an/TIEN_DO.md. Giải thích cho nhóm mình đang ở bước nào và việc tiếp theo là gì.

---

## Bản đồ thư mục

```
BTL_Cloud_Gaming_Huong_Dan/
├── README.md              ← bạn đang đọc
├── TRO_LY.md              ← hồ sơ trợ lý Mây (AI nhập vai, xem mục cuối)
├── CLAUDE.md              ← quy tắc cho Claude Code (AI tự đọc)
├── AGENTS.md              ← quy tắc chung cho mọi AI (Codex, Copilot, Cursor...)
├── .gitignore             ← danh sách file KHÔNG đưa lên GitHub
├── huong-dan/             ← tài liệu học, đọc theo số thứ tự
│   ├── 01_Cloud_Gaming_La_Gi.md
│   ├── 02_Web_Hoat_Dong_The_Nao.md
│   ├── 03_Cai_Dat_Cong_Cu.md
│   ├── 04_Git_Va_Lam_Nhom.md
│   ├── 05_Chon_Pham_Vi_Va_Kien_Truc.md   ← QUAN TRỌNG NHẤT
│   ├── 06_Quy_Trinh_Lam_Bai.md
│   ├── 07_Dung_AI_Dung_Cach.md
│   ├── 08_Ke_Hoach_Theo_Tuan.md
│   ├── 09_Loi_Thuong_Gap.md
│   └── 10_Tu_Dien_Thuat_Ngu.md
├── du-an/                 ← "sổ sách" của nhóm, AI đọc và cập nhật
│   ├── YEU_CAU.md         ← đề bài + phạm vi đã chọn
│   ├── TIEN_DO.md         ← đang làm tới đâu (AI cập nhật sau mỗi việc)
│   └── QUYET_DINH.md      ← các lựa chọn quan trọng và lý do
└── mau/
    └── PROMPT_MAU.md      ← câu lệnh mẫu để nói chuyện với AI
```

Code của các bạn sẽ nằm trong thư mục `code/` (AI sẽ tạo khi bắt đầu làm).

---

## Trợ lý Mây
Mở thư mục bằng Claude Code là có **Mây** – trợ lý riêng của nhóm: trả lời mọi câu hỏi, hướng dẫn code, nhắc hạn, giữ bảng chia việc, tập vấn đáp. Câu đầu tiên chỉ cần: *"Chào Mây, mình là <tên>."*
Dùng claude.ai hoặc ChatGPT thay vì Claude Code: xem `TRO_LY.md` mục 8.

---

## Ba điều phải nhớ

1. **Làm từng bước nhỏ, chạy thử ngay.** Không bảo AI "làm cả trang web cloud gaming". Hãy bảo "làm trang đăng nhập", chạy thử, rồi mới làm tiếp.
2. **Không hiểu thì hỏi AI giải thích.** Khi bảo vệ bài, thầy/cô sẽ hỏi code. Code AI viết mà bạn không giải thích được thì coi như không phải của bạn.
3. **Commit (lưu) lên Git sau mỗi phần chạy được.** AI làm hỏng thì quay lại được ngay.
