/**
 * Định dạng thời gian ISO sang chuỗi DD/MM/YYYY HH:mm theo giờ địa phương.
 * @param {string | Date} value
 * @returns {string}
 */
export function formatDateTimeVN(value) {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '';

  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const year = date.getFullYear();
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  return `${day}/${month}/${year} ${hours}:${minutes}`;
}

/**
 * Tạo chuỗi tóm tắt chuẩn để gửi nhanh vào nhóm Zalo.
 * @param {{
 *   id: string,
 *   department: string,
 *   studentInfo: string,
 *   errorUrl: string,
 *   evidenceLink?: string,
 *   evidenceImageName?: string,
 *   description?: string,
 *   reporterName?: string,
 *   createdAt?: string | Date
 * }} ticket
 * @returns {string}
 */
export function formatZaloMessage(ticket) {
  const link = String(ticket.evidenceLink ?? '').trim();
  const imageName = String(ticket.evidenceImageName ?? '').trim();

  let evidenceText = '';
  if (link && imageName) {
    evidenceText = `${link} (kèm ảnh: ${imageName})`;
  } else if (link) {
    evidenceText = link;
  } else if (imageName) {
    evidenceText = `[Đã đính kèm ảnh: ${imageName}]`;
  } else {
    evidenceText = '[Chưa có bằng chứng]';
  }

  const errorUrl = String(ticket.errorUrl ?? '').trim();
  const lines = [
    `[BÁO LỖI HỆ THỐNG] ${ticket.id}`,
    `• Bộ phận: ${ticket.department}`,
    ...(ticket.severity ? [`• Mức độ: ${ticket.severity}`] : []),
    `• Học viên: ${ticket.studentInfo}`,
    ...(errorUrl ? [`• Link lỗi: ${errorUrl}`] : []),
    `• Bằng chứng: ${evidenceText}`,
  ];

  const description = String(ticket.description ?? '').trim();
  if (description) {
    lines.push(`• Mô tả thêm: ${description}`);
  }

  const reporterName = String(ticket.reporterName ?? '').trim();
  if (reporterName) {
    lines.push(`• Người báo: ${reporterName}`);
  }

  const formattedTime = formatDateTimeVN(ticket.createdAt || new Date());
  if (formattedTime) {
    lines.push(`• Thời gian: ${formattedTime}`);
  }

  return lines.join('\n');
}

/**
 * Sao chép văn bản vào clipboard (dùng Clipboard API, fallback về execCommand nếu bị chặn).
 * @param {string} text
 * @returns {Promise<boolean>}
 */
export async function copyTextToClipboard(text) {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Thử fallback bên dưới
    }
  }

  if (typeof document === 'undefined') return false;

  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}
