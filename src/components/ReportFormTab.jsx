import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  GraduationCap,
  Headset,
  BookOpenCheck,
  Building2,
  Check,
  User,
  Link2,
  Paperclip,
  UploadCloud,
  MessageSquarePlus,
  Flame,
  AlertTriangle,
  Clock,
  CheckCircle2,
  Send,
  MicOff,
  VideoOff,
  VolumeX,
  WifiOff,
  Lightbulb,
} from 'lucide-react';
import { SENDER_STORAGE_KEY } from '../config.js';
import { addTicket, getTickets, updateTicketLocal } from '../utils/storage.js';
import {
  LARGE_VIDEO_THRESHOLD_BYTES,
  UPLOAD_CHUNK_BYTES,
  compressImageToBase64,
  validateEvidenceFile,
  readFileAsDataUrl,
  formatFileSize,
  buildEvidenceDownloadName,
  validateTicketForm,
  generateTicketId,
} from '../utils/ticketUtils.js';
import { formatZaloMessage } from '../utils/zaloFormatter.js';
import {
  getWebhookUrl,
  createTicketRemote,
  initResumableUploadRemote,
  uploadFileInChunksToDrive,
  setPublicPermissionRemote,
} from '../utils/syncService.js';
import {
  downloadFromUrl,
  resolveTicketDownloadTarget,
  useTwoStepZaloCopy,
} from '../utils/mediaHelpers.js';

const DEPT_OPTIONS = [
  { code: 'GV', desc: 'Giáo viên', Icon: GraduationCap },
  { code: 'EC', desc: 'Tư vấn tuyển sinh', Icon: Headset },
  { code: 'AC', desc: 'Điều phối học thuật', Icon: BookOpenCheck },
  { code: 'B2B', desc: 'Đối tác doanh nghiệp', Icon: Building2 },
];

const SEVERITY_OPTIONS = [
  { value: 'Khẩn cấp', Icon: Flame },
  { value: 'Cao', Icon: AlertTriangle },
  { value: 'Trung bình', Icon: Clock },
  { value: 'Thấp', Icon: CheckCircle2 },
];

const COMMON_ISSUE_TEMPLATES = [
  {
    id: 'mic',
    label: 'Mất Mic / Không thu tiếng',
    Icon: MicOff,
    template: 'Mất Mic / Không thu tiếng trong lớp học.\n',
    tip: 'Mẹo kiểm tra nhanh trước khi gửi IT: Bấm biểu tượng ổ khóa (hoặc cài đặt trang) bên trái thanh địa chỉ Chrome → bật quyền Micro (Allow) → tải lại trang (F5) và kiểm tra giắc cắm/nút mute trên tai nghe.',
  },
  {
    id: 'camera',
    label: 'Mất Camera / Không lên hình',
    Icon: VideoOff,
    template: 'Mất Camera / Không lên hình trong lớp học.\n',
    tip: 'Mẹo kiểm tra nhanh trước khi gửi IT: Bấm biểu tượng ổ khóa trên thanh địa chỉ Chrome → bật quyền Camera (Allow), đồng thời đóng các ứng dụng khác đang chiếm Camera (Zalo, Zoom, Meet...) rồi tải lại trang.',
  },
  {
    id: 'speaker',
    label: 'Loa không nghe thấy / Bị rè',
    Icon: VolumeX,
    template: 'Loa không nghe thấy tiếng hoặc bị rè trong lớp học.\n',
    tip: 'Mẹo kiểm tra nhanh trước khi gửi IT: Kiểm tra biểu tượng Loa ở góc phải thanh Taskbar Windows để chọn đúng thiết bị đầu ra (tai nghe/loa mặc định), kiểm tra mức âm lượng và thử rút ra cắm lại tai nghe.',
  },
  {
    id: 'network',
    label: 'Không truy cập được Web / Lớp học',
    Icon: WifiOff,
    template: 'Không truy cập được vào trang web / phòng học trực tuyến.\n',
    tip: 'Mẹo kiểm tra nhanh trước khi gửi IT: Thử mở link bằng cửa sổ Ẩn danh (Ctrl + Shift + N), xóa cache trình duyệt hoặc chuyển thử sang mạng 4G/điểm phát sóng di động để kiểm tra lỗi do mạng nội bộ.',
  },
];

function getSeverityChipClass(sev, isSelected) {
  const base =
    'min-h-11 sm:min-h-10 px-2.5 py-2 text-[13px] font-semibold rounded-[8px] border inline-flex items-center justify-center gap-1.5 cursor-pointer transition-all duration-200 ';
  if (!isSelected) {
    return (
      base +
      'border-[#CCCCCC] dark:border-slate-600 bg-white dark:bg-slate-900 text-[#333333] dark:text-slate-200 hover:border-slate-400 dark:hover:border-slate-500 hover:bg-[#F9FAFB] dark:hover:bg-slate-800'
    );
  }
  if (sev === 'Khẩn cấp') {
    return base + 'border-rose-500 bg-rose-500/10 text-rose-600 dark:text-rose-400 shadow-xs';
  }
  if (sev === 'Cao') {
    return base + 'border-amber-500 bg-amber-500/10 text-amber-600 dark:text-amber-400 shadow-xs';
  }
  if (sev === 'Thấp') {
    return base + 'border-sky-500 bg-sky-500/10 text-sky-600 dark:text-sky-400 shadow-xs';
  }
  return base + 'border-emerald-500 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 shadow-xs';
}

