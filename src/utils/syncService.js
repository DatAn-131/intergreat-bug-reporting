import { DEFAULT_WEBHOOK_URL, WEBHOOK_STORAGE_KEY } from '../config.js';

const DEFAULT_TIMEOUT_MS = 10000;

function resolveStorage(customStorage) {
  if (customStorage) return customStorage;
  if (typeof globalThis !== 'undefined' && globalThis.localStorage) {
    return globalThis.localStorage;
  }
  return null;
}

/**
 * Lấy URL Webhook hiện tại (ưu tiên giá trị cấu hình trong localStorage, fallback về config.js).
 * @param {Storage} [customStorage]
 * @returns {string}
 */
export function getWebhookUrl(customStorage) {
  const storage = resolveStorage(customStorage);
  const stored = storage ? String(storage.getItem(WEBHOOK_STORAGE_KEY) || '').trim() : '';
  return stored || DEFAULT_WEBHOOK_URL;
}

/**
 * Lưu URL Webhook mới vào localStorage.
 * @param {string} url
 * @param {Storage} [customStorage]
 * @returns {{ ok: boolean, message?: string }}
 */
export function setWebhookUrl(url, customStorage) {
  const trimmed = String(url ?? '').trim();
  if (trimmed && !/^https:\/\/script\.google\.com\//i.test(trimmed) && !/^https?:\/\//i.test(trimmed)) {
    return {
      ok: false,
      message: 'URL Webhook phải bắt đầu bằng https:// hoặc http://.',
    };
  }

  const storage = resolveStorage(customStorage);
  if (!storage) {
    return { ok: false, message: 'Trình duyệt không hỗ trợ localStorage.' };
  }

  if (!trimmed) {
    storage.removeItem(WEBHOOK_STORAGE_KEY);
  } else {
    storage.setItem(WEBHOOK_STORAGE_KEY, trimmed);
  }
  return { ok: true };
}

