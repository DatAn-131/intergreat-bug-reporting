import { useState, useRef, useEffect, useCallback } from 'react';
import { toDirectDriveDownloadUrl, buildEvidenceDownloadName } from './ticketUtils.js';
import { formatZaloMessage, copyTextToClipboard, copyImageToClipboard } from './zaloFormatter.js';

export function detectTicketMediaKind(ticket) {
  if (ticket?.evidenceMediaKind === 'video' || ticket?.evidenceVideoName) return 'video';
  if (
    ticket?.evidenceMediaKind === 'image' ||
    ticket?.evidenceImageBase64 ||
    ticket?.evidenceImageName
  ) {
    return 'image';
  }
  const combined = `${ticket?.evidenceDisplay || ''} ${ticket?.evidenceLink || ''}`.toLowerCase();
  if (/\.(mp4|webm|mov)(\b|\?|$)/i.test(combined) || combined.includes('[video')) return 'video';
  if (/\.(png|jpe?g|webp)(\b|\?|$)/i.test(combined) || combined.includes('[ảnh')) return 'image';
  return '';
}

export function resolveTicketDownloadTarget(ticket, sessionVideoMap) {
  const sessionInfo = sessionVideoMap?.get?.(ticket.id);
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

export function downloadFromUrl(url, downloadName) {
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

export function getStatusBadgeClass(status) {
  if (status === 'Đã xử lý' || status === 'Đã khắc phục') {
    return 'bg-[#F0FDF4] dark:bg-emerald-950/60 text-[#0D9448] dark:text-emerald-300 border border-[#BBF7D0] dark:border-emerald-800';
  }
  if (status === 'Đang kiểm tra') {
    return 'bg-[#EBF8F5] dark:bg-teal-950/60 text-[#2C8A74] dark:text-teal-300 border border-[#B7E6DA] dark:border-teal-800';
  }
  return 'bg-[#FFFBEB] dark:bg-amber-950/60 text-[#D97706] dark:text-amber-300 border border-[#FDE68A] dark:border-amber-800';
}

export function getSeverityBadgeClass(severity) {
  if (severity === 'Khẩn cấp') return 'bg-[#FEF2F2] dark:bg-red-950/60 text-[#DC2626] dark:text-red-300';
  if (severity === 'Cao') return 'bg-[#FFFBEB] dark:bg-amber-950/60 text-[#D97706] dark:text-amber-300';
  if (severity === 'Thấp') return 'bg-[#F3F4F6] dark:bg-slate-700 text-[#333333] dark:text-slate-200';
  return 'bg-[#EBF8F5] dark:bg-teal-950/60 text-[#2C8A74] dark:text-teal-300';
}

/**
 * Hook quản lý cơ chế Copy 2 nhịp (Nhịp 1: Copy chữ, Nhịp 2: Copy ảnh gốc nếu có).
 */
export function useTwoStepZaloCopy(defaultLabel) {
  const [step, setStep] = useState(1);
  const [phase, setPhase] = useState('idle'); // 'idle' | 'step2' | 'copied' | 'copying' | 'error'
  const [label, setLabel] = useState(defaultLabel);
  const [feedback, setFeedback] = useState({ message: '', isError: false });
  const timerRef = useRef(null);

  const reset = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    setStep(1);
    setPhase('idle');
    setLabel(defaultLabel);
  }, [defaultLabel]);

  useEffect(() => () => {
    if (timerRef.current) clearTimeout(timerRef.current);
  }, []);

  const handleCopy = useCallback(
    async (ticket) => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }

      const hasLocalImage = Boolean(ticket?.evidenceImageBase64);

      if (hasLocalImage && step === 2) {
        setPhase('copying');
        setLabel('Đang copy ảnh...');
        const imgRes = await copyImageToClipboard(ticket.evidenceImageBase64);
        if (!imgRes.ok) {
          setFeedback({ message: imgRes.message, isError: true });
          reset();
          return imgRes.message;
        }

        setStep(1);
        setPhase('copied');
        setLabel('✓ Đã copy ảnh! Dán (Ctrl + V) vào Zalo');
        setFeedback({ message: imgRes.message, isError: false });
        timerRef.current = setTimeout(reset, 5000);
        return imgRes.message;
      }

      const zaloText = formatZaloMessage(ticket);
      const textOk = await copyTextToClipboard(zaloText);
      if (!textOk) {
        setPhase('error');
        setLabel('Không thể copy tự động');
        const msg = 'Không thể copy tự động. Vui lòng copy thủ công.';
        setFeedback({ message: msg, isError: true });
        return msg;
      }

      if (hasLocalImage) {
        setStep(2);
        setPhase('step2');
        setLabel('Bước 2: Copy hình ảnh đính kèm');
        const msg =
          'Đã copy nội dung tin nhắn! Hãy dán (Ctrl + V) vào Zalo rồi bấm nút này lần nữa để copy tiếp hình ảnh.';
        setFeedback({ message: msg, isError: false });
        return msg;
      }

      setStep(1);
      setPhase('copied');
      setLabel('Đã copy!');
      const msg = 'Đã copy mẫu gửi Zalo!';
      setFeedback({ message: msg, isError: false });
      timerRef.current = setTimeout(reset, 2000);
      return msg;
    },
    [step, reset]
  );

  return { phase, label, feedback, handleCopy, reset };
}
