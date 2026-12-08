import test from 'node:test';
import assert from 'node:assert/strict';
import {
  EXCEL_HEADERS,
  EXCEL_SHEET_NAME,
  buildExcelFileName,
  mapTicketsToExcelRows,
  exportTicketsToExcel,
} from './excelExport.js';

test('buildExcelFileName tạo tên file đúng mẫu Bao-cao-loi-YYYYMMDD.xlsx', () => {
  const date = new Date(2026, 11, 8, 9, 50, 0);
  assert.equal(buildExcelFileName(date), 'Bao-cao-loi-20261208.xlsx');
});

test('mapTicketsToExcelRows ánh xạ đủ 12 cột chuẩn GĐ2', () => {
  const rows = mapTicketsToExcelRows([
    {
      id: '#ERR-20261208-K7M2',
      createdAt: new Date(2026, 11, 8, 9, 35, 0).toISOString(),
      department: 'EC',
      reporterName: 'Lan EC',
      studentInfo: 'Nguyễn Văn A - HV1024',
      severity: 'Khẩn cấp',
      errorUrl: 'https://lms.example.com/1',
      evidenceLink: 'https://drive.google.com/file/1',
      description: 'Lỗi trắng trang',
      status: 'Đang kiểm tra',
      assignee: 'Minh IT',
      resolutionNote: 'Đang kiểm tra API',
    },
    {
      id: '#ERR-20261208-P9Q3',
      createdAt: new Date(2026, 11, 8, 10, 0, 0).toISOString(),
      department: 'GV',
      studentInfo: 'Trần Thị B',
      errorUrl: 'https://lms.example.com/2',
      evidenceImageName: 'bug.png',
      status: 'Chờ xử lý',
    },
  ]);

  assert.equal(rows.length, 2);
  assert.deepEqual(Object.keys(rows[0]), EXCEL_HEADERS);
  assert.equal(rows[0]['Mã phiếu'], '#ERR-20261208-K7M2');
  assert.equal(rows[0]['Thời gian'], '08/12/2026 09:35');
  assert.equal(rows[0]['Mức độ'], 'Khẩn cấp');
  assert.equal(rows[0]['Link Google Drive/Ảnh đính kèm'], 'https://drive.google.com/file/1');
  assert.equal(rows[0]['Người phụ trách IT'], 'Minh IT');
  assert.equal(rows[0]['Ghi chú xử lý'], 'Đang kiểm tra API');
  assert.equal(rows[1]['Mức độ'], 'Trung bình');
  assert.equal(rows[1]['Link Google Drive/Ảnh đính kèm'], '[Ảnh cục bộ] bug.png');
});

test('exportTicketsToExcel từ chối khi danh sách trống và gọi SheetJS đúng sheet/tên file', () => {
  const emptyRes = exportTicketsToExcel([]);
  assert.equal(emptyRes.ok, false);
  assert.match(emptyRes.message, /Chưa có dữ liệu/);

  let capturedSheetName = '';
  let capturedFileName = '';
  const mockXLSX = {
    utils: {
      json_to_sheet(rows) {
        return { rows };
      },
      book_new() {
        return { Sheets: {} };
      },
      book_append_sheet(wb, ws, name) {
        capturedSheetName = name;
        wb.Sheets[name] = ws;
      },
    },
    writeFile(_wb, fileName) {
      capturedFileName = fileName;
    },
  };

  const res = exportTicketsToExcel(
    [
      {
        id: '#ERR-20261208-001',
        createdAt: new Date(2026, 11, 8, 9, 35, 0).toISOString(),
        department: 'AC',
        studentInfo: 'HV 1',
        errorUrl: 'https://lms.example.com',
        evidenceLink: 'https://imgur.com/1',
      },
    ],
    { xlsxLib: mockXLSX, now: new Date(2026, 11, 8) }
  );

  assert.equal(res.ok, true);
  assert.equal(capturedSheetName, EXCEL_SHEET_NAME);
  assert.equal(capturedFileName, 'Bao-cao-loi-20261208.xlsx');
});