const DRAFT_STORAGE_KEY = 'err_form_draft_v1';

function loadFormDraft() {
  try {
    const raw = localStorage.getItem(DRAFT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

function loadSavedSender() {
  try {
    return localStorage.getItem(SENDER_STORAGE_KEY) || '';
  } catch {
    return '';
  }
}

function clearFormDraft() {
  try {
    localStorage.removeItem(DRAFT_STORAGE_KEY);
  } catch {
    // Ignore
  }
}

export default function ReportFormTab({
  isActive,
  sessionVideoMap,
  onTicketCreated,
  onTicketSuccessModal,
  onToast,
}) {
  const initialDraft = useRef(loadFormDraft());
  const [department, setDepartment] = useState(initialDraft.current?.department || '');
  const [severity, setSeverity] = useState(initialDraft.current?.severity || 'Trung bình');
  const [studentInfo, setStudentInfo] = useState(initialDraft.current?.studentInfo || '');
  const [errorUrl, setErrorUrl] = useState(initialDraft.current?.errorUrl || '');
  const [evidenceLink, setEvidenceLink] = useState(initialDraft.current?.evidenceLink || '');
  const [description, setDescription] = useState(initialDraft.current?.description || '');
  const [selectedQuickIssue, setSelectedQuickIssue] = useState(null);
  const [reporterName, setReporterName] = useState(
    initialDraft.current?.reporterName || loadSavedSender()
  );

  const [mediaState, setMediaState] = useState({
    mediaKind: '',
    imageName: '',
    imageBase64: '',
    videoName: '',
    videoSize: 0,
    videoObjectUrl: '',
    videoFile: null,
    fileLabel: 'Chọn ảnh hoặc video (.png, .jpg, .mp4, .mov — tối đa 150MB)',
    previewMeta: '',
  });

  const [errors, setErrors] = useState({});
  const isEvidenceRequired = department === 'EC' || department === 'B2B';
  const [globalError, setGlobalError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(null); // { pct, label }
  const [resultState, setResultState] = useState(null); // { ticket, syncOk, syncNote }

  // Tự động lưu ghi nhớ Người báo lỗi vào localStorage
  useEffect(() => {
    const trimmed = reporterName.trim();
    if (!trimmed) return;
    try {
      localStorage.setItem(SENDER_STORAGE_KEY, trimmed);
    } catch {
      // Ignore
    }
  }, [reporterName]);

  // Tự động lưu nháp form vào localStorage
  useEffect(() => {
    if (resultState) return;
    try {
      const hasAny =
        department ||
        studentInfo ||
        errorUrl ||
        evidenceLink ||
        description ||
        reporterName ||
        severity !== 'Trung bình';
      if (!hasAny) {
        localStorage.removeItem(DRAFT_STORAGE_KEY);
        return;
      }
      localStorage.setItem(
        DRAFT_STORAGE_KEY,
        JSON.stringify({
          department,
          severity,
          studentInfo,
          errorUrl,
          evidenceLink,
          description,
          reporterName,
        })
      );
    } catch {
      // Ignore quota errors on draft
    }
  }, [department, severity, studentInfo, errorUrl, evidenceLink, description, reporterName, resultState]);

  const fileInputRef = useRef(null);
  const resultCardRef = useRef(null);
  const globalErrRef = useRef(null);

  const copyCtrl = useTwoStepZaloCopy('Copy mẫu gửi Zalo');

  const clearMedia = useCallback((revokeUrl = true) => {
    setMediaState((prev) => {
      if (revokeUrl && prev.videoObjectUrl) {
        URL.revokeObjectURL(prev.videoObjectUrl);
      }
      return {
        mediaKind: '',
        imageName: '',
        imageBase64: '',
        videoName: '',
        videoSize: 0,
        videoObjectUrl: '',
        videoFile: null,
        fileLabel: 'Chọn ảnh hoặc video (.png, .jpg, .mp4, .mov — tối đa 150MB)',
        previewMeta: '',
      };
    });
    if (fileInputRef.current) fileInputRef.current.value = '';
  }, []);

  const handleEvidenceFile = useCallback(
    async (file, sourceLabel = '') => {
      if (!file) return;
      setErrors((prev) => ({ ...prev, evidence: '' }));
      setMediaState((prev) => ({ ...prev, fileLabel: 'Đang kiểm tra tệp...' }));

      const check = validateEvidenceFile(file);
      if (!check.ok) {
        clearMedia();
        setErrors((prev) => ({ ...prev, evidence: check.message || 'Tệp không hợp lệ.' }));
        return;
      }

      if (check.mediaKind === 'video') {
        clearMedia();
        const objectUrl = URL.createObjectURL(file);
        const sizeText = formatFileSize(file.size);
        setMediaState({
          mediaKind: 'video',
          imageName: '',
          imageBase64: '',
          videoName: file.name,
          videoSize: file.size || 0,
          videoObjectUrl: objectUrl,
          videoFile: file,
          fileLabel: `${file.name} (${sizeText})`,
          previewMeta: `🎬 ${file.name} • ${sizeText}`,
        });
        return;
      }

      setMediaState((prev) => ({ ...prev, fileLabel: 'Đang xử lý ảnh...' }));
      const result = await compressImageToBase64(file);
      if (!result.ok) {
        clearMedia();
        setErrors((prev) => ({ ...prev, evidence: result.message || 'Không thể tải ảnh.' }));
        return;
      }

      const displayName = file.name || `anh-chup-man-hinh-${Date.now()}.png`;
      const sizeText = formatFileSize(file.size);
      setMediaState((prev) => {
        if (prev.videoObjectUrl) URL.revokeObjectURL(prev.videoObjectUrl);
        return {
          mediaKind: 'image',
          imageName: displayName,
          imageBase64: result.dataUrl || '',
          videoName: '',
          videoSize: 0,
          videoObjectUrl: '',
          videoFile: null,
          fileLabel: sourceLabel ? `${displayName} (${sourceLabel})` : `${displayName} (${sizeText})`,
          previewMeta: `🖼️ ${displayName} • ${sizeText}`,
        };
      });
      if (sourceLabel) {
        onToast?.('Đã dán ảnh chụp màn hình từ Ctrl + V!');
      }
    },
    [clearMedia, onToast]
  );

  // Dán ảnh trực tiếp bằng Ctrl + V bất kỳ đâu trên trang báo lỗi
  useEffect(() => {
    function onPaste(event) {
      if (!isActive || resultState) return;
      const items = event.clipboardData?.items;
      if (!items) return;
      for (const item of items) {
        if (item.type && item.type.startsWith('image/')) {
          const file = item.getAsFile();
          if (file) {
            event.preventDefault();
            handleEvidenceFile(file, 'Dán từ Ctrl+V');
            break;
          }
        }
      }
    }
    document.addEventListener('paste', onPaste);
    return () => document.removeEventListener('paste', onPaste);
  }, [isActive, resultState, handleEvidenceFile]);

  async function handleSubmit(e) {
    e.preventDefault();
    setErrors({});
    setGlobalError('');

    const payload = {
      department,
      severity,
      studentInfo,
      errorUrl,
      evidenceLink,
      evidenceMediaKind: mediaState.mediaKind,
      evidenceImageName: mediaState.imageName,
      evidenceImageBase64: mediaState.imageBase64,
      evidenceVideoName: mediaState.videoName,
      evidenceVideoSize: mediaState.videoSize,
      description,
      reporterName,
    };

    const validation = validateTicketForm(payload);
    if (!validation.valid) {
      setErrors(validation.errors);
      const fieldOrder = ['department', 'reporterName', 'studentInfo', 'errorUrl', 'evidence'];
      const firstInvalid = fieldOrder.find((key) => validation.errors[key]);
      if (firstInvalid) {
        setTimeout(() => {
          document
            .getElementById(`field-group-${firstInvalid}`)
            ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }, 40);
      }
      return;
    }

    const existing = getTickets();
    const ticketId = generateTicketId(existing, new Date());
    const saveResult = addTicket({
      ...payload,
      id: ticketId,
      status: 'Mới tiếp nhận',
      synced: false,
      createdAt: new Date().toISOString(),
    });

    if (!saveResult.ok) {
      setGlobalError(saveResult.message || 'Không thể lưu phiếu.');
      setTimeout(() => {
        globalErrRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 50);
      return;
    }

    if (mediaState.mediaKind === 'video' && mediaState.videoObjectUrl) {
      sessionVideoMap.set(saveResult.ticket.id, {
        objectUrl: mediaState.videoObjectUrl,
        fileName: mediaState.videoName,
      });
    }

    setSubmitting(true);
    let remotePayload = saveResult.ticket;
    let videoUploadWarning = '';

    if (mediaState.mediaKind === 'video' && mediaState.videoFile && getWebhookUrl()) {
      const videoFile = mediaState.videoFile;
      if (videoFile.size < LARGE_VIDEO_THRESHOLD_BYTES) {
        const videoRead = await readFileAsDataUrl(videoFile);
        if (videoRead.ok && videoRead.dataUrl) {
          remotePayload = { ...saveResult.ticket, evidenceMediaBase64: videoRead.dataUrl };
        }
      } else {
        setUploadProgress({
          pct: 0,
          label: 'Đang khởi tạo phiên tải video lên Google Drive...',
        });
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
            onProgress: (pct) =>
              setUploadProgress({
                pct,
                label: `Đang tải video lên Google Drive: ${pct}%...`,
              }),
          });

          if (chunkRes.ok && chunkRes.fileId) {
            setUploadProgress({
              pct: 100,
              label: 'Đang cấp quyền chia sẻ & lưu vào Google Sheets...',
            });
            const permRes = await setPublicPermissionRemote(chunkRes.fileId);
            if (permRes.ok) {
              remotePayload = {
                ...saveResult.ticket,
                evidenceDriveUrl: permRes.fileUrl,
                evidenceDownloadUrl: permRes.downloadUrl,
              };
            } else {
              videoUploadWarning =
                permRes.message || 'Đã tải video nhưng chưa bật được quyền xem công khai.';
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
    setUploadProgress(null);
    setSubmitting(false);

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

    copyCtrl.reset();
    clearFormDraft();
    onTicketCreated();
    onTicketSuccessModal?.(finalTicket);
    setResultState({
      ticket: finalTicket,
      syncOk: syncRes.ok,
      syncNote: videoUploadWarning || (!syncRes.ok ? syncRes.message : ''),
    });

    setTimeout(() => {
      resultCardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 50);
  }

  function handleResetForm() {
    copyCtrl.reset();
    clearFormDraft();
    setResultState(null);
    setDepartment('');
    setSeverity('Trung bình');
    setStudentInfo('');
    setErrorUrl('');
    setEvidenceLink('');
    setDescription('');
    setSelectedQuickIssue(null);
    setReporterName(loadSavedSender());
    setErrors({});
    setGlobalError('');
    clearMedia(false);
  }

  if (resultState) {
    const { ticket, syncOk, syncNote } = resultState;
    const hasSessionVideo = sessionVideoMap.has(ticket.id);
    const hasRemoteVideo =
      ticket.evidenceMediaKind === 'video' &&
      Boolean(ticket.evidenceDownloadUrl || ticket.evidenceDriveUrl);
    const showVideoDownload = hasSessionVideo || hasRemoteVideo;

    let copyBtnClass =
      'inline-flex items-center justify-center px-5 py-2.5 text-[15px] font-bold text-white rounded-[4px] cursor-pointer transition-colors ';
    if (copyCtrl.phase === 'step2') {
      copyBtnClass += 'bg-[#D97706] hover:bg-[#B45309]';
    } else if (copyCtrl.phase === 'copied') {
      copyBtnClass += 'bg-[#2C8A74]';
    } else {
      copyBtnClass += 'bg-[#0284C7] hover:bg-[#0369A1]';
    }

    return (
      <div
        ref={resultCardRef}
        className="bg-[#EFF8EC] dark:bg-emerald-950/40 border border-[#B7DFB9] dark:border-emerald-800 rounded-[6px] p-4 sm:p-[18px]"
      >
        <div className="flex flex-col gap-1.5 mb-3">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="inline-block px-2.5 py-0.5 text-[12px] font-semibold text-[#0D9448] dark:text-emerald-300 bg-white dark:bg-slate-900 border border-[#B7DFB9] dark:border-emerald-800 rounded-[4px]">
              Đã tạo phiếu thành công
            </span>
            <span
              className={`inline-block px-2.5 py-0.5 text-[12px] font-bold rounded-full ${
                syncOk
                  ? 'bg-[#DCFCE7] dark:bg-emerald-900/70 text-[#0D9448] dark:text-emerald-200'
                  : 'bg-[#FFFBEB] dark:bg-amber-950/70 text-[#D97706] dark:text-amber-300'
              }`}
            >
              {syncOk ? 'Đã đồng bộ Google Sheets' : 'Lưu cục bộ — chưa đồng bộ'}
            </span>
          </div>
          <h2 className="m-0 text-[22px] font-extrabold text-[#333333] dark:text-slate-100">
            {ticket.id}
          </h2>
          {syncNote && (
            <p className="m-0 text-[12.5px] text-[#333333] dark:text-slate-200">{syncNote}</p>
          )}
        </div>

        <pre className="m-0 mb-3.5 p-3 bg-white dark:bg-slate-900 border border-[#DCE1E5] dark:border-slate-700 rounded-[4px] font-sans text-[13px] text-[#333333] dark:text-slate-100 whitespace-pre-wrap break-words">
          {formatZaloMessage(ticket)}
        </pre>

        <div className="flex flex-col sm:flex-row gap-2.5 flex-wrap">
          <button
            type="button"
            onClick={async () => {
              const msg = await copyCtrl.handleCopy(ticket);
              if (msg) onToast?.(msg);
            }}
            className={copyBtnClass}
          >
            {copyCtrl.label}
          </button>

          {showVideoDownload && (
            <button
              type="button"
              onClick={() => {
                const target = resolveTicketDownloadTarget(ticket, sessionVideoMap);
                downloadFromUrl(target.url, target.downloadName);
              }}
              className="px-3.5 py-2 text-[13px] font-semibold rounded-[4px] border border-[#CCCCCC] dark:border-slate-600 bg-white dark:bg-slate-700 text-[#333333] dark:text-slate-100 hover:bg-[#F4F6F7] dark:hover:bg-slate-600 cursor-pointer"
            >
              Tải/Xuất tệp video (.mov/.mp4)
            </button>
          )}

          <button
            type="button"
            onClick={handleResetForm}
            className="px-3.5 py-2 text-[13px] font-semibold rounded-[4px] border border-[#CCCCCC] dark:border-slate-600 bg-white dark:bg-slate-700 text-[#333333] dark:text-slate-100 hover:bg-[#F4F6F7] dark:hover:bg-slate-600 cursor-pointer"
          >
            Tạo phiếu mới
          </button>
        </div>

        {copyCtrl.feedback.message && (
          <p
            className={`mt-2 mb-0 text-[12.5px] font-semibold ${
              copyCtrl.feedback.isError ? 'text-[#DC2626]' : 'text-[#0D9448]'
            }`}
          >
            {copyCtrl.feedback.message}
          </p>
        )}
      </div>
    );
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="bg-white dark:bg-slate-800 border border-[#DCE1E5] dark:border-slate-700 border-t-2 border-t-[#43B89C] rounded-[8px] p-4 sm:p-5 transition-all duration-200"
      noValidate
    >
      {/* 1. Bộ phận */}
      <div id="field-group-department" className="mb-5">
        <label className="block text-[14px] font-semibold text-[#333333] dark:text-slate-100 mb-2">
          1. Bộ phận <span className="text-[#DC2626]">*</span>
        </label>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5" role="radiogroup" aria-label="Chọn bộ phận">
          {DEPT_OPTIONS.map((opt) => {
            const selected = department === opt.code;
            const DeptIcon = opt.Icon;
            return (
              <button
                key={opt.code}
                type="button"
                aria-pressed={selected}
                onClick={() => {
                  setDepartment(opt.code);
                  setErrors((prev) => ({
                    ...prev,
                    department: '',
                    studentInfo: '',
                    evidence: '',
                  }));
                }}
                className={`relative min-h-11 p-3 rounded-[8px] border text-left flex flex-col items-start gap-2 cursor-pointer transition-all duration-200 ${
                  selected
                    ? 'border-emerald-500 bg-emerald-500/10 text-[#1F2937] dark:text-white shadow-xs'
                    : 'border-[#CCCCCC] dark:border-slate-600 bg-white dark:bg-slate-900 text-[#333333] dark:text-slate-100 hover:border-emerald-400 hover:bg-[#F9FAFB] dark:hover:bg-slate-800/80'
                }`}
              >
                <div className="flex items-start justify-between w-full gap-1">
                  <span
                    className={`inline-flex items-center justify-center rounded-lg p-2 transition-colors duration-200 ${
                      selected
                        ? 'bg-emerald-500 text-white'
                        : 'bg-[#F4F6F7] dark:bg-slate-800 text-[#2C8A74] dark:text-[#43B89C]'
                    }`}
                  >
                    <DeptIcon className="w-[18px] h-[18px]" />
                  </span>
                  {selected && (
                    <span
                      aria-hidden="true"
                      className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-emerald-500 text-white"
                    >
                      <Check className="w-3 h-3 stroke-[3]" />
                    </span>
                  )}
                </div>
                <div className="flex flex-col gap-0.5">
                  <strong className="text-[14.5px] leading-tight">{opt.code}</strong>
                  <span
                    className={`text-[11.5px] font-normal leading-snug ${
                      selected
                        ? 'text-[#2C8A74] dark:text-emerald-300 font-medium'
                        : 'text-[#66676D] dark:text-slate-400'
                    }`}
                  >
                    {opt.desc}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
        {errors.department && (
          <p className="mt-1.5 mb-0 text-[13px] font-medium text-[#DC2626]" role="alert">
            {errors.department}
          </p>
        )}
      </div>

      {/* 2. Thông tin người gửi (bắt buộc) */}
      <div id="field-group-reporterName" className="mb-4">
        <label
          htmlFor="input-reporter-name"
          className="block text-[14px] font-semibold text-[#333333] dark:text-slate-100 mb-1.5"
        >
          2. Thông tin người gửi <span className="text-[#DC2626]">*</span>
        </label>
        <div className="relative">
          <User className="w-4 h-4 text-[#66676D] dark:text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            id="input-reporter-name"
            type="text"
            value={reporterName}
            onChange={(e) => {
              setReporterName(e.target.value);
              setErrors((prev) => ({ ...prev, reporterName: '' }));
            }}
            placeholder="VD: Lan EC - lan.ec@intergreat.com"
            autoComplete="name"
            className={`w-full min-h-11 sm:min-h-[40px] pl-9 pr-3 text-[14px] text-[#333333] dark:text-slate-100 bg-white dark:bg-slate-900 border rounded-[6px] outline-none transition-all duration-200 focus:border-[#3B82F6] focus:ring-2 focus:ring-[#3B82F6]/15 ${
              errors.reporterName ? 'border-[#DC2626]' : 'border-[#CCCCCC] dark:border-slate-600'
            }`}
          />
        </div>
        {errors.reporterName && (
          <p className="mt-1.5 mb-0 text-[13px] font-medium text-[#DC2626] dark:text-red-400" role="alert">
            {errors.reporterName}
          </p>
        )}
      </div>

      {/* 3. Thông tin học viên */}
      <div id="field-group-studentInfo" className="mb-4">
        <label
          htmlFor="input-student-info"
          className="block text-[14px] font-semibold text-[#333333] dark:text-slate-100 mb-1.5"
        >
          3. Thông tin học viên{' '}
          {isEvidenceRequired ? (
            <span className="font-normal text-[12.5px] text-[#66676D] dark:text-slate-400">
              (không bắt buộc — có thể bỏ trống nếu báo lỗi máy cá nhân)
            </span>
          ) : (
            <span className="text-[#DC2626]">*</span>
          )}
        </label>
        <div className="relative">
          <User className="w-4 h-4 text-[#66676D] dark:text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            id="input-student-info"
            type="text"
            value={studentInfo}
            onChange={(e) => {
              setStudentInfo(e.target.value);
              setErrors((prev) => ({ ...prev, studentInfo: '' }));
            }}
            placeholder="VD: Nguyễn Văn A - HV1024 - Lớp IELTS 5.5"
            autoComplete="off"
            className={`w-full min-h-11 sm:min-h-[40px] pl-9 pr-3 text-[14px] text-[#333333] dark:text-slate-100 bg-white dark:bg-slate-900 border rounded-[6px] outline-none transition-all duration-200 focus:border-[#3B82F6] focus:ring-2 focus:ring-[#3B82F6]/15 ${
              errors.studentInfo ? 'border-[#DC2626]' : 'border-[#CCCCCC] dark:border-slate-600'
            }`}
          />
        </div>
        {errors.studentInfo && (
          <p className="mt-1.5 mb-0 text-[13px] font-medium text-[#DC2626] dark:text-red-400" role="alert">
            {errors.studentInfo}
          </p>
        )}
      </div>

      {/* 4. Mức độ ảnh hưởng & Mô tả lỗi (kèm Lỗi thường gặp) */}
      <div className="mb-5">
        <label className="block text-[14px] font-semibold text-[#333333] dark:text-slate-100 mb-2">
          4. Mức độ ảnh hưởng &amp; Mô tả lỗi (kèm Lỗi thường gặp) <span className="text-[#DC2626]">*</span>
        </label>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 mb-3.5" role="radiogroup" aria-label="Chọn mức độ lỗi">
          {SEVERITY_OPTIONS.map((opt) => {
            const SevIcon = opt.Icon;
            return (
              <button
                key={opt.value}
                type="button"
                aria-pressed={severity === opt.value}
                onClick={() => setSeverity(opt.value)}
                className={getSeverityChipClass(opt.value, severity === opt.value)}
              >
                <SevIcon className="w-4 h-4 shrink-0" />
                <span>{opt.value}</span>
              </button>
            );
          })}
        </div>

        {/* Chọn nhanh Lỗi thường gặp */}
        <div className="mb-3">
          <div className="text-[12.5px] font-semibold text-[#66676D] dark:text-slate-300 mb-1.5">
            Chọn nhanh Lỗi thường gặp (tự điền mẫu mô tả &amp; gợi ý kiểm tra):
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {COMMON_ISSUE_TEMPLATES.map((issue) => {
              const IssueIcon = issue.Icon;
              const isSelected = selectedQuickIssue === issue.id;
              return (
                <button
                  key={issue.id}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => {
                    setSelectedQuickIssue(issue.id);
                    setDescription(issue.template);
                  }}
                  className={`min-h-10 px-3 py-2 rounded-[6px] border text-left text-[13px] font-semibold inline-flex items-center gap-2 cursor-pointer transition-all duration-200 ${
                    isSelected
                      ? 'border-[#43B89C] bg-[#EBF8F5] dark:bg-teal-950/60 text-[#2C8A74] dark:text-[#43B89C]'
                      : 'border-[#DCE1E5] dark:border-slate-600 bg-white dark:bg-slate-900 text-[#333333] dark:text-slate-200 hover:border-[#43B89C] hover:bg-[#FAFBFC] dark:hover:bg-slate-800'
                  }`}
                >
                  <IssueIcon className="w-4 h-4 shrink-0" />
                  <span>{issue.label}</span>
                </button>
              );
            })}
          </div>

          {selectedQuickIssue && (() => {
            const activeIssue = COMMON_ISSUE_TEMPLATES.find((i) => i.id === selectedQuickIssue);
            if (!activeIssue) return null;
            return (
              <div className="mt-2.5 px-3 py-2.5 rounded-[6px] border border-[#FDE68A] dark:border-amber-800 bg-[#FFFBEB] dark:bg-amber-950/40 text-[#92400E] dark:text-amber-200 text-[12.5px] leading-relaxed flex items-start gap-2">
                <Lightbulb className="w-4 h-4 shrink-0 mt-0.5 text-[#D97706] dark:text-amber-400" />
                <span>{activeIssue.tip}</span>
              </div>
            );
          })()}
        </div>

        <label
          htmlFor="input-description"
          className="block text-[13px] font-semibold text-[#66676D] dark:text-slate-300 mb-1.5"
        >
          Mô tả chi tiết lỗi
        </label>
        <div className="relative">
          <MessageSquarePlus className="w-4 h-4 text-[#66676D] dark:text-slate-400 absolute left-3 top-3 pointer-events-none" />
          <textarea
            id="input-description"
            rows={4}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Mô tả ngắn thao tác trước khi gặp lỗi hoặc chọn nhanh thẻ lỗi thường gặp phía trên..."
            className="w-full pl-9 pr-3 py-2.5 text-[14px] text-[#333333] dark:text-slate-100 bg-white dark:bg-slate-900 border border-[#CCCCCC] dark:border-slate-600 rounded-[6px] outline-none resize-y min-h-[96px] transition-all duration-200 focus:border-[#3B82F6] focus:ring-2 focus:ring-[#3B82F6]/15"
          />
        </div>
      </div>

      {/* 5. Link lỗi & Bằng chứng đính kèm (không bắt buộc) */}
      <div id="field-group-errorUrl" className="mb-5">
        <div id="field-group-evidence">
          <label className="block text-[14px] font-semibold text-[#333333] dark:text-slate-100 mb-1.5">
            5. Link lỗi &amp; Bằng chứng đính kèm{' '}
            {isEvidenceRequired ? (
              <span className="font-normal text-[12.5px] text-[#DC2626] dark:text-red-400">
                (Minh chứng bắt buộc đối với EC &amp; B2B)
              </span>
            ) : (
              <span className="font-normal text-[12.5px] text-[#66676D] dark:text-slate-400">
                (không bắt buộc)
              </span>
            )}
          </label>

          <div className="p-3 sm:p-3.5 rounded-[8px] border border-[#DCE1E5] dark:border-slate-700 bg-[#FAFBFC] dark:bg-slate-900/40 flex flex-col gap-3">
            <div>
              <label
                htmlFor="input-error-url"
                className="block text-[12.5px] font-semibold text-[#66676D] dark:text-slate-300 mb-1"
              >
                Link vị trí lỗi (URL trang web / lớp học)
              </label>
              <div className="relative">
                <Link2 className="w-4 h-4 text-[#66676D] dark:text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="input-error-url"
                  type="url"
                  value={errorUrl}
                  onChange={(e) => {
                    setErrorUrl(e.target.value);
                    setErrors((prev) => ({ ...prev, errorUrl: '' }));
                  }}
                  placeholder="VD: https://ieltsonlinetests.com/... hoặc link lớp học InterClass"
                  autoComplete="off"
                  className={`w-full min-h-11 sm:min-h-[40px] pl-9 pr-3 text-[14px] text-[#333333] dark:text-slate-100 bg-white dark:bg-slate-900 border rounded-[6px] outline-none transition-all duration-200 focus:border-[#3B82F6] focus:ring-2 focus:ring-[#3B82F6]/15 ${
                    errors.errorUrl ? 'border-[#DC2626]' : 'border-[#CCCCCC] dark:border-slate-600'
                  }`}
                />
              </div>
              {errors.errorUrl && (
                <p className="mt-1 mb-0 text-[13px] font-medium text-[#DC2626] dark:text-red-400" role="alert">
                  {errors.errorUrl}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="input-evidence-link"
                className="block text-[12.5px] font-semibold text-[#66676D] dark:text-slate-300 mb-1"
              >
                Link ảnh/video minh chứng hoặc tải tệp từ máy{' '}
                {isEvidenceRequired ? (
                  <>
                    <span className="text-[#DC2626]">*</span>{' '}
                    <span className="font-normal text-[12px] text-[#DC2626] dark:text-red-400">
                      (Bắt buộc đối với bộ phận EC &amp; B2B)
                    </span>
                  </>
                ) : (
                  <span className="font-normal text-[12px] text-[#66676D] dark:text-slate-400">
                    (không bắt buộc)
                  </span>
                )}
              </label>
              <div className="relative">
                <Paperclip className="w-4 h-4 text-[#66676D] dark:text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="input-evidence-link"
                  type="url"
                  value={evidenceLink}
                  onChange={(e) => {
                    setEvidenceLink(e.target.value);
                    setErrors((prev) => ({ ...prev, evidence: '' }));
                  }}
                  placeholder="Dán link Google Drive, Lightshot, Imgur..."
                  autoComplete="off"
                  className={`w-full min-h-11 sm:min-h-[40px] pl-9 pr-3 text-[14px] text-[#333333] dark:text-slate-100 bg-white dark:bg-slate-900 border rounded-[6px] outline-none transition-all duration-200 focus:border-[#3B82F6] focus:ring-2 focus:ring-[#3B82F6]/15 ${
                    errors.evidence ? 'border-[#DC2626]' : 'border-[#CCCCCC] dark:border-slate-600'
                  }`}
                />
              </div>

              <div
                className={`flex items-center gap-3 mt-2 px-3.5 py-2.5 border-[1.5px] border-dashed rounded-[8px] bg-white dark:bg-slate-900/70 flex-wrap transition-all duration-200 hover:border-[#43B89C] ${
                  errors.evidence
                    ? 'border-[#DC2626] dark:border-red-500'
                    : 'border-[#9899A6] dark:border-slate-600'
                }`}
              >
                <label
                  htmlFor="input-evidence-file"
                  className="inline-flex items-center justify-center gap-2 min-h-10 px-3.5 py-2 text-[13px] font-semibold rounded-[6px] border border-[#CCCCCC] dark:border-slate-600 bg-[#FAFBFC] dark:bg-slate-700 text-[#333333] dark:text-slate-100 hover:bg-[#F4F6F7] dark:hover:bg-slate-600 cursor-pointer transition-all duration-200"
                >
                  <UploadCloud className="w-4 h-4 text-[#2C8A74] dark:text-[#43B89C]" />
                  <span>Chọn ảnh / video từ thiết bị</span>
                </label>
                <input
                  ref={fileInputRef}
                  id="input-evidence-file"
                  type="file"
                  accept="image/png,image/jpeg,image/webp,video/mp4,video/webm,video/quicktime,.mov,.mp4,.webm"
                  className="hidden"
                  onChange={(e) => handleEvidenceFile(e.target.files?.[0])}
                />
                <span className="text-[13px] text-[#66676D] dark:text-slate-400 break-words min-w-0">
                  {mediaState.fileLabel}
                </span>
              </div>
              <p className="mt-1.5 mb-0 text-[12px] text-[#66676D] dark:text-slate-400">
                Hỗ trợ ảnh (<code>.png</code>, <code>.jpg</code>, <code>.webp</code>) &amp; video (
                <code>.mov</code>, <code>.mp4</code>, <code>.webm</code>) tối đa <strong>150MB</strong>.
                Có thể dán ảnh trực tiếp bằng <strong>Ctrl + V</strong>.
              </p>

              {(mediaState.imageBase64 || mediaState.videoObjectUrl) && (
                <div className="mt-2.5 flex items-start gap-3 p-2.5 border border-dashed border-[#DCE1E5] dark:border-slate-700 rounded-[6px] bg-white dark:bg-slate-900 flex-wrap">
                  {mediaState.mediaKind === 'image' && mediaState.imageBase64 && (
                    <img
                      src={mediaState.imageBase64}
                      alt="Xem trước ảnh bằng chứng"
                      className="max-w-[220px] max-h-[150px] rounded-[6px] object-cover border border-[#DCE1E5] dark:border-slate-700 bg-black"
                    />
                  )}
                  {mediaState.mediaKind === 'video' && mediaState.videoObjectUrl && (
                    <video
                      src={mediaState.videoObjectUrl}
                      controls
                      playsInline
                      className="max-w-[220px] max-h-[150px] rounded-[6px] object-cover border border-[#DCE1E5] dark:border-slate-700 bg-black"
                    />
                  )}
                  <div className="flex flex-col items-start gap-2">
                    <span className="text-[13px] text-[#66676D] dark:text-slate-300 break-all">
                      {mediaState.previewMeta}
                    </span>
                    <button
                      type="button"
                      onClick={() => clearMedia()}
                      className="px-2.5 py-1.5 text-[12px] font-semibold rounded-[4px] border border-[#FECACA] dark:border-red-800 bg-[#FEF2F2] dark:bg-red-950/60 text-[#DC2626] dark:text-red-300 cursor-pointer"
                    >
                      Xóa tệp
                    </button>
                  </div>
                </div>
              )}

              {errors.evidence && (
                <p className="mt-1.5 mb-0 text-[13px] font-medium text-[#DC2626] dark:text-red-400" role="alert">
                  {errors.evidence}
                </p>
              )}
            </div>
          </div>
        </div>
      </div>

      {globalError && (
        <p
          ref={globalErrRef}
          className="m-0 mb-3 px-3 py-2.5 rounded-[4px] bg-[#FDF2F2] dark:bg-red-950/60 border border-[#F5C2C7] dark:border-red-800 text-[#DC2626] dark:text-red-300 text-[13.5px]"
          role="alert"
        >
          {globalError}
        </p>
      )}

      {uploadProgress && (
        <div className="mb-3.5 px-3 py-2.5 border border-[#B7E6DA] dark:border-teal-800 bg-[#EBF8F5] dark:bg-teal-950/50 rounded-[4px]">
          <div className="text-[13px] font-semibold text-[#2C8A74] dark:text-[#43B89C] mb-1.5">
            {uploadProgress.label}
          </div>
          <div className="h-2 rounded-full bg-[#DCE1E5] dark:bg-slate-700 overflow-hidden">
            <div
              className="h-full rounded-full bg-[#43B89C] transition-all duration-200"
              style={{ width: `${uploadProgress.pct}%` }}
            />
          </div>
        </div>
      )}

      <button
        type="submit"
        disabled={submitting}
        className="w-full min-h-11 py-2.5 px-4 text-[14px] font-semibold text-white bg-[#0D9448] hover:bg-[#0A7A3B] disabled:opacity-60 rounded-[6px] inline-flex items-center justify-center gap-2 cursor-pointer transition-all duration-200"
      >
        <Send className="w-4 h-4 shrink-0" />
        <span>{submitting ? 'Đang gửi & đồng bộ...' : 'Tạo phiếu báo lỗi'}</span>
      </button>
    </form>
  );
}
