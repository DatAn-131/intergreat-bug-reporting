import { SEVERITY_LEVELS } from '../config.js';

export const DEPARTMENTS = ['GV', 'EC', 'AC', 'B2B'];
export const SUPPORTED_IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp'];
export const SUPPORTED_VIDEO_TYPES = ['video/mp4', 'video/webm', 'video/quicktime'];
export const MAX_IMAGE_BYTES = 2 * 1024 * 1024; // 2MB sau nén cho localStorage
export const MAX_MEDIA_BYTES = 150 * 1024 * 1024; // 150MB tối đa cho tệp tải lên
export const LARGE_VIDEO_THRESHOLD_BYTES = 15 * 1024 * 1024; // >= 15MB dùng Resumable Chunked Upload
export const UPLOAD_CHUNK_BYTES = 4 * 1024 * 1024; // 4MB mỗi mảnh (bội số của 256KB)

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
 * Định dạng dung lượng tệp sang chuỗi dễ đọc (KB / MB).
 * @param {number} bytes
 * @returns {string}
 */
export function formatFileSize(bytes) {
  const n = Number(bytes || 0);
  if (n <= 0) return '0 KB';
  if (n < 1024 * 1024) {
    return `${Math.max(1, Math.round(n / 1024))} KB`;
  }
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

/**
 * Chuyển đổi link xem Google Drive sang link tải trực tiếp.
 * Nếu không phải link Google Drive thì trả về nguyên bản.
 * @param {string} url
 * @returns {string}
 */
export function toDirectDriveDownloadUrl(url) {
  const raw = String(url ?? '').trim();
  if (!raw) return '';

  const fileMatch = raw.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/i);
  if (fileMatch) {
    return `https://drive.google.com/uc?export=download&id=${fileMatch[1]}`;
  }

  const openMatch = raw.match(/drive\.google\.com\/(?:open|uc)\?[^#]*\bid=([a-zA-Z0-9_-]+)/i);
  if (openMatch) {
    return `https://drive.google.com/uc?export=download&id=${openMatch[1]}`;
  }

  return raw;
}

/**
 * Tạo tên file tải về theo mẫu [Ma_phieu]_[Ten_file_goc].
 * @param {string} ticketId
 * @param {string} fileName
 * @param {string} [fallbackName]
 * @returns {string}
 */
export function buildEvidenceDownloadName(ticketId, fileName, fallbackName = 'bang-chung.png') {
  const cleanId = String(ticketId ?? '').replace(/^#/, '').trim();
  const cleanFile = String(fileName ?? '').trim() || fallbackName;
  return cleanId ? `${cleanId}_${cleanFile}` : cleanFile;
}

/**
 * Kiểm tra tệp bằng chứng (Ảnh: .png, .jpg, .jpeg, .webp | Video: .mp4, .webm, .mov) tối đa 25MB.
 * @param {{ type?: string, name?: string, size?: number }} file
 * @returns {{ ok: boolean, mediaKind?: 'image' | 'video', message?: string }}
 */
export function validateEvidenceFile(file) {
  if (!file) {
    return { ok: false, message: 'Chưa chọn tệp bằng chứng.' };
  }

  const type = String(file.type || '').toLowerCase();
  const name = String(file.name || '').toLowerCase();

  const isImg =
    SUPPORTED_IMAGE_TYPES.includes(type) || /\.(png|jpe?g|webp)$/i.test(name);
  const isVid =
    SUPPORTED_VIDEO_TYPES.includes(type) || /\.(mp4|webm|mov)$/i.test(name);

  if (!isImg && !isVid) {
    return {
      ok: false,
      message:
        'Chỉ hỗ trợ ảnh (.png, .jpg, .jpeg, .webp) hoặc video (.mp4, .webm, .mov).',
    };
  }

  if (typeof file.size === 'number' && file.size > MAX_MEDIA_BYTES) {
    return {
      ok: false,
      message: 'Tệp quá lớn (vượt quá 150MB). Vui lòng nén nhỏ hơn hoặc dán link Google Drive.',
    };
  }

  return { ok: true, mediaKind: isVid ? 'video' : 'image' };
}

/**
 * Alias tương thích ngược cho validateImageFile.
 * @param {{ type?: string, name?: string, size?: number }} file
 */
export function validateImageFile(file) {
  const res = validateEvidenceFile(file);
  if (!res.ok) return res;
  if (res.mediaKind !== 'image') {
    return {
      ok: false,
      message: 'Chỉ hỗ trợ ảnh định dạng .png, .jpg, .jpeg hoặc .webp.',
    };
  }
  return res;
}

/**
 * Đọc tệp (video/ảnh) sang Data URL Base64 trong bộ nhớ phiên (không lưu video vào localStorage).
 * @param {File} file
 * @returns {Promise<{ ok: boolean, dataUrl?: string, message?: string }>}
 */
export function readFileAsDataUrl(file) {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onerror = () => {
      resolve({ ok: false, message: 'Không thể đọc tệp từ thiết bị. Vui lòng thử lại.' });
    };
    reader.onload = () => {
      resolve({ ok: true, dataUrl: String(reader.result || '') });
    };
    reader.readAsDataURL(file);
  });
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
  const reporterName = String(input.reporterName ?? '').trim();
  const severity = String(input.severity ?? 'Trung bình').trim();
  const errorUrl = String(input.errorUrl ?? '').trim();
  const evidenceLink = String(input.evidenceLink ?? '').trim();
  const evidenceImageBase64 = String(input.evidenceImageBase64 ?? '').trim();
  const evidenceVideoName = String(input.evidenceVideoName ?? '').trim();

  if (!DEPARTMENTS.includes(department)) {
    errors.department = 'Vui lòng chọn bộ phận (GV, EC, AC hoặc B2B).';
  }

  if (severity && !SEVERITY_LEVELS.includes(severity)) {
    errors.severity = 'Mức độ lỗi không hợp lệ.';
  }

  const isEcOrB2b = department === 'EC' || department === 'B2B';
  const isStudentRequired = !isEcOrB2b;

  if (isStudentRequired && !studentInfo) {
    errors.studentInfo = 'Vui lòng nhập thông tin học viên (Tên / Mã HV / Lớp).';
  }

  if (!reporterName) {
    errors.reporterName = 'Vui lòng nhập tên người báo lỗi.';
  }

  if (errorUrl && !isValidHttpUrl(errorUrl)) {
    errors.errorUrl = 'Link lỗi phải bắt đầu bằng http:// hoặc https://.';
  }

  const hasLink = Boolean(evidenceLink);
  const hasMedia = Boolean(evidenceImageBase64 || evidenceVideoName);
  if (isEcOrB2b && !hasLink && !hasMedia) {
    errors.evidence =
      'Bộ phận EC và B2B bắt buộc phải đính kèm link hoặc ảnh/video minh chứng lỗi.';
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
