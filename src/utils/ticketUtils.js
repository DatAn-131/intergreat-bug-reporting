import { SEVERITY_LEVELS } from '../config.js';

export const DEPARTMENTS = ['GV', 'EC', 'AC', 'B2B'];
export const SUPPORTED_IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp'];
export const MAX_IMAGE_BYTES = 2 * 1024 * 1024; // 2MB

/**
 * Kiểm tra chuỗi có phải URL http:// hoặc https:// hợp lệ hay không.
 * @param {string} value
 * @returns {boolean}
 */
export function isValidHttpUrl(value) {
  if (!value || typeof value !== 'string') return false;
  const trimmed = value.trim();
  if (!/^https?:\/\//i.test(trimmed)) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

/**
 * Kiểm tra file ảnh upload có đúng định dạng hỗ trợ (.png, .jpg, .jpeg, .webp) và dung lượng cho phép.
 * @param {{ type?: string, name?: string, size?: number }} file
 * @returns {{ ok: boolean, message?: string }}
 */
export function validateImageFile(file) {
  if (!file) {
    return { ok: false, message: 'Chưa chọn tệp ảnh.' };
  }

  const type = String(file.type || '').toLowerCase();
  const name = String(file.name || '').toLowerCase();
  const validByMime = SUPPORTED_IMAGE_TYPES.includes(type);
  const validByExt = /\.(png|jpe?g|webp)$/i.test(name);

  if (!validByMime && !validByExt) {
    return {
      ok: false,
      message: 'Chỉ hỗ trợ ảnh định dạng .png, .jpg, .jpeg hoặc .webp.',
    };
  }

  if (typeof file.size === 'number' && file.size > MAX_IMAGE_BYTES * 5) {
    return {
      ok: false,
      message: 'Ảnh gốc quá lớn (vượt quá 10MB). Vui lòng chọn ảnh nhỏ hơn hoặc dán link Google Drive.',
    };
  }

  return { ok: true };
}

/**
 * Nén và chuyển file ảnh thành chuỗi Base64 (chạy trên trình duyệt).
 * @param {File} file
 * @param {{ maxWidth?: number, quality?: number }} [options]
 * @returns {Promise<{ ok: boolean, dataUrl?: string, message?: string }>}
 */
export function compressImageToBase64(file, options = {}) {
  const { maxWidth = 1280, quality = 0.78 } = options;

  const check = validateImageFile(file);
  if (!check.ok) {
    return Promise.resolve(check);
  }

  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onerror = () => {
      resolve({ ok: false, message: 'Không thể đọc tệp ảnh. Vui lòng thử lại.' });
    };
    reader.onload = () => {
      const originalDataUrl = String(reader.result || '');
      const img = new Image();
      img.onerror = () => {
        resolve({ ok: false, message: 'Tệp ảnh không hợp lệ hoặc bị hỏng.' });
      };
      img.onload = () => {
        const scale = img.width > maxWidth ? maxWidth / img.width : 1;
        const targetWidth = Math.round(img.width * scale);
        const targetHeight = Math.round(img.height * scale);

        const canvas = document.createElement('canvas');
        canvas.width = targetWidth;
        canvas.height = targetHeight;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve({ ok: true, dataUrl: originalDataUrl });
          return;
        }

        ctx.drawImage(img, 0, 0, targetWidth, targetHeight);
        const outputMime = file.type === 'image/png' ? 'image/jpeg' : file.type || 'image/jpeg';
        const compressed = canvas.toDataURL(outputMime, quality);

        // Ước lượng dung lượng byte từ chuỗi base64
        const approxBytes = Math.ceil((compressed.length * 3) / 4);
        if (approxBytes > MAX_IMAGE_BYTES) {
          resolve({
            ok: false,
            message: 'Ảnh sau khi nén vẫn vượt quá 2MB. Vui lòng dán link Google Drive/ảnh.',
          });
          return;
        }

        resolve({ ok: true, dataUrl: compressed });
      };
      img.src = originalDataUrl;
    };
    reader.readAsDataURL(file);
  });
}

/**
 * Validate 4 trường bắt buộc của form báo lỗi.
 * @param {{
 *   department?: string,
 *   studentInfo?: string,
 *   errorUrl?: string,
 *   evidenceLink?: string,
 *   evidenceImageBase64?: string
 * }} input
 * @returns {{ valid: boolean, errors: Record<string, string> }}
 */
export function validateTicketForm(input) {
  const errors = {};
  const department = String(input.department ?? '').trim();
  const studentInfo = String(input.studentInfo ?? '').trim();
  const severity = String(input.severity ?? 'Trung bình').trim();
  const errorUrl = String(input.errorUrl ?? '').trim();
  const evidenceLink = String(input.evidenceLink ?? '').trim();
  const evidenceImageBase64 = String(input.evidenceImageBase64 ?? '').trim();

  if (!DEPARTMENTS.includes(department)) {
    errors.department = 'Vui lòng chọn bộ phận (GV, EC, AC hoặc B2B).';
  }

  if (severity && !SEVERITY_LEVELS.includes(severity)) {
    errors.severity = 'Mức độ lỗi không hợp lệ.';
  }

  if (!studentInfo) {
    errors.studentInfo = 'Vui lòng nhập thông tin học viên (Tên / Mã HV / Lớp).';
  }

  if (errorUrl && !isValidHttpUrl(errorUrl)) {
    errors.errorUrl = 'Link lỗi phải bắt đầu bằng http:// hoặc https://.';
  }

  const hasLink = Boolean(evidenceLink);
  const hasImage = Boolean(evidenceImageBase64);
  if (!hasLink && !hasImage) {
    errors.evidence = 'Vui lòng dán link bằng chứng hoặc tải lên ít nhất 1 ảnh chụp màn hình.';
  } else if (hasLink && !isValidHttpUrl(evidenceLink)) {
    errors.evidence = 'Link bằng chứng phải bắt đầu bằng http:// hoặc https://.';
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}

/**
 * Định dạng ngày YYYYMMDD theo giờ địa phương.
 * @param {Date} date
 * @returns {string}
 */
export function formatDateKey(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}${month}${day}`;
}

/**
 * Tự động sinh mã phiếu chống trùng khi nhiều máy gửi cùng lúc: #ERR-YYYYMMDD-XXXX.
 * @param {Array<{ id?: string }>} existingTickets
 * @param {Date} [now]
 * @returns {string}
 */
export function generateTicketId(existingTickets = [], now = new Date()) {
  const dateKey = formatDateKey(now);
  const prefix = `#ERR-${dateKey}-`;
  const existingIds = new Set(existingTickets.map((t) => String(t?.id ?? '')));
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

  for (let attempt = 0; attempt < 20; attempt++) {
    let suffix = '';
    for (let i = 0; i < 4; i++) {
      suffix += alphabet[Math.floor(Math.random() * alphabet.length)];
    }
    const candidate = `${prefix}${suffix}`;
    if (!existingIds.has(candidate)) {
      return candidate;
    }
  }

  return `${prefix}${Date.now().toString(36).slice(-4).toUpperCase()}`;
}
