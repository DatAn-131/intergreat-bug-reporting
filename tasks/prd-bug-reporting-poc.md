# PRD: Hệ thống Báo lỗi Chuẩn hóa — Giai đoạn 1 (POC Dùng thử)

## 1. Giới thiệu & Tổng quan (Introduction/Overview)

Hiện tại, các bộ phận vận hành (**GV** - Giáo viên, **EC** - Tư vấn tuyển sinh, **AC** - Chăm sóc học viên, **B2B** - Đối tác doanh nghiệp) đang báo lỗi hệ thống một cách rời rạc qua tin nhắn cá nhân hoặc tổng hợp thủ công bằng file Excel. Cách làm này dẫn đến tình trạng trôi tin nhắn, thiếu thông tin đầu vào quan trọng (link lỗi, thông tin học viên, bằng chứng), khiến đội ngũ IT mất nhiều thời gian xác minh lại và quản lý không có dữ liệu thống kê nhất quán.

**Mục tiêu của Giai đoạn 1 (POC):** Xây dựng một ứng dụng web tĩnh (Static Web App) đơn giản, mở link là dùng được ngay (không cần đăng nhập) cho phép nhân sự vận hành nhập báo lỗi theo biểu mẫu chuẩn hóa gồm 4 thông tin bắt buộc. Hệ thống tự động cấp mã phiếu (`#ERR`), tạo mẫu tin nhắn chuẩn để copy gửi nhanh vào nhóm Zalo, lưu lịch sử cục bộ trên trình duyệt (`localStorage`) và cho phép xuất danh sách phiếu ra file Excel (`.xlsx`) phục vụ tổng hợp thủ công trong giai đoạn thử nghiệm.

---

## 2. Mục tiêu cụ thể (Goals)

1. **Chuẩn hóa 100% đầu vào báo lỗi:** Đảm bảo mọi phiếu lỗi được gửi đi đều có đủ 4 trường thông tin bắt buộc (Bộ phận, Thông tin học viên, Link lỗi, Bằng chứng) trước khi tạo mã phiếu.
2. **Giảm thời gian soạn tin nhắn báo lỗi:** Người dùng mất dưới 60 giây để điền form, nhận mã phiếu `#ERR` và copy mẫu báo lỗi chuẩn gửi lên Zalo.
3. **Loại bỏ việc nhập liệu Excel thủ công từ tin nhắn rời rạc:** Cho phép trích xuất toàn bộ phiếu đã tạo trên trình duyệt ra file `.xlsx` đúng định dạng chỉ với 1 cú nhấp chuột.
4. **Sẵn sàng mở rộng cho Giai đoạn 2:** Cấu trúc dữ liệu JSON của phiếu lỗi được thiết kế sạch sẽ, tương thích để kết nối với Google Apps Script / Webhook ở GĐ2 mà không cần đập đi xây lại.

---

## 3. User Stories

- **US-01 (Người báo lỗi - GV/EC/AC/B2B):** Là nhân sự vận hành, tôi muốn mở web và điền ngay 4 thông tin bắt buộc mà không cần đăng nhập, để kịp thời báo lỗi khi đang xử lý ca học/học viên.
- **US-02 (Người báo lỗi):** Sau khi gửi form, tôi muốn hệ thống tự động cấp một mã phiếu duy nhất (ví dụ `#ERR-20261208-001`) và tạo sẵn đoạn văn bản tóm tắt, để tôi bấm "Copy gửi Zalo" và dán ngay vào nhóm hỗ trợ.
- **US-03 (Người báo lỗi):** Tôi muốn xem lại danh sách các phiếu lỗi mình đã tạo trên thiết bị hiện tại và tìm kiếm theo mã `#ERR` hoặc tên học viên, để đối chiếu khi IT hỏi lại.
- **US-04 (Người báo lỗi / Quản lý dùng thử):** Tôi muốn bấm nút "Xuất Excel (.xlsx)" để tải về toàn bộ danh sách phiếu lỗi đã lưu cục bộ dưới dạng bảng tính chuẩn, phục vụ báo cáo cuối ngày/tuần trong giai đoạn chưa đồng bộ tự động.

---

## 4. Yêu cầu chức năng (Functional Requirements)

