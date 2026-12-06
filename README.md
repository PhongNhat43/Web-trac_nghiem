# VNPT iOS Exam & Interview Workbench

Ứng dụng web tĩnh 100% phục vụ ôn thi tuyển dụng VNPT vị trí **iOS Developer**:
- **TAMS (Trắc nghiệm tiếng Anh):** 50 câu / 60 phút (`72s/câu`), mốc đạt `>= 25/50`.
- **Interview Prep (Đối đáp tiếng Việt):** Scenario Card mở từng lớp, Quiz phản xạ và Phòng luyện nói 90 giây.

---

## 1. Cấu trúc thư mục

```text
/
├── index.html                   # Entry point duy nhất (Desktop header + Mobile bottom nav)
├── assets/
│   ├── styles.css               # Custom utilities (tabular-nums, code-scroll, ring timer)
│   └── app.js                   # State management, localStorage, Batch loader, Progress sync
├── data/
│   ├── batch1_swift_objc.json   # Tùy chọn: Batch 1 (sw-*, objc-*, 40 câu)
│   ├── batch2_uikit_arch.json   # Tùy chọn: Batch 2 (uikit-*, arch-*, 40 câu)
│   ├── batch3_net_sec.json      # Tùy chọn: Batch 3 (net-*, sec-*, 40 câu)
│   ├── batch4_conc_mob.json     # Tùy chọn: Batch 4 (conc-*, mob-*, 35 câu)
│   ├── batch5_code_reading.json # Tùy chọn: Batch 5 (code-*, 45 câu)
│   ├── batch6_iq.json           # Tùy chọn: Batch 6 (iq-*, 20 câu)
│   ├── interview_scenarios.json # Ngân hàng Scenario Card phỏng vấn đối đáp
│   └── interview_quiz.json      # Ngân hàng Quiz phản xạ phỏng vấn
├── .github/workflows/
│   └── deploy.yml               # GitHub Actions deploy lên GitHub Pages khi push main
└── README.md
```

---

## 2. Cơ chế nạp dữ liệu theo Batch & Đồng bộ tiến độ

### A. Ngân hàng câu hỏi (Tĩnh trong Repo hoặc Nạp file `.json`)
- Mặc định khi chưa nạp file, ngân hàng bắt đầu ở trạng thái sạch (`0 / 220 câu` TAMS, `0 thẻ / 0 câu` Interview Prep).
- Khi đặt các file chuẩn (`batch1_swift_objc.json` ... `batch6_iq.json`, `interview_scenarios.json`, `interview_quiz.json`) vào thư mục `data/`, ứng dụng tự động `fetch` khi mở web lần đầu hoặc khi bấm **Tải lại các file Batch từ GitHub Repo** trong mục **Dữ liệu & Đồng bộ**.
- Khi nạp thủ công từng Batch trong **Dữ liệu & Đồng bộ**, hệ thống kiểm tra chặt schema, tự lọc theo prefix ID của Batch đó và ghi đè sạch sẽ ngăn của Batch đó mà **không ảnh hưởng các Batch khác** và **không làm mất lịch sử câu sai**.

### B. Đồng bộ tiến độ học (Laptop ↔ Điện thoại)
Chỉ đồng bộ **tiến độ học** (`tamsMistakes`, `tamsSeenIds`, `intMistakes`, `tamsSettings`), tách biệt hoàn toàn với ngân hàng câu hỏi:
1. **Cloud 1-chạm (GitHub Gist API):**
   - Nhập `GitHub Token` (quyền `gist`).
   - Lần đầu trên Laptop: để trống `Mã đồng bộ (Gist ID)` và bấm **Lưu tiến độ lên Cloud** để tự tạo Private Gist (`vnpt_workbench_progress.json`).
   - Copy `Gist ID` hiện ra sang Điện thoại, nhập cùng Token (hoặc chỉ Gist ID nếu public) và bấm **Lấy tiến độ từ Cloud**.
2. **Offline dự phòng:** Dùng **Xuất file tiến độ (.json)** và **Nhập file tiến độ (.json)**.

---

## 3. Kích hoạt GitHub Pages sau khi merge vào `main`

1. Merge nhánh `develop` vào `main` và `git push origin main`.
2. Vào repository trên GitHub → chọn **Settings** → **Pages**.
3. Ở mục **Build and deployment → Source**, chọn **GitHub Actions**.
4. Workflow `.github/workflows/deploy.yml` sẽ tự động chạy và phát hành trang web tại `https://<username>.github.io/<repo-name>/`.
