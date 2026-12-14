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
var DRIVE_FOLDER_NAME = 'InterGreat_Helpdesk_Evidence';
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

function getOrCreateDriveFolder_() {
  var folders = DriveApp.getFoldersByName(DRIVE_FOLDER_NAME);
  if (folders.hasNext()) {
    return folders.next();
  }
  return DriveApp.createFolder(DRIVE_FOLDER_NAME);
}

function saveBase64MediaToDrive_(base64DataUrl, fileName, ticketId) {
  if (!base64DataUrl || typeof base64DataUrl !== 'string') return null;
  var match = base64DataUrl.match(/^data:((?:image|video)\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
  if (!match) return null;

  var mimeType = match[1].toLowerCase();
  var base64Body = match[2];

  var extMap = {
    'image/png': '.png',
    'image/jpeg': '.jpg',
    'image/webp': '.webp',
    'video/mp4': '.mp4',
    'video/webm': '.webm',
    'video/quicktime': '.mov',
  };
  var defaultExt = extMap[mimeType] || '.bin';
  var cleanOriginalName = String(fileName || '').trim();
  var hasExt = /\.[a-zA-Z0-9]{2,5}$/.test(cleanOriginalName);
  var baseName = cleanOriginalName ? (hasExt ? cleanOriginalName : cleanOriginalName + defaultExt) : 'evidence' + defaultExt;
  var safeName = (ticketId ? ticketId.replace('#', '') + '_' : '') + baseName;

  var bytes = Utilities.base64Decode(base64Body);
  var blob = Utilities.newBlob(bytes, mimeType, safeName);
  var folder = getOrCreateDriveFolder_();
  var file = folder.createFile(blob);
  file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  var fileId = file.getId();
  return {
    fileUrl: file.getUrl(),
    downloadUrl: 'https://drive.google.com/uc?export=download&id=' + fileId,
  };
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
    status: String(row[9] || 'Mới tiếp nhận'),
    assignee: String(row[10] || ''),
    resolutionNote: String(row[11] || ''),
    ticketId: String(row[0] || ''),
    senderInfo: String(row[3] || ''),
    priority: String(row[5] || 'Trung bình'),
    errorLink: String(row[6] || ''),
    evidenceUrl: String(row[8] || ''),
    techNote: String(row[11] || ''),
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

    if (action === 'initResumableUpload') {
      var folderId = getOrCreateDriveFolder_().getId();
      var reqName = String(data.fileName || 'video-loi.mp4').trim();
      var reqMime = String(data.mimeType || 'video/mp4').trim();
      var reqOrigin = String(data.origin || '').trim();

      var initHeaders = {
        Authorization: 'Bearer ' + ScriptApp.getOAuthToken(),
        'X-Upload-Content-Type': reqMime,
      };
      if (reqOrigin) {
        initHeaders.Origin = reqOrigin;
      }

      var initRes = UrlFetchApp.fetch(
        'https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable',
        {
          method: 'post',
          contentType: 'application/json; charset=UTF-8',
          headers: initHeaders,
          payload: JSON.stringify({
            name: reqName,
            parents: [folderId],
          }),
          muteHttpExceptions: true,
        }
      );

      var statusCode = initRes.getResponseCode();
      var resHeaders = initRes.getHeaders();
      var uploadUrl = resHeaders.Location || resHeaders.location || '';

      if (statusCode < 200 || statusCode >= 300 || !uploadUrl) {
        return jsonResponse_({
          ok: false,
          message: 'Không thể khởi tạo phiên upload Drive (HTTP ' + statusCode + ').',
        });
      }

      return jsonResponse_({ ok: true, uploadUrl: uploadUrl });
    }

    if (action === 'setPublicPermission') {
      var uploadedFileId = String(data.fileId || '').trim();
      if (!uploadedFileId) {
        return jsonResponse_({ ok: false, message: 'Thiếu fileId để cấp quyền.' });
      }
      var uploadedFile = DriveApp.getFileById(uploadedFileId);
      uploadedFile.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
      return jsonResponse_({
        ok: true,
        fileId: uploadedFileId,
        fileUrl: uploadedFile.getUrl(),
        downloadUrl: 'https://drive.google.com/uc?export=download&id=' + uploadedFileId,
      });
    }

    if (action === 'create') {
      var ticket = data.ticket || data;
      var ticketIdVal = String(ticket.id || ticket.ticketId || data.ticketId || '').trim();
      var senderVal = String(ticket.reporterName || ticket.senderInfo || data.senderInfo || '').trim();
      var errorUrlVal = String(ticket.errorUrl || ticket.errorLink || data.errorLink || '').trim();
      var priorityVal = String(ticket.severity || ticket.priority || data.priority || 'Trung bình').trim();
      var evidenceLinkVal = String(ticket.evidenceLink || ticket.evidenceUrl || data.evidenceUrl || '').trim();
      var noteVal = String(ticket.resolutionNote || ticket.techNote || data.techNote || '').trim();

      var mediaBase64 = ticket.evidenceMediaBase64 || ticket.evidenceImageBase64 || '';
      var mediaFileName = ticket.evidenceVideoName || ticket.evidenceImageName || '';
      var existingDriveUrl = String(ticket.evidenceDriveUrl || '').trim();
      var existingDownloadUrl = String(ticket.evidenceDownloadUrl || '').trim();
      var driveInfo = null;

      if (!existingDriveUrl && mediaBase64) {
        try {
          driveInfo = saveBase64MediaToDrive_(mediaBase64, mediaFileName, ticketIdVal);
        } catch (driveErr) {
          driveInfo = null;
        }
      }

      var driveUrl = existingDriveUrl || (driveInfo && driveInfo.fileUrl) || '';
      var downloadUrl = existingDownloadUrl || (driveInfo && driveInfo.downloadUrl) || '';
      var isVideo = ticket.evidenceMediaKind === 'video' || Boolean(ticket.evidenceVideoName);

      var evidenceDisplay = '';
      if (evidenceLinkVal && driveUrl) {
        evidenceDisplay = evidenceLinkVal + ' | Drive: ' + driveUrl;
      } else if (driveUrl) {
        evidenceDisplay = mediaFileName ? driveUrl + ' (' + mediaFileName + ')' : driveUrl;
      } else if (evidenceLinkVal) {
        evidenceDisplay = mediaFileName
          ? evidenceLinkVal + ' | Tệp: ' + mediaFileName
          : evidenceLinkVal;
      } else if (mediaFileName) {
        evidenceDisplay = (isVideo ? '[Video cục bộ] ' : '[Ảnh cục bộ] ') + mediaFileName;
      }

      var row = [
        ticketIdVal,
        String(ticket.createdAt || new Date().toISOString()),
        String(ticket.department || data.department || ''),
        senderVal,
        String(ticket.studentInfo || data.studentInfo || ''),
        priorityVal,
        errorUrlVal,
        String(ticket.description || data.description || ''),
        evidenceDisplay,
        String(ticket.status || data.status || 'Mới tiếp nhận'),
        String(ticket.assignee || ''),
        noteVal,
      ];
      sheet.appendRow(row);
      return jsonResponse_({
        ok: true,
        action: 'create',
        id: row[0],
        ticketId: row[0],
        fileUrl: driveUrl || evidenceLinkVal || '',
        downloadUrl: downloadUrl,
        evidenceUrl: driveUrl || evidenceLinkVal || '',
      });
    }

    if (action === 'update') {
      var targetId = String(data.ticketId || data.id || '').trim();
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
          var updateNote = data.techNote !== undefined ? data.techNote : data.resolutionNote;
          if (updateNote !== undefined) {
            sheet.getRange(rowIndex, 12).setValue(String(updateNote));
          }
          return jsonResponse_({ ok: true, action: 'update', id: targetId, ticketId: targetId });
        }
      }

      return jsonResponse_({ ok: false, message: 'Không tìm thấy phiếu ' + targetId });
    }

    return jsonResponse_({ ok: false, message: 'Action không hợp lệ: ' + action });
  } catch (err) {
    return jsonResponse_({ ok: false, message: String(err) });
  }
}
