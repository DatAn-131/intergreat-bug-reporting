export const STORAGE_KEY = 'err_tickets_v1';

/**
 * Chuẩn hóa đối tượng phiếu lỗi theo schema thống nhất GĐ2 (tương thích ngược GĐ1).
 * @param {Partial<Ticket>} data
 * @returns {Ticket}
 */
export function normalizeTicket(data) {
  const rawEvidenceLink = String(data.evidenceLink ?? data.evidenceUrl ?? '').trim();
  const hasLink = Boolean(rawEvidenceLink);
  const hasImage = Boolean(data.evidenceImageBase64 || data.evidenceImageName);
  const hasVideo = Boolean(data.evidenceVideoName || data.evidenceMediaKind === 'video');

  let evidenceType = 'link';
  if (hasLink && (hasImage || hasVideo)) {
    evidenceType = 'both';
  } else if (hasVideo) {
    evidenceType = 'video';
  } else if (hasImage) {
    evidenceType = 'image';
  }

  let evidenceMediaKind = String(data.evidenceMediaKind ?? '').trim();
  if (!evidenceMediaKind) {
    if (hasVideo) evidenceMediaKind = 'video';
    else if (hasImage) evidenceMediaKind = 'image';
  }

  const rawStatus = String(data.status ?? '').trim();
  const status = rawStatus || 'Mới tiếp nhận';

  const rawEvidenceDisplay = String(
    data.evidenceDisplay ?? data.evidenceDriveUrl ?? data.evidenceUrl ?? rawEvidenceLink ?? ''
  ).trim();

  return {
    id: String(data.id ?? data.ticketId ?? '').trim(),
    department: String(data.department ?? '').trim(),
    studentInfo: String(data.studentInfo ?? '').trim(),
    severity: String(data.severity ?? data.priority ?? 'Trung bình').trim() || 'Trung bình',
    errorUrl: String(data.errorUrl ?? data.errorLink ?? '').trim(),
    evidenceType,
    evidenceMediaKind,
    evidenceLink: rawEvidenceLink,
    evidenceImageName: String(data.evidenceImageName ?? '').trim(),
    evidenceImageBase64: String(data.evidenceImageBase64 ?? ''),
    evidenceVideoName: String(data.evidenceVideoName ?? '').trim(),
    evidenceVideoSize: Number(data.evidenceVideoSize || 0),
    evidenceDriveUrl: String(data.evidenceDriveUrl ?? (rawEvidenceLink.includes('drive.google.com') ? rawEvidenceLink : '')).trim(),
    evidenceDownloadUrl: String(data.evidenceDownloadUrl ?? '').trim(),
    evidenceDisplay: rawEvidenceDisplay,
    description: String(data.description ?? '').trim(),
    reporterName: String(data.reporterName ?? data.senderInfo ?? '').trim(),
    status,
    assignee: String(data.assignee ?? '').trim(),
    resolutionNote: String(data.resolutionNote ?? data.techNote ?? '').trim(),
    synced: Boolean(data.synced),
    createdAt: data.createdAt || data.timestamp || new Date().toISOString(),
  };
}

function resolveStorage(customStorage) {
  if (customStorage) return customStorage;
  if (typeof globalThis !== 'undefined' && globalThis.localStorage) {
    return globalThis.localStorage;
  }
  return null;
}

function isQuotaExceededError(err) {
  if (!err) return false;
  return (
    err.name === 'QuotaExceededError' ||
    err.name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
    err.code === 22 ||
    err.code === 1014
  );
}

/**
 * Đọc danh sách phiếu từ localStorage. Trả về mảng rỗng nếu chưa có dữ liệu hoặc JSON lỗi.
 * @param {Storage} [customStorage]
 * @returns {Ticket[]}
 */
export function getTickets(customStorage) {
  const storage = resolveStorage(customStorage);
  if (!storage) return [];

  try {
    const raw = storage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map((item) => normalizeTicket(item)) : [];
  } catch {
    return [];
  }
}

/**
 * Ghi toàn bộ danh sách phiếu vào localStorage.
 * @param {Ticket[]} tickets
 * @param {Storage} [customStorage]
 * @returns {{ ok: boolean, errorCode?: string, message?: string }}
 */
export function saveTickets(tickets, customStorage) {
  const storage = resolveStorage(customStorage);
  if (!storage) {
    return {
      ok: false,
      errorCode: 'STORAGE_UNAVAILABLE',
      message: 'Trình duyệt hiện không hỗ trợ lưu trữ cục bộ (localStorage).',
    };
  }

  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(tickets));
    return { ok: true };
  } catch (err) {
    if (isQuotaExceededError(err)) {
      return {
        ok: false,
        errorCode: 'QUOTA_EXCEEDED',
        message:
          'Bộ nhớ trình duyệt đã đầy (giới hạn ~5MB). Vui lòng dán link Google Drive/ảnh thay vì tải ảnh trực tiếp, hoặc xuất Excel và xóa bớt lịch sử cũ.',
      };
    }
    return {
      ok: false,
      errorCode: 'WRITE_ERROR',
      message: 'Không thể lưu phiếu vào trình duyệt. Vui lòng thử lại.',
    };
  }
}

/**
 * Thêm một phiếu mới lên đầu danh sách (mới nhất trước).
 * @param {Partial<Ticket>} ticketInput
 * @param {Storage} [customStorage]
 * @returns {{ ok: boolean, ticket?: Ticket, tickets?: Ticket[], errorCode?: string, message?: string }}
 */
export function addTicket(ticketInput, customStorage) {
  const ticket = normalizeTicket(ticketInput);
  const current = getTickets(customStorage);
  const next = [ticket, ...current];
  const result = saveTickets(next, customStorage);
  if (!result.ok) {
    return result;
  }
  return { ok: true, ticket, tickets: next };
}

/**
 * Cập nhật một phần thông tin của phiếu theo ID trong localStorage (ví dụ: đánh dấu synced).
 * @param {string} ticketId
 * @param {Partial<Ticket>} patch
 * @param {Storage} [customStorage]
 */
export function updateTicketLocal(ticketId, patch, customStorage) {
  const current = getTickets(customStorage);
  let found = false;
  const next = current.map((item) => {
    if (item.id !== ticketId) return item;
    found = true;
    return normalizeTicket({ ...item, ...patch });
  });
  if (!found) return { ok: false, errorCode: 'NOT_FOUND' };
  const result = saveTickets(next, customStorage);
  return result.ok ? { ok: true, tickets: next } : result;
}

/**
 * Xóa một phiếu theo mã ID.
 * @param {string} ticketId
 * @param {Storage} [customStorage]
 * @returns {{ ok: boolean, tickets?: Ticket[], errorCode?: string, message?: string }}
 */
export function deleteTicket(ticketId, customStorage) {
  const current = getTickets(customStorage);
  const next = current.filter((item) => item.id !== ticketId);
  const result = saveTickets(next, customStorage);
  if (!result.ok) {
    return result;
  }
  return { ok: true, tickets: next };
}

/**
 * Xóa toàn bộ lịch sử phiếu cục bộ.
 * @param {Storage} [customStorage]
 * @returns {{ ok: boolean, errorCode?: string, message?: string }}
 */
export function clearTickets(customStorage) {
  const storage = resolveStorage(customStorage);
  if (!storage) {
    return {
      ok: false,
      errorCode: 'STORAGE_UNAVAILABLE',
      message: 'Trình duyệt hiện không hỗ trợ lưu trữ cục bộ (localStorage).',
    };
  }
  storage.removeItem(STORAGE_KEY);
  return { ok: true };
}
