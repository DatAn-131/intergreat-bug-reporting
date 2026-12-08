import {
  DEFAULT_ADMIN_PIN,
  ADMIN_SESSION_KEY,
  TICKET_STATUSES,
} from './config.js';
import {
  getTickets,
  addTicket,
  updateTicketLocal,
  deleteTicket,
  clearTickets,
} from './utils/storage.js';
import {
  DEPARTMENTS,
  LARGE_VIDEO_THRESHOLD_BYTES,
  UPLOAD_CHUNK_BYTES,
  compressImageToBase64,
  validateEvidenceFile,
  readFileAsDataUrl,
  formatFileSize,
  toDirectDriveDownloadUrl,
  buildEvidenceDownloadName,
  validateTicketForm,
  generateTicketId,
} from './utils/ticketUtils.js';
import {
  formatDateTimeVN,
  formatZaloMessage,
  copyTextToClipboard,
  copyImageToClipboard,
} from './utils/zaloFormatter.js';
import { exportTicketsToExcel } from './utils/excelExport.js';
import {
  getWebhookUrl,
  setWebhookUrl,
  createTicketRemote,
  fetchTicketsRemote,
  updateTicketRemote,
  initResumableUploadRemote,
  uploadFileInChunksToDrive,
  setPublicPermissionRemote,
} from './utils/syncService.js';
import { computeAdminStats } from './utils/adminStats.js';
import { renderQrToCanvas } from './utils/qrGenerator.js';

const formState = {
  mediaKind: '',
  evidenceImageName: '',
  evidenceImageBase64: '',
  evidenceVideoName: '',
  evidenceVideoSize: 0,
  videoObjectUrl: '',
  videoFile: null,
};

const sessionVideoMap = new Map();

function createTwoStepCopyController(btn, { defaultLabel, onFeedback }) {
  let step = 1;
  let resetTimer = null;

  function reset() {
    step = 1;
    if (resetTimer) {
      clearTimeout(resetTimer);
      resetTimer = null;
    }
    if (btn) {
      btn.textContent = defaultLabel;
      btn.classList.remove('btn-step2', 'btn-copied');
    }
  }

  async function handleClick(ticket, fallbackText = '') {
    if (!btn) return;
    if (resetTimer) {
      clearTimeout(resetTimer);
      resetTimer = null;
    }

    const hasLocalImage = Boolean(ticket?.evidenceImageBase64);

    // Nhịp 2: Copy hình ảnh bằng chứng gốc nguyên bản
    if (hasLocalImage && step === 2) {
      btn.disabled = true;
      btn.textContent = 'Đang copy ảnh...';
      const imgRes = await copyImageToClipboard(ticket.evidenceImageBase64);
      btn.disabled = false;

      if (!imgRes.ok) {
        onFeedback?.(imgRes.message, true);
        reset();
        return;
      }

      step = 1;
      btn.classList.remove('btn-step2');
      btn.classList.add('btn-copied');
      btn.textContent = '✓ Đã copy ảnh! Dán (Ctrl + V) vào Zalo';
      onFeedback?.(imgRes.message, false);

      resetTimer = setTimeout(() => {
        reset();
      }, 5000);
      return;
    }

    // Nhịp 1 (hoặc phiếu không có ảnh): Copy văn bản chuẩn hóa
    const zaloText = ticket?.id ? formatZaloMessage(ticket) : fallbackText;
    const textOk = await copyTextToClipboard(zaloText);
    if (!textOk) {
      btn.textContent = 'Không thể copy tự động';
      onFeedback?.('Không thể copy tự động. Vui lòng copy thủ công.', true);
      return;
    }

    if (hasLocalImage) {
      step = 2;
      btn.classList.remove('btn-copied');
      btn.classList.add('btn-step2');
      btn.textContent = 'Bước 2: Copy hình ảnh đính kèm';
      onFeedback?.(
        'Đã copy nội dung tin nhắn! Hãy dán (Ctrl + V) vào Zalo rồi bấm nút này lần nữa để copy tiếp hình ảnh.',
        false
      );
    } else {
      step = 1;
      btn.classList.remove('btn-step2');
      btn.classList.add('btn-copied');
      btn.textContent = 'Đã copy!';
      onFeedback?.('Đã copy mẫu gửi Zalo!', false);
      resetTimer = setTimeout(() => {
        reset();
      }, 2000);
    }
  }

  return { handleClick, reset };
}

function initTabs() {
  const tabButtons = document.querySelectorAll('.tab-btn[data-tab]');
  const panels = {
    report: document.getElementById('tab-panel-report'),
    lookup: document.getElementById('tab-panel-lookup'),
    history: document.getElementById('tab-panel-history'),
    admin: document.getElementById('tab-panel-admin'),
  };

  function activateTab(target) {
    tabButtons.forEach((btn) => {
      const isTarget = btn.dataset.tab === target;
      btn.classList.toggle('active', isTarget);
      btn.setAttribute('aria-selected', String(isTarget));
    });

    Object.entries(panels).forEach(([key, panel]) => {
      if (!panel) return;
      const isTarget = key === target;
      panel.classList.toggle('active', isTarget);
      panel.hidden = !isTarget;
    });

    if (target === 'history') {
      renderHistoryList();
    } else if (target === 'admin' && isAdminUnlocked()) {
      loadAdminDashboard();
    }
  }

  tabButtons.forEach((btn) => {
    btn.addEventListener('click', () => activateTab(btn.dataset.tab));
  });
}

function updateHistoryBadge() {
  const badge = document.getElementById('history-count-badge');
  if (!badge) return;
  badge.textContent = String(getTickets().length);
}

function setFieldError(fieldName, message) {
  const errorEl = document.getElementById(`error-${fieldName}`);
  if (!errorEl) return;

  if (message) {
    errorEl.textContent = message;
    errorEl.hidden = false;
  } else {
    errorEl.textContent = '';
    errorEl.hidden = true;
  }

  const inputMap = {
    studentInfo: 'input-student-info',
    errorUrl: 'input-error-url',
    evidence: 'input-evidence-link',
  };
  const inputId = inputMap[fieldName];
  if (inputId) {
    const inputEl = document.getElementById(inputId);
    if (inputEl) {
      inputEl.classList.toggle('input-invalid', Boolean(message));
    }
  }
}

function clearAllFieldErrors() {
  ['department', 'studentInfo', 'errorUrl', 'evidence'].forEach((name) => setFieldError(name, ''));
  const globalError = document.getElementById('form-global-error');
  if (globalError) {
    globalError.textContent = '';
    globalError.hidden = true;
  }
}

