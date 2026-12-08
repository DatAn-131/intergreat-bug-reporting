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
  const driveUrl = String(ticket.evidenceDriveUrl ?? '').trim();
  const imageName = String(ticket.evidenceImageName ?? '').trim();
  const videoName = String(ticket.evidenceVideoName ?? '').trim();
  const isVideo = ticket.evidenceMediaKind === 'video' || Boolean(videoName);
  const primaryMediaUrl = driveUrl || link;

  let evidenceText = '';
  if (isVideo) {
    if (primaryMediaUrl && videoName) {
      evidenceText = `${primaryMediaUrl} (Video: ${videoName})`;
    } else if (primaryMediaUrl) {
      evidenceText = primaryMediaUrl;
    } else {
      evidenceText = `[Video đính kèm: ${videoName}]`;
    }
  } else if (link && driveUrl) {
    evidenceText = `${link} (Drive: ${driveUrl})`;
  } else if (primaryMediaUrl && imageName) {
    evidenceText = `${primaryMediaUrl} (kèm ảnh: ${imageName})`;
  } else if (primaryMediaUrl) {
    evidenceText = primaryMediaUrl;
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

  if (isVideo) {
    lines.push(`🎥 Video bằng chứng: ${primaryMediaUrl || videoName}`);
  } else if (primaryMediaUrl) {
    lines.push(`📎 Ảnh/Video lỗi: ${primaryMediaUrl}`);
  }

  return lines.join('\n');
}

/**
 * Chuyển đổi ảnh Data URL (JPG/WebP/PNG) sang PNG Blob chuẩn giữ nguyên 100% độ phân giải gốc.
 * @param {string} dataUrl
 * @returns {Promise<Blob | null>}
 */
export function dataUrlToPngBlob(dataUrl) {
  if (!dataUrl || typeof document === 'undefined') {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = img.naturalWidth || img.width;
      canvas.height = img.naturalHeight || img.height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(null);
        return;
      }
      ctx.drawImage(img, 0, 0);
      canvas.toBlob((blob) => resolve(blob), 'image/png');
    };
    img.onerror = () => resolve(null);
    img.src = dataUrl;
  });
}

/**
 * Sao chép hình ảnh bằng chứng gốc nguyên bản (image/png) vào Clipboard để dán vào Zalo.
 * @param {string} dataUrl
 * @returns {Promise<{ ok: boolean, message: string }>}
 */
export async function copyImageToClipboard(dataUrl) {
  if (
    typeof navigator === 'undefined' ||
    !navigator.clipboard?.write ||
    typeof ClipboardItem === 'undefined'
  ) {
    return {
      ok: false,
      message:
        'Trình duyệt hiện tại chưa hỗ trợ copy ảnh trực tiếp. Vui lòng dùng Chrome/Edge trên máy tính hoặc dùng link Drive.',
    };
  }

  try {
    const pngBlob = await dataUrlToPngBlob(dataUrl);
    if (!pngBlob) {
      return { ok: false, message: 'Không thể xử lý ảnh để sao chép.' };
    }
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': pngBlob })]);
    return {
      ok: true,
      message: 'Đã copy hình ảnh gốc! Bấm Ctrl + V vào Zalo để đính kèm ảnh.',
    };
  } catch {
    return {
      ok: false,
      message: 'Không thể copy ảnh vào clipboard (trình duyệt từ chối quyền).',
    };
  }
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