### 4.1. Truy cập & Giao diện chính
1. Hệ thống **không yêu cầu đăng nhập** đối với Người báo lỗi; người dùng truy cập trực tiếp vào trang chủ là thấy ngay biểu mẫu báo lỗi.
2. Giao diện cần hiển thị rõ 2 khu vực chính (hoặc 2 tab):
   - **Tab 1: Gửi báo lỗi mới** (mặc định khi mở trang).
   - **Tab 2: Lịch sử phiếu đã gửi (Cục bộ)** kèm nút xuất Excel.

### 4.2. Biểu mẫu báo lỗi chuẩn hóa (4 trường bắt buộc)
3. Form phải có **4 trường bắt buộc (`required`)** sau, hiển thị dấu `*` đỏ và thông báo lỗi tiếng Việt rõ ràng nếu người dùng bỏ trống khi bấm gửi:
   - **Trường 1 — Bộ phận (`department`):** Danh sách chọn (Dropdown hoặc Radio buttons) gồm đúng 4 giá trị: `GV`, `EC`, `AC`, `B2B`.
   - **Trường 2 — Thông tin học viên (`studentInfo`):** Ô nhập văn bản (Text input) cho phép nhập Tên học viên / Mã HV / Lớp học (ví dụ: `Nguyễn Văn A - HV1024 - Lớp IELTS 5.5`).
   - **Trường 3 — Link lỗi (`errorUrl`):** Ô nhập đường dẫn URL nơi xảy ra lỗi (kiểm tra định dạng URL hợp lệ bắt đầu bằng `http://` hoặc `https://`, hoặc cho phép mô tả màn hình nếu là app mobile kèm gợi ý rõ ràng).
   - **Trường 4 — Bằng chứng (`evidence`):** Hỗ trợ **1 trong 2 cách** (hoặc cả hai), bắt buộc phải có ít nhất 1 dữ liệu hợp lệ mới cho phép gửi:
     - **Cách A:** Dán link ảnh/video (Google Drive, Lightshot, Imgur, v.v.).
     - **Cách B:** Tải ảnh chụp màn hình từ máy/điện thoại lên (chấp nhận `.png`, `.jpg`, `.jpeg`, `.webp`; dung lượng tối đa gợi ý `2MB`/ảnh để không tràn `localStorage`).
4. Form có thêm **trường tùy chọn (`optional`)**:
   - **Mô tả thêm (`description`):** Ô nhập nhiều dòng (Textarea) để nhân sự ghi chú thêm ngữ cảnh hoặc các bước tái hiện lỗi (không bắt buộc).
   - **Người báo lỗi (`reporterName` - tùy chọn):** Ô nhập tên/nickname nội bộ để tiện xưng hô trong mẫu Zalo (nếu để trống thì mẫu Zalo hiển thị `Ẩn danh` hoặc bỏ qua dòng).

### 4.3. Tự động cấp mã phiếu (`#ERR`) & Lưu trữ cục bộ
5. Khi người dùng bấm nút **"Tạo phiếu & Lấy mã"**, hệ thống phải:
   - Kiểm tra hợp lệ toàn bộ 4 trường bắt buộc.
   - Tự động sinh mã phiếu theo định dạng chuẩn: `#ERR-YYYYMMDD-XXX` (trong đó `YYYYMMDD` là ngày hiện tại, `XXX` là số thứ tự tăng dần 3 chữ số trong ngày dựa trên danh sách hiện có trong `localStorage`, ví dụ `#ERR-20261208-001`; hoặc kèm chuỗi ngẫu nhiên ngắn 3 ký tự nếu cần tránh trùng khi xuất nhiều máy như `#ERR-20261208-A1B`).
   - Lưu phiếu vào `localStorage` của trình duyệt với đầy đủ dấu thời gian tạo (`createdAt` theo chuẩn ISO 8601) và trạng thái mặc định là `Mới tiếp nhận`.