function initReportForm() {
  const form = document.getElementById('bug-report-form');
  const deptInput = document.getElementById('input-department');
  const deptChips = document.querySelectorAll('.dept-chip');
  const severityInput = document.getElementById('input-severity');
  const severityChips = document.querySelectorAll('.severity-chip');
  const studentInput = document.getElementById('input-student-info');
  const errorUrlInput = document.getElementById('input-error-url');
  const evidenceLinkInput = document.getElementById('input-evidence-link');
  const evidenceFileInput = document.getElementById('input-evidence-file');
  const evidenceFileName = document.getElementById('evidence-file-name');
  const previewBox = document.getElementById('evidence-preview-box');
  const previewImg = document.getElementById('evidence-preview-img');
  const previewVideo = document.getElementById('evidence-preview-video');
  const previewMeta = document.getElementById('evidence-preview-meta');
  const removeImgBtn = document.getElementById('btn-remove-image');
  const descriptionInput = document.getElementById('input-description');
  const reporterInput = document.getElementById('input-reporter-name');
  const submitBtn = document.getElementById('btn-submit-ticket');
  const globalErrorEl = document.getElementById('form-global-error');

  const resultCard = document.getElementById('ticket-result-card');
  const resultTicketId = document.getElementById('result-ticket-id');
  const resultSyncBadge = document.getElementById('result-sync-badge');
  const resultSyncNote = document.getElementById('result-sync-note');
  const resultPreview = document.getElementById('result-zalo-preview');
  const copyZaloBtn = document.getElementById('btn-copy-zalo');
  const downloadVideoBtn = document.getElementById('btn-download-video');
  const copyFeedbackMsg = document.getElementById('result-copy-img-msg');
  const newTicketBtn = document.getElementById('btn-new-ticket');

  let currentResultTicket = null;
  const resultCopyCtrl = createTwoStepCopyController(copyZaloBtn, {
    defaultLabel: 'Copy mẫu gửi Zalo',
    onFeedback: (msg, isError = false) => {
      if (!copyFeedbackMsg) return;
      copyFeedbackMsg.textContent = msg;
      copyFeedbackMsg.style.color = isError ? 'var(--danger)' : 'var(--success)';
      copyFeedbackMsg.hidden = !msg;
    },
  });

  if (!form || !deptInput) return;

  deptChips.forEach((chip) => {
    chip.addEventListener('click', () => {
      const selected = chip.dataset.dept || '';
      deptInput.value = selected;
      deptChips.forEach((btn) => {
        const active = btn === chip;
        btn.classList.toggle('selected', active);
        btn.setAttribute('aria-pressed', String(active));
      });
      setFieldError('department', '');
    });
  });

  severityChips.forEach((chip) => {
    chip.addEventListener('click', () => {
      if (!severityInput) return;
      severityInput.value = chip.dataset.severity || 'Trung bình';
      severityChips.forEach((btn) => {
        const active = btn === chip;
        btn.classList.toggle('selected', active);
        btn.setAttribute('aria-pressed', String(active));
      });
    });
  });

  studentInput?.addEventListener('input', () => setFieldError('studentInfo', ''));
  errorUrlInput?.addEventListener('input', () => setFieldError('errorUrl', ''));
  evidenceLinkInput?.addEventListener('input', () => setFieldError('evidence', ''));

  function resetImageUpload(revokeVideoUrl = true) {
    if (revokeVideoUrl && formState.videoObjectUrl) {
      URL.revokeObjectURL(formState.videoObjectUrl);
    }
    formState.mediaKind = '';
    formState.evidenceImageName = '';
    formState.evidenceImageBase64 = '';
    formState.evidenceVideoName = '';
    formState.evidenceVideoSize = 0;
    formState.videoObjectUrl = '';
    formState.videoFile = null;
    if (evidenceFileInput) evidenceFileInput.value = '';
    if (evidenceFileName) {
      evidenceFileName.textContent = 'Chọn ảnh hoặc video (.png, .jpg, .mp4, .mov — tối đa 150MB)';
    }
    if (previewImg) {
      previewImg.src = '';
      previewImg.hidden = true;
    }
    if (previewVideo) {
      previewVideo.pause?.();
      previewVideo.removeAttribute('src');
      previewVideo.load?.();
      previewVideo.hidden = true;
    }
    if (previewMeta) previewMeta.textContent = '';
    if (previewBox) previewBox.hidden = true;
  }

  async function handleEvidenceFile(file, sourceLabel = '') {
    if (!file) return;
    setFieldError('evidence', '');
    if (evidenceFileName) evidenceFileName.textContent = 'Đang kiểm tra tệp...';

    const check = validateEvidenceFile(file);
    if (!check.ok) {
      resetImageUpload();
      setFieldError('evidence', check.message || 'Tệp không hợp lệ.');
      return;
    }

    if (check.mediaKind === 'video') {
      resetImageUpload();
      const objectUrl = URL.createObjectURL(file);
      const sizeText = formatFileSize(file.size);
      formState.mediaKind = 'video';
      formState.evidenceVideoName = file.name;
      formState.evidenceVideoSize = file.size || 0;
      formState.videoObjectUrl = objectUrl;
      formState.videoFile = file;

      if (evidenceFileName) {
        evidenceFileName.textContent = `${file.name} (${sizeText})`;
      }
      if (previewVideo) {
        previewVideo.src = objectUrl;
        previewVideo.hidden = false;
      }
      if (previewMeta) {
        previewMeta.textContent = `🎬 ${file.name} • ${sizeText}`;
      }
      if (previewBox) previewBox.hidden = false;
      return;
    }

    if (evidenceFileName) evidenceFileName.textContent = 'Đang xử lý ảnh...';
    const result = await compressImageToBase64(file);
    if (!result.ok) {
      resetImageUpload();
      setFieldError('evidence', result.message || 'Không thể tải ảnh.');
      return;
    }

    const displayName = file.name || `anh-chup-man-hinh-${Date.now()}.png`;
    const sizeText = formatFileSize(file.size);
    formState.mediaKind = 'image';
    formState.evidenceImageName = displayName;
    formState.evidenceImageBase64 = result.dataUrl || '';
    formState.evidenceVideoName = '';
    formState.evidenceVideoSize = 0;
    formState.videoFile = null;

    if (evidenceFileName) {
      evidenceFileName.textContent = sourceLabel
        ? `${displayName} (${sourceLabel})`
        : `${displayName} (${sizeText})`;
    }
    if (previewVideo) previewVideo.hidden = true;
    if (previewImg) {
      previewImg.src = formState.evidenceImageBase64;
      previewImg.hidden = false;
    }
    if (previewMeta) {
      previewMeta.textContent = `🖼️ ${displayName} • ${sizeText}`;
    }
    if (previewBox) previewBox.hidden = false;
  }

  evidenceFileInput?.addEventListener('change', async (event) => {
    const file = event.target.files?.[0];
    await handleEvidenceFile(file);
  });

  // Hỗ trợ dán ảnh chụp màn hình trực tiếp bằng Ctrl + V bất kỳ đâu trên trang báo lỗi
  document.addEventListener('paste', async (event) => {
    const reportPanel = document.getElementById('tab-panel-report');
    if (!reportPanel || reportPanel.hidden || form.hidden) return;

    const items = event.clipboardData?.items;
    if (!items) return;

    for (const item of items) {
      if (item.type && item.type.startsWith('image/')) {
        const file = item.getAsFile();
        if (file) {
          event.preventDefault();
          await handleEvidenceFile(file, 'Dán từ Ctrl+V');
          break;
        }
      }
    }
  });

  removeImgBtn?.addEventListener('click', () => {
    resetImageUpload();
  });

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    clearAllFieldErrors();

    const payload = {
      department: deptInput.value,
      severity: severityInput?.value || 'Trung bình',
      studentInfo: studentInput?.value || '',
      errorUrl: errorUrlInput?.value || '',
      evidenceLink: evidenceLinkInput?.value || '',
      evidenceMediaKind: formState.mediaKind,
      evidenceImageName: formState.evidenceImageName,
      evidenceImageBase64: formState.evidenceImageBase64,
      evidenceVideoName: formState.evidenceVideoName,
      evidenceVideoSize: formState.evidenceVideoSize,
      description: descriptionInput?.value || '',
      reporterName: reporterInput?.value || '',
    };

    const validation = validateTicketForm(payload);
    if (!validation.valid) {
      Object.entries(validation.errors).forEach(([field, msg]) => {
        setFieldError(field, msg);
      });
      return;
    }

    const existing = getTickets();
    const ticketId = generateTicketId(existing, new Date());
    const saveResult = addTicket({
      ...payload,
      id: ticketId,
      status: 'Chờ xử lý',
      synced: false,
      createdAt: new Date().toISOString(),
    });

    if (!saveResult.ok) {
      if (globalErrorEl) {
        globalErrorEl.textContent = saveResult.message || 'Không thể lưu phiếu.';
        globalErrorEl.hidden = false;
        globalErrorEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
      return;
    }

    if (formState.mediaKind === 'video' && formState.videoObjectUrl) {
      sessionVideoMap.set(saveResult.ticket.id, {
        objectUrl: formState.videoObjectUrl,
        fileName: formState.evidenceVideoName,
      });
    }

    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.textContent = 'Đang gửi & đồng bộ...';
    }

    const progressBox = document.getElementById('upload-progress-box');
    const progressLabel = document.getElementById('upload-progress-label');
    const progressFill = document.getElementById('upload-progress-fill');

    const updateUploadProgress = (pct, labelText) => {
      if (!progressBox) return;
      progressBox.hidden = false;
      if (progressLabel) {
        progressLabel.textContent = labelText || `Đang tải video lên Google Drive: ${pct}%...`;
      }
      if (progressFill) {
        progressFill.style.width = `${pct}%`;
      }
    };

    let remotePayload = saveResult.ticket;
    let videoUploadWarning = '';
    if (formState.mediaKind === 'video' && formState.videoFile && getWebhookUrl()) {
      const videoFile = formState.videoFile;
      if (videoFile.size < LARGE_VIDEO_THRESHOLD_BYTES) {
        const videoRead = await readFileAsDataUrl(videoFile);
        if (videoRead.ok && videoRead.dataUrl) {
          remotePayload = {
            ...saveResult.ticket,
            evidenceMediaBase64: videoRead.dataUrl,
          };
        }
      } else {
        // Video dung lượng lớn (15MB - 150MB): Resumable Chunked Upload 4MB/mảnh
        updateUploadProgress(0, 'Đang khởi tạo phiên tải video lên Google Drive...');
        const safeDriveName = buildEvidenceDownloadName(saveResult.ticket.id, videoFile.name);
        const initRes = await initResumableUploadRemote({
          fileName: safeDriveName,
          mimeType: videoFile.type || 'video/mp4',
          fileSize: videoFile.size,
          origin: typeof window !== 'undefined' ? window.location.origin : '',
        });

        if (initRes.ok && initRes.uploadUrl) {
          const chunkRes = await uploadFileInChunksToDrive({
            file: videoFile,
            uploadUrl: initRes.uploadUrl,
            chunkSize: UPLOAD_CHUNK_BYTES,
            onProgress: (pct) => updateUploadProgress(pct),
          });

          if (chunkRes.ok && chunkRes.fileId) {
            updateUploadProgress(100, 'Đang cấp quyền chia sẻ & lưu vào Google Sheets...');
            const permRes = await setPublicPermissionRemote(chunkRes.fileId);
            if (permRes.ok) {
              remotePayload = {
                ...saveResult.ticket,
                evidenceDriveUrl: permRes.fileUrl,
                evidenceDownloadUrl: permRes.downloadUrl,
              };
            } else {
              videoUploadWarning = permRes.message || 'Đã tải video nhưng chưa bật được quyền xem công khai.';
            }
          } else {
            videoUploadWarning = chunkRes.message || 'Không thể tải video lên Google Drive.';
          }
        } else {
          videoUploadWarning = initRes.message || 'Không thể khởi tạo phiên tải video.';
        }
      }
    }

    const syncRes = await createTicketRemote(remotePayload);
    if (progressBox) progressBox.hidden = true;

    if (submitBtn) {
      submitBtn.disabled = false;
      submitBtn.textContent = 'Tạo phiếu báo lỗi';
    }

    let finalTicket = saveResult.ticket;
    if (syncRes.ok) {
      const patch = { synced: true };
      const remoteUrl = syncRes.fileUrl || syncRes.evidenceUrl || remotePayload.evidenceDriveUrl;
      if (remoteUrl && !finalTicket.evidenceLink) {
        patch.evidenceDriveUrl = remoteUrl;
      }
      const dlUrl = syncRes.downloadUrl || remotePayload.evidenceDownloadUrl;
      if (dlUrl) {
        patch.evidenceDownloadUrl = dlUrl;
      }
      updateTicketLocal(saveResult.ticket.id, patch);
      finalTicket = { ...finalTicket, ...patch };
    }
    currentResultTicket = finalTicket;

    if (resultSyncBadge) {
      resultSyncBadge.className = `sync-badge ${syncRes.ok ? 'sync-ok' : 'sync-pending'}`;
      resultSyncBadge.textContent = syncRes.ok
        ? 'Đã đồng bộ Google Sheets'
        : 'Lưu cục bộ — chưa đồng bộ';
    }
    if (resultSyncNote) {
      const noteMsg = videoUploadWarning || (!syncRes.ok ? syncRes.message : '');
      if (noteMsg) {
        resultSyncNote.textContent = noteMsg;
        resultSyncNote.hidden = false;
      } else {
        resultSyncNote.textContent = '';
        resultSyncNote.hidden = true;
      }
    }

    updateHistoryBadge();
    renderHistoryList();
    if (resultTicketId) resultTicketId.textContent = finalTicket.id;
    if (resultPreview) resultPreview.textContent = formatZaloMessage(finalTicket);
    if (copyFeedbackMsg) {
      copyFeedbackMsg.textContent = '';
      copyFeedbackMsg.hidden = true;
    }
    resultCopyCtrl.reset();
    if (downloadVideoBtn) {
      const hasSessionVideo = sessionVideoMap.has(finalTicket.id);
      const hasRemoteVideo =
        finalTicket.evidenceMediaKind === 'video' &&
        Boolean(finalTicket.evidenceDownloadUrl || finalTicket.evidenceDriveUrl);
      downloadVideoBtn.hidden = !(hasSessionVideo || hasRemoteVideo);
    }
    form.hidden = true;
    if (resultCard) {
      resultCard.hidden = false;
      resultCard.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  });

  downloadVideoBtn?.addEventListener('click', () => {
    if (!currentResultTicket) return;
    triggerVideoDownload(currentResultTicket);
  });

  copyZaloBtn?.addEventListener('click', async () => {
    const ticketPayload = currentResultTicket || {
      id: resultTicketId?.textContent || '',
    };
    await resultCopyCtrl.handleClick(ticketPayload, resultPreview?.textContent || '');
  });

  newTicketBtn?.addEventListener('click', () => {
    resultCopyCtrl.reset();
    form.reset();
    deptInput.value = '';
    deptChips.forEach((btn) => {
      btn.classList.remove('selected');
      btn.setAttribute('aria-pressed', 'false');
    });
    if (severityInput) severityInput.value = 'Trung bình';
    severityChips.forEach((btn) => {
      const isDefault = btn.dataset.severity === 'Trung bình';
      btn.classList.toggle('selected', isDefault);
      btn.setAttribute('aria-pressed', String(isDefault));
    });
    resetImageUpload(false);
    clearAllFieldErrors();
    if (resultCard) resultCard.hidden = true;
    form.hidden = false;
  });
}

