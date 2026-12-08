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

    const data = await requestWithTimeout(targetUrl, { method: 'GET' }, options);
    if (!data || data.ok === false) {
      return {
        ok: false,
        errorCode: 'REMOTE_ERROR',
        message: data?.message || 'Không thể lấy dữ liệu từ Google Sheets.',
      };
    }

    return {
      ok: true,
      tickets: Array.isArray(data.tickets) ? data.tickets : [],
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
    const data = await requestWithTimeout(
      webhookUrl,
      {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ action: 'create', ticket }),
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

    return { ok: true, id: data.id || ticket.id };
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
  if (!payload?.id) {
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
    const data = await requestWithTimeout(
      webhookUrl,
      {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({
          action: 'update',
          id: payload.id,
          status: payload.status,
          assignee: payload.assignee,
          resolutionNote: payload.resolutionNote,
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

    return { ok: true, id: data.id || payload.id };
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
