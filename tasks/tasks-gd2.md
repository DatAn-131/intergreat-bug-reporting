## Relevant Files

- `docs/google-apps-script.js` - Mã nguồn Google Apps Script mẫu (`doGet`, `doPost`) để triển khai Web App kết nối Google Sheets 12 cột.
- `src/config.js` - Cấu hình mặc định cho GĐ2 (`DEFAULT_WEBHOOK_URL`, `DEFAULT_ADMIN_PIN = '1234'`, danh sách mức độ & trạng thái chuẩn).
- `src/utils/syncService.js` - Module gọi HTTP `GET`/`POST` tới Google Apps Script Webhook, xử lý timeout, lỗi mạng và lưu cấu hình Webhook override.
- `src/utils/syncService.test.js` - Unit tests cho `syncService.js` (mock `fetch` cho `createTicketRemote`, `updateTicketRemote`, `fetchTicketsRemote`).
- `src/utils/adminStats.js` - Hàm tính toán 4 chỉ số KPI (Tổng lỗi, Khẩn cấp đang chờ, Đang xử lý, Đã khắc phục) và phân bổ theo 4 bộ phận (`GV`, `EC`, `AC`, `B2B`).
- `src/utils/adminStats.test.js` - Unit tests cho logic thống kê KPI và phân bổ bộ phận.
- `src/utils/storage.js` - Nâng cấp `normalizeTicket` tương thích ngược GĐ1 -> GĐ2 (bổ sung `severity`, `assignee`, `resolutionNote`, `synced`).
- `src/utils/ticketUtils.js` - Bổ sung validate `severity` và sinh mã `#ERR-YYYYMMDD-XXXX` chống trùng khi nhiều máy gửi cùng lúc.
- `src/utils/zaloFormatter.js` - Cập nhật mẫu Zalo hiển thị thêm dòng `Mức độ` khi có.
- `src/utils/excelExport.js` - Nâng cấp xuất Excel (`.xlsx`) đủ 12 cột chuẩn GĐ2 (bao gồm `Mức độ`, `Người phụ trách IT`, `Ghi chú xử lý`).
- `index.html` - Bổ sung thanh điều hướng 4 tab (`Gửi báo lỗi`, `Tra cứu tiến độ`, `Lịch sử cục bộ`, `Quản trị IT`), trường `Mức độ` trên form, giao diện Tab Tra cứu và Tab Quản trị IT.
- `src/styles/main.css` - Style cho 4 tab responsive (`375px+`), badge mức độ/trạng thái, màn hình khóa PIN, thẻ KPI và bảng quản trị IT theo bộ nhận diện InterGreat (`#43B89C`).
- `src/app.js` - Điều phối 4 tab, luồng gửi đồng bộ Webhook, tra cứu tiến độ, mở khóa PIN, cập nhật phiếu IT và làm mới KPI.
- `README.md` - Bổ sung hướng dẫn triển khai Google Apps Script Webhook và kịch bản demo GĐ2.

### Notes