let currentModalMedia = {
  src: '',
  downloadName: 'bang-chung.png',
};

function downloadFromUrl(url, downloadName) {
  if (!url) return false;
  if (/^(data:|blob:)/i.test(url)) {
    const a = document.createElement('a');
    a.href = url;
    a.download = downloadName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    return true;
  }

  const directUrl = toDirectDriveDownloadUrl(url);
  if (directUrl !== url || /drive\.google\.com\/uc\?/i.test(directUrl)) {
    const a = document.createElement('a');
    a.href = directUrl;
    a.download = downloadName;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    return true;
  }

  window.open(url, '_blank', 'noopener,noreferrer');
  return true;
}

function resolveTicketDownloadTarget(ticket) {
  const sessionInfo = sessionVideoMap.get(ticket.id);
  const kind = detectTicketMediaKind(ticket);
  const rawName =
    sessionInfo?.fileName ||
    ticket.evidenceVideoName ||
    ticket.evidenceImageName ||
    (kind === 'video' ? 'video-loi.mp4' : 'bang-chung.png');
  const downloadName = buildEvidenceDownloadName(ticket.id, rawName);

  if (ticket.evidenceImageBase64) {
    return { url: ticket.evidenceImageBase64, downloadName };
  }
  if (sessionInfo?.objectUrl) {
    return { url: sessionInfo.objectUrl, downloadName };
  }

  const displayUrlMatch = String(ticket.evidenceDisplay || '').match(/https?:\/\/[^\s)]+/i);
  const remoteUrl =
    ticket.evidenceDownloadUrl ||
    ticket.evidenceDriveUrl ||
    (ticket.evidenceLink && /^https?:\/\//i.test(ticket.evidenceLink) ? ticket.evidenceLink : '') ||
    (displayUrlMatch ? displayUrlMatch[0] : '');

  return { url: remoteUrl, downloadName };
}

