import test from 'node:test';
import assert from 'node:assert/strict';
import { formatDateTimeVN, formatZaloMessage } from './zaloFormatter.js';

test('formatDateTimeVN định dạng chuẩn DD/MM/YYYY HH:mm', () => {
  const date = new Date(2026, 11, 8, 9, 5, 0); // 08/12/2026 09:05
  assert.equal(formatDateTimeVN(date), '08/12/2026 09:05');
  assert.equal(formatDateTimeVN('invalid-date'), '');
});

test('formatZaloMessage hiển thị đúng khi có link bằng chứng và có mô tả thêm', () => {
  const msg = formatZaloMessage({
    id: '#ERR-20261208-001',
    department: 'EC',
    studentInfo: 'Nguyễn Văn A - HV1024',
    errorUrl: 'https://lms.example.com/lesson/1',
    evidenceLink: 'https://drive.google.com/file/1',
    description: 'Bấm nộp bài bị trắng trang',
    reporterName: 'Lan EC',
    createdAt: new Date(2026, 11, 8, 9, 35, 0),
  });

  assert.equal(
    msg,
    [
      '[BÁO LỖI HỆ THỐNG] #ERR-20261208-001',
      '• Bộ phận: EC',
      '• Học viên: Nguyễn Văn A - HV1024',
      '• Link lỗi: https://lms.example.com/lesson/1',
      '• Bằng chứng: https://drive.google.com/file/1',
      '• Mô tả thêm: Bấm nộp bài bị trắng trang',
      '• Người báo: Lan EC',
      '• Thời gian: 08/12/2026 09:35',
      '📎 Ảnh/Video lỗi: https://drive.google.com/file/1',
    ].join('\n')
  );
});

test('formatZaloMessage ẩn dòng mô tả thêm và link lỗi khi rỗng, xử lý ảnh cục bộ', () => {
  const msg = formatZaloMessage({
    id: '#ERR-20261208-002',
    department: 'GV',
    studentInfo: 'Trần Thị B',
    errorUrl: '',
    evidenceImageName: 'man-hinh-loi.png',
    description: '   ',
    createdAt: new Date(2026, 11, 8, 10, 0, 0),
  });

  assert.doesNotMatch(msg, /Mô tả thêm/);
  assert.doesNotMatch(msg, /Link lỗi/);
  assert.doesNotMatch(msg, /Người báo/);
  assert.match(msg, /• Bằng chứng: \[Đã đính kèm ảnh: man-hinh-loi\.png\]/);
  assert.match(msg, /• Thời gian: 08\/12\/2026 10:00/);
});

test('formatZaloMessage chèn link Drive khi Apps Script trả về evidenceDriveUrl', () => {
  const msg = formatZaloMessage({
    id: '#ERR-20261208-004',
    department: 'AC',
    studentInfo: 'Phạm D',
    evidenceImageName: 'screen.png',
    evidenceDriveUrl: 'https://drive.google.com/file/d/drive123/view',
    createdAt: new Date(2026, 11, 8, 12, 10, 0),
  });

  assert.match(msg, /📎 Ảnh\/Video lỗi: https:\/\/drive\.google\.com\/file\/d\/drive123\/view$/);
});

test('formatZaloMessage hiển thị cả link và tên ảnh nếu người dùng cung cấp cả hai', () => {
  const msg = formatZaloMessage({
    id: '#ERR-20261208-003',
    department: 'B2B',
    studentInfo: 'Lớp DN-01',
    errorUrl: 'https://lms.example.com/b2b',
    evidenceLink: 'https://imgur.com/abc',
    evidenceImageName: 'extra.jpg',
    createdAt: new Date(2026, 11, 8, 14, 20, 0),
  });

  assert.match(msg, /• Bằng chứng: https:\/\/imgur\.com\/abc \(kèm ảnh: extra\.jpg\)/);
});

test('formatZaloMessage hỗ trợ video cục bộ và video đã đồng bộ Google Drive', () => {
  const localVidMsg = formatZaloMessage({
    id: '#ERR-20261208-VID1',
    department: 'GV',
    studentInfo: 'Lớp IELTS 6.0',
    evidenceMediaKind: 'video',
    evidenceVideoName: 'screen-record.mov',
    createdAt: new Date(2026, 11, 8, 12, 20, 0),
  });
  assert.match(localVidMsg, /• Bằng chứng: \[Video đính kèm: screen-record\.mov\]/);
  assert.match(localVidMsg, /🎥 Video bằng chứng: screen-record\.mov$/);

  const driveVidMsg = formatZaloMessage({
    id: '#ERR-20261208-VID2',
    department: 'EC',
    studentInfo: 'HV 999',
    evidenceMediaKind: 'video',
    evidenceVideoName: 'bug.mp4',
    evidenceDriveUrl: 'https://drive.google.com/file/d/vid123/view',
    createdAt: new Date(2026, 11, 8, 12, 22, 0),
  });
  assert.match(driveVidMsg, /🎥 Video bằng chứng: https:\/\/drive\.google\.com\/file\/d\/vid123\/view$/);
});
