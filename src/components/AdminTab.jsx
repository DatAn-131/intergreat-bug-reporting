import React, { useState, useEffect, useCallback } from 'react';
import { Archive } from 'lucide-react';
import {
  DEFAULT_ADMIN_PIN,
  ADMIN_SESSION_KEY,
  TICKET_STATUSES,
} from '../config.js';
import { getTickets, updateTicketLocal } from '../utils/storage.js';
import { DEPARTMENTS } from '../utils/ticketUtils.js';
import { formatDateTimeVN } from '../utils/zaloFormatter.js';
import { exportTicketsToExcel } from '../utils/excelExport.js';
import {
  getWebhookUrl,
  setWebhookUrl,
  fetchTicketsRemote,
  updateTicketRemote,
} from '../utils/syncService.js';
import { computeAdminStats } from '../utils/adminStats.js';
import {
  detectTicketMediaKind,
  resolveTicketDownloadTarget,
  downloadFromUrl,
  getStatusBadgeClass,
  getSeverityBadgeClass,
} from '../utils/mediaHelpers.js';
import EmptyState from './EmptyState.jsx';

function readSessionUnlocked() {
  try {
    return sessionStorage.getItem(ADMIN_SESSION_KEY) === '1';
  } catch {
    return false;
  }
}

function writeSessionUnlocked(val) {
  try {
    if (val) sessionStorage.setItem(ADMIN_SESSION_KEY, '1');
    else sessionStorage.removeItem(ADMIN_SESSION_KEY);
  } catch {
    // Ignore
  }
}

function isResolvedStatus(status) {
  const s = String(status || '').trim();
  return s === 'Đã xử lý' || s === 'Đã khắc phục';
}

const PRIORITY_RANK = {
  'Khẩn cấp': 0,
  Cao: 1,
  'Trung bình': 2,
  Thấp: 3,
};

