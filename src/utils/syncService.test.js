import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_WEBHOOK_URL } from '../config.js';
import {
  getWebhookUrl,
  setWebhookUrl,
  fetchTicketsRemote,
  createTicketRemote,
  updateTicketRemote,
  initResumableUploadRemote,
  setPublicPermissionRemote,
  uploadFileInChunksToDrive,
} from './syncService.js';

function createMemoryStorage() {
  const store = new Map();
  return {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
  };
}

test('setWebhookUrl và getWebhookUrl lưu/đọc URL hợp lệ và từ chối URL sai định dạng', () => {
  const storage = createMemoryStorage();
  assert.equal(getWebhookUrl(storage), DEFAULT_WEBHOOK_URL);

  const badRes = setWebhookUrl('not-a-url', storage);
  assert.equal(badRes.ok, false);

  const okRes = setWebhookUrl('https://script.google.com/macros/s/abc/exec', storage);
  assert.equal(okRes.ok, true);
  assert.equal(getWebhookUrl(storage), 'https://script.google.com/macros/s/abc/exec');
});

test('trả về WEBHOOK_NOT_CONFIGURED khi chưa có URL Webhook', async () => {
  const storage = createMemoryStorage();

  const fRes = await fetchTicketsRemote('', { storage, webhookUrl: '' });
  assert.equal(fRes.ok, false);
  assert.equal(fRes.errorCode, 'WEBHOOK_NOT_CONFIGURED');

  const cRes = await createTicketRemote({ id: '#ERR-1' }, { storage, webhookUrl: '' });
  assert.equal(cRes.ok, false);
  assert.equal(cRes.errorCode, 'WEBHOOK_NOT_CONFIGURED');

  const uRes = await updateTicketRemote(
    { id: '#ERR-1', status: 'Đã xử lý' },
    { storage, webhookUrl: '' }
  );
  assert.equal(uRes.ok, false);
  assert.equal(uRes.errorCode, 'WEBHOOK_NOT_CONFIGURED');
});

test('createTicketRemote gửi POST với action create và text/plain header', async () => {
  let capturedUrl = '';
  let capturedOpts = null;

  const mockFetch = async (url, opts) => {
    capturedUrl = url;
    capturedOpts = opts;
    return {
      ok: true,
      json: async () => ({
        ok: true,
        id: '#ERR-20261208-ABCD',
        evidenceUrl: 'https://drive.google.com/file/d/xyz/view',
      }),
    };
  };

  const res = await createTicketRemote(
    { id: '#ERR-20261208-ABCD', department: 'EC' },
    { webhookUrl: 'https://script.google.com/macros/s/test/exec', fetchImpl: mockFetch }
  );

  assert.equal(res.ok, true);
  assert.equal(res.id, '#ERR-20261208-ABCD');
  assert.equal(res.evidenceUrl, 'https://drive.google.com/file/d/xyz/view');
  assert.equal(capturedUrl, 'https://script.google.com/macros/s/test/exec');
  assert.equal(capturedOpts.method, 'POST');
  assert.equal(capturedOpts.headers['Content-Type'], 'text/plain;charset=utf-8');
  const body = JSON.parse(capturedOpts.body);
  assert.equal(body.action, 'create');
  assert.equal(body.ticket.department, 'EC');
});

test('fetchTicketsRemote truyền query ?q= và xử lý lỗi mạng', async () => {
  let capturedUrl = '';
  const mockFetch = async (url) => {
    capturedUrl = url;
    return {
      ok: true,
      json: async () => ({ ok: true, tickets: [{ id: '#ERR-1', status: 'Chờ xử lý' }] }),
    };
  };

  const res = await fetchTicketsRemote('#ERR-1', {
    webhookUrl: 'https://script.google.com/macros/s/test/exec',
    fetchImpl: mockFetch,
  });
  assert.equal(res.ok, true);
  assert.equal(res.tickets.length, 1);
  assert.equal(capturedUrl, 'https://script.google.com/macros/s/test/exec?q=%23ERR-1');

  const errRes = await fetchTicketsRemote('', {
    webhookUrl: 'https://script.google.com/macros/s/test/exec',
    fetchImpl: async () => {
      throw new Error('Network down');
    },
  });
  assert.equal(errRes.ok, false);
  assert.equal(errRes.errorCode, 'NETWORK_ERROR');
});

