import test from 'node:test';
import assert from 'node:assert/strict';
import { generateQrMatrix } from './qrGenerator.js';

test('generateQrMatrix tạo ma trận hợp lệ với finder pattern ở 3 góc', () => {
  const qr = generateQrMatrix('https://intergreat-helpdesk.netlify.app/');
  assert.ok(qr.version >= 2 && qr.version <= 10);
  assert.equal(qr.size, 21 + (qr.version - 1) * 4);
  assert.equal(qr.modules.length, qr.size);

  // Kiểm tra 3 góc Finder Pattern (ô góc ngoài cùng và tâm 3x3 đều là bit 1)
  assert.equal(qr.modules[0][0], 1);
  assert.equal(qr.modules[3][3], 1);
  assert.equal(qr.modules[0][qr.size - 1], 1);
  assert.equal(qr.modules[3][qr.size - 4], 1);
  assert.equal(qr.modules[qr.size - 1][0], 1);
  assert.equal(qr.modules[qr.size - 4][3], 1);
});

test('generateQrMatrix báo lỗi rõ ràng khi chuỗi rỗng', () => {
  assert.throws(() => generateQrMatrix('   '), /Vui lòng nhập đường dẫn URL/);
});