### 4.4. Xuất mẫu gửi nhanh Zalo
6. Ngay sau khi tạo phiếu thành công, hệ thống hiển thị hộp kết quả (Result Card / Modal) chứa:
   - Mã phiếu nổi bật (ví dụ `#ERR-20261208-001`).
   - Khung xem trước (Preview) đoạn văn bản mẫu gửi Zalo theo cấu trúc cố định:
     ```text
     [BÁO LỖI HỆ THỐNG] #ERR-20261208-001
     • Bộ phận: EC
     • Học viên: Nguyễn Văn A - HV1024
     • Link lỗi: https://...
     • Bằng chứng: https://... (hoặc [Đã đính kèm ảnh: ten_file.png])
     • Mô tả thêm: ... (chỉ hiển thị nếu có nhập)
     • Thời gian: 08/12/2026 09:35
     ```
   - Nút **"Copy mẫu gửi Zalo"** sử dụng `navigator.clipboard.writeText()`. Khi bấm phải có phản hồi trực quan (ví dụ đổi chữ nút thành `"Đã copy!"` trong 2 giây).
   - Nút **"Tạo phiếu mới"** để reset form về trạng thái ban đầu.

### 4.5. Lịch sử cục bộ & Xuất file Excel (`.xlsx`)
7. Ở **Tab 2 (Lịch sử phiếu đã gửi)**:
   - Hiển thị bảng/danh sách các phiếu đã lưu trong `localStorage` (sắp xếp mới nhất lên đầu).
   - Cho phép tìm kiếm nhanh theo **Mã phiếu (`#ERR`)**, **Bộ phận**, hoặc **Thông tin học viên**.
   - Có nút **"Copy lại mẫu Zalo"** cho từng dòng phiếu cũ.
   - Có nút **"Xóa phiếu"** (có hộp thoại xác nhận) và **"Xóa toàn bộ lịch sử cục bộ"** (kèm cảnh báo rõ).
8. Nút **"Xuất Excel (.xlsx)"**:
   - Tạo và tải xuống file Excel đặt tên theo mẫu `Bao-cao-loi-YYYYMMDD.xlsx`.
   - File `.xlsx` gồm 1 sheet tên `DanhSachLoi` với các cột chuẩn hóa:
     `STT` | `Mã phiếu` | `Thời gian tạo` | `Bộ phận` | `Người báo` | `Thông tin học viên` | `Link lỗi` | `Bằng chứng (Link/Tên file)` | `Mô tả thêm` | `Trạng thái`
   - Nếu người dùng không có phiếu nào trong lịch sử, nút Xuất Excel sẽ bị vô hiệu hóa (disabled) hoặc thông báo `"Chưa có dữ liệu để xuất"`.

---

## 5. Ngoài phạm vi (Non-Goals / Out of Scope for GĐ1)

Các tính năng sau **không** nằm trong GĐ1 và sẽ được thực hiện ở GĐ2–GĐ4:
- **Không** đồng bộ dữ liệu tự động theo thời gian thực lên Google Sheets / Excel chung qua Webhook hay Google Apps Script (thuộc GĐ2).
- **Không** xây dựng trang quản trị cập nhật trạng thái/mức độ ưu tiên/ghi chú nguyên nhân cho IT Support và Dashboard thống kê cho Quản lý vận hành (thuộc GĐ2; khi xây dựng ở GĐ2 sẽ bảo vệ bằng mã PIN/mật khẩu đơn giản).
- **Không** lưu trữ file ảnh lên Cloud Server/Google Drive (ở GĐ1 ảnh upload chỉ lưu tạm dạng Base64 trong `localStorage` để xem lại cục bộ và ghi tên file vào Excel/Zalo).
- **Không** tích hợp triển khai tự động, tạo QR Code (thuộc GĐ3) hay bot cảnh báo Zalo/Lark, đánh giá CSAT, gợi ý FAQ (thuộc GĐ4).

---

## 6. Lưu ý thiết kế giao diện (Design Considerations)

- **Mobile-first & Responsive:** Nhân sự vận hành (đặc biệt GV, EC) thường mở link từ điện thoại qua Zalo. Form cần hiển thị gọn gàng trên màn hình dọc (375px trở lên) lẫn desktop.
- **Trải nghiệm nhập liệu nhanh:** Sử dụng nút chọn nhanh (Segmented buttons / Chips) cho 4 bộ phận `GV`, `EC`, `AC`, `B2B` để giảm số lần chạm thay vì dropdown nhỏ.
- **Phản hồi rõ ràng:** Hiển thị thông báo lỗi ngay dưới từng ô nhập liệu (inline validation) thay vì chỉ hiện `alert()` mặc định của trình duyệt.
- **Thông báo giới hạn cục bộ:** Hiển thị một dòng ghi chú nhỏ ở Tab Lịch sử: *"Dữ liệu GĐ1 được lưu tạm trên trình duyệt này. Vui lòng xuất file Excel định kỳ để lưu trữ."*

