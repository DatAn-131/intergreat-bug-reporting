# PRD: Hệ thống Báo lỗi Chuẩn hóa — Giai đoạn 2 (Real-time Sync, Quản trị IT & Tra cứu)

## 1. Giới thiệu & Tổng quan (Introduction/Overview)

Ở **Giai đoạn 1 (POC)**, ứng dụng web tĩnh đã giải quyết được việc chuẩn hóa 4 trường thông tin đầu vào, tự động cấp mã `#ERR`, tạo mẫu gửi Zalo và xuất file Excel (`.xlsx`) cục bộ trên trình duyệt (`localStorage`). Tuy nhiên, dữ liệu vẫn nằm phân tán trên từng thiết bị cá nhân, team IT chưa có giao diện tập trung để tiếp nhận/cập nhật tiến độ, và người báo lỗi chưa thể tự tra cứu trạng thái xử lý.

**Mục tiêu của Giai đoạn 2:** Nâng cấp ứng dụng hiện tại (giữ nguyên bộ nhận diện InterGreat Education Group và các tính năng GĐ1) thành hệ thống **đồng bộ thời gian thực (Real-time Sync)** qua **Google Apps Script Webhook**, bổ sung **Tab Tra cứu tiến độ** cho nhân sự vận hành và **Tab Quản trị IT (Dashboard + Cập nhật phiếu)** được bảo vệ bằng mã PIN.

---

## 2. Mục tiêu cụ thể (Goals)

1. **Đồng bộ dữ liệu tập trung 100%:** Mọi phiếu lỗi gửi từ GV, EC, AC, B2B đều được tự động đẩy thành 1 dòng mới vào Google Sheets chung ngay khi bấm `"Tạo phiếu báo lỗi"`.
2. **Minh bạch tiến độ xử lý:** Nhân sự báo lỗi có thể tự tra cứu trạng thái phiếu (`Chờ xử lý` → `Đang kiểm tra` → `Đã khắc phục`), tên kỹ thuật viên phụ trách và ghi chú xử lý mà không cần nhắn hỏi thủ công.
3. **Trang quản trị & thống kê trực tiếp cho IT/Quản lý:** Cung cấp KPI tổng quan theo thời gian thực (bao gồm số lỗi **Khẩn cấp** đang chờ và phân bổ theo 4 bộ phận `GV`, `EC`, `AC`, `B2B`), cho phép IT phân công và cập nhật trạng thái đồng bộ ngược lên Google Sheets.
4. **An toàn dữ liệu (Offline Fallback):** Nếu mạng mất kết nối hoặc Webhook chưa cấu hình, phiếu vẫn được lưu tạm vào `localStorage` và hiển thị trạng thái chờ đồng bộ để không mất dữ liệu của người dùng.

---

## 3. User Stories

- **US-01 (Người báo lỗi - GV/EC/AC/B2B):** Khi gửi phiếu báo lỗi, tôi muốn chọn thêm **Mức độ lỗi** (ví dụ: *Khẩn cấp, Cao, Trung bình, Thấp*) để IT ưu tiên xử lý các ca ảnh hưởng trực tiếp đến lớp học/học viên, đồng thời phiếu tự động lưu lên Google Sheets chung mà tôi vẫn copy được mẫu Zalo như trước.
- **US-02 (Người báo lỗi):** Tôi muốn vào tab **Tra cứu tiến độ**, nhập mã `#ERR-...` hoặc tên/email học viên để biết ngay IT đã nhận phiếu chưa, ai đang xử lý và nguyên nhân/kết quả ra sao.
- **US-03 (Kỹ thuật viên IT Support):** Tôi muốn vào tab **Quản trị IT** (nhập mã PIN để mở khóa), xem ngay các thẻ KPI (đặc biệt số lỗi Khẩn cấp đang chờ), lọc phiếu theo trạng thái/bộ phận/mức độ, gán tên mình vào cột phụ trách, đổi trạng thái sang `Đang kiểm tra` / `Đã khắc phục`, ghi chú nguyên nhân và lưu đồng bộ lên Google Sheets.
- **US-04 (Quản lý vận hành / IT Lead):** Tôi muốn xem phân bổ số lượng lỗi theo 4 bộ phận (`GV`, `EC`, `AC`, `B2B`) ngay trên Dashboard Quản trị IT và tải về file Excel (`.xlsx`) tổng hợp toàn bộ dữ liệu bất cứ lúc nào.