function triggerVideoDownload(ticket) {
  const target = resolveTicketDownloadTarget(ticket);
  return downloadFromUrl(target.url, target.downloadName);
}

function detectTicketMediaKind(ticket) {
  if (ticket.evidenceMediaKind === 'video' || ticket.evidenceVideoName) return 'video';
  if (ticket.evidenceMediaKind === 'image' || ticket.evidenceImageBase64 || ticket.evidenceImageName) {
    return 'image';
  }
  const combined = `${ticket.evidenceDisplay || ''} ${ticket.evidenceLink || ''}`.toLowerCase();
  if (/\.(mp4|webm|mov)(\b|\?|$)/i.test(combined) || combined.includes('[video')) return 'video';
  if (/\.(png|jpe?g|webp)(\b|\?|$)/i.test(combined) || combined.includes('[ảnh')) return 'image';
  return '';
}

function createMediaBadge(ticket) {
  const kind = detectTicketMediaKind(ticket);
  if (!kind) return null;
  const span = document.createElement('span');
  span.className = 'media-badge';
  span.textContent = kind === 'video' ? '🎬 Video' : '🖼️ Ảnh';
  return span;
}

function appendEvidenceActionButtons(container, ticket) {
  const sessionVideo = sessionVideoMap.get(ticket.id);
  const target = resolveTicketDownloadTarget(ticket);
  const kind = detectTicketMediaKind(ticket);

  if (!ticket.evidenceImageBase64 && !sessionVideo && !target.url) {
    return;
  }

  const viewBtn = document.createElement('button');
  viewBtn.type = 'button';
  viewBtn.className = 'btn-secondary btn-sm';
  if (ticket.evidenceImageBase64) {
    viewBtn.textContent = 'Xem ảnh';
  } else if (sessionVideo || kind === 'video') {
    viewBtn.textContent = 'Xem video';
  } else {
    viewBtn.textContent = 'Xem tệp';
  }

  viewBtn.addEventListener('click', () => {
    if (ticket.evidenceImageBase64) {
      openImageModal(
        ticket.evidenceImageBase64,
        `${ticket.id} — ${ticket.evidenceImageName || 'Ảnh lỗi'}`,
        { isVideo: false, downloadName: target.downloadName }
      );
      return;
    }
    if (sessionVideo?.objectUrl) {
      openImageModal(
        sessionVideo.objectUrl,
        `${ticket.id} — ${sessionVideo.fileName || 'Video lỗi'}`,
        { isVideo: true, downloadName: target.downloadName }
      );
      return;
    }
    if (target.url) {
      window.open(target.url, '_blank', 'noopener,noreferrer');
    }
  });
  container.appendChild(viewBtn);

  const downloadBtn = document.createElement('button');
  downloadBtn.type = 'button';
  downloadBtn.className = 'btn-teal-download btn-sm';
  downloadBtn.textContent = '⬇ Tải về';
  downloadBtn.addEventListener('click', () => {
    downloadFromUrl(target.url, target.downloadName);
  });
  container.appendChild(downloadBtn);
}

function openImageModal(src, title, options = {}) {
  const modal = document.getElementById('image-modal');
  const modalImg = document.getElementById('image-modal-img');
  const modalVideo = document.getElementById('image-modal-video');
  const modalTitle = document.getElementById('image-modal-title');
  if (!modal) return;

  const isVideo = Boolean(options.isVideo);
  currentModalMedia = {
    src,
    downloadName: options.downloadName || (isVideo ? 'video-loi.mp4' : 'bang-chung.png'),
  };

  if (modalImg) {
    if (!isVideo) {
      modalImg.src = src;
      modalImg.hidden = false;
    } else {
      modalImg.src = '';
      modalImg.hidden = true;
    }
  }

  if (modalVideo) {
    if (isVideo) {
      modalVideo.src = src;
      modalVideo.hidden = false;
    } else {
      modalVideo.pause?.();
      modalVideo.removeAttribute('src');
      modalVideo.load?.();
      modalVideo.hidden = true;
    }
  }

  if (modalTitle) modalTitle.textContent = title || 'Bằng chứng';
  modal.hidden = false;
}

function closeImageModal() {
  const modal = document.getElementById('image-modal');
  const modalImg = document.getElementById('image-modal-img');
  const modalVideo = document.getElementById('image-modal-video');
  if (!modal) return;
  modal.hidden = true;
  currentModalMedia = { src: '', downloadName: 'bang-chung.png' };
  if (modalImg) {
    modalImg.src = '';
    modalImg.hidden = true;
  }
  if (modalVideo) {
    modalVideo.pause?.();
    modalVideo.removeAttribute('src');
    modalVideo.load?.();
    modalVideo.hidden = true;
  }
}

function showHistoryStatus(message) {
  const statusEl = document.getElementById('history-status-msg');
  if (!statusEl) return;
  if (!message) {
    statusEl.textContent = '';
    statusEl.hidden = true;
    return;
  }
  statusEl.textContent = message;
  statusEl.hidden = false;
}

function createMetaLine(label, value, isLink = false) {
  const row = document.createElement('div');
  const strong = document.createElement('strong');
  strong.textContent = `${label}: `;
  row.appendChild(strong);

  if (isLink && value) {
    const anchor = document.createElement('a');
    anchor.href = value;
    anchor.target = '_blank';
    anchor.rel = 'noopener noreferrer';
    anchor.textContent = value;
    row.appendChild(anchor);
  } else {
    row.appendChild(document.createTextNode(value));
  }
  return row;
}