async function requestWithTimeout(url, fetchOptions = {}, options = {}) {
  const fetchImpl = options.fetchImpl || globalThis.fetch;
  if (typeof fetchImpl !== 'function') {
    throw new Error('FETCH_UNAVAILABLE');
  }

  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetchImpl(url, {
      redirect: 'follow',
      ...fetchOptions,
      signal: controller.signal,
    });
    if (!response.ok) {
      throw new Error(`HTTP_${response.status}`);
    }
    const json = await response.json();
    return json;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Lấy danh sách phiếu từ Google Sheets qua Apps Script doGet.
 * @param {string} [query]
 * @param {{ webhookUrl?: string, storage?: Storage, fetchImpl?: typeof fetch, timeoutMs?: number }} [options]
 * @returns {Promise<{ ok: boolean, tickets?: Array<Record<string, any>>, errorCode?: string, message?: string }>}
 */
export async function fetchTicketsRemote(query = '', options = {}) {
  const webhookUrl = options.webhookUrl ?? getWebhookUrl(options.storage);
  if (!webhookUrl) {
    return {
      ok: false,
      errorCode: 'WEBHOOK_NOT_CONFIGURED',
      message: 'Chưa cấu hình URL Google Apps Script Webhook.',
    };
  }

  try {
    const separator = webhookUrl.includes('?') ? '&' : '?';
    const trimmedQuery = String(query ?? '').trim();
    const targetUrl = trimmedQuery
      ? `${webhookUrl}${separator}q=${encodeURIComponent(trimmedQuery)}`
      : webhookUrl;

    const data = await requestWithTimeout(
      targetUrl,
      { method: 'GET', redirect: 'follow' },
      options
    );
    if (!data || data.ok === false) {
      return {
        ok: false,
        errorCode: 'REMOTE_ERROR',
        message: data?.message || 'Không thể lấy dữ liệu từ Google Sheets.',
      };
    }

    const rawTickets = Array.isArray(data.tickets)
      ? data.tickets
      : Array.isArray(data.data)
        ? data.data
        : Array.isArray(data)
          ? data
          : [];

    const normalized = rawTickets.map((raw) => ({
      ...raw,
      id: String(raw.ticketId ?? raw.id ?? '').trim(),
      ticketId: String(raw.ticketId ?? raw.id ?? '').trim(),
      department: String(raw.department ?? '').trim(),
      studentInfo: String(raw.studentInfo ?? '').trim(),
      reporterName: String(raw.senderInfo ?? raw.reporterName ?? '').trim(),
      senderInfo: String(raw.senderInfo ?? raw.reporterName ?? '').trim(),
      errorUrl: String(raw.errorLink ?? raw.errorUrl ?? '').trim(),
      errorLink: String(raw.errorLink ?? raw.errorUrl ?? '').trim(),
      severity: String(raw.priority ?? raw.severity ?? 'Trung bình').trim() || 'Trung bình',
      priority: String(raw.priority ?? raw.severity ?? 'Trung bình').trim() || 'Trung bình',
      evidenceLink: String(raw.evidenceLink ?? raw.evidenceUrl ?? '').trim(),
      evidenceDriveUrl: String(raw.evidenceDriveUrl ?? raw.evidenceUrl ?? '').trim(),
      evidenceDisplay: String(raw.evidenceDisplay ?? raw.evidenceUrl ?? raw.evidenceLink ?? '').trim(),
      description: String(raw.description ?? '').trim(),
      status: String(raw.status ?? '').trim() || 'Mới tiếp nhận',
      assignee: String(raw.assignee ?? '').trim(),
      resolutionNote: String(raw.techNote ?? raw.resolutionNote ?? '').trim(),
      techNote: String(raw.techNote ?? raw.resolutionNote ?? '').trim(),
      createdAt: raw.createdAt || raw.timestamp || '',
    }));

    const qLower = trimmedQuery.toLowerCase();
    const filtered = qLower
      ? normalized.filter(
          (t) =>
            t.id.toLowerCase().includes(qLower) ||
            t.studentInfo.toLowerCase().includes(qLower) ||
            t.reporterName.toLowerCase().includes(qLower) ||
            t.department.toLowerCase().includes(qLower) ||
            t.description.toLowerCase().includes(qLower)
        )
      : normalized;

    return {
      ok: true,
      tickets: filtered,
    };
  } catch (err) {
    return {
      ok: false,
      errorCode: err?.name === 'AbortError' ? 'TIMEOUT' : 'NETWORK_ERROR',
      message:
        err?.name === 'AbortError'
          ? 'Kết nối Google Sheets quá thời gian chờ. Vui lòng thử lại.'
          : 'Không thể kết nối tới Google Sheets Webhook.',
    };
  }
}

/**
 * Đẩy 1 phiếu mới lên Google Sheets qua Apps Script doPost (action: "create").
 * Dùng text/plain để tránh lỗi CORS preflight trên Apps Script.
 * @param {Record<string, any>} ticket
 * @param {{ webhookUrl?: string, storage?: Storage, fetchImpl?: typeof fetch, timeoutMs?: number }} [options]
 */
export async function createTicketRemote(ticket, options = {}) {
  const webhookUrl = options.webhookUrl ?? getWebhookUrl(options.storage);
  if (!webhookUrl) {
    return {
      ok: false,
      errorCode: 'WEBHOOK_NOT_CONFIGURED',
      message: 'Chưa cấu hình URL Google Apps Script Webhook.',
    };
  }

  try {
    const payloadBody = {
      action: 'create',
      ticket,
      ticketId: ticket.id || ticket.ticketId || '',
      department: ticket.department || '',
      studentInfo: ticket.studentInfo || '',
      senderInfo: ticket.reporterName || ticket.senderInfo || '',
      errorLink: ticket.errorUrl || ticket.errorLink || '',
      description: ticket.description || '',
      evidenceUrl:
        ticket.evidenceDriveUrl || ticket.evidenceLink || ticket.evidenceUrl || ticket.evidenceDisplay || '',
      priority: ticket.severity || ticket.priority || 'Trung bình',
      status: ticket.status || 'Mới tiếp nhận',
    };

    const data = await requestWithTimeout(
      webhookUrl,
      {
        method: 'POST',
        redirect: 'follow',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(payloadBody),
      },
      options
    );

    if (!data || data.ok === false) {
      return {
        ok: false,
        errorCode: 'REMOTE_ERROR',
        message: data?.message || 'Google Sheets từ chối ghi phiếu.',
      };
    }

    const fileUrl = String(data.fileUrl || data.evidenceUrl || '').trim();
    return {
      ok: true,
      id: data.id || ticket.id,
      fileUrl,
      downloadUrl: String(data.downloadUrl || '').trim(),
      evidenceUrl: fileUrl,
    };
  } catch (err) {
    return {
      ok: false,
      errorCode: err?.name === 'AbortError' ? 'TIMEOUT' : 'NETWORK_ERROR',
      message:
        err?.name === 'AbortError'
          ? 'Đồng bộ Google Sheets quá thời gian chờ. Phiếu đã được lưu cục bộ.'
          : 'Mất kết nối hoặc không thể đồng bộ Google Sheets. Phiếu đã được lưu cục bộ.',
    };
  }
}

/**
 * Cập nhật trạng thái, người phụ trách IT, ghi chú xử lý lên Google Sheets (action: "update").
 * @param {{ id: string, status?: string, assignee?: string, resolutionNote?: string }} payload
 * @param {{ webhookUrl?: string, storage?: Storage, fetchImpl?: typeof fetch, timeoutMs?: number }} [options]
 */
export async function updateTicketRemote(payload, options = {}) {
  const targetId = String(payload?.ticketId || payload?.id || '').trim();
  if (!targetId) {
    return { ok: false, errorCode: 'INVALID_ID', message: 'Thiếu Mã phiếu cần cập nhật.' };
  }

  const webhookUrl = options.webhookUrl ?? getWebhookUrl(options.storage);
  if (!webhookUrl) {
    return {
      ok: false,
      errorCode: 'WEBHOOK_NOT_CONFIGURED',
      message: 'Chưa cấu hình URL Google Apps Script Webhook.',
    };
  }

  try {
    const noteValue = payload.techNote ?? payload.resolutionNote ?? '';
    const data = await requestWithTimeout(
      webhookUrl,
      {
        method: 'POST',
        redirect: 'follow',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({
          action: 'update',
          ticketId: targetId,
          id: targetId,
          status: payload.status,
          assignee: payload.assignee,
          techNote: noteValue,
          resolutionNote: noteValue,
        }),
      },
      options
    );

    if (!data || data.ok === false) {
      return {
        ok: false,
        errorCode: 'REMOTE_ERROR',
        message: data?.message || 'Không thể cập nhật phiếu trên Google Sheets.',
      };
    }

    return { ok: true, id: data.id || data.ticketId || targetId };
  } catch (err) {
    return {
      ok: false,
      errorCode: err?.name === 'AbortError' ? 'TIMEOUT' : 'NETWORK_ERROR',
      message:
        err?.name === 'AbortError'
          ? 'Cập nhật Google Sheets quá thời gian chờ.'
          : 'Lỗi mạng khi cập nhật Google Sheets.',
    };
  }
}

/**
 * Khởi tạo phiên Google Drive Resumable Upload thông qua Apps Script.
 * @param {{ fileName: string, mimeType: string, fileSize: number, origin?: string }} meta
 * @param {{ webhookUrl?: string, storage?: Storage, fetchImpl?: typeof fetch, timeoutMs?: number }} [options]
 */
export async function initResumableUploadRemote(meta, options = {}) {
  const webhookUrl = options.webhookUrl ?? getWebhookUrl(options.storage);
  if (!webhookUrl) {
    return {
      ok: false,
      errorCode: 'WEBHOOK_NOT_CONFIGURED',
      message: 'Chưa cấu hình URL Google Apps Script Webhook.',
    };
  }

  try {
    const data = await requestWithTimeout(
      webhookUrl,
      {
        method: 'POST',
        redirect: 'follow',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({
          action: 'initResumableUpload',
          fileName: meta.fileName,
          mimeType: meta.mimeType,
          fileSize: meta.fileSize,
          origin: meta.origin || '',
        }),
      },
      options
    );

    if (!data || !data.ok || !data.uploadUrl) {
      return {
        ok: false,
        message: data?.message || 'Không thể khởi tạo phiên tải video lên Google Drive.',
      };
    }

    return { ok: true, uploadUrl: String(data.uploadUrl) };
  } catch (err) {
    return {
      ok: false,
      message:
        err?.name === 'AbortError'
          ? 'Khởi tạo upload Google Drive quá thời gian chờ.'
          : 'Lỗi mạng khi khởi tạo upload Google Drive.',
    };
  }
}

/**
 * Cấp quyền xem công khai (Anyone with the link) cho tệp đã tải lên Drive.
 * @param {string} fileId
 * @param {{ webhookUrl?: string, storage?: Storage, fetchImpl?: typeof fetch, timeoutMs?: number }} [options]
 */
export async function setPublicPermissionRemote(fileId, options = {}) {
  const webhookUrl = options.webhookUrl ?? getWebhookUrl(options.storage);
  if (!webhookUrl) {
    return { ok: false, message: 'Chưa cấu hình URL Google Apps Script Webhook.' };
  }

  try {
    const data = await requestWithTimeout(
      webhookUrl,
      {
        method: 'POST',
        redirect: 'follow',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ action: 'setPublicPermission', fileId }),
      },
      options
    );
    if (!data || !data.ok) {
      return { ok: false, message: data?.message || 'Không thể mở quyền xem công khai trên Drive.' };
    }
    return {
      ok: true,
      fileId: data.fileId || fileId,
      fileUrl: String(data.fileUrl || ''),
      downloadUrl: String(data.downloadUrl || ''),
    };
  } catch {
    return { ok: false, message: 'Lỗi mạng khi cấp quyền xem file trên Drive.' };
  }
}