---

## 4. Yêu cầu chức năng (Functional Requirements)

### 4.1. Nâng cấp Biểu mẫu gửi lỗi (Tab 1: Gửi báo lỗi mới)
1. Bổ sung trường **Mức độ (`severity`)** vào biểu mẫu hiện tại (bắt buộc hoặc mặc định `Trung bình`), gồm 4 mức:
   - `Khẩn cấp` (hiển thị badge/màu đỏ `#dc2626`)
   - `Cao` (hiển thị badge/màu cam `#d97706`)
   - `Trung bình` (hiển thị badge/màu xanh ngọc `#43B89C` hoặc trung tính)
   - `Thấp` (hiển thị badge/màu xám `#66676D`)
2. Giữ nguyên 4 trường bắt buộc GĐ1 (`Bộ phận`, `User gặp lỗi / Thông tin học viên`, `Link lỗi`, `Bằng chứng`) và 2 trường tùy chọn (`Mô tả thêm`, `Người báo lỗi`).
3. Khi bấm **"Tạo phiếu báo lỗi"**:
   - Sinh mã `#ERR-YYYYMMDD-XXX` (hoặc kèm hậu tố ngắn chống trùng khi nhiều máy gửi đồng thời, xem Mục 7).
   - Gán `status = "Chờ xử lý"`, `assignee = ""`, `resolutionNote = ""`.
   - Gửi HTTP POST tới **Google Apps Script Webhook** để ghi 1 dòng mới vào Google Sheets chung.
   - Hiển thị hộp kết quả kèm trạng thái đồng bộ (`Đã đồng bộ Google Sheets` hoặc `Lưu cục bộ — chưa đồng bộ` nếu lỗi mạng/chưa cấu hình Webhook), giữ nguyên nút **"Copy mẫu gửi Zalo"**.

### 4.2. Đồng bộ Google Sheets thời gian thực (Real-time Sync)
4. Hỗ trợ cấu hình **Google Apps Script Webhook URL** thông qua file cấu hình (`src/config.js`) **và** cho phép chỉnh sửa/kiểm tra kết nối trực tiếp trong phần Cài đặt của tab **Quản trị IT** (lưu override vào `localStorage`).
5. Cấu trúc **12 cột chuẩn** trên Google Sheets (Sheet tổng hợp):
   `Mã phiếu` | `Thời gian` | `Bộ phận` | `Người báo` | `User gặp lỗi` | `Mức độ` | `Link lỗi` | `Mô tả` | `Link Google Drive/Ảnh đính kèm` | `Trạng thái xử lý` | `Người phụ trách IT` | `Ghi chú xử lý`
6. Giữ nguyên tính năng **Xuất file Excel (`.xlsx`)** tải về máy bất cứ lúc nào (cập nhật xuất từ danh sách đã đồng bộ khi đang ở chế độ kết nối Sheets, hoặc từ dữ liệu cục bộ nếu offline).

### 4.3. Tab "Tra cứu tiến độ" (cho Người báo lỗi)
7. Thêm tab mới **Tra cứu tiến độ** trên thanh điều hướng chính (không yêu cầu đăng nhập/PIN).
8. Cho phép nhập **Mã phiếu (`#ERR-...`)** hoặc **Tên / Email học viên (`User gặp lỗi`)** để tra cứu:
   - Gọi API `GET` tới Apps Script Webhook để lấy dữ liệu mới nhất từ Google Sheets (có nút **"Làm mới"** và hiển thị trạng thái tải).
   - Hiển thị danh sách kết quả khớp gồm: Mã phiếu, Thời gian gửi, Bộ phận, Mức độ, User gặp lỗi, **Trạng thái xử lý** (badge màu trực quan), **Người phụ trách IT**, và **Ghi chú xử lý** từ IT.
   - Nếu không tìm thấy hoặc chưa nhập từ khóa, hiển thị hướng dẫn rõ ràng.

