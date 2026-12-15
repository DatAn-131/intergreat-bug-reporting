import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isValidHttpUrl,
  validateImageFile,
  validateEvidenceFile,
  formatFileSize,
  toDirectDriveDownloadUrl,
  buildEvidenceDownloadName,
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
  assert.match(pdfRes.message, /\.png, \.jpg, \.jpeg, \.webp/);

  const hugeRes = validateImageFile({ type: 'image/png', name: 'big.png', size: 151 * 1024 * 1024 });
  assert.equal(hugeRes.ok, false);
});

test('validateEvidenceFile hỗ trợ video .mov/.mp4/.webm tối đa 150MB và từ chối quá dung lượng', () => {
  const movRes = validateEvidenceFile({
    type: 'video/quicktime',
    name: 'screen.mov',
    size: 100 * 1024 * 1024,
  });
  assert.equal(movRes.ok, true);
  assert.equal(movRes.mediaKind, 'video');

  const mp4Res = validateEvidenceFile({
    type: 'video/mp4',
    name: 'bug.mp4',
    size: 5 * 1024 * 1024,
  });
  assert.equal(mp4Res.ok, true);
  assert.equal(mp4Res.mediaKind, 'video');

  const overRes = validateEvidenceFile({
    type: 'video/mp4',
    name: 'too-big.mp4',
    size: 151 * 1024 * 1024,
  });
  assert.equal(overRes.ok, false);
  assert.match(overRes.message, /150MB/);

  assert.equal(formatFileSize(512000), '500 KB');
  assert.equal(formatFileSize(2 * 1024 * 1024), '2.0 MB');
});

test('toDirectDriveDownloadUrl và buildEvidenceDownloadName tạo link tải và tên file chuẩn', () => {
  assert.equal(
    toDirectDriveDownloadUrl('https://drive.google.com/file/d/1AbCDefG123/view?usp=drivesdk'),
    'https://drive.google.com/uc?export=download&id=1AbCDefG123'
  );
  assert.equal(
    toDirectDriveDownloadUrl('https://drive.google.com/open?id=XYZ987'),
    'https://drive.google.com/uc?export=download&id=XYZ987'
  );
  assert.equal(
    toDirectDriveDownloadUrl('https://imgur.com/abc.png'),
    'https://imgur.com/abc.png'
  );
  assert.equal(
    buildEvidenceDownloadName('#ERR-20261208-TE8G', 'bang-chung.png'),
    'ERR-20261208-TE8G_bang-chung.png'
  );
});

test('validateTicketForm bắt buộc Học viên với GV/AC và bắt buộc minh chứng với EC/B2B', () => {
  const emptyRes = validateTicketForm({});
  assert.equal(emptyRes.valid, false);
  assert.ok(emptyRes.errors.department);
  assert.ok(emptyRes.errors.studentInfo);
  assert.ok(emptyRes.errors.reporterName);
  assert.equal(emptyRes.errors.errorUrl, undefined);
  assert.equal(emptyRes.errors.evidence, undefined);

  const validGvWithoutEvidence = validateTicketForm({
    department: 'GV',
    studentInfo: 'Lê Văn C - HV2001',
    reporterName: 'Minh GV',
  });
  assert.equal(validGvWithoutEvidence.valid, true);
  assert.deepEqual(validGvWithoutEvidence.errors, {});

  const invalidGvWithoutStudent = validateTicketForm({
    department: 'GV',
    reporterName: 'Minh GV',
  });
  assert.equal(invalidGvWithoutStudent.valid, false);
  assert.ok(invalidGvWithoutStudent.errors.studentInfo);

  const validAcWithoutEvidence = validateTicketForm({
    department: 'AC',
    studentInfo: 'Lê Văn C - HV2001',
    reporterName: 'Minh AC',
  });
  assert.equal(validAcWithoutEvidence.valid, true);
  assert.deepEqual(validAcWithoutEvidence.errors, {});

  const invalidEcWithoutEvidence = validateTicketForm({
    department: 'EC',
    reporterName: 'Lan EC',
  });
  assert.equal(invalidEcWithoutEvidence.valid, false);
  assert.equal(invalidEcWithoutEvidence.errors.studentInfo, undefined);
  assert.equal(
    invalidEcWithoutEvidence.errors.evidence,
    'Bộ phận EC và B2B bắt buộc phải đính kèm link hoặc ảnh/video minh chứng lỗi.'
  );

  const validEcWithoutStudent = validateTicketForm({
    department: 'EC',
    reporterName: 'Lan EC',
    evidenceLink: 'https://drive.google.com/file/d/ec-1',
  });
  assert.equal(validEcWithoutStudent.valid, true);
  assert.deepEqual(validEcWithoutStudent.errors, {});

  const validB2bWithoutStudent = validateTicketForm({
    department: 'B2B',
    reporterName: 'Hùng B2B',
    evidenceImageBase64: 'data:image/png;base64,abc',
  });
  assert.equal(validB2bWithoutStudent.valid, true);
  assert.deepEqual(validB2bWithoutStudent.errors, {});

  const invalidB2bWithoutEvidence = validateTicketForm({
    department: 'B2B',
    reporterName: 'Hùng B2B',
  });
  assert.equal(invalidB2bWithoutEvidence.valid, false);
  assert.equal(invalidB2bWithoutEvidence.errors.studentInfo, undefined);
  assert.ok(invalidB2bWithoutEvidence.errors.evidence);

  const invalidErrorUrl = validateTicketForm({
    department: 'AC',
    studentInfo: 'Lê Văn C - HV2001',
    reporterName: 'Minh AC',
    errorUrl: 'khong-phai-url',
    evidenceLink: 'https://drive.google.com/file/d/xyz',
  });
  assert.equal(invalidErrorUrl.valid, false);
  assert.ok(invalidErrorUrl.errors.errorUrl);

  const validWithLink = validateTicketForm({
    department: 'EC',
    studentInfo: 'Nguyễn Văn A - HV1024',
    reporterName: 'Lan EC',
    errorUrl: 'https://lms.example.com/123',
    evidenceLink: 'https://drive.google.com/file/d/abc',
  });
  assert.equal(validWithLink.valid, true);
  assert.deepEqual(validWithLink.errors, {});

  const validWithImage = validateTicketForm({
    department: 'GV',
    studentInfo: 'Trần Thị B - Lớp IELTS 5.5',
    reporterName: 'Thầy Nam GV',
    errorUrl: 'https://lms.example.com/456',
    evidenceImageBase64: 'data:image/jpeg;base64,/9j/4AAQ',
  });
  assert.equal(validWithImage.valid, true);

  const validWithVideo = validateTicketForm({
    department: 'AC',
    studentInfo: 'Phạm D',
    reporterName: 'Hà AC',
    evidenceVideoName: 'loi-he-thong.mov',
  });
  assert.equal(validWithVideo.valid, true);

  const badEvidenceUrl = validateTicketForm({
    department: 'B2B',
    studentInfo: 'Công ty X',
    reporterName: 'Tú B2B',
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
