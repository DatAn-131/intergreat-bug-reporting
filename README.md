# Cổng Hỗ Trợ Kỹ Thuật Nội Bộ — InterGreat Education Group (GĐ1 + GĐ2)

Ứng dụng web tĩnh (Static Web App) giúp các bộ phận vận hành (**GV, EC, AC, B2B**) gửi báo lỗi hệ thống theo biểu mẫu chuẩn hóa, tự động cấp mã phiếu `#ERR`, đồng bộ thời gian thực vào **Google Sheets chung** qua **Google Apps Script Webhook**, hỗ trợ **Tra cứu tiến độ** và **Quản trị IT (KPI + Cập nhật xử lý)**.

## Tính năng chính

### GĐ1 — Biểu mẫu chuẩn hóa, Zalo & Xuất Excel cục bộ
- **Không cần đăng nhập** cho người báo lỗi.
- **4 trường bắt buộc:** Bộ phận (`GV`, `EC`, `AC`, `B2B`), Thông tin học viên, Link lỗi, Bằng chứng (dán link hoặc tải ảnh `.png`/`.jpg`/`.webp` tự động nén dưới 2MB).
- **Cấp mã `#ERR-YYYYMMDD-XXXX`**, tạo mẫu copy 1 chạm gửi Zalo, lưu lịch sử cục bộ (`localStorage`) và xuất file `.xlsx` qua **SheetJS**.

### GĐ2 — Real-time Sync, Tra cứu tiến độ & Quản trị IT
- **Đồng bộ Google Sheets thời gian thực:** Bổ sung trường **Mức độ** (`Khẩn cấp`, `Cao`, `Trung bình`, `Thấp`) và tự động đẩy dòng mới (12 cột chuẩn) lên Google Sheets ngay khi bấm **Tạo phiếu báo lỗi** (có fallback lưu cục bộ nếu mất mạng).
- **Tab Tra cứu tiến độ:** Nhân sự nhập mã `#ERR-...` hoặc tên/email học viên để xem ngay trạng thái xử lý, người phụ trách IT và ghi chú xử lý mới nhất.
- **Tab Quản trị IT (Mã PIN quản trị: `1312003`):**
  - 4 thẻ KPI trực tiếp (**Tổng số lỗi**, **Khẩn cấp đang chờ**, **Đang kiểm tra**, **Đã khắc phục**) và phân bổ theo 4 bộ phận.
  - Bộ lọc đa điều kiện, gán **Người phụ trách IT**, đổi trạng thái (`Chờ xử lý` → `Đang kiểm tra` → `Đã khắc phục`), ghi chú nguyên nhân đồng bộ ngược lên Google Sheets và **Xuất Excel (`.xlsx`)** 12 cột bất cứ lúc nào.

---

## Cấu trúc thư mục

```text
├── index.html                    # Giao diện 4 tab (Gửi báo lỗi, Tra cứu, Lịch sử, Quản trị IT)
├── docs/
│   └── google-apps-script.js     # Mã nguồn Google Apps Script mẫu (doGet / doPost 12 cột)
├── src/
│   ├── config.js                 # Cấu hình mặc định (Webhook URL, PIN '1312003', mức độ, trạng thái)
│   ├── app.js                    # Điều phối 4 tab, form, tra cứu, quản trị IT & xuất Excel
│   ├── styles/main.css           # Bộ nhận diện InterGreat (#43B89C, #66676D, #9899A6, #F4F6F7)
│   └── utils/
│       ├── storage.js            # Lưu trữ localStorage (err_tickets_v1) & tương thích GĐ1 -> GĐ2
│       ├── ticketUtils.js        # Validate 4 trường, nén ảnh & sinh mã #ERR-YYYYMMDD-XXXX
│       ├── zaloFormatter.js      # Tạo mẫu text Zalo & copy clipboard
│       ├── excelExport.js        # Xuất file .xlsx 12 cột qua SheetJS
│       ├── syncService.js        # Kết nối Google Apps Script Webhook (GET / POST)
│       ├── adminStats.js         # Tính toán 4 KPI & phân bổ 4 bộ phận
│       └── *.test.js             # Bộ unit tests (Node test runner)
└── tasks/
    ├── prd-gd2.md                # PRD Giai đoạn 2
    └── tasks-gd2.md              # Danh sách task triển khai GĐ2
```

---

## Hướng dẫn cấu hình Google Sheets & Apps Script (GĐ2)

1. Tạo một file **Google Sheets** mới.
2. Trên thanh menu chọn **Extensions (Tiện ích mở rộng)** → **Apps Script**.
3. Xóa code mặc định, dán toàn bộ nội dung file [docs/google-apps-script.js](docs/google-apps-script.js) vào `Code.gs` và bấm **Lưu**.
4. Bấm **Deploy** → **New deployment** → chọn loại **Web app**:
   - **Execute as:** `Me`
   - **Who has access:** `Anyone`
5. Bấm **Deploy**, cấp quyền truy cập cho script và copy **Web app URL** (có dạng `https://script.google.com/macros/s/.../exec`).
6. Dán URL đó vào `DEFAULT_WEBHOOK_URL` trong [src/config.js](src/config.js) **hoặc** vào mục **Cài đặt Google Apps Script Webhook** bên trong Tab **🔒 Quản trị IT** (PIN: `1312003`) rồi bấm **Lưu URL** → **Kiểm tra kết nối**.

---

## Hướng dẫn chạy Demo cục bộ

> **Lưu ý:** Ứng dụng sử dụng ES Modules (`<script type="module">`), nên cần chạy qua HTTP server cục bộ thay vì mở trực tiếp `file://`.

```powershell
python -m http.server 8080
```
Mở trình duyệt tại: `http://localhost:8080` (hoặc dùng **Open with Live Server** trong VS Code).

### Kịch bản Demo GĐ2
1. **Gửi phiếu (Tab 1):** Chọn bộ phận `EC`, mức độ `Khẩn cấp`, điền đủ thông tin học viên, link lỗi, bằng chứng → bấm **Tạo phiếu báo lỗi** → kiểm tra badge `Đã đồng bộ Google Sheets` và dòng mới xuất hiện trên Sheets.
2. **Quản trị IT (Tab 4):** Nhập PIN `1312003` → kiểm tra KPI `Khẩn cấp đang chờ` tăng lên `1` → nhập tên **Người phụ trách IT**, đổi trạng thái sang `Đang kiểm tra`, ghi chú nguyên nhân → bấm **Lưu & Đồng bộ**.
3. **Tra cứu tiến độ (Tab 2):** Nhập mã `#ERR-...` hoặc tên học viên → bấm **Tra cứu** → kiểm tra hiển thị đúng trạng thái `Đang kiểm tra`, tên IT phụ trách và ghi chú mới cập nhật.
4. **Xuất Excel:** Bấm **Xuất Excel (.xlsx)** ở Tab Quản trị IT hoặc Tab Lịch sử cục bộ → kiểm tra file `Bao-cao-loi-YYYYMMDD.xlsx` đủ 12 cột tiếng Việt.

---

## Chạy Unit Tests

```powershell
node --test src/utils/storage.test.js src/utils/ticketUtils.test.js src/utils/zaloFormatter.test.js src/utils/excelExport.test.js src/utils/syncService.test.js src/utils/adminStats.test.js
```