/**
 * Cắt nhỏ file video thành từng mảnh 4MB và tải tuần tự lên uploadUrl của Google Drive.
 * @param {{
 *   file: Blob,
 *   uploadUrl: string,
 *   chunkSize?: number,
 *   onProgress?: (percent: number) => void,
 *   fetchImpl?: typeof fetch
 * }} params
 */
export async function uploadFileInChunksToDrive({
  file,
  uploadUrl,
  chunkSize = 4 * 1024 * 1024,
  onProgress,
  fetchImpl,
}) {
  const doFetch = fetchImpl || globalThis.fetch;
  if (typeof doFetch !== 'function') {
    return { ok: false, message: 'Trình duyệt không hỗ trợ fetch.' };
  }

  const total = file.size;
  let start = 0;

  while (start < total) {
    const end = Math.min(start + chunkSize, total);
    const chunk = file.slice(start, end);
    const contentRange = `bytes ${start}-${end - 1}/${total}`;

    let response;
    try {
      response = await doFetch(uploadUrl, {
        method: 'PUT',
        headers: {
          'Content-Range': contentRange,
        },
        body: chunk,
      });
    } catch {
      return {
        ok: false,
        message: 'Mất kết nối mạng trong quá trình tải video lên Google Drive.',
      };
    }

    // 308 Resume Incomplete cho mảnh trung gian; 200/201 cho mảnh cuối cùng
    if (response.status === 308) {
      start = end;
      onProgress?.(Math.min(99, Math.round((end / total) * 100)));
      continue;
    }

    if (response.ok) {
      let json = {};
      try {
        json = await response.json();
      } catch {
        json = {};
      }
      onProgress?.(100);
      if (!json.id) {
        return { ok: false, message: 'Google Drive không trả về fileId sau khi tải xong.' };
      }
      return { ok: true, fileId: String(json.id) };
    }

    return {
      ok: false,
      message: `Lỗi tải video lên Google Drive (HTTP ${response.status}).`,
    };
  }

  return { ok: false, message: 'Không thể hoàn tất tải video lên Google Drive.' };
}
