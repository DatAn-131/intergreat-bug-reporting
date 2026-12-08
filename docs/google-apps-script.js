/**
 * Google Apps Script Web App mẫu cho Hệ thống Báo lỗi Chuẩn hóa (GĐ2)
 * InterGreat Education Group
 *
 * Hướng dẫn triển khai nhanh:
 * 1. Tạo 1 Google Sheets mới -> Extensions -> Apps Script.
 * 2. Dán toàn bộ nội dung file này vào Code.gs và Lưu.
 * 3. Deploy -> New deployment -> Web app:
 *    - Execute as: Me
 *    - Who has access: Anyone
 * 4. Copy URL Web App (/exec) và dán vào src/config.js hoặc Cài đặt trong Tab Quản trị IT.
 */

var SHEET_NAME = 'DanhSachLoi';
var HEADERS = [
  'Mã phiếu',
  'Thời gian',
  'Bộ phận',
  'Người báo',
  'User gặp lỗi',
  'Mức độ',
  'Link lỗi',
  'Mô tả',
  'Link Google Drive/Ảnh đính kèm',
  'Trạng thái xử lý',
  'Người phụ trách IT',
  'Ghi chú xử lý',
];

function getOrInitSheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(SHEET_NAME);
  if (!sheet) {
    sheet = ss.insertSheet(SHEET_NAME);
  }
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(HEADERS);
    sheet.getRange(1, 1, 1, HEADERS.length).setFontWeight('bold');
    sheet.setFrozenRows(1);
  }
  return sheet;
}

function jsonResponse_(payload) {
  return ContentService.createTextOutput(JSON.stringify(payload)).setMimeType(
    ContentService.MimeType.JSON
  );
}

function rowToTicket_(row) {
  return {
    id: String(row[0] || ''),
    createdAt: String(row[1] || ''),
    department: String(row[2] || ''),
    reporterName: String(row[3] || ''),
    studentInfo: String(row[4] || ''),
    severity: String(row[5] || 'Trung bình'),
    errorUrl: String(row[6] || ''),
    description: String(row[7] || ''),
    evidenceDisplay: String(row[8] || ''),
    status: String(row[9] || 'Chờ xử lý'),
    assignee: String(row[10] || ''),
    resolutionNote: String(row[11] || ''),
  };
}

/**
 * GET ?q=... -> Trả về danh sách phiếu (mới nhất lên đầu), có hỗ trợ lọc theo mã #ERR hoặc User gặp lỗi.
 */
function doGet(e) {
  try {
    var sheet = getOrInitSheet_();
    var lastRow = sheet.getLastRow();
    if (lastRow <= 1) {
      return jsonResponse_({ ok: true, tickets: [] });
    }

    var values = sheet.getRange(2, 1, lastRow - 1, HEADERS.length).getValues();
    var query = String((e && e.parameter && e.parameter.q) || '')
      .trim()
      .toLowerCase();

    var tickets = [];
    for (var i = values.length - 1; i >= 0; i--) {
      var ticket = rowToTicket_(values[i]);
      if (!ticket.id) continue;
      if (query) {
        var haystack = (
          ticket.id +
          ' ' +
          ticket.studentInfo +
          ' ' +
          ticket.department +
          ' ' +
          ticket.reporterName
        ).toLowerCase();
        if (haystack.indexOf(query) === -1) continue;
      }
      tickets.push(ticket);
    }

    return jsonResponse_({ ok: true, tickets: tickets });
  } catch (err) {
    return jsonResponse_({ ok: false, message: String(err) });
  }
}

/**
 * POST JSON (text/plain) ->
 * - action: "create": thêm 1 dòng phiếu mới vào Google Sheets
 * - action: "update": cập nhật Trạng thái xử lý, Người phụ trách IT, Ghi chú xử lý theo Mã phiếu
 */
function doPost(e) {
  try {
    var raw = (e && e.postData && e.postData.contents) || '{}';
    var data = JSON.parse(raw);
    var action = data.action || 'create';
    var sheet = getOrInitSheet_();

    if (action === 'create') {
      var ticket = data.ticket || data;
      var evidenceDisplay = ticket.evidenceLink
        ? ticket.evidenceImageName
          ? ticket.evidenceLink + ' | Ảnh: ' + ticket.evidenceImageName
          : ticket.evidenceLink
        : ticket.evidenceImageName
          ? '[Ảnh cục bộ] ' + ticket.evidenceImageName
          : '';

      var row = [
        String(ticket.id || ''),
        String(ticket.createdAt || new Date().toISOString()),
        String(ticket.department || ''),
        String(ticket.reporterName || ''),
        String(ticket.studentInfo || ''),
        String(ticket.severity || 'Trung bình'),
        String(ticket.errorUrl || ''),
        String(ticket.description || ''),
        evidenceDisplay,
        String(ticket.status || 'Chờ xử lý'),
        String(ticket.assignee || ''),
        String(ticket.resolutionNote || ''),
      ];
      sheet.appendRow(row);
      return jsonResponse_({ ok: true, action: 'create', id: row[0] });
    }

    if (action === 'update') {
      var targetId = String(data.id || '').trim();
      if (!targetId) {
        return jsonResponse_({ ok: false, message: 'Thiếu Mã phiếu cần cập nhật.' });
      }

      var lastRow = sheet.getLastRow();
      if (lastRow <= 1) {
        return jsonResponse_({ ok: false, message: 'Không tìm thấy phiếu ' + targetId });
      }

      var ids = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
      for (var r = 0; r < ids.length; r++) {
        if (String(ids[r][0]).trim() === targetId) {
          var rowIndex = r + 2;
          if (data.status !== undefined) {
            sheet.getRange(rowIndex, 10).setValue(String(data.status));
          }
          if (data.assignee !== undefined) {
            sheet.getRange(rowIndex, 11).setValue(String(data.assignee));
          }
          if (data.resolutionNote !== undefined) {
            sheet.getRange(rowIndex, 12).setValue(String(data.resolutionNote));
          }
          return jsonResponse_({ ok: true, action: 'update', id: targetId });
        }
      }

      return jsonResponse_({ ok: false, message: 'Không tìm thấy phiếu ' + targetId });
    }

    return jsonResponse_({ ok: false, message: 'Action không hợp lệ: ' + action });
  } catch (err) {
    return jsonResponse_({ ok: false, message: String(err) });
  }
}