### 4.4. Tab "Quản trị IT" (Admin Dashboard — Bảo vệ bằng mã PIN)
9. Thêm tab **Quản trị IT** trên thanh điều hướng:
   - Khi chưa xác thực trong phiên làm việc (`sessionStorage`), hiển thị màn hình khóa yêu cầu nhập **mã PIN** (mặc định: `1234`, cấu hình được trong `src/config.js`).
   - Nhập đúng PIN mới mở khóa nội dung Dashboard; có nút **"Khóa lại"** để đăng xuất phiên quản trị.
10. **Khu vực Thống kê trực tiếp (KPI Cards & Phân bổ bộ phận):**
    - 4 thẻ KPI chính:
      - **Tổng số lỗi**
      - **Khẩn cấp đang chờ** (`Mức độ = Khẩn cấp` và `Trạng thái = Chờ xử lý`, làm nổi bật màu đỏ)
      - **Đang xử lý** (`Trạng thái = Đang kiểm tra`)
      - **Đã khắc phục** (`Trạng thái = Đã khắc phục`)
    - Bảng/Thanh phân bổ số lượng lỗi theo **4 bộ phận** (`GV`, `EC`, `AC`, `B2B`).
11. **Danh sách & Xử lý phiếu cho IT:**
    - Bộ lọc nhanh theo: Từ khóa (`#ERR`, học viên, người báo), **Trạng thái** (`Chờ xử lý`, `Đang kiểm tra`, `Đã khắc phục`), **Mức độ** (`Khẩn cấp`, `Cao`, `Trung bình`, `Thấp`), và **Bộ phận** (`GV`, `EC`, `AC`, `B2B`).
    - Trên mỗi phiếu, IT có thể:
      - Chọn/nhập **Người phụ trách IT** (ví dụ danh sách gợi ý hoặc ô nhập tên kỹ thuật viên).
      - Chuyển **Trạng thái xử lý**: `Chờ xử lý` → `Đang kiểm tra` → `Đã khắc phục`.
      - Nhập **Ghi chú xử lý / Nguyên nhân**.
      - Bấm **"Lưu & Đồng bộ"** để gửi yêu cầu cập nhật lên Google Apps Script Webhook (cập nhật đúng dòng có `Mã phiếu` tương ứng trên Google Sheets) và tự động cập nhật lại các thẻ KPI.

---

## 5. Ngoài phạm vi (Non-Goals / Out of Scope for GĐ2)

- **Không** triển khai hệ thống tài khoản đăng nhập SSO / phân quyền User-Password phức tạp (chỉ dùng mã PIN cho tab Quản trị IT theo đúng thiết kế GĐ2).
- **Không** tự động upload file ảnh nhị phân lên Google Drive trong GĐ2 nếu Apps Script chỉ nhận JSON text (trừ khi cấu hình thêm DriveApp ở Apps Script — mặc định GĐ2 ghi link ảnh hoặc ghi chú ảnh đính kèm; việc lưu Base64 lớn cần giới hạn để không quá tải payload Webhook).
- **Không** bao gồm triển khai public domain/QR Code (thuộc GĐ3) và bot cảnh báo tự động Zalo/Lark, đánh giá CSAT, gợi ý FAQ (thuộc GĐ4).

---

## 6. Lưu ý thiết kế giao diện (Design Considerations)

- **Giữ nguyên bộ nhận diện InterGreat Education Group:** Logo SVG ở Header, màu chủ đạo `#43B89C` (hover `#359B82`, nền nhạt `#EBF8F5`), chữ `#66676D` / `#4A4B50`, viền `#9899A6`, nền `#F4F6F7`, Footer chuẩn.
- **Màu sắc trạng thái & mức độ (Semantic Colors):**
  - Mức độ `Khẩn cấp` / Lỗi: Đỏ (`#dc2626`, nền `#fef2f2`).
  - Mức độ `Cao` / Trạng thái `Chờ xử lý` hoặc `Đang kiểm tra`: Cam/Vàng (`#d97706`, nền `#fffbeb`).
  - Trạng thái `Đã khắc phục` / Nút `Xuất Excel (.xlsx)` / Đã đồng bộ: Xanh lá (`#16a34a`, nền `#f0fdf4`).
- **Thanh điều hướng 4 Tab gọn gàng trên Mobile & Desktop:**
  1. `Gửi báo lỗi`
  2. `Tra cứu tiến độ`
  3. `Lịch sử cục bộ`
  4. `Quản trị IT` (kèm biểu tượng ổ khóa nhỏ khi chưa mở PIN)