test('updateTicketRemote gửi action update và kiểm tra thiếu ID', async () => {
  const missingId = await updateTicketRemote({ status: 'Đã khắc phục' });
  assert.equal(missingId.ok, false);
  assert.equal(missingId.errorCode, 'INVALID_ID');

  let bodySent = null;
  const res = await updateTicketRemote(
    {
      id: '#ERR-20261208-001',
      status: 'Đang kiểm tra',
      assignee: 'Minh IT',
      resolutionNote: 'Đang check log API',
    },
    {
      webhookUrl: 'https://script.google.com/macros/s/test/exec',
      fetchImpl: async (_url, opts) => {
        bodySent = JSON.parse(opts.body);
        return { ok: true, json: async () => ({ ok: true, id: '#ERR-20261208-001' }) };
      },
    }
  );

  assert.equal(res.ok, true);
  assert.equal(bodySent.action, 'update');
  assert.equal(bodySent.assignee, 'Minh IT');
  assert.equal(bodySent.status, 'Đang kiểm tra');
});

test('initResumableUploadRemote, uploadFileInChunksToDrive và setPublicPermissionRemote hoạt động theo luồng 308 -> 200', async () => {
  const webhookUrl = 'https://script.google.com/macros/s/test/exec';

  const initRes = await initResumableUploadRemote(
    { fileName: 'ERR-1_bug.mov', mimeType: 'video/quicktime', fileSize: 10 },
    {
      webhookUrl,
      fetchImpl: async () => ({
        ok: true,
        json: async () => ({ ok: true, uploadUrl: 'https://upload.drive.test/session1' }),
      }),
    }
  );
  assert.equal(initRes.ok, true);
  assert.equal(initRes.uploadUrl, 'https://upload.drive.test/session1');

  const fakeBlob = new Blob([new Uint8Array(10)]);
  const progressEvents = [];
  const rangesSent = [];
  let callIndex = 0;

  const chunkRes = await uploadFileInChunksToDrive({
    file: fakeBlob,
    uploadUrl: initRes.uploadUrl,
    chunkSize: 4,
    onProgress: (pct) => progressEvents.push(pct),
    fetchImpl: async (_url, opts) => {
      rangesSent.push(opts.headers['Content-Range']);
      callIndex++;
      if (callIndex < 3) {
        return { status: 308, ok: false };
      }
      return {
        status: 200,
        ok: true,
        json: async () => ({ id: 'DRIVE_FILE_999' }),
      };
    },
  });

  assert.equal(chunkRes.ok, true);
  assert.equal(chunkRes.fileId, 'DRIVE_FILE_999');
  assert.deepEqual(rangesSent, ['bytes 0-3/10', 'bytes 4-7/10', 'bytes 8-9/10']);
  assert.deepEqual(progressEvents, [40, 80, 100]);

  const permRes = await setPublicPermissionRemote('DRIVE_FILE_999', {
    webhookUrl,
    fetchImpl: async () => ({
      ok: true,
      json: async () => ({
        ok: true,
        fileId: 'DRIVE_FILE_999',
        fileUrl: 'https://drive.google.com/file/d/DRIVE_FILE_999/view',
        downloadUrl: 'https://drive.google.com/uc?export=download&id=DRIVE_FILE_999',
      }),
    }),
  });
  assert.equal(permRes.ok, true);
  assert.equal(permRes.fileUrl, 'https://drive.google.com/file/d/DRIVE_FILE_999/view');
});
