import React, { useState } from 'react';
import { deleteTicket, clearTickets } from '../utils/storage.js';
import { exportTicketsToExcel } from '../utils/excelExport.js';
import { formatDateTimeVN } from '../utils/zaloFormatter.js';
import {
  detectTicketMediaKind,
  resolveTicketDownloadTarget,
  downloadFromUrl,
  useTwoStepZaloCopy,
} from '../utils/mediaHelpers.js';
import EmptyState from './EmptyState.jsx';

function HistoryTicketCard({
  ticket,
  sessionVideoMap,
  onOpenMedia,
  onDelete,
  onStatusMessage,
}) {
  const copyCtrl = useTwoStepZaloCopy('Copy lại mẫu Zalo');
  const sessionVideo = sessionVideoMap.get(ticket.id);
  const target = resolveTicketDownloadTarget(ticket, sessionVideoMap);
  const mediaKind = detectTicketMediaKind(ticket);
  const canViewOrDownload = Boolean(
    ticket.evidenceImageBase64 || sessionVideo || target.url
  );

  let copyBtnClass =
    'min-h-10 sm:min-h-9 px-3 py-1.5 text-[13px] font-semibold rounded-[4px] border cursor-pointer transition-colors ';
  if (copyCtrl.phase === 'step2') {
    copyBtnClass += 'bg-[#D97706] border-[#D97706] text-white hover:bg-[#B45309]';
  } else if (copyCtrl.phase === 'copied') {
    copyBtnClass += 'bg-[#2C8A74] border-[#2C8A74] text-white';
  } else {
    copyBtnClass +=
      'bg-white dark:bg-slate-700 border-[#CCCCCC] dark:border-slate-600 text-[#333333] dark:text-slate-100 hover:bg-[#F4F6F7] dark:hover:bg-slate-600';
  }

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
          {mediaKind && (
            <span className="inline-block px-2 py-0.5 rounded-[4px] text-[11.5px] font-semibold bg-[#F3F4F6] dark:bg-slate-700 text-[#333333] dark:text-slate-200 border border-[#DCE1E5] dark:border-slate-600">
              {mediaKind === 'video' ? '🎬 Video' : '🖼️ Ảnh'}
            </span>
          )}
        </div>
        <span className="text-[12px] text-[#66676D] dark:text-slate-400">
          {formatDateTimeVN(ticket.createdAt)}
        </span>
      </div>

      <div className="text-[13px] flex flex-col gap-1 mb-2.5 break-words">
        <div>
          <strong>Học viên: </strong>
          {ticket.studentInfo}
        </div>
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
        {ticket.evidenceLink && (
          <div>
            <strong>Bằng chứng (Link): </strong>
            <a
              href={ticket.evidenceLink}
              target="_blank"
              rel="noopener noreferrer"
              className="text-[#2C8A74] hover:underline"
            >
              {ticket.evidenceLink}
            </a>
          </div>
        )}
        {ticket.evidenceImageName && (
          <div>
            <strong>Ảnh đính kèm: </strong>
            {ticket.evidenceImageName}
          </div>
        )}
        {ticket.evidenceVideoName && (
          <div>
            <strong>Video đính kèm: </strong>
            {ticket.evidenceVideoName}
          </div>
        )}
        {ticket.description && (
          <div>
            <strong>Mô tả: </strong>
            {ticket.description}
          </div>
        )}
        {ticket.reporterName && (
          <div>
            <strong>Người báo: </strong>
            {ticket.reporterName}
          </div>
        )}
      </div>

      <div className="flex gap-2 flex-wrap">
        {canViewOrDownload && (
          <>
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
              className="min-h-10 sm:min-h-9 px-3 py-1.5 text-[13px] font-semibold rounded-[4px] border border-[#CCCCCC] dark:border-slate-600 bg-white dark:bg-slate-700 text-[#333333] dark:text-slate-100 hover:bg-[#F4F6F7] dark:hover:bg-slate-600 cursor-pointer"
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
              className="min-h-10 sm:min-h-9 px-3 py-1.5 text-[13px] font-bold rounded-[4px] bg-[#43B89C] hover:bg-[#2C8A74] text-white cursor-pointer"
            >
              ⬇ Tải về
            </button>
          </>
        )}

        <button
          type="button"
          onClick={async () => {
            const msg = await copyCtrl.handleCopy(ticket);
            if (msg) onStatusMessage(msg);
          }}
          className={copyBtnClass}
        >
          {copyCtrl.label}
        </button>

        <button
          type="button"
          onClick={() => {
            if (window.confirm(`Bạn có chắc muốn xóa phiếu ${ticket.id}?`)) {
              onDelete(ticket.id);
            }
          }}
          className="min-h-10 sm:min-h-9 px-3 py-1.5 text-[13px] font-semibold rounded-[4px] border border-[#FECACA] dark:border-red-800 bg-[#FEF2F2] dark:bg-red-950/60 text-[#DC2626] dark:text-red-300 hover:bg-[#FEE2E2] dark:hover:bg-red-900/60 cursor-pointer"
        >
          Xóa phiếu
        </button>
      </div>
    </article>
  );
}