function AdminTicketCard({
  ticket,
  sessionVideoMap,
  onOpenMedia,
  onTicketUpdated,
  onQuickArchive,
}) {
  const [assignee, setAssignee] = useState(ticket.assignee || '');
  const [status, setStatus] = useState(ticket.status || 'Mới tiếp nhận');
  const [resolutionNote, setResolutionNote] = useState(ticket.resolutionNote || '');
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState({ text: '', color: '' });

  useEffect(() => {
    setAssignee(ticket.assignee || '');
    setStatus(ticket.status || 'Mới tiếp nhận');
    setResolutionNote(ticket.resolutionNote || '');
  }, [ticket.assignee, ticket.status, ticket.resolutionNote]);

  const sev = ticket.severity || 'Trung bình';
  const mediaKind = detectTicketMediaKind(ticket);
  const sessionVideo = sessionVideoMap.get(ticket.id);
  const target = resolveTicketDownloadTarget(ticket, sessionVideoMap);
  const canViewOrDownload = Boolean(
    ticket.evidenceImageBase64 || sessionVideo || target.url
  );
  const evidenceText =
    ticket.evidenceDisplay ||
    ticket.evidenceDriveUrl ||
    ticket.evidenceLink ||
    ticket.evidenceVideoName ||
    ticket.evidenceImageName;

  async function handleSave() {
    const nextAssignee = assignee.trim();
    const nextNote = resolutionNote.trim();
    setSaving(true);
    setFeedback({ text: '', color: '' });

    updateTicketLocal(ticket.id, {
      status,
      assignee: nextAssignee,
      resolutionNote: nextNote,
    });

    if (getWebhookUrl()) {
      const remoteRes = await updateTicketRemote({
        id: ticket.id,
        ticketId: ticket.id,
        status,
        assignee: nextAssignee,
        techNote: nextNote,
        resolutionNote: nextNote,
      });
      if (remoteRes.ok) {
        setFeedback({ text: 'Đã đồng bộ Google Sheets!', color: 'text-[#0D9448]' });
      } else {
        setFeedback({
          text: remoteRes.message || 'Lỗi đồng bộ Google Sheets.',
          color: 'text-[#DC2626]',
        });
      }
    } else {
      setFeedback({
        text: 'Đã lưu cục bộ (chưa cấu hình Webhook).',
        color: 'text-[#D97706]',
      });
    }

    const prevStatus = ticket.status || 'Mới tiếp nhận';
    setSaving(false);
    onTicketUpdated(
      ticket.id,
      {
        status,
        assignee: nextAssignee,
        resolutionNote: nextNote,
      },
      prevStatus
    );
  }

  const isTicketResolved = isResolvedStatus(ticket.status || 'Mới tiếp nhận');

  return (
    <article className="border border-[#DCE1E5] dark:border-slate-700 rounded-[6px] p-3.5 bg-[#FAFAFA] dark:bg-slate-900/60">
      <div className="flex items-center justify-between gap-2 flex-wrap mb-2">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="font-bold text-[14px] text-[#2C8A74] dark:text-[#43B89C]">
            {ticket.id}
          </span>
          <span className="px-2 py-0.5 rounded-[4px] text-[12px] font-semibold bg-[#EBF8F5] dark:bg-teal-950/70 text-[#2C8A74] dark:text-[#43B89C]">
            {ticket.department}
          </span>
          <span
            className={`inline-block px-2.5 py-0.5 rounded-full text-[12px] font-bold ${getSeverityBadgeClass(
              sev
            )}`}
          >
            {sev}
          </span>
          <span
            className={`inline-block px-2.5 py-0.5 rounded-full text-[12px] font-bold ${getStatusBadgeClass(
              status
            )}`}
          >
            {status}
          </span>
          {mediaKind && (
            <span className="inline-block px-2 py-0.5 rounded-[4px] text-[11.5px] font-semibold bg-[#F3F4F6] dark:bg-slate-700 text-[#333333] dark:text-slate-200 border border-[#DCE1E5] dark:border-slate-600">
              {mediaKind === 'video' ? '🎬 Video' : '🖼️ Ảnh'}
            </span>
          )}
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {isTicketResolved && onQuickArchive && (
            <button
              type="button"
              onClick={() => onQuickArchive(ticket.id)}
              title="Ẩn khỏi danh sách / Lưu trữ"
              className="inline-flex items-center gap-1 px-2 py-1 text-[11.5px] font-semibold rounded-[4px] border border-[#DCE1E5] dark:border-slate-600 bg-white dark:bg-slate-800 text-[#66676D] dark:text-slate-300 hover:text-[#2C8A74] dark:hover:text-[#43B89C] hover:border-[#43B89C] cursor-pointer transition-colors"
            >
              <Archive className="w-3.5 h-3.5" />
              <span>Lưu trữ</span>
            </button>
          )}
          <span className="text-[12px] text-[#66676D] dark:text-slate-400">
            {formatDateTimeVN(ticket.createdAt)}
          </span>
        </div>
      </div>

      <div className="text-[13px] flex flex-col gap-1 mb-2.5 break-words">
        <div>
          <strong>Học viên: </strong>
          {ticket.studentInfo}
        </div>
        {ticket.reporterName && (
          <div>
            <strong>Người báo: </strong>
            {ticket.reporterName}
          </div>
        )}
        {ticket.errorUrl && (
          <div>
            <strong>Link lỗi: </strong>
            <a
              href={ticket.errorUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="text-[#2C8A74] hover:underline"
            >
              {ticket.errorUrl}
            </a>
          </div>
        )}
        {evidenceText && (
          <div>
            <strong>Bằng chứng: </strong>
            {/^https?:\/\//i.test(evidenceText) ? (
              <a
                href={evidenceText}
                target="_blank"
                rel="noopener noreferrer"
                className="text-[#2C8A74] hover:underline"
              >
                {evidenceText}
              </a>
            ) : (
              evidenceText
            )}
          </div>
        )}
        {ticket.description && (
          <div>
            <strong>Mô tả: </strong>
            {ticket.description}
          </div>
        )}
      </div>

      {canViewOrDownload && (
        <div className="flex gap-2 flex-wrap mb-2">
          <button
            type="button"
            onClick={() => {
              if (ticket.evidenceImageBase64) {
                onOpenMedia({
                  src: ticket.evidenceImageBase64,
                  title: `${ticket.id} — ${ticket.evidenceImageName || 'Ảnh lỗi'}`,
                  isVideo: false,
                  downloadName: target.downloadName,
                });
              } else if (sessionVideo?.objectUrl) {
                onOpenMedia({
                  src: sessionVideo.objectUrl,
                  title: `${ticket.id} — ${sessionVideo.fileName || 'Video lỗi'}`,
                  isVideo: true,
                  downloadName: target.downloadName,
                });
              } else if (target.url) {
                window.open(target.url, '_blank', 'noopener,noreferrer');
              }
            }}
            className="px-3 py-1.5 text-[13px] font-semibold rounded-[4px] border border-[#CCCCCC] dark:border-slate-600 bg-white dark:bg-slate-700 text-[#333333] dark:text-slate-100 hover:bg-[#F4F6F7] dark:hover:bg-slate-600 cursor-pointer"
          >
            {ticket.evidenceImageBase64
              ? 'Xem ảnh'
              : sessionVideo || mediaKind === 'video'
                ? 'Xem video'
                : 'Xem tệp'}
          </button>
          <button
            type="button"
            onClick={() => downloadFromUrl(target.url, target.downloadName)}
            className="px-3 py-1.5 text-[13px] font-bold rounded-[4px] bg-[#43B89C] hover:bg-[#2C8A74] text-white cursor-pointer"
          >
            ⬇ Tải về
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mt-2.5 pt-2.5 border-t border-[#DCE1E5] dark:border-slate-700">
        <div>
          <label className="block text-[13px] font-semibold text-[#333333] dark:text-slate-200 mb-1">
            Người phụ trách IT
          </label>
          <input
            type="text"
            value={assignee}
            onChange={(e) => setAssignee(e.target.value)}
            placeholder="VD: Minh IT"
            className="w-full h-[38px] px-2.5 text-[14px] text-[#333333] dark:text-slate-100 bg-white dark:bg-slate-900 border border-[#CCCCCC] dark:border-slate-600 rounded-[4px] outline-none focus:border-[#3B82F6]"
          />
        </div>
        <div>
          <label className="block text-[13px] font-semibold text-[#333333] dark:text-slate-200 mb-1">
            Trạng thái xử lý
          </label>
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            className="w-full h-[38px] px-2.5 text-[14px] text-[#333333] dark:text-slate-100 bg-white dark:bg-slate-900 border border-[#CCCCCC] dark:border-slate-600 rounded-[4px] outline-none cursor-pointer focus:border-[#3B82F6]"
          >
            {TICKET_STATUSES.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>
        </div>
        <div className="sm:col-span-2">
          <label className="block text-[13px] font-semibold text-[#333333] dark:text-slate-200 mb-1">
            Ghi chú xử lý / Nguyên nhân
          </label>
          <textarea
            rows={2}
            value={resolutionNote}
            onChange={(e) => setResolutionNote(e.target.value)}
            placeholder="Nhập nguyên nhân hoặc hướng khắc phục..."
            className="w-full px-2.5 py-2 text-[14px] text-[#333333] dark:text-slate-100 bg-white dark:bg-slate-900 border border-[#CCCCCC] dark:border-slate-600 rounded-[4px] outline-none resize-y min-h-[60px] focus:border-[#3B82F6]"
          />
        </div>
        <div className="sm:col-span-2 flex items-center gap-2.5 flex-wrap">
          <button
            type="button"
            disabled={saving}
            onClick={handleSave}
            className="px-3.5 py-2 text-[13px] font-semibold text-white bg-[#0D9448] hover:bg-[#0A7A3B] disabled:opacity-60 rounded-[4px] cursor-pointer"
          >
            {saving ? 'Đang lưu...' : 'Lưu & Đồng bộ'}
          </button>
          {feedback.text && (
            <span className={`text-[12.5px] font-semibold ${feedback.color}`}>
              {feedback.text}
            </span>
          )}
        </div>
      </div>
    </article>
  );
}

export default function AdminTab({ isActive, sessionVideoMap, onOpenMedia, onToast }) {
  const [unlocked, setUnlocked] = useState(readSessionUnlocked);
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState('');

  const [webhookInput, setWebhookInput] = useState(() => getWebhookUrl());
  const [webhookMsg, setWebhookMsg] = useState({ text: '', isError: false });

  const [ticketsCache, setTicketsCache] = useState([]);
  const [statusMsg, setStatusMsg] = useState('');

  const [viewMode, setViewMode] = useState('pending'); // 'pending' | 'archived'
  const [hiddenInViewIds, setHiddenInViewIds] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [severityFilter, setSeverityFilter] = useState('');
  const [deptFilter, setDeptFilter] = useState('');

  const loadDashboard = useCallback(async () => {
    const url = getWebhookUrl();
    if (!url) {
      const local = getTickets();
      setTicketsCache(local);
      setStatusMsg(
        `Chưa cấu hình Google Apps Script Webhook — đang hiển thị ${local.length} phiếu từ bộ nhớ cục bộ.`
      );
      return;
    }

    setStatusMsg('Đang đồng bộ dữ liệu từ Google Sheets...');
    const res = await fetchTicketsRemote('');
    if (!res.ok) {
      const local = getTickets();
      setTicketsCache(local);
      setStatusMsg(
        `${res.message || 'Lỗi kết nối'} Đang hiển thị ${local.length} phiếu cục bộ.`
      );
      return;
    }

    setTicketsCache(res.tickets);
    setHiddenInViewIds([]);
    setStatusMsg(`Đã tải ${res.tickets.length} phiếu từ Google Sheets.`);
  }, []);

  useEffect(() => {
    if (isActive && unlocked) {
      setWebhookInput(getWebhookUrl());
      loadDashboard();
    }
  }, [isActive, unlocked, loadDashboard]);

  function handlePinSubmit(e) {
    e.preventDefault();
    if (pinInput.trim() !== DEFAULT_ADMIN_PIN) {
      setPinError('Mã PIN không đúng. Vui lòng thử lại.');
      return;
    }
    setPinError('');
    setPinInput('');
    writeSessionUnlocked(true);
    setUnlocked(true);
  }

  function handleLock() {
    writeSessionUnlocked(false);
    setUnlocked(false);
  }

  function handleSaveWebhook() {
    const res = setWebhookUrl(webhookInput);
    if (!res.ok) {
      setWebhookMsg({ text: res.message || 'URL không hợp lệ.', isError: true });
      return;
    }
    setWebhookMsg({
      text: webhookInput.trim()
        ? 'Đã lưu URL Webhook. Bấm "Tải lại dữ liệu" hoặc "Kiểm tra kết nối".'
        : 'Đã xóa URL Webhook (chế độ cục bộ).',
      isError: false,
    });
  }

  async function handleTestWebhook() {
    const url = webhookInput.trim();
    if (!url) {
      setWebhookMsg({
        text: 'Vui lòng nhập URL Web App (/exec) trước khi kiểm tra.',
        isError: true,
      });
      return;
    }
    setWebhookMsg({ text: 'Đang kiểm tra kết nối tới Google Sheets...', isError: false });
    const res = await fetchTicketsRemote('', { webhookUrl: url });
    if (!res.ok) {
      setWebhookMsg({ text: res.message || 'Kết nối thất bại.', isError: true });
      return;
    }
    setWebhookMsg({
      text: `Kết nối thành công! Tìm thấy ${res.tickets.length} phiếu trên Google Sheets.`,
      isError: false,
    });
  }

  function handleTicketUpdated(ticketId, patch, prevStatus) {
    setTicketsCache((prev) =>
      prev.map((t) => (t.id === ticketId ? { ...t, ...patch } : t))
    );
    const wasResolved = isResolvedStatus(prevStatus);
    const nowResolved = isResolvedStatus(patch.status);
    if (!wasResolved && nowResolved) {
      onToast?.('Đã lưu và chuyển phiếu sang mục Lưu trữ');
    } else if (wasResolved && !nowResolved) {
      onToast?.('Đã khôi phục phiếu về danh sách Cần xử lý');
    } else {
      onToast?.(`Đã cập nhật tiến độ cho phiếu ${ticketId}`);
    }
  }

  function handleQuickArchive(ticketId) {
    setHiddenInViewIds((prev) => (prev.includes(ticketId) ? prev : [...prev, ticketId]));
    onToast?.('Đã thu gọn phiếu vào mục Lưu trữ');
  }

  if (!unlocked) {
    return (
      <div className="max-w-[440px] mx-auto bg-white dark:bg-slate-800 border border-[#DCE1E5] dark:border-slate-700 border-t-2 border-t-[#43B89C] rounded-[6px] p-4 sm:p-[18px] transition-colors">
        <h2 className="m-0 mb-1.5 text-[18px] font-bold text-[#333333] dark:text-slate-100">
          Khu vực Quản trị IT
        </h2>
        <p className="m-0 mb-3.5 text-[13.5px] text-[#66676D] dark:text-slate-400">
          Vui lòng nhập mã PIN nội bộ để truy cập Dashboard thống kê &amp; cập nhật tiến độ xử lý.
        </p>
        <form onSubmit={handlePinSubmit} className="flex flex-col sm:flex-row gap-2" noValidate>
          <input
            type="password"
            value={pinInput}
            onChange={(e) => setPinInput(e.target.value)}
            inputMode="numeric"
            maxLength={20}
            placeholder="Nhập mã PIN quản trị..."
            aria-label="Mã PIN quản trị IT"
            className="flex-1 min-w-0 w-full min-h-11 sm:min-h-[38px] px-2.5 text-[14px] text-[#333333] dark:text-slate-100 bg-white dark:bg-slate-900 border border-[#CCCCCC] dark:border-slate-600 rounded-[4px] outline-none focus:border-[#3B82F6]"
          />
          <button
            type="submit"
            className="min-h-11 sm:min-h-[38px] px-4 py-2 text-[13px] font-semibold text-white bg-[#0D9448] hover:bg-[#0A7A3B] rounded-[4px] cursor-pointer"
          >
            Mở khóa
          </button>
        </form>
        {pinError && (
          <p className="mt-1.5 mb-0 text-[13px] font-medium text-[#DC2626] dark:text-red-400" role="alert">
            {pinError}
          </p>
        )}
      </div>
    );
  }

  const stats = computeAdminStats(ticketsCache);
  const pendingCount = ticketsCache.filter(
    (t) => !isResolvedStatus(t.status || 'Mới tiếp nhận')
  ).length;
  const archivedCount = ticketsCache.filter((t) =>
    isResolvedStatus(t.status || 'Mới tiếp nhận')
  ).length;

  const q = searchQuery.trim().toLowerCase();
  const isSearchingAll = q.length > 0;

  const filtered = ticketsCache
    .filter((ticket) => {
      if (hiddenInViewIds.includes(ticket.id)) return false;

      const tStatus = ticket.status || 'Mới tiếp nhận';
      const resolved = isResolvedStatus(tStatus);

      if (!isSearchingAll) {
        if (viewMode === 'pending' && resolved) return false;
        if (viewMode === 'archived' && !resolved) return false;
      }

      if (statusFilter) {
        if (statusFilter === 'Đã xử lý') {
          if (!resolved) return false;
        } else if (tStatus !== statusFilter) {
          return false;
        }
      }
      if (severityFilter && (ticket.severity || 'Trung bình') !== severityFilter) return false;
      if (deptFilter && ticket.department !== deptFilter) return false;

      if (!q) return true;
      const haystack = `${ticket.id} ${ticket.studentInfo} ${ticket.reporterName || ''} ${ticket.assignee || ''}`.toLowerCase();
      return haystack.includes(q);
    })
    .sort((a, b) => {
      const rankA = PRIORITY_RANK[a.severity || 'Trung bình'] ?? 99;
      const rankB = PRIORITY_RANK[b.severity || 'Trung bình'] ?? 99;
      if (rankA !== rankB) return rankA - rankB;
      return new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime();
    });

  return (
    <div className="flex flex-col gap-3.5">
      <div className="bg-white dark:bg-slate-800 border border-[#DCE1E5] dark:border-slate-700 border-t-2 border-t-[#43B89C] rounded-[6px] p-4 sm:p-[18px] transition-colors">
        <div className="flex items-start justify-between gap-3 flex-wrap mb-3.5">
          <div>
            <h2 className="m-0 mb-1 text-[18px] font-bold text-[#333333] dark:text-slate-100">
              Dashboard Quản trị IT
            </h2>
            <p className="m-0 text-[13.5px] text-[#66676D] dark:text-slate-400">
              Theo dõi KPI trực tiếp &amp; cập nhật tiến độ xử lý lên Google Sheets.
            </p>
          </div>
          <div className="flex gap-2 flex-wrap">
            <button
              type="button"
              onClick={loadDashboard}
              className="px-3 py-1.5 text-[13px] font-semibold rounded-[4px] border border-[#CCCCCC] dark:border-slate-600 bg-white dark:bg-slate-700 text-[#333333] dark:text-slate-100 hover:bg-[#F4F6F7] dark:hover:bg-slate-600 cursor-pointer"
            >
              Tải lại dữ liệu
            </button>
            <button
              type="button"
              onClick={handleLock}
              className="px-3 py-1.5 text-[13px] font-semibold rounded-[4px] border border-[#FECACA] dark:border-red-800 bg-[#FEF2F2] dark:bg-red-950/60 text-[#DC2626] dark:text-red-300 hover:bg-[#FEE2E2] dark:hover:bg-red-900/60 cursor-pointer"
            >
              Khóa lại
            </button>
          </div>
        </div>

        {/* Cài đặt Webhook */}
        <details className="mb-4 border border-[#DCE1E5] dark:border-slate-700 rounded-[6px] bg-[#FAFBFC] dark:bg-slate-900/60 px-3 py-2.5">
          <summary className="cursor-pointer text-[13.5px] font-semibold text-[#333333] dark:text-slate-100">
            Cài đặt Google Apps Script Webhook
          </summary>
          <div className="mt-2.5">
            <label
              htmlFor="admin-webhook-input"
              className="block text-[13px] font-semibold text-[#333333] dark:text-slate-200 mb-1"
            >
              URL Web App (/exec)
            </label>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                id="admin-webhook-input"
                type="url"
                value={webhookInput}
                onChange={(e) => setWebhookInput(e.target.value)}
                placeholder="https://script.google.com/macros/s/.../exec"
                className="flex-1 min-w-0 w-full min-h-11 sm:min-h-[38px] px-2.5 text-[14px] text-[#333333] dark:text-slate-100 bg-white dark:bg-slate-900 border border-[#CCCCCC] dark:border-slate-600 rounded-[4px] outline-none focus:border-[#3B82F6]"
              />
              <button
                type="button"
                onClick={handleSaveWebhook}
                className="min-h-11 sm:min-h-[38px] px-3.5 py-2 text-[13px] font-semibold text-white bg-[#0D9448] hover:bg-[#0A7A3B] rounded-[4px] cursor-pointer"
              >
                Lưu URL
              </button>
              <button
                type="button"
                onClick={handleTestWebhook}
                className="min-h-11 sm:min-h-[38px] px-3.5 py-2 text-[13px] font-semibold text-[#333333] dark:text-slate-100 bg-white dark:bg-slate-700 border border-[#CCCCCC] dark:border-slate-600 hover:bg-[#F4F6F7] dark:hover:bg-slate-600 rounded-[4px] cursor-pointer"
              >
                Kiểm tra kết nối
              </button>
            </div>
            {webhookMsg.text && (
              <p
                className={`mt-1.5 mb-0 text-[12px] ${
                  webhookMsg.isError
                    ? 'text-[#DC2626] dark:text-red-400'
                    : 'text-[#2C8A74] dark:text-[#43B89C]'
                }`}
              >
                {webhookMsg.text}
              </p>
            )}
          </div>
        </details>

        {/* 4 Thẻ KPI */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 mb-4">
          <div className="border border-[#DCE1E5] dark:border-slate-700 rounded-[6px] p-3 bg-[#FAFBFC] dark:bg-slate-900/60 flex flex-col gap-1">
            <span className="text-[12px] font-semibold text-[#66676D] dark:text-slate-400">
              Tổng số lỗi
            </span>
            <strong className="text-[24px] font-extrabold text-[#333333] dark:text-slate-100">
              {stats.total}
            </strong>
          </div>
          <div className="border border-[#FECACA] dark:border-red-800 rounded-[6px] p-3 bg-[#FEF2F2] dark:bg-red-950/50 flex flex-col gap-1">
            <span className="text-[12px] font-semibold text-[#DC2626] dark:text-red-300">
              Khẩn cấp đang chờ
            </span>
            <strong className="text-[24px] font-extrabold text-[#DC2626] dark:text-red-300">
              {stats.urgentPending}
            </strong>
          </div>
          <div className="border border-[#B7E6DA] dark:border-teal-800 rounded-[6px] p-3 bg-[#EBF8F5] dark:bg-teal-950/50 flex flex-col gap-1">
            <span className="text-[12px] font-semibold text-[#66676D] dark:text-teal-200">
              Đang kiểm tra
            </span>
            <strong className="text-[24px] font-extrabold text-[#2C8A74] dark:text-[#43B89C]">
              {stats.inProgress}
            </strong>
          </div>
          <div className="border border-[#BBF7D0] dark:border-emerald-800 rounded-[6px] p-3 bg-[#F0FDF4] dark:bg-emerald-950/50 flex flex-col gap-1">
            <span className="text-[12px] font-semibold text-[#66676D] dark:text-emerald-200">
              Đã khắc phục
            </span>
            <strong className="text-[24px] font-extrabold text-[#0D9448] dark:text-emerald-300">
              {stats.resolved}
            </strong>
          </div>
        </div>

        {/* Phân bổ 4 bộ phận */}
        <div className="border-t border-[#DCE1E5] dark:border-slate-700 pt-3.5">
          <h3 className="m-0 mb-2.5 text-[14px] font-bold text-[#333333] dark:text-slate-100">
            Phân bổ lỗi theo bộ phận
          </h3>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            {DEPARTMENTS.map((dept) => {
              const count = stats.byDepartment[dept] || 0;
              const pct = stats.total > 0 ? Math.round((count / stats.total) * 100) : 0;
              return (
                <div
                  key={dept}
                  className="border border-[#DCE1E5] dark:border-slate-700 rounded-[6px] px-2.5 py-2 bg-white dark:bg-slate-900/60"
                >
                  <div className="flex justify-between text-[13px] font-bold text-[#333333] dark:text-slate-100 mb-1.5">
                    <span>{dept}</span>
                    <span>
                      {count} ({pct}%)
                    </span>
                  </div>
                  <div className="h-[7px] rounded-full bg-[#E6EAED] dark:bg-slate-700 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#43B89C]"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Danh sách & xử lý phiếu */}
      <div className="bg-white dark:bg-slate-800 border border-[#DCE1E5] dark:border-slate-700 rounded-[6px] p-4 sm:p-[18px] transition-colors">
        {/* Sub-tabs: Cần xử lý / Đã xử lý & Lưu trữ */}
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 mb-3 border-b border-[#DCE1E5] dark:border-slate-700">
          <div className="flex flex-wrap items-center gap-2" role="tablist" aria-label="Chế độ xem phiếu">
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'pending' && !isSearchingAll}
              onClick={() => {
                setViewMode('pending');
                setHiddenInViewIds([]);
                if (statusFilter === 'Đã xử lý') setStatusFilter('');
              }}
              className={`min-h-10 px-3.5 py-1.5 rounded-[6px] text-[13.5px] font-semibold inline-flex items-center gap-2 cursor-pointer transition-all duration-200 ${
                viewMode === 'pending' && !isSearchingAll
                  ? 'bg-[#EBF8F5] dark:bg-teal-950/70 text-[#2C8A74] dark:text-[#43B89C] border border-[#43B89C]'
                  : 'bg-[#F4F6F7] dark:bg-slate-900 text-[#66676D] dark:text-slate-300 border border-transparent hover:bg-[#EAEEF1] dark:hover:bg-slate-700'
              }`}
            >
              <span>Cần xử lý</span>
              <span className="inline-flex items-center justify-center min-w-[22px] h-[20px] px-1.5 text-[11.5px] font-bold rounded-full bg-white dark:bg-slate-800 text-[#2C8A74] dark:text-[#43B89C] border border-[#B7E6DA] dark:border-teal-800">
                {pendingCount}
              </span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'archived' && !isSearchingAll}
              onClick={() => {
                setViewMode('archived');
                setHiddenInViewIds([]);
                if (statusFilter && statusFilter !== 'Đã xử lý') setStatusFilter('');
              }}
              className={`min-h-10 px-3.5 py-1.5 rounded-[6px] text-[13.5px] font-semibold inline-flex items-center gap-2 cursor-pointer transition-all duration-200 ${
                viewMode === 'archived' && !isSearchingAll
                  ? 'bg-[#EBF8F5] dark:bg-teal-950/70 text-[#2C8A74] dark:text-[#43B89C] border border-[#43B89C]'
                  : 'bg-[#F4F6F7] dark:bg-slate-900 text-[#66676D] dark:text-slate-300 border border-transparent hover:bg-[#EAEEF1] dark:hover:bg-slate-700'
              }`}
            >
              <Archive className="w-4 h-4 shrink-0" />
              <span>Đã xử lý / Lưu trữ</span>
              <span className="inline-flex items-center justify-center min-w-[22px] h-[20px] px-1.5 text-[11.5px] font-bold rounded-full bg-white dark:bg-slate-800 text-[#66676D] dark:text-slate-300 border border-[#DCE1E5] dark:border-slate-600">
                {archivedCount}
              </span>
            </button>
          </div>
          {isSearchingAll && (
            <span className="text-[12px] font-medium text-[#2C8A74] dark:text-[#43B89C] bg-[#EBF8F5] dark:bg-teal-950/50 px-2.5 py-1 rounded-[4px]">
              Đang tìm xuyên suốt tất cả phiếu (gồm Lưu trữ)
            </span>
          )}
        </div>

        <div className="flex flex-col gap-2.5 mb-3.5">
          <div className="grid grid-cols-1 md:grid-cols-[1.4fr_repeat(3,1fr)] gap-2">
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm mã #ERR, học viên, người báo, IT..."
              aria-label="Tìm kiếm phiếu trong quản trị IT"
              className="w-full min-h-11 sm:min-h-[38px] px-2.5 text-[14px] text-[#333333] dark:text-slate-100 bg-white dark:bg-slate-900 border border-[#CCCCCC] dark:border-slate-600 rounded-[4px] outline-none focus:border-[#3B82F6]"
            />
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              aria-label="Lọc theo trạng thái"
              className="w-full min-h-11 sm:min-h-[38px] px-2.5 text-[14px] text-[#333333] dark:text-slate-100 bg-white dark:bg-slate-900 border border-[#CCCCCC] dark:border-slate-600 rounded-[4px] outline-none cursor-pointer"
            >
              <option value="">Tất cả trạng thái</option>
              <option value="Mới tiếp nhận">Mới tiếp nhận</option>
              <option value="Đang kiểm tra">Đang kiểm tra</option>
              <option value="Đã xử lý">Đã xử lý</option>
            </select>
            <select
              value={severityFilter}
              onChange={(e) => setSeverityFilter(e.target.value)}
              aria-label="Lọc theo mức độ"
              className="w-full min-h-11 sm:min-h-[38px] px-2.5 text-[14px] text-[#333333] dark:text-slate-100 bg-white dark:bg-slate-900 border border-[#CCCCCC] dark:border-slate-600 rounded-[4px] outline-none cursor-pointer"
            >
              <option value="">Tất cả mức độ</option>
              <option value="Khẩn cấp">Khẩn cấp</option>
              <option value="Cao">Cao</option>
              <option value="Trung bình">Trung bình</option>
              <option value="Thấp">Thấp</option>
            </select>
            <select
              value={deptFilter}
              onChange={(e) => setDeptFilter(e.target.value)}
              aria-label="Lọc theo bộ phận"
              className="w-full min-h-11 sm:min-h-[38px] px-2.5 text-[14px] text-[#333333] dark:text-slate-100 bg-white dark:bg-slate-900 border border-[#CCCCCC] dark:border-slate-600 rounded-[4px] outline-none cursor-pointer"
            >
              <option value="">Tất cả bộ phận</option>
              <option value="GV">GV</option>
              <option value="EC">EC</option>
              <option value="AC">AC</option>
              <option value="B2B">B2B</option>
            </select>
          </div>

          <div>
            <button
              type="button"
              disabled={ticketsCache.length === 0}
              onClick={() => {
                const res = exportTicketsToExcel(ticketsCache);
                setStatusMsg(
                  res.ok
                    ? `Đã xuất file Excel tổng hợp: ${res.fileName} (${ticketsCache.length} phiếu).`
                    : res.message || 'Không thể xuất file Excel.'
                );
              }}
              className="w-full sm:w-auto min-h-11 sm:min-h-9 px-3.5 py-2 text-[13px] font-semibold rounded-[4px] bg-[#0D9448] hover:bg-[#0A7A3B] text-white disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
            >
              Xuất Excel (.xlsx)
            </button>
          </div>
        </div>

        {statusMsg && (
          <p className="m-0 mb-3 px-3 py-2 rounded-[4px] bg-[#EFF8EC] dark:bg-emerald-950/50 text-[#0D9448] dark:text-emerald-300 border border-[#B7DFB9] dark:border-emerald-800 text-[13px]">
            {statusMsg}
          </p>
        )}

        <div className="flex flex-col gap-3">
          {ticketsCache.length === 0 ? (
            <EmptyState
              icon="🛠️"
              title="Chưa có phiếu lỗi nào để quản lý"
              description="Các phiếu lỗi mới từ Google Sheets hoặc bộ nhớ cục bộ sẽ hiển thị tại đây."
            />
          ) : filtered.length === 0 ? (
            <EmptyState
              icon="🔎"
              title="Không có phiếu nào khớp với bộ lọc hiện tại"
              description="Hãy thử xóa bớt điều kiện lọc để xem lại danh sách."
            />
          ) : (
            filtered.map((ticket) => (
              <AdminTicketCard
                key={ticket.id}
                ticket={ticket}
                sessionVideoMap={sessionVideoMap}
                onOpenMedia={onOpenMedia}
                onTicketUpdated={handleTicketUpdated}
                onQuickArchive={handleQuickArchive}
              />
            ))
          )}
        </div>
      </div>
    </div>
  );
}
