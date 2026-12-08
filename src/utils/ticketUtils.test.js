import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isValidHttpUrl,
  validateImageFile,
  validateTicketForm,
  generateTicketId,
} from './ticketUtils.js';

test('isValidHttpUrl kiểm tra đúng URL http/https', () => {
  assert.equal(isValidHttpUrl('https://lms.example.com/lesson/1'), true);
  assert.equal(isValidHttpUrl('http://localhost:3000/test'), true);
  assert.equal(isValidHttpUrl('ftp://example.com'), false);
  assert.equal(isValidHttpUrl('lms.example.com'), false);
  assert.equal(isValidHttpUrl(''), false);
});

test('validateImageFile chấp nhận .png/.jpg/.webp và từ chối định dạng khác', () => {
  assert.equal(validateImageFile({ type: 'image/png', name: 'a.png', size: 1024 }).ok, true);
  assert.equal(validateImageFile({ type: 'image/jpeg', name: 'b.jpg', size: 1024 }).ok, true);
  assert.equal(validateImageFile({ type: 'image/webp', name: 'c.webp', size: 1024 }).ok, true);

  const pdfRes = validateImageFile({ type: 'application/pdf', name: 'doc.pdf', size: 1024 });
  assert.equal(pdfRes.ok, false);
  assert.match(pdfRes.message, /\.png, \.jpg, \.jpeg hoặc \.webp/);

  const hugeRes = validateImageFile({ type: 'image/png', name: 'big.png', size: 15 * 1024 * 1024 });
  assert.equal(hugeRes.ok, false);
});

test('validateTicketForm bắt buộc Bộ phận, Học viên, Bằng chứng; Link lỗi không bắt buộc nhưng phải đúng URL nếu có nhập', () => {
  const emptyRes = validateTicketForm({});
  assert.equal(emptyRes.valid, false);
  assert.ok(emptyRes.errors.department);
  assert.ok(emptyRes.errors.studentInfo);
  assert.equal(emptyRes.errors.errorUrl, undefined);
  assert.ok(emptyRes.errors.evidence);

  const validWithoutErrorUrl = validateTicketForm({
    department: 'AC',
    studentInfo: 'Lê Văn C - HV2001',
    evidenceLink: 'https://drive.google.com/file/d/xyz',
  });
  assert.equal(validWithoutErrorUrl.valid, true);
  assert.deepEqual(validWithoutErrorUrl.errors, {});

  const invalidErrorUrl = validateTicketForm({
    department: 'AC',
    studentInfo: 'Lê Văn C - HV2001',
    errorUrl: 'khong-phai-url',
    evidenceLink: 'https://drive.google.com/file/d/xyz',
  });
  assert.equal(invalidErrorUrl.valid, false);
  assert.ok(invalidErrorUrl.errors.errorUrl);

  const validWithLink = validateTicketForm({
    department: 'EC',
    studentInfo: 'Nguyễn Văn A - HV1024',
    errorUrl: 'https://lms.example.com/123',
    evidenceLink: 'https://drive.google.com/file/d/abc',
  });
  assert.equal(validWithLink.valid, true);
  assert.deepEqual(validWithLink.errors, {});

  const validWithImage = validateTicketForm({
    department: 'GV',
    studentInfo: 'Trần Thị B - Lớp IELTS 5.5',
    errorUrl: 'https://lms.example.com/456',
    evidenceImageBase64: 'data:image/jpeg;base64,/9j/4AAQ',
  });
  assert.equal(validWithImage.valid, true);

  const badEvidenceUrl = validateTicketForm({
    department: 'B2B',
    studentInfo: 'Công ty X',
    errorUrl: 'https://lms.example.com/456',
    evidenceLink: 'drive.google.com/abc',
  });
  assert.equal(badEvidenceUrl.valid, false);
  assert.ok(badEvidenceUrl.errors.evidence);
});

test('generateTicketId sinh mã #ERR-YYYYMMDD-XXXX hợp lệ và tránh trùng mã đã có', () => {
  const fixedDate = new Date(2026, 11, 8, 9, 30, 0); // 2026-12-08

  const id1 = generateTicketId([], fixedDate);
  assert.match(id1, /^#ERR-20261208-[A-Z0-9]{4}$/);

  const id2 = generateTicketId([{ id: id1 }], fixedDate);
  assert.match(id2, /^#ERR-20261208-[A-Z0-9]{4}$/);
  assert.notEqual(id2, id1);
});