- File này được tạo dựa trên [prd-gd2.md](file:///c:/Users/Admin/Desktop/Event%20App/tasks/prd-gd2.md) và cấu trúc chuẩn trong [generate-tasks.md](file:///c:/Users/Admin/Desktop/Event%20App/generate-tasks.md).
- Giữ nguyên toàn bộ bộ nhận diện thương hiệu **InterGreat Education Group** (`#43B89C`, `#66676D`, `#9899A6`, `#F4F6F7`) và các màu nghiệp vụ (Đỏ/Cam/Xanh lá).
- Chạy toàn bộ unit tests bằng `node --test src/utils/*.test.js` sau mỗi bước hoàn thành.

## Instructions for Completing Tasks

**IMPORTANT:** As you complete each task, you must check it off in this markdown file by changing `- [ ]` to `- [x]`. This helps track progress and ensures you don't skip any steps.

Example:
- `- [ ] 1.1 Read file` → `- [x] 1.1 Read file` (after completing)

Update the file after completing each sub-task, not just after completing an entire parent task.

## Tasks

- [x] 1.0 Tạo Google Apps Script mẫu & cấu hình kết nối Webhook
  - [x] 1.1 Tạo file `docs/google-apps-script.js` tự động khởi tạo dòng tiêu đề 12 cột chuẩn trên Google Sheets nếu sheet chưa có dữ liệu (`Mã phiếu`, `Thời gian`, `Bộ phận`, `Người báo`, `User gặp lỗi`, `Mức độ`, `Link lỗi`, `Mô tả`, `Link Google Drive/Ảnh đính kèm`, `Trạng thái xử lý`, `Người phụ trách IT`, `Ghi chú xử lý`).
  - [x] 1.2 Cài đặt hàm `doGet(e)` trong `docs/google-apps-script.js` hỗ trợ trả về toàn bộ danh sách phiếu (JSON) hoặc lọc theo tham số truy vấn `?q=...` (theo Mã phiếu hoặc User gặp lỗi).
  - [x] 1.3 Cài đặt hàm `doPost(e)` trong `docs/google-apps-script.js` xử lý 2 hành động: `action: "create"` (thêm 1 dòng mới với trạng thái mặc định `"Chờ xử lý"`) và `action: "update"` (tìm theo `Mã phiếu` và cập nhật `Trạng thái xử lý`, `Người phụ trách IT`, `Ghi chú xử lý`).
  - [x] 1.4 Tạo file `src/config.js` chứa `DEFAULT_WEBHOOK_URL`, `DEFAULT_ADMIN_PIN = '1234'`, danh sách mức độ (`Khẩn cấp`, `Cao`, `Trung bình`, `Thấp`) và trạng thái (`Chờ xử lý`, `Đang kiểm tra`, `Đã khắc phục`).
  - [x] 1.5 Tạo `src/utils/syncService.js` quản lý URL Webhook (ưu tiên cấu hình lưu cục bộ, fallback về `src/config.js`), cung cấp các hàm `fetchTicketsRemote`, `createTicketRemote`, `updateTicketRemote` kèm xử lý timeout/lỗi mạng.
  - [x] 1.6 Viết unit test trong `src/utils/syncService.test.js` (mock `fetch`) kiểm tra cả trường hợp thành công, chưa cấu hình Webhook và lỗi mạng.

- [x] 2.0 Nâng cấp Schema dữ liệu, Biểu mẫu Gửi lỗi (thêm Mức độ) & Đồng bộ Real-time
  - [x] 2.1 Cập nhật `src/utils/storage.js` (`normalizeTicket`) để tương thích ngược dữ liệu GĐ1: bổ sung `severity` (mặc định `"Trung bình"`), `assignee` (`""`), `resolutionNote` (`""`), `synced` (`false`), và chuẩn hóa trạng thái mặc định `"Chờ xử lý"`.
  - [x] 2.2 Cập nhật `src/utils/ticketUtils.js` hỗ trợ validate `severity` và sinh mã `#ERR-YYYYMMDD-XXXX` (kèm hậu tố ngẫu nhiên chống trùng khi nhiều máy gửi cùng lúc).
  - [x] 2.3 Bổ sung trường chọn **Mức độ** (`Khẩn cấp`, `Cao`, `Trung bình`, `Thấp`) vào biểu mẫu trong `index.html` và style badge màu tương ứng trong `src/styles/main.css`.
  - [x] 2.4 Kết nối luồng submit trong `src/app.js`: khi bấm **"Tạo phiếu báo lỗi"**, lưu vào `localStorage` và tự động gọi `createTicketRemote()` đẩy lên Google Sheets; hiển thị rõ trạng thái đồng bộ (`Đã đồng bộ Google Sheets` hoặc `Lưu cục bộ — chưa đồng bộ`) trên hộp kết quả.
  - [x] 2.5 Cập nhật `src/utils/zaloFormatter.js` (thêm dòng `• Mức độ`) và `src/utils/excelExport.js` (xuất đủ 12 cột GĐ2) kèm cập nhật unit tests tương ứng.

- [x] 3.0 Xây dựng Tab "Tra cứu tiến độ" cho người báo lỗi
  - [x] 3.1 Mở rộng thanh điều hướng trong `index.html` lên 4 tab (`Gửi báo lỗi`, `Tra cứu tiến độ`, `Lịch sử cục bộ`, `Quản trị IT`) giữ nguyên phong cách InterGreat.
  - [x] 3.2 Tạo giao diện Tab **Tra cứu tiến độ** gồm ô nhập từ khóa (Mã `#ERR-...` hoặc Tên/Email học viên), nút **"Tra cứu"** và nút **"Làm mới"**.
  - [x] 3.3 Cài đặt logic tra cứu trong `src/app.js`: gọi `fetchTicketsRemote(query)` từ Google Sheets (hoặc thông báo rõ nếu chưa cấu hình Webhook), hiển thị trạng thái loading, kết quả rỗng và danh sách phiếu khớp.
  - [x] 3.4 Hiển thị thẻ kết quả tra cứu với badge trạng thái màu trực quan (`Chờ xử lý`, `Đang kiểm tra`, `Đã khắc phục`), **Mức độ**, **Người phụ trách IT** và **Ghi chú xử lý**.

- [x] 4.0 Xây dựng Tab "Quản trị IT" — Bảo vệ mã PIN, Cài đặt Webhook & Thống kê KPI
  - [x] 4.1 Tạo màn hình khóa PIN cho Tab **Quản trị IT** (mặc định PIN `1234`), lưu trạng thái đã mở khóa theo phiên trong `sessionStorage` và thêm nút **"Khóa lại"**.
  - [x] 4.2 Tạo khu vực **Cài đặt Webhook** (thu gọn được) cho phép IT dán/lưu Google Apps Script URL trực tiếp trên giao diện và bấm **"Kiểm tra kết nối"**.
  - [x] 4.3 Tạo `src/utils/adminStats.js` tính toán 4 thẻ KPI (**Tổng số lỗi**, **Khẩn cấp đang chờ**, **Đang xử lý**, **Đã khắc phục**) và phân bổ số lượng lỗi theo 4 bộ phận (`GV`, `EC`, `AC`, `B2B`).
  - [x] 4.4 Hiển thị 4 thẻ KPI (nổi bật màu đỏ cho **Khẩn cấp đang chờ**) và biểu đồ/thanh phân bổ 4 bộ phận trong Tab **Quản trị IT**, kèm unit test trong `src/utils/adminStats.test.js`.

- [x] 5.0 Xây dựng Chức năng Lọc, Phân công & Cập nhật tiến độ lên Google Sheets (Quản trị IT)
  - [x] 5.1 Thêm bộ lọc trên Tab **Quản trị IT**: tìm theo từ khóa, lọc theo **Trạng thái**, **Mức độ** và **Bộ phận**.
  - [x] 5.2 Hiển thị danh sách phiếu đồng bộ từ Google Sheets; trên mỗi phiếu cho phép IT nhập/chọn **Người phụ trách IT**, đổi **Trạng thái xử lý** (`Chờ xử lý` → `Đang kiểm tra` → `Đã khắc phục`) và nhập **Ghi chú xử lý**.
  - [x] 5.3 Gắn nút **"Lưu & Đồng bộ"** gọi `updateTicketRemote()` cập nhật ngược lên Google Sheets, hiển thị phản hồi thành công/lỗi và tự động tính lại các thẻ KPI.
  - [x] 5.4 Bổ sung nút **"Xuất Excel (.xlsx)"** ngay trong Tab **Quản trị IT** để Quản lý/IT tải toàn bộ dữ liệu tổng hợp từ Google Sheets bất cứ lúc nào.

- [x] 6.0 Kiểm thử toàn diện GĐ2, tối ưu Mobile-first (4 Tab) & cập nhật `README.md`
  - [x] 6.1 Tinh chỉnh CSS responsive cho thanh điều hướng 4 tab, lưới KPI 2x2 / 4x1 và bảng/thẻ Quản trị IT trên màn hình dọc từ `375px` đến desktop.
  - [x] 6.2 Chạy toàn bộ unit tests (`node --test src/utils/*.test.js`) và kiểm tra cú pháp toàn bộ module JS (`node --check`).
  - [x] 6.3 Cập nhật `README.md` với hướng dẫn từng bước tạo Google Sheets + deploy Google Apps Script Webhook, cấu hình mã PIN và kịch bản demo GĐ2.
