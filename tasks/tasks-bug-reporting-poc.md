## Relevant Files

- `index.html` - Trang chủ Static Web App chứa cấu trúc 2 tab (Gửi báo lỗi mới & Lịch sử cục bộ), form chuẩn hóa và modal kết quả.
- `src/styles/main.css` - Giao diện Mobile-first (375px+ đến desktop), style cho segmented buttons bộ phận, inline validation, toast/copy feedback và bảng lịch sử.
- `src/app.js` - Điểm khởi chạy ứng dụng, điều phối chuyển tab, gắn sự kiện form, tìm kiếm lịch sử và kết nối các module tiện ích.
- `src/utils/ticketUtils.js` - Logic validate 4 trường bắt buộc, nén/kiểm tra ảnh upload và sinh mã phiếu `#ERR-YYYYMMDD-XXX`.
- `src/utils/ticketUtils.test.js` - Unit tests cho logic validate form và sinh mã phiếu `#ERR`.
- `src/utils/storage.js` - Tầng lưu trữ `localStorage` với key `err_tickets_v1`, hỗ trợ đọc, thêm, xóa từng phiếu/toàn bộ và bắt lỗi `QuotaExceededError`.
- `src/utils/storage.test.js` - Unit tests cho các thao tác CRUD trên `localStorage` và xử lý tràn bộ nhớ.
- `src/utils/zaloFormatter.js` - Hàm tạo đoạn text mẫu gửi Zalo chuẩn từ dữ liệu phiếu và copy vào clipboard.
- `src/utils/zaloFormatter.test.js` - Unit tests kiểm tra định dạng text Zalo (có/không có mô tả thêm, bằng chứng link vs ảnh).
- `src/utils/excelExport.js` - Tích hợp SheetJS (`xlsx`) để xuất danh sách phiếu ra file `Bao-cao-loi-YYYYMMDD.xlsx` với 10 cột chuẩn tiếng Việt UTF-8.
- `src/utils/excelExport.test.js` - Unit tests kiểm tra ánh xạ dữ liệu 10 cột trước khi xuất Excel.

### Notes