function renderHistoryList() {
  const root = document.getElementById('history-list-root');
  const searchInput = document.getElementById('history-search-input');
  const deptFilter = document.getElementById('history-dept-filter');
  const exportBtn = document.getElementById('btn-export-excel');
  const clearBtn = document.getElementById('btn-clear-history');

  if (!root) return;

  const allTickets = getTickets();
  if (exportBtn) exportBtn.disabled = allTickets.length === 0;
  if (clearBtn) clearBtn.disabled = allTickets.length === 0;

  const query = String(searchInput?.value || '').trim().toLowerCase();
  const dept = String(deptFilter?.value || '').trim();

  const filtered = allTickets.filter((ticket) => {
    if (dept && ticket.department !== dept) return false;
    if (!query) return true;
    const haystack = `${ticket.id} ${ticket.department} ${ticket.studentInfo}`.toLowerCase();
    return haystack.includes(query);
  });

  root.innerHTML = '';

  if (allTickets.length === 0) {
    root.appendChild(
      createEmptyState(
        '📋',
        'Chưa có phiếu lỗi nào được lưu cục bộ',
        'Các phiếu bạn gửi từ thiết bị này sẽ xuất hiện tại đây để tiện copy lại mẫu Zalo hoặc xuất file Excel.'
      )
    );
    return;
  }

  if (filtered.length === 0) {
    root.appendChild(
      createEmptyState(
        '🔎',
        'Không tìm thấy phiếu phù hợp',
        'Hãy thử xóa từ khóa tìm kiếm hoặc chọn "Tất cả bộ phận" để xem lại toàn bộ danh sách.'
      )
    );
    return;
  }

  filtered.forEach((ticket) => {
    const item = document.createElement('article');
    item.className = 'ticket-item';

    const top = document.createElement('div');
    top.className = 'ticket-item-top';

    const idGroup = document.createElement('div');
    idGroup.className = 'ticket-id-group';

    const codeSpan = document.createElement('span');
    codeSpan.className = 'ticket-code';
    codeSpan.textContent = ticket.id;

    const deptSpan = document.createElement('span');
    deptSpan.className = 'dept-pill';
    deptSpan.textContent = ticket.department;

    idGroup.appendChild(codeSpan);
    idGroup.appendChild(deptSpan);
    const mediaBadge = createMediaBadge(ticket);
    if (mediaBadge) idGroup.appendChild(mediaBadge);

    const timeSpan = document.createElement('span');
    timeSpan.className = 'ticket-time';
    timeSpan.textContent = formatDateTimeVN(ticket.createdAt);

    top.appendChild(idGroup);
    top.appendChild(timeSpan);
    item.appendChild(top);

    const meta = document.createElement('div');
    meta.className = 'ticket-meta';
    meta.appendChild(createMetaLine('Học viên', ticket.studentInfo));
    if (ticket.errorUrl) {
      meta.appendChild(createMetaLine('Link lỗi', ticket.errorUrl, true));
    }
    if (ticket.evidenceLink) {
      meta.appendChild(createMetaLine('Bằng chứng (Link)', ticket.evidenceLink, true));
    }
    if (ticket.evidenceImageName) {
      meta.appendChild(createMetaLine('Ảnh đính kèm', ticket.evidenceImageName));
    }
    if (ticket.evidenceVideoName) {
      meta.appendChild(createMetaLine('Video đính kèm', ticket.evidenceVideoName));
    }
    if (ticket.description) {
      meta.appendChild(createMetaLine('Mô tả', ticket.description));
    }
    if (ticket.reporterName) {
      meta.appendChild(createMetaLine('Người báo', ticket.reporterName));
    }
    item.appendChild(meta);

    const actions = document.createElement('div');
    actions.className = 'ticket-item-actions';

    appendEvidenceActionButtons(actions, ticket);

    const copyBtn = document.createElement('button');
    copyBtn.type = 'button';
    copyBtn.className = 'btn-secondary btn-sm';
    copyBtn.textContent = 'Copy lại mẫu Zalo';
    const histCopyCtrl = createTwoStepCopyController(copyBtn, {
      defaultLabel: 'Copy lại mẫu Zalo',
      onFeedback: (msg) => showHistoryStatus(msg),
    });
    copyBtn.addEventListener('click', async () => {
      await histCopyCtrl.handleClick(ticket);
    });
    actions.appendChild(copyBtn);

    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'btn-danger-outline btn-sm';
    delBtn.textContent = 'Xóa phiếu';
    delBtn.addEventListener('click', () => {
      const confirmed = window.confirm(`Bạn có chắc muốn xóa phiếu ${ticket.id}?`);
      if (!confirmed) return;
      deleteTicket(ticket.id);
      updateHistoryBadge();
      renderHistoryList();
      showHistoryStatus(`Đã xóa phiếu ${ticket.id}.`);
    });
    actions.appendChild(delBtn);

    item.appendChild(actions);
    root.appendChild(item);
  });
}

function initHistoryTab() {
  const searchInput = document.getElementById('history-search-input');
  const deptFilter = document.getElementById('history-dept-filter');
  const exportBtn = document.getElementById('btn-export-excel');
  const clearBtn = document.getElementById('btn-clear-history');
  const modalClose = document.getElementById('image-modal-close');
  const modalDownload = document.getElementById('image-modal-download');
  const modalBackdrop = document.getElementById('image-modal-backdrop');

  searchInput?.addEventListener('input', () => renderHistoryList());
  deptFilter?.addEventListener('change', () => renderHistoryList());

  exportBtn?.addEventListener('click', () => {
    const tickets = getTickets();
    const res = exportTicketsToExcel(tickets);
    showHistoryStatus(
      res.ok
        ? `Đã xuất file Excel: ${res.fileName} (${tickets.length} phiếu).`
        : res.message || 'Không thể xuất file Excel.'
    );
  });

  clearBtn?.addEventListener('click', () => {
    const tickets = getTickets();
    if (tickets.length === 0) return;
    const confirmed = window.confirm(
      `Bạn có chắc muốn xóa toàn bộ ${tickets.length} phiếu đã lưu cục bộ? Hãy đảm bảo bạn đã xuất Excel trước khi xóa.`
    );
    if (!confirmed) return;
    clearTickets();
    updateHistoryBadge();
    renderHistoryList();
    showHistoryStatus('Đã xóa toàn bộ lịch sử cục bộ.');
  });

  modalDownload?.addEventListener('click', () => {
    if (!currentModalMedia.src) return;
    downloadFromUrl(currentModalMedia.src, currentModalMedia.downloadName);
  });
  modalClose?.addEventListener('click', closeImageModal);
  modalBackdrop?.addEventListener('click', closeImageModal);
}

function getStatusClass(status) {
  if (status === 'Đã khắc phục') return 'status-resolved';
  if (status === 'Đang kiểm tra') return 'status-checking';
  return 'status-waiting';
}

function getSeverityClass(severity) {
  if (severity === 'Khẩn cấp') return 'severity-urgent';
  if (severity === 'Cao') return 'severity-high';
  if (severity === 'Thấp') return 'severity-low';
  return 'severity-medium';
}

function showLookupStatus(message) {
  const el = document.getElementById('lookup-status-msg');
  if (!el) return;
  if (!message) {
    el.textContent = '';
    el.hidden = true;
    return;
  }
  el.textContent = message;
  el.hidden = false;
}

function createEmptyState(icon, title, desc) {
  const box = document.createElement('div');
  box.className = 'history-empty';

  const iconEl = document.createElement('div');
  iconEl.className = 'empty-state-icon';
  iconEl.setAttribute('aria-hidden', 'true');
  iconEl.textContent = icon;

  const titleEl = document.createElement('p');
  titleEl.className = 'empty-state-title';
  titleEl.textContent = title;

  const descEl = document.createElement('p');
  descEl.className = 'empty-state-desc';
  descEl.textContent = desc;

  box.appendChild(iconEl);
  box.appendChild(titleEl);
  box.appendChild(descEl);
  return box;
}