---

## 7. Lưu ý kỹ thuật (Technical Considerations)

- **Kiến trúc tĩnh (Static Frontend):** Xây dựng bằng **HTML/CSS/JavaScript thuần** hoặc **React + Vite** (build ra file tĩnh `dist/`), không cần backend riêng để dễ dàng triển khai lên GitHub Pages hoặc Netlify ở GĐ3.
- **Thư viện xuất Excel:** Sử dụng thư viện **SheetJS (`xlsx`)** chạy phía client (qua CDN hoặc npm package) để tạo file `.xlsx` thực sự (hỗ trợ tiếng Việt có dấu UTF-8 chuẩn, tránh lỗi font như file `.csv`).
- **Lưu trữ `localStorage`:**
  - Dùng key cố định, ví dụ `err_tickets_v1`.
  - Lưu ý dung lượng `localStorage` của trình duyệt thường giới hạn khoảng **5MB**. Nếu người dùng upload ảnh trực tiếp, cần nén hoặc giới hạn kích thước ảnh (ví dụ resize/compress canvas hoặc giới hạn file đầu vào ≤ 1–2MB) và bắt lỗi `QuotaExceededError` với thông báo thân thiện (khuyên người dùng dán link Google Drive/ảnh hoặc xuất & dọn bớt lịch sử cũ).
- **Cấu trúc dữ liệu chuẩn bị cho GĐ2:** Mỗi ticket nên tuân theo cấu trúc JSON thống nhất:
  ```json
  {
    "id": "#ERR-20261208-001",
    "department": "EC",
    "studentInfo": "Nguyễn Văn A - HV1024",
    "errorUrl": "https://lms.example.com/lesson/12",
    "evidenceType": "link", // "link" | "image" | "both"
    "evidenceLink": "https://drive.google.com/...",
    "evidenceImageName": "",
    "evidenceImageBase64": "",
    "description": "Học viên bấm nộp bài bị trắng trang",
    "reporterName": "Lan EC",
    "status": "Mới tiếp nhận",
    "createdAt": "2026-12-08T09:35:00.000Z"
  }
  ```

---

## 8. Chỉ số đo lường thành công (Success Metrics)

- **Tỷ lệ phiếu đạt chuẩn:** 100% phiếu tạo ra từ web app có đủ 4 thông tin bắt buộc.
- **Thời gian thao tác:** Nhân sự thử nghiệm điền xong form và copy được mẫu Zalo trong dưới 60 giây.
- **Tính chính xác của file xuất:** File `.xlsx` tải về mở được trên cả Microsoft Excel và Google Sheets mà không bị lỗi font tiếng Việt, đủ 10 cột dữ liệu đúng với nội dung đã nhập.
- **Tỷ lệ áp dụng thử nghiệm (POC):** Thu thập được phản hồi tích cực từ đại diện 4 bộ phận (GV, EC, AC, B2B) và team IT trước khi bước vào GĐ2.

---

## 9. Câu hỏi mở (Open Questions)

1. Quy ước sinh mã `#ERR-YYYYMMDD-XXX`: Ở GĐ1 dùng trên nhiều máy độc lập (chưa có server cấp số thứ tự chung), có cần dùng 3–4 ký tự ngẫu nhiên ở cuối (ví dụ `#ERR-20261208-K9P`) để tránh 2 nhân viên khác nhau cùng tạo ra mã `#ERR-20261208-001` khi gửi lên nhóm Zalo không?
2. Khi người dùng chọn upload ảnh cục bộ thay vì dán link, trong mẫu text gửi Zalo người dùng muốn ghi chú thế nào (vì Zalo text copy không tự đính kèm file ảnh được, người dùng sẽ phải gửi kèm ảnh thủ công trong chat)?