---

## 7. Lưu ý kỹ thuật (Technical Considerations)

- **Kiến trúc Google Apps Script (Backend không máy chủ):**
  - Cung cấp sẵn 1 file mẫu `docs/google-apps-script.js` (hoặc hướng dẫn chi tiết trong `README.md`) để team IT dán vào Google Sheets → Extensions → Apps Script → Deploy Web App (`Anyone` can access).
  - **`doGet(e)`:** Hỗ trợ lấy toàn bộ danh sách phiếu (cho Quản trị IT) hoặc lọc theo query `q` (cho Tra cứu tiến độ), trả về JSON.
  - **`doPost(e)`:** Nhận JSON payload với trường `action`:
    - `action: "create"`: Thêm 1 dòng mới (12 cột) vào cuối Sheet.
    - `action: "update"`: Tìm dòng theo `id` (`Mã phiếu`) và cập nhật 3 cột `Trạng thái xử lý`, `Người phụ trách IT`, `Ghi chú xử lý`.
- **Tránh trùng mã `#ERR` khi nhiều người gửi cùng lúc:**
  - Ở GĐ1 dùng số thứ tự cục bộ (`-001`), sang GĐ2 khi nhiều máy gửi độc lập cùng ngày, nên sinh mã theo dạng `#ERR-YYYYMMDD-XXXX` (4 ký tự chữ+số ngẫu nhiên viết hoa, ví dụ `#ERR-20261208-K7M2`) hoặc để Apps Script cấp/kiểm tra trùng để đảm bảo duy nhất 100% trên Google Sheets.
- **Tương thích ngược dữ liệu GĐ1 (`err_tickets_v1`):**
  - Các phiếu cũ trong `localStorage` chưa có `severity`, `assignee`, `resolutionNote` sẽ được `normalizeTicket()` tự điền giá trị mặc định (`severity: "Trung bình"`, `status: "Chờ xử lý"` nếu đang là `"Mới tiếp nhận"`, `assignee: ""`, `resolutionNote: ""`) để không lỗi giao diện.
- **Bảo mật mức POC cho mã PIN:**
  - PIN mặc định `1234` kiểm tra phía client (lưu trạng thái đã mở khóa trong `sessionStorage` theo tab trình duyệt). Khi cần bảo mật cao hơn ở bước sau có thể xác thực PIN ngay trong Apps Script `doPost`/`doGet`.

---

## 8. Chỉ số đo lường thành công (Success Metrics)

- **Tỷ lệ đồng bộ thành công:** 100% phiếu hợp lệ được đẩy lên Google Sheets trong dưới 3 giây sau khi bấm gửi (khi có kết nối mạng).
- **Thời gian cập nhật trạng thái của IT:** Kỹ thuật viên cập nhật người phụ trách + trạng thái + ghi chú xong trong dưới 20 giây ngay trên tab Quản trị IT.
- **Tự phục vụ tra cứu:** Người báo lỗi tra cứu được đúng phiếu của mình qua mã `#ERR` hoặc tên học viên mà không cần nhắn hỏi riêng IT.
- **Không gãy tính năng GĐ1:** Copy mẫu Zalo và Xuất file `.xlsx` vẫn hoạt động chính xác với đủ dữ liệu mới (bao gồm Mức độ, Người phụ trách IT, Ghi chú xử lý).

---

## 9. Câu hỏi mở (Open Questions)

1. Khi chuyển sang GĐ2, anh có muốn **tự động upload ảnh chụp màn hình** lên một thư mục Google Drive chung thông qua Apps Script (để cột `Link Google Drive/Ảnh đính kèm` trên Sheets có sẵn link xem ảnh trực tiếp), hay giữ cơ chế ghi link người dùng dán + tên file ảnh?
2. Danh sách **Người phụ trách IT** trong tab Quản trị IT nên để ô nhập text tự do hay cấu hình sẵn danh sách tên kỹ thuật viên (Dropdown) để chọn nhanh?
3. Nút **Xuất Excel (`.xlsx`)** ở GĐ2 nên xuất dữ liệu đang hiển thị từ **Google Sheets tổng hợp** (khi ở Quản trị IT) hay vẫn giữ xuất ở cả Tab Lịch sử cục bộ?
