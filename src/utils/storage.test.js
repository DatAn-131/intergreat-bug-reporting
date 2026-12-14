import test from 'node:test';
import assert from 'node:assert/strict';
import {
  STORAGE_KEY,
  normalizeTicket,
  getTickets,
  addTicket,
  deleteTicket,
  clearTickets,
} from './storage.js';

function createMemoryStorage() {
  const store = new Map();
  return {
    getItem(key) {
      return store.has(key) ? store.get(key) : null;
    },
    setItem(key, value) {
      store.set(key, String(value));
    },
    removeItem(key) {
      store.delete(key);
    },
  };
}

test('getTickets trả về mảng rỗng khi chưa có dữ liệu hoặc JSON bị hỏng', () => {
  const storage = createMemoryStorage();
  assert.deepEqual(getTickets(storage), []);

  storage.setItem(STORAGE_KEY, '{invalid-json');
  assert.deepEqual(getTickets(storage), []);
});

test('normalizeTicket gán đúng evidenceType và các giá trị mặc định', () => {
  const linkTicket = normalizeTicket({
    id: '#ERR-20261208-001',
    department: 'EC',
    studentInfo: 'Nguyễn Văn A',
    errorUrl: 'https://example.com',
    evidenceLink: 'https://drive.google.com/file/1',
  });
  assert.equal(linkTicket.evidenceType, 'link');
  assert.equal(linkTicket.status, 'Mới tiếp nhận');
  assert.equal(linkTicket.severity, 'Trung bình');
  assert.equal(linkTicket.synced, false);
  assert.ok(linkTicket.createdAt);

  const imageTicket = normalizeTicket({
    id: '#ERR-20261208-002',
    department: 'GV',
    studentInfo: 'Trần Thị B',
    errorUrl: 'https://example.com',
    evidenceImageName: 'screen.png',
    evidenceImageBase64: 'data:image/png;base64,abc',
  });
  assert.equal(imageTicket.evidenceType, 'image');

  const bothTicket = normalizeTicket({
    id: '#ERR-20261208-003',
    department: 'AC',
    studentInfo: 'Lê Văn C',
    errorUrl: 'https://example.com',
    evidenceLink: 'https://imgur.com/123',
    evidenceImageName: 'bug.png',
  });
  assert.equal(bothTicket.evidenceType, 'both');
});

test('addTicket, deleteTicket và clearTickets hoạt động đúng thứ tự mới nhất trước', () => {
  const storage = createMemoryStorage();

  const res1 = addTicket(
    {
      id: '#ERR-20261208-001',
      department: 'GV',
      studentInfo: 'HV 1',
      errorUrl: 'https://lms.test/1',
      evidenceLink: 'https://img.test/1',
    },
    storage
  );
  assert.equal(res1.ok, true);

  const res2 = addTicket(
    {
      id: '#ERR-20261208-002',
      department: 'B2B',
      studentInfo: 'HV 2',
      errorUrl: 'https://lms.test/2',
      evidenceLink: 'https://img.test/2',
    },
    storage
  );
  assert.equal(res2.ok, true);

  const list = getTickets(storage);
  assert.equal(list.length, 2);
  assert.equal(list[0].id, '#ERR-20261208-002');
  assert.equal(list[1].id, '#ERR-20261208-001');

  const delRes = deleteTicket('#ERR-20261208-002', storage);
  assert.equal(delRes.ok, true);
  assert.equal(getTickets(storage).length, 1);
  assert.equal(getTickets(storage)[0].id, '#ERR-20261208-001');

  const clearRes = clearTickets(storage);
  assert.equal(clearRes.ok, true);
  assert.deepEqual(getTickets(storage), []);
});

test('addTicket bắt lỗi QuotaExceededError và trả về thông báo thân thiện', () => {
  const fullStorage = {
    getItem() {
      return null;
    },
    setItem() {
      const err = new Error('Storage quota exceeded');
      err.name = 'QuotaExceededError';
      throw err;
    },
    removeItem() {},
  };

  const res = addTicket(
    {
      id: '#ERR-20261208-001',
      department: 'EC',
      studentInfo: 'HV 1',
      errorUrl: 'https://lms.test/1',
      evidenceImageBase64: 'data:image/png;base64,huge',
    },
    fullStorage
  );

  assert.equal(res.ok, false);
  assert.equal(res.errorCode, 'QUOTA_EXCEEDED');
  assert.match(res.message, /Bộ nhớ trình duyệt đã đầy/);
});