- File này được tạo dựa trên [prd-bug-reporting-poc.md](file:///c:/Users/Admin/Desktop/Event%20App/tasks/prd-bug-reporting-poc.md) (đã bỏ qua bước `0.0 Create feature branch` theo yêu cầu người dùng).
- Có thể dùng thuần HTML/CSS/ES Modules (nhúng SheetJS qua CDN) hoặc khởi tạo bằng Vite nếu muốn bundle và chạy `npx vitest` / `npx jest` cho các file `*.test.js`.
- Đặt unit tests cạnh file mã nguồn tương ứng trong `src/utils/` để dễ bảo trì.

## Instructions for Completing Tasks

**IMPORTANT:** As you complete each task, you must check it off in this markdown file by changing `- [ ]` to `- [x]`. This helps track progress and ensures you don't skip any steps.

Example:
- `- [ ] 1.1 Read file` → `- [x] 1.1 Read file` (after completing)

Update the file after completing each sub-task, not just after completing an entire parent task.

## Tasks

- [x] 1.0 Thiết lập dự án Static Web App, thư viện SheetJS & tầng lưu trữ `localStorage`
  - [x] 1.1 Khởi tạo cấu trúc thư mục dự án (`index.html`, `src/styles/`, `src/utils/`, `src/app.js`) và nhúng thư viện SheetJS (`xlsx`) để hỗ trợ xuất `.xlsx` phía client.
  - [x] 1.2 Xây dựng khung layout 2 tab trong `index.html`: **Tab 1: Gửi báo lỗi mới** (mặc định) và **Tab 2: Lịch sử phiếu đã gửi (Cục bộ)**, đảm bảo không yêu cầu đăng nhập.
  - [x] 1.3 Thiết kế schema JSON chuẩn cho ticket (sẵn sàng cho GĐ2 Webhook/Apps Script): `id`, `department`, `studentInfo`, `errorUrl`, `evidenceType`, `evidenceLink`, `evidenceImageName`, `evidenceImageBase64`, `description`, `reporterName`, `status`, `createdAt`.
  - [x] 1.4 Tạo `src/utils/storage.js` với key `err_tickets_v1` để đọc danh sách, thêm phiếu mới, xóa 1 phiếu, xóa toàn bộ và xử lý ngoại lệ `QuotaExceededError`.
  - [x] 1.5 Viết unit test trong `src/utils/storage.test.js` cho các thao tác lưu/đọc/xóa và trường hợp `localStorage` bị đầy.

- [x] 2.0 Xây dựng Biểu mẫu báo lỗi chuẩn hóa 4 trường bắt buộc & sinh mã phiếu `#ERR` (Tab 1)
  - [x] 2.1 Tạo 4 trường bắt buộc có đánh dấu `*` đỏ trên form:
    - Bộ phận (`GV`, `EC`, `AC`, `B2B`) dạng segmented buttons/chips chạm nhanh.
    - Thông tin học viên (`studentInfo`: Tên / Mã HV / Lớp).
    - Link lỗi (`errorUrl`: URL bắt đầu bằng `http://` hoặc `https://`, kèm gợi ý cho trường hợp app mobile).
    - Bằng chứng (`evidence`): cho phép dán link ảnh/video **hoặc** upload file ảnh (`.png`, `.jpg`, `.jpeg`, `.webp`).
  - [x] 2.2 Thêm 2 trường tùy chọn: **Mô tả thêm** (`textarea`) và **Người báo lỗi** (`input` tên/nickname nội bộ).
  - [x] 2.3 Cài đặt xử lý ảnh upload trong `src/utils/ticketUtils.js`: kiểm tra định dạng hợp lệ, giới hạn/nén kích thước ảnh (≤ 1–2MB) trước khi chuyển sang Base64 để hiển thị preview và lưu `localStorage`.
  - [x] 2.4 Cài đặt inline validation tiếng Việt ngay dưới từng trường bắt buộc; chặn gửi form nếu thiếu 1 trong 4 trường hoặc bằng chứng rỗng cả link lẫn ảnh.
  - [x] 2.5 Viết hàm sinh mã phiếu tự động `#ERR-YYYYMMDD-XXX` (tăng dần 3 chữ số theo ngày hiện có trong `localStorage`), gán `createdAt` (ISO 8601) và `status = "Mới tiếp nhận"`.
  - [x] 2.6 Viết unit test trong `src/utils/ticketUtils.test.js` cho hàm validate 4 trường bắt buộc và hàm sinh mã `#ERR`.

- [x] 3.0 Xây dựng Kết quả tạo phiếu & tính năng Copy mẫu gửi nhanh Zalo
  - [x] 3.1 Tạo hộp kết quả (Result Card / Modal) hiển thị ngay sau khi bấm **"Tạo phiếu & Lấy mã"** thành công, làm nổi bật mã phiếu `#ERR-...`.
  - [x] 3.2 Tạo `src/utils/zaloFormatter.js` để xuất đoạn text mẫu gửi Zalo đúng cấu trúc (ẩn dòng `Mô tả thêm` nếu rỗng; hiển thị link hoặc `[Đã đính kèm ảnh: ten_file.png]` cho phần bằng chứng; định dạng thời gian `DD/MM/YYYY HH:mm`).
  - [x] 3.3 Gắn nút **"Copy mẫu gửi Zalo"** dùng `navigator.clipboard.writeText()`, đổi trạng thái nút thành `"Đã copy!"` trong 2 giây (kèm fallback nếu trình duyệt chặn clipboard).
  - [x] 3.4 Gắn nút **"Tạo phiếu mới"** để đóng hộp kết quả và reset toàn bộ form về trạng thái ban đầu.
  - [x] 3.5 Viết unit test trong `src/utils/zaloFormatter.test.js` kiểm tra đầy đủ các trường hợp có/không có mô tả thêm, bằng chứng dạng link và dạng ảnh cục bộ.

- [x] 4.0 Xây dựng Tab Lịch sử phiếu cục bộ & Xuất file Excel (`.xlsx`)
  - [x] 4.1 Hiển thị danh sách phiếu đã lưu trong `localStorage` ở Tab 2 (sắp xếp mới nhất lên đầu), kèm dòng lưu ý về dữ liệu cục bộ GĐ1.
  - [x] 4.2 Thêm thanh tìm kiếm/lọc nhanh theo **Mã phiếu (`#ERR`)**, **Bộ phận**, hoặc **Thông tin học viên**.
  - [x] 4.3 Thêm các thao tác trên từng dòng phiếu: xem preview ảnh đính kèm (nếu có), **"Copy lại mẫu Zalo"**, và **"Xóa phiếu"** (có hộp thoại xác nhận) + nút **"Xóa toàn bộ lịch sử cục bộ"**.
  - [x] 4.4 Tạo `src/utils/excelExport.js` dùng SheetJS để xuất file `Bao-cao-loi-YYYYMMDD.xlsx` với 1 sheet tên `DanhSachLoi` và đúng 10 cột: `STT`, `Mã phiếu`, `Thời gian tạo`, `Bộ phận`, `Người báo`, `Thông tin học viên`, `Link lỗi`, `Bằng chứng (Link/Tên file)`, `Mô tả thêm`, `Trạng thái`.
  - [x] 4.5 Vô hiệu hóa nút **"Xuất Excel (.xlsx)"** (hoặc hiện thông báo `"Chưa có dữ liệu để xuất"`) khi danh sách lịch sử trống.
  - [x] 4.6 Viết unit test trong `src/utils/excelExport.test.js` để kiểm tra cấu trúc 10 cột và dữ liệu đầu ra trước khi ghi file `.xlsx`.

- [x] 5.0 Tối ưu giao diện Mobile-first, xử lý giới hạn bộ nhớ & kiểm thử tổng thể
  - [x] 5.1 Kiểm tra và tinh chỉnh CSS responsive trên màn hình dọc từ `375px` (webview Zalo trên điện thoại) đến desktop (`1280px+`).
  - [x] 5.2 Kiểm tra thông báo lỗi thân thiện khi `localStorage` đầy (`QuotaExceededError`), gợi ý người dùng dán link Google Drive hoặc xuất & xóa bớt lịch sử cũ.
  - [x] 5.3 Chạy toàn bộ unit tests và kiểm thử thủ công end-to-end: gửi phiếu -> copy Zalo -> kiểm tra Tab Lịch sử -> xuất file `.xlsx` và mở kiểm tra font tiếng Việt trên Excel/Google Sheets.
- [x] 6.0 Hoàn thiện tài liệu & hướng dẫn demo trong `README.md`
  - [x] 6.1 Viết hướng dẫn chạy demo cục bộ, kịch bản test từng bước và lệnh chạy unit tests vào `README.md`.