function renderLookupResults(tickets) {
  const root = document.getElementById('lookup-results-root');
  if (!root) return;
  root.innerHTML = '';

  if (!tickets || tickets.length === 0) {
    root.appendChild(
      createEmptyState(
        '🔎',
        'Không tìm thấy phiếu lỗi phù hợp',
        'Vui lòng kiểm tra lại Mã phiếu (#ERR-...) hoặc thử tìm theo tên/email học viên.'
      )
    );
    return;
  }

  tickets.forEach((ticket) => {
    const item = document.createElement('article');
    item.className = 'ticket-item';

    const top = document.createElement('div');
    top.className = 'ticket-item-top';

    const idGroup = document.createElement('div');
    idGroup.className = 'ticket-id-group';

    const codeSpan = document.createElement('span');
    codeSpan.className = 'ticket-code';
    codeSpan.textContent = ticket.id;

    const deptSpan = document.createElement('span');
    deptSpan.className = 'dept-pill';
    deptSpan.textContent = ticket.department;

    const sevSpan = document.createElement('span');
    const sevText = ticket.severity || 'Trung bình';
    sevSpan.className = `severity-pill ${getSeverityClass(sevText)}`;
    sevSpan.textContent = sevText;

    const statusSpan = document.createElement('span');
    const statusText = ticket.status || 'Chờ xử lý';
    statusSpan.className = `status-pill ${getStatusClass(statusText)}`;
    statusSpan.textContent = statusText;

    idGroup.appendChild(codeSpan);
    idGroup.appendChild(deptSpan);
    idGroup.appendChild(sevSpan);
    idGroup.appendChild(statusSpan);

    const timeSpan = document.createElement('span');
    timeSpan.className = 'ticket-time';
    timeSpan.textContent = formatDateTimeVN(ticket.createdAt);

    top.appendChild(idGroup);
    top.appendChild(timeSpan);
    item.appendChild(top);

    const meta = document.createElement('div');
    meta.className = 'ticket-meta';
    meta.appendChild(createMetaLine('Học viên', ticket.studentInfo));
    meta.appendChild(
      createMetaLine('Người phụ trách IT', ticket.assignee || 'Chưa phân công')
    );
    meta.appendChild(
      createMetaLine('Ghi chú xử lý', ticket.resolutionNote || 'Chưa có ghi chú từ IT')
    );
    if (ticket.description) {
      meta.appendChild(createMetaLine('Mô tả lỗi', ticket.description));
    }
    item.appendChild(meta);

    root.appendChild(item);
  });
}

function initLookupTab() {
  const form = document.getElementById('lookup-form');
  const queryInput = document.getElementById('lookup-query-input');
  const submitBtn = document.getElementById('btn-lookup-submit');
  const refreshBtn = document.getElementById('btn-lookup-refresh');

  if (!form || !queryInput) return;

  async function executeLookup() {
    const query = String(queryInput.value || '').trim();
    if (!query) {
      showLookupStatus('Vui lòng nhập Mã phiếu (#ERR-...) hoặc tên/email học viên để tra cứu.');
      return;
    }

    showLookupStatus('Đang tải tiến độ mới nhất từ Google Sheets...');
    if (submitBtn) submitBtn.disabled = true;
    if (refreshBtn) refreshBtn.disabled = true;

    const res = await fetchTicketsRemote(query);

    if (submitBtn) submitBtn.disabled = false;
    if (refreshBtn) refreshBtn.disabled = false;

    if (!res.ok) {
      showLookupStatus(res.message || 'Không thể tra cứu dữ liệu.');
      return;
    }

    showLookupStatus(`Tìm thấy ${res.tickets.length} phiếu khớp với "${query}".`);
    renderLookupResults(res.tickets);
  }

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    executeLookup();
  });

  refreshBtn?.addEventListener('click', () => {
    executeLookup();
  });
}

function isAdminUnlocked() {
  try {
    return sessionStorage.getItem(ADMIN_SESSION_KEY) === '1';
  } catch {
    return false;
  }
}

function setAdminUnlocked(unlocked) {
  try {
    if (unlocked) {
      sessionStorage.setItem(ADMIN_SESSION_KEY, '1');
    } else {
      sessionStorage.removeItem(ADMIN_SESSION_KEY);
    }
  } catch {
    // Bỏ qua nếu sessionStorage bị chặn
  }
}

let adminTicketsCache = [];

function showAdminStatus(message) {
  const el = document.getElementById('admin-status-msg');
  if (!el) return;
  if (!message) {
    el.textContent = '';
    el.hidden = true;
    return;
  }
  el.textContent = message;
  el.hidden = false;
}

function renderAdminStats(tickets) {
  const stats = computeAdminStats(tickets);

  const totalEl = document.getElementById('kpi-total');
  const urgentEl = document.getElementById('kpi-urgent-pending');
  const progressEl = document.getElementById('kpi-in-progress');
  const resolvedEl = document.getElementById('kpi-resolved');
  const barsRoot = document.getElementById('dept-breakdown-bars');

  if (totalEl) totalEl.textContent = String(stats.total);
  if (urgentEl) urgentEl.textContent = String(stats.urgentPending);
  if (progressEl) progressEl.textContent = String(stats.inProgress);
  if (resolvedEl) resolvedEl.textContent = String(stats.resolved);

  if (!barsRoot) return;
  barsRoot.innerHTML = '';

  DEPARTMENTS.forEach((dept) => {
    const count = stats.byDepartment[dept] || 0;
    const pct = stats.total > 0 ? Math.round((count / stats.total) * 100) : 0;

    const item = document.createElement('div');
    item.className = 'breakdown-item';

    const head = document.createElement('div');
    head.className = 'breakdown-head';
    const labelSpan = document.createElement('span');
    labelSpan.textContent = dept;
    const countSpan = document.createElement('span');
    countSpan.textContent = `${count} (${pct}%)`;
    head.appendChild(labelSpan);
    head.appendChild(countSpan);

    const track = document.createElement('div');
    track.className = 'breakdown-track';
    const fill = document.createElement('div');
    fill.className = 'breakdown-fill';
    fill.style.width = `${pct}%`;
    track.appendChild(fill);

    item.appendChild(head);
    item.appendChild(track);
    barsRoot.appendChild(item);
  });
}