export default function HistoryTab({
  tickets,
  sessionVideoMap,
  onTicketsChange,
  onOpenMedia,
  onNavigateToReport,
  onToast,
}) {
  const [searchQuery, setSearchQuery] = useState('');
  const [deptFilter, setDeptFilter] = useState('');
  const [statusMsg, setStatusMsg] = useState('');

  const q = searchQuery.trim().toLowerCase();
  const filtered = tickets.filter((ticket) => {
    if (deptFilter && ticket.department !== deptFilter) return false;
    if (!q) return true;
    const haystack = `${ticket.id} ${ticket.department} ${ticket.studentInfo}`.toLowerCase();
    return haystack.includes(q);
  });

  function handleExport() {
    const res = exportTicketsToExcel(tickets);
    setStatusMsg(
      res.ok
        ? `Đã xuất file Excel: ${res.fileName} (${tickets.length} phiếu).`
        : res.message || 'Không thể xuất file Excel.'
    );
  }

  function handleClearAll() {
    if (tickets.length === 0) return;
    if (
      !window.confirm(
        `Bạn có chắc muốn xóa toàn bộ ${tickets.length} phiếu đã lưu cục bộ? Hãy đảm bảo bạn đã xuất Excel trước khi xóa.`
      )
    ) {
      return;
    }
    clearTickets();
    onTicketsChange();
    setStatusMsg('Đã xóa toàn bộ lịch sử cục bộ.');
  }

  function handleDeleteOne(ticketId) {
    deleteTicket(ticketId);
    onTicketsChange();
    setStatusMsg(`Đã xóa phiếu ${ticketId}.`);
  }

  return (
    <div className="bg-white dark:bg-slate-800 border border-[#DCE1E5] dark:border-slate-700 rounded-[6px] p-4 sm:p-[18px] transition-colors">
      <p className="m-0 mb-3 px-3 py-2.5 rounded-[4px] bg-[#FFFBEB] dark:bg-amber-950/50 border border-[#FDE68A] dark:border-amber-800 text-[#92400E] dark:text-amber-200 text-[13px]">
        Dữ liệu GĐ1 được lưu tạm trên trình duyệt này. Vui lòng xuất file Excel định kỳ để lưu trữ.
      </p>

      <div className="flex flex-col gap-2.5 mb-3.5">
        <div className="grid grid-cols-1 sm:grid-cols-[1fr_160px] gap-2">
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Tìm theo mã #ERR, bộ phận hoặc tên học viên..."
            aria-label="Tìm kiếm phiếu lỗi"
            className="w-full min-h-11 sm:min-h-[38px] px-2.5 text-[14px] text-[#333333] dark:text-slate-100 bg-white dark:bg-slate-900 border border-[#CCCCCC] dark:border-slate-600 rounded-[4px] outline-none focus:border-[#3B82F6] focus:ring-2 focus:ring-[#3B82F6]/15"
          />
          <select
            value={deptFilter}
            onChange={(e) => setDeptFilter(e.target.value)}
            aria-label="Lọc theo bộ phận"
            className="w-full min-h-11 sm:min-h-[38px] px-2.5 text-[14px] text-[#333333] dark:text-slate-100 bg-white dark:bg-slate-900 border border-[#CCCCCC] dark:border-slate-600 rounded-[4px] outline-none cursor-pointer focus:border-[#3B82F6]"
          >
            <option value="">Tất cả bộ phận</option>
            <option value="GV">GV</option>
            <option value="EC">EC</option>
            <option value="AC">AC</option>
            <option value="B2B">B2B</option>
          </select>
        </div>

        <div className="flex flex-col sm:flex-row gap-2">
          <button
            type="button"
            disabled={tickets.length === 0}
            onClick={handleExport}
            className="min-h-11 sm:min-h-9 px-3.5 py-2 text-[13px] font-semibold rounded-[4px] bg-[#0D9448] hover:bg-[#0A7A3B] text-white disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
          >
            Xuất Excel (.xlsx)
          </button>
          <button
            type="button"
            disabled={tickets.length === 0}
            onClick={handleClearAll}
            className="min-h-11 sm:min-h-9 px-3.5 py-2 text-[13px] font-semibold rounded-[4px] border border-[#FECACA] dark:border-red-800 bg-[#FEF2F2] dark:bg-red-950/60 text-[#DC2626] dark:text-red-300 hover:bg-[#FEE2E2] dark:hover:bg-red-900/60 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
          >
            Xóa toàn bộ lịch sử cục bộ
          </button>
        </div>
      </div>

      {statusMsg && (
        <p className="m-0 mb-3 px-3 py-2 rounded-[4px] bg-[#EFF8EC] dark:bg-emerald-950/50 text-[#0D9448] dark:text-emerald-300 border border-[#B7DFB9] dark:border-emerald-800 text-[13px]">
          {statusMsg}
        </p>
      )}

      <div className="flex flex-col gap-3">
        {tickets.length === 0 ? (
          <EmptyState
            icon="📋"
            title="Chưa có phiếu lỗi nào được lưu cục bộ"
            description="Các phiếu bạn gửi từ thiết bị này sẽ xuất hiện tại đây để tiện copy lại mẫu Zalo hoặc xuất file Excel."
            actionLabel={onNavigateToReport ? 'Gửi báo lỗi ngay' : undefined}
            onAction={onNavigateToReport}
          />
        ) : filtered.length === 0 ? (
          <EmptyState
            icon="🔎"
            title="Không tìm thấy phiếu phù hợp"
            description='Hãy thử xóa từ khóa tìm kiếm hoặc chọn "Tất cả bộ phận" để xem lại toàn bộ danh sách.'
            actionLabel="Xóa bộ lọc"
            onAction={() => {
              setSearchQuery('');
              setDeptFilter('');
            }}
          />
        ) : (
          filtered.map((ticket) => (
            <HistoryTicketCard
              key={ticket.id}
              ticket={ticket}
              sessionVideoMap={sessionVideoMap}
              onOpenMedia={onOpenMedia}
              onDelete={handleDeleteOne}
              onStatusMessage={(msg) => {
                setStatusMsg(msg);
                onToast?.(msg);
              }}
            />
          ))
        )}
      </div>
    </div>
  );
}
