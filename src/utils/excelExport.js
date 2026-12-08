import { formatDateTimeVN } from './zaloFormatter.js';
import { formatDateKey } from './ticketUtils.js';

export const EXCEL_SHEET_NAME = 'DanhSachLoi';

export const EXCEL_HEADERS = [
  'Mã phiếu',
  'Thời gian',
  'Bộ phận',
  'Người báo',
  'User gặp lỗi',
  'Mức độ',
  'Link lỗi',
  'Mô tả',
  'Link Google Drive/Ảnh đính kèm',
  'Trạng thái xử lý',
  'Người phụ trách IT',
  'Ghi chú xử lý',
];

/**
 * Tạo tên file Excel chuẩn theo ngày hiện tại: Bao-cao-loi-YYYYMMDD.xlsx
 * @param {Date} [date]
 * @returns {string}
 */
export function buildExcelFileName(date = new Date()) {
  return `Bao-cao-loi-${formatDateKey(date)}.xlsx`;
}

/**
 * Chuyển đổi danh sách phiếu sang mảng các dòng chuẩn 12 cột GĐ2 cho SheetJS.
 * @param {Array<Record<string, any>>} tickets
 * @returns {Array<Record<string, any>>}
 */
export function mapTicketsToExcelRows(tickets = []) {
  return tickets.map((ticket) => {
    const link = String(ticket.evidenceLink ?? '').trim();
    const imageName = String(ticket.evidenceImageName ?? '').trim();
    const existingDisplay = String(ticket.evidenceDisplay ?? '').trim();

    let evidenceValue = existingDisplay;
    if (!evidenceValue) {
      if (link && imageName) {
        evidenceValue = `${link} | Ảnh: ${imageName}`;
      } else if (link) {
        evidenceValue = link;
      } else if (imageName) {
        evidenceValue = `[Ảnh cục bộ] ${imageName}`;
      }
    }

    return {
      'Mã phiếu': String(ticket.id ?? ''),
      'Thời gian': formatDateTimeVN(ticket.createdAt),
      'Bộ phận': String(ticket.department ?? ''),
      'Người báo': String(ticket.reporterName ?? '').trim(),
      'User gặp lỗi': String(ticket.studentInfo ?? ''),
      'Mức độ': String(ticket.severity ?? 'Trung bình'),
      'Link lỗi': String(ticket.errorUrl ?? ''),
      'Mô tả': String(ticket.description ?? '').trim(),
      'Link Google Drive/Ảnh đính kèm': evidenceValue,
      'Trạng thái xử lý': String(ticket.status ?? 'Chờ xử lý'),
      'Người phụ trách IT': String(ticket.assignee ?? '').trim(),
      'Ghi chú xử lý': String(ticket.resolutionNote ?? '').trim(),
    };
  });
}

/**
 * Xuất danh sách phiếu ra file .xlsx bằng SheetJS (chạy trên trình duyệt).
 * @param {Array<Record<string, any>>} tickets
 * @param {{ xlsxLib?: any, now?: Date }} [options]
 * @returns {{ ok: boolean, fileName?: string, message?: string }}
 */
export function exportTicketsToExcel(tickets = [], options = {}) {
  if (!Array.isArray(tickets) || tickets.length === 0) {
    return {
      ok: false,
      message: 'Chưa có dữ liệu để xuất.',
    };
  }

  const XLSX = options.xlsxLib || (typeof globalThis !== 'undefined' ? globalThis.XLSX : null);
  if (!XLSX || !XLSX.utils || typeof XLSX.writeFile !== 'function') {
    return {
      ok: false,
      message: 'Thư viện xuất Excel (SheetJS) chưa sẵn sàng. Vui lòng kiểm tra kết nối mạng và tải lại trang.',
    };
  }

  const rows = mapTicketsToExcelRows(tickets);
  const worksheet = XLSX.utils.json_to_sheet(rows, { header: EXCEL_HEADERS });
  worksheet['!cols'] = [
    { wch: 20 }, // Mã phiếu
    { wch: 18 }, // Thời gian
    { wch: 10 }, // Bộ phận
    { wch: 18 }, // Người báo
    { wch: 28 }, // User gặp lỗi
    { wch: 14 }, // Mức độ
    { wch: 36 }, // Link lỗi
    { wch: 32 }, // Mô tả
    { wch: 36 }, // Bằng chứng
    { wch: 16 }, // Trạng thái xử lý
    { wch: 20 }, // Người phụ trách IT
    { wch: 30 }, // Ghi chú xử lý
  ];

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, EXCEL_SHEET_NAME);

  const fileName = buildExcelFileName(options.now || new Date());
  XLSX.writeFile(workbook, fileName);
  return { ok: true, fileName };
}