function renderAdminTicketsList() {
  const root = document.getElementById('admin-tickets-root');
  const searchInput = document.getElementById('admin-search-input');
  const statusFilter = document.getElementById('admin-status-filter');
  const severityFilter = document.getElementById('admin-severity-filter');
  const deptFilter = document.getElementById('admin-dept-filter');
  const exportBtn = document.getElementById('btn-admin-export-excel');

  if (!root) return;
  if (exportBtn) exportBtn.disabled = adminTicketsCache.length === 0;

  const query = String(searchInput?.value || '').trim().toLowerCase();
  const statusVal = String(statusFilter?.value || '').trim();
  const severityVal = String(severityFilter?.value || '').trim();
  const deptVal = String(deptFilter?.value || '').trim();

  const filtered = adminTicketsCache.filter((ticket) => {
    if (statusVal && (ticket.status || 'Chờ xử lý') !== statusVal) return false;
    if (severityVal && (ticket.severity || 'Trung bình') !== severityVal) return false;
    if (deptVal && ticket.department !== deptVal) return false;
    if (!query) return true;
    const haystack = `${ticket.id} ${ticket.studentInfo} ${ticket.reporterName || ''} ${ticket.assignee || ''}`.toLowerCase();
    return haystack.includes(query);
  });

  root.innerHTML = '';

  if (adminTicketsCache.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'history-empty';
    empty.textContent = 'Chưa có phiếu lỗi nào để quản lý.';
    root.appendChild(empty);
    return;
  }

  if (filtered.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'history-empty';
    empty.textContent = 'Không có phiếu nào khớp với bộ lọc hiện tại.';
    root.appendChild(empty);
    return;
  }

  filtered.forEach((ticket) => {
    const item = document.createElement('article');
    item.className = 'ticket-item';

    const top = document.createElement('div');
    top.className = 'ticket-item-top';

    const idGroup = document.createElement('div');
    idGroup.className = 'ticket-id-group';

    const codeSpan = document.createElement('span');
    codeSpan.className = 'ticket-code';
    codeSpan.textContent = ticket.id;

    const deptSpan = document.createElement('span');
    deptSpan.className = 'dept-pill';
    deptSpan.textContent = ticket.department;

    const sevText = ticket.severity || 'Trung bình';
    const sevSpan = document.createElement('span');
    sevSpan.className = `severity-pill ${getSeverityClass(sevText)}`;
    sevSpan.textContent = sevText;

    const statusText = ticket.status || 'Chờ xử lý';
    const statusSpan = document.createElement('span');
    statusSpan.className = `status-pill ${getStatusClass(statusText)}`;
    statusSpan.textContent = statusText;

    idGroup.appendChild(codeSpan);
    idGroup.appendChild(deptSpan);
    idGroup.appendChild(sevSpan);
    idGroup.appendChild(statusSpan);
    const adminMediaBadge = createMediaBadge(ticket);
    if (adminMediaBadge) idGroup.appendChild(adminMediaBadge);

    const timeSpan = document.createElement('span');
    timeSpan.className = 'ticket-time';
    timeSpan.textContent = formatDateTimeVN(ticket.createdAt);

    top.appendChild(idGroup);
    top.appendChild(timeSpan);
    item.appendChild(top);

    const meta = document.createElement('div');
    meta.className = 'ticket-meta';
    meta.appendChild(createMetaLine('Học viên', ticket.studentInfo));
    if (ticket.reporterName) {
      meta.appendChild(createMetaLine('Người báo', ticket.reporterName));
    }
    if (ticket.errorUrl) {
      meta.appendChild(createMetaLine('Link lỗi', ticket.errorUrl, true));
    }
    const evidenceText =
      ticket.evidenceDisplay ||
      ticket.evidenceDriveUrl ||
      ticket.evidenceLink ||
      ticket.evidenceVideoName ||
      ticket.evidenceImageName;
    if (evidenceText) {
      meta.appendChild(createMetaLine('Bằng chứng', evidenceText, /^https?:\/\//i.test(evidenceText)));
    }
    if (ticket.description) {
      meta.appendChild(createMetaLine('Mô tả', ticket.description));
    }
    item.appendChild(meta);

    const adminMediaRow = document.createElement('div');
    adminMediaRow.className = 'ticket-item-actions';
    adminMediaRow.style.marginBottom = '8px';
    appendEvidenceActionButtons(adminMediaRow, ticket);
    if (adminMediaRow.children.length > 0) {
      item.appendChild(adminMediaRow);
    }

    // Form cập nhật IT
    const editGrid = document.createElement('div');
    editGrid.className = 'admin-edit-grid';

    const assigneeWrap = document.createElement('div');
    const assigneeLabel = document.createElement('label');
    assigneeLabel.className = 'field-label';
    assigneeLabel.textContent = 'Người phụ trách IT';
    const assigneeInput = document.createElement('input');
    assigneeInput.type = 'text';
    assigneeInput.className = 'text-input';
    assigneeInput.placeholder = 'VD: Minh IT';
    assigneeInput.value = ticket.assignee || '';
    assigneeWrap.appendChild(assigneeLabel);
    assigneeWrap.appendChild(assigneeInput);

    const statusWrap = document.createElement('div');
    const statusLabel = document.createElement('label');
    statusLabel.className = 'field-label';
    statusLabel.textContent = 'Trạng thái xử lý';
    const statusSelect = document.createElement('select');
    statusSelect.className = 'text-input select-input';
    TICKET_STATUSES.forEach((st) => {
      const opt = document.createElement('option');
      opt.value = st;
      opt.textContent = st;
      if (st === statusText) opt.selected = true;
      statusSelect.appendChild(opt);
    });
    statusWrap.appendChild(statusLabel);
    statusWrap.appendChild(statusSelect);

    const noteWrap = document.createElement('div');
    noteWrap.className = 'admin-edit-full';
    const noteLabel = document.createElement('label');
    noteLabel.className = 'field-label';
    noteLabel.textContent = 'Ghi chú xử lý / Nguyên nhân';
    const noteInput = document.createElement('textarea');
    noteInput.className = 'text-input textarea-input';
    noteInput.rows = 2;
    noteInput.placeholder = 'Nhập nguyên nhân hoặc hướng khắc phục...';
    noteInput.value = ticket.resolutionNote || '';
    noteWrap.appendChild(noteLabel);
    noteWrap.appendChild(noteInput);

    const saveRow = document.createElement('div');
    saveRow.className = 'admin-edit-full admin-save-row';
    const saveBtn = document.createElement('button');
    saveBtn.type = 'button';
    saveBtn.className = 'btn-primary btn-sm';
    saveBtn.textContent = 'Lưu & Đồng bộ';
    const feedbackSpan = document.createElement('span');
    feedbackSpan.className = 'admin-save-feedback';

    saveBtn.addEventListener('click', async () => {
      const nextStatus = statusSelect.value;
      const nextAssignee = assigneeInput.value.trim();
      const nextNote = noteInput.value.trim();

      saveBtn.disabled = true;
      saveBtn.textContent = 'Đang lưu...';
      feedbackSpan.textContent = '';

      // Cập nhật cache & localStorage trước
      adminTicketsCache = adminTicketsCache.map((t) =>
        t.id === ticket.id
          ? { ...t, status: nextStatus, assignee: nextAssignee, resolutionNote: nextNote }
          : t
      );
      updateTicketLocal(ticket.id, {
        status: nextStatus,
        assignee: nextAssignee,
        resolutionNote: nextNote,
      });

      const hasWebhook = Boolean(getWebhookUrl());
      if (hasWebhook) {
        const remoteRes = await updateTicketRemote({
          id: ticket.id,
          status: nextStatus,
          assignee: nextAssignee,
          resolutionNote: nextNote,
        });
        if (remoteRes.ok) {
          feedbackSpan.style.color = 'var(--success)';
          feedbackSpan.textContent = 'Đã đồng bộ Google Sheets!';
        } else {
          feedbackSpan.style.color = 'var(--danger)';
          feedbackSpan.textContent = remoteRes.message || 'Lỗi đồng bộ Google Sheets.';
        }
      } else {
        feedbackSpan.style.color = 'var(--warning)';
        feedbackSpan.textContent = 'Đã lưu cục bộ (chưa cấu hình Webhook).';
      }

      saveBtn.disabled = false;
      saveBtn.textContent = 'Lưu & Đồng bộ';
      statusSpan.className = `status-pill ${getStatusClass(nextStatus)}`;
      statusSpan.textContent = nextStatus;
      renderAdminStats(adminTicketsCache);
    });

    saveRow.appendChild(saveBtn);
    saveRow.appendChild(feedbackSpan);

    editGrid.appendChild(assigneeWrap);
    editGrid.appendChild(statusWrap);
    editGrid.appendChild(noteWrap);
    editGrid.appendChild(saveRow);

    item.appendChild(editGrid);
    root.appendChild(item);
  });
}

async function loadAdminDashboard() {
  const webhookUrl = getWebhookUrl();
  if (!webhookUrl) {
    adminTicketsCache = getTickets();
    renderAdminStats(adminTicketsCache);
    renderAdminTicketsList();
    showAdminStatus(
      `Chưa cấu hình Google Apps Script Webhook — đang hiển thị ${adminTicketsCache.length} phiếu từ bộ nhớ cục bộ.`
    );
    return;
  }

  showAdminStatus('Đang đồng bộ dữ liệu từ Google Sheets...');
  const res = await fetchTicketsRemote('');
  if (!res.ok) {
    adminTicketsCache = getTickets();
    renderAdminStats(adminTicketsCache);
    renderAdminTicketsList();
    showAdminStatus(
      `${res.message || 'Lỗi kết nối'} Đang hiển thị ${adminTicketsCache.length} phiếu cục bộ.`
    );
    return;
  }

  adminTicketsCache = res.tickets;
  renderAdminStats(adminTicketsCache);
  renderAdminTicketsList();
  showAdminStatus(`Đã tải ${adminTicketsCache.length} phiếu từ Google Sheets.`);
}

function initAdminTab() {
  const pinGate = document.getElementById('admin-pin-gate');
  const dashboard = document.getElementById('admin-dashboard');
  const pinForm = document.getElementById('admin-pin-form');
  const pinInput = document.getElementById('admin-pin-input');
  const pinError = document.getElementById('admin-pin-error');
  const lockBtn = document.getElementById('btn-admin-lock');
  const refreshBtn = document.getElementById('btn-admin-refresh');

  const webhookInput = document.getElementById('admin-webhook-input');
  const saveWebhookBtn = document.getElementById('btn-save-webhook');
  const testWebhookBtn = document.getElementById('btn-test-webhook');
  const webhookMsg = document.getElementById('webhook-settings-msg');

  const adminSearchInput = document.getElementById('admin-search-input');
  const adminStatusFilter = document.getElementById('admin-status-filter');
  const adminSeverityFilter = document.getElementById('admin-severity-filter');
  const adminDeptFilter = document.getElementById('admin-dept-filter');
  const adminExportBtn = document.getElementById('btn-admin-export-excel');

  if (!pinGate || !dashboard) return;

  function syncAdminVisibility() {
    const unlocked = isAdminUnlocked();
    pinGate.hidden = unlocked;
    dashboard.hidden = !unlocked;
    if (unlocked && webhookInput) {
      webhookInput.value = getWebhookUrl();
    }
  }

  function showWebhookMsg(text, isError = false) {
    if (!webhookMsg) return;
    webhookMsg.textContent = text;
    webhookMsg.style.color = isError ? 'var(--danger)' : 'var(--primary-hover)';
    webhookMsg.hidden = false;
  }

  pinForm?.addEventListener('submit', (event) => {
    event.preventDefault();
    const entered = String(pinInput?.value || '').trim();
    if (entered !== DEFAULT_ADMIN_PIN) {
      if (pinError) {
        pinError.textContent = 'Mã PIN không đúng. Vui lòng thử lại.';
        pinError.hidden = false;
      }
      return;
    }

    if (pinError) {
      pinError.textContent = '';
      pinError.hidden = true;
    }
    if (pinInput) pinInput.value = '';
    setAdminUnlocked(true);
    syncAdminVisibility();
    loadAdminDashboard();
  });

  lockBtn?.addEventListener('click', () => {
    setAdminUnlocked(false);
    syncAdminVisibility();
  });

  refreshBtn?.addEventListener('click', () => {
    loadAdminDashboard();
  });

  saveWebhookBtn?.addEventListener('click', () => {
    const url = webhookInput?.value || '';
    const res = setWebhookUrl(url);
    if (!res.ok) {
      showWebhookMsg(res.message || 'URL không hợp lệ.', true);
      return;
    }
    showWebhookMsg(
      url.trim()
        ? 'Đã lưu URL Webhook. Bấm "Tải lại dữ liệu" hoặc "Kiểm tra kết nối".'
        : 'Đã xóa URL Webhook (chế độ cục bộ).'
    );
  });

  testWebhookBtn?.addEventListener('click', async () => {
    const url = String(webhookInput?.value || '').trim();
    if (!url) {
      showWebhookMsg('Vui lòng nhập URL Web App (/exec) trước khi kiểm tra.', true);
      return;
    }
    showWebhookMsg('Đang kiểm tra kết nối tới Google Sheets...');
    const res = await fetchTicketsRemote('', { webhookUrl: url });
    if (!res.ok) {
      showWebhookMsg(res.message || 'Kết nối thất bại.', true);
      return;
    }
    showWebhookMsg(`Kết nối thành công! Tìm thấy ${res.tickets.length} phiếu trên Google Sheets.`);
  });

  adminSearchInput?.addEventListener('input', () => renderAdminTicketsList());
  adminStatusFilter?.addEventListener('change', () => renderAdminTicketsList());
  adminSeverityFilter?.addEventListener('change', () => renderAdminTicketsList());
  adminDeptFilter?.addEventListener('change', () => renderAdminTicketsList());

  adminExportBtn?.addEventListener('click', () => {
    const res = exportTicketsToExcel(adminTicketsCache);
    showAdminStatus(
      res.ok
        ? `Đã xuất file Excel tổng hợp: ${res.fileName} (${adminTicketsCache.length} phiếu).`
        : res.message || 'Không thể xuất file Excel.'
    );
  });

  syncAdminVisibility();
  if (isAdminUnlocked()) {
    loadAdminDashboard();
  }
}

function getCleanAppUrl() {
  if (
    typeof window !== 'undefined' &&
    window.location.origin &&
    window.location.origin !== 'null'
  ) {
    return `${window.location.origin}${window.location.pathname}`;
  }
  return String(window.location.href || '').split('#')[0].split('?')[0];
}

function initQrModal() {
  const openBtn = document.getElementById('btn-open-qr');
  const modal = document.getElementById('qr-modal');
  const closeBtn = document.getElementById('qr-modal-close');
  const backdrop = document.getElementById('qr-modal-backdrop');
  const canvas = document.getElementById('qr-canvas');
  const urlInput = document.getElementById('qr-url-input');
  const errorEl = document.getElementById('qr-error-msg');
  const copyUrlBtn = document.getElementById('btn-copy-qr-url');
  const downloadBtn = document.getElementById('btn-download-qr');

  if (!openBtn || !modal) return;

  function drawQrForValue(rawValue) {
    const val = String(rawValue || '').trim();
    if (!canvas) return false;
    try {
      renderQrToCanvas(canvas, val, { targetSize: 240, quietZone: 4 });
      if (errorEl) {
        errorEl.textContent = '';
        errorEl.hidden = true;
      }
      if (downloadBtn) downloadBtn.disabled = false;
      return true;
    } catch (err) {
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
      }
      if (errorEl) {
        errorEl.textContent = err?.message || 'Không thể tạo mã QR.';
        errorEl.hidden = false;
      }
      if (downloadBtn) downloadBtn.disabled = true;
      return false;
    }
  }

  function openQr() {
    const cleanUrl = getCleanAppUrl();
    if (urlInput) urlInput.value = cleanUrl;
    modal.hidden = false;
    drawQrForValue(cleanUrl);
  }

  function closeQr() {
    modal.hidden = true;
  }

  openBtn.addEventListener('click', openQr);
  closeBtn?.addEventListener('click', closeQr);
  backdrop?.addEventListener('click', closeQr);

  urlInput?.addEventListener('input', () => {
    drawQrForValue(urlInput.value);
  });

  copyUrlBtn?.addEventListener('click', async () => {
    const targetUrl = String(urlInput?.value || getCleanAppUrl()).trim();
    if (!targetUrl) return;
    const ok = await copyTextToClipboard(targetUrl);
    copyUrlBtn.textContent = ok ? 'Đã copy!' : 'Không thể copy';
    if (ok) copyUrlBtn.classList.add('btn-copied');
    setTimeout(() => {
      copyUrlBtn.textContent = 'Copy đường link';
      copyUrlBtn.classList.remove('btn-copied');
    }, 2000);
  });

  downloadBtn?.addEventListener('click', () => {
    if (!canvas) return;
    const dataUrl = canvas.toDataURL('image/png');
    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = 'InterGreat-Helpdesk-QR.png';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  });
}

document.addEventListener('DOMContentLoaded', () => {
  initTabs();
  initQrModal();
  initReportForm();
  initLookupTab();
  initHistoryTab();
  initAdminTab();
  updateHistoryBadge();
  renderHistoryList();
});
