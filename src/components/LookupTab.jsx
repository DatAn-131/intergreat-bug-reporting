import React, { useState, useEffect } from 'react';
import { fetchTicketsRemote } from '../utils/syncService.js';
import { formatDateTimeVN } from '../utils/zaloFormatter.js';
import { getStatusBadgeClass, getSeverityBadgeClass } from '../utils/mediaHelpers.js';
import EmptyState from './EmptyState.jsx';

export default function LookupTab({ prefillQuery = '', onNavigateToReport }) {
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [results, setResults] = useState(null);

  useEffect(() => {
    if (prefillQuery) {
      setQuery(prefillQuery);
    }
  }, [prefillQuery]);

  async function executeLookup() {
    const trimmed = query.trim();
    if (!trimmed) {
      setStatusMsg('Vui lòng nhập Mã phiếu (#ERR-...) hoặc tên/email học viên để tra cứu.');
      return;
    }

    setLoading(true);
    setStatusMsg('Đang tải tiến độ mới nhất từ Google Sheets...');
    const res = await fetchTicketsRemote(trimmed);
    setLoading(false);

    if (!res.ok) {
      setStatusMsg(res.message || 'Không thể tra cứu dữ liệu.');
      return;
    }

    setStatusMsg(`Tìm thấy ${res.tickets.length} phiếu khớp với "${trimmed}".`);
    setResults(res.tickets);
  }

  return (
    <div className="bg-white dark:bg-slate-800 border border-[#DCE1E5] dark:border-slate-700 border-t-2 border-t-[#43B89C] rounded-[6px] p-4 sm:p-[18px] transition-colors">
      <h2 className="m-0 mb-1.5 text-[18px] font-bold text-[#333333] dark:text-slate-100">
        Tra cứu tiến độ xử lý
      </h2>
      <p className="m-0 mb-3.5 text-[13.5px] text-[#66676D] dark:text-slate-400">
        Nhập <strong>Mã phiếu (#ERR-...)</strong> hoặc <strong>Tên / Email học viên</strong> để xem
        trạng thái xử lý mới nhất từ đội ngũ IT.
      </p>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          executeLookup();
        }}
        className="flex flex-col sm:flex-row gap-2 mb-3.5"
        noValidate
      >
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="VD: #ERR-20261208-K7M2 hoặc Nguyễn Văn A..."
          aria-label="Từ khóa tra cứu tiến độ"
          className="flex-1 min-w-0 w-full min-h-11 sm:min-h-[38px] px-2.5 text-[14px] text-[#333333] dark:text-slate-100 bg-white dark:bg-slate-900 border border-[#CCCCCC] dark:border-slate-600 rounded-[4px] outline-none focus:border-[#3B82F6] focus:ring-2 focus:ring-[#3B82F6]/15"
        />
        <button
          type="submit"
          disabled={loading}
          className="min-h-11 sm:min-h-[38px] px-4 py-2 text-[13px] font-semibold text-white bg-[#0D9448] hover:bg-[#0A7A3B] disabled:opacity-50 rounded-[4px] cursor-pointer"
        >
          Tra cứu
        </button>
        <button
          type="button"
          disabled={loading}
          onClick={executeLookup}
          className="min-h-11 sm:min-h-[38px] px-3 py-2 text-[13px] font-semibold text-[#333333] dark:text-slate-100 bg-white dark:bg-slate-700 border border-[#CCCCCC] dark:border-slate-600 hover:bg-[#F4F6F7] dark:hover:bg-slate-600 disabled:opacity-50 rounded-[4px] cursor-pointer"
        >
          Làm mới
        </button>
      </form>

      {statusMsg && (
        <p className="m-0 mb-3 px-3 py-2 rounded-[4px] bg-[#EFF8EC] dark:bg-emerald-950/50 text-[#0D9448] dark:text-emerald-300 border border-[#B7DFB9] dark:border-emerald-800 text-[13px]">
          {statusMsg}
        </p>
      )}

      <div className="flex flex-col gap-3">
        {results === null ? (
          <EmptyState
            icon="🔎"
            title="Tra cứu nhanh tiến độ xử lý"
            description="Nhập mã phiếu (#ERR-...) hoặc thông tin học viên rồi bấm Tra cứu để xem tiến độ từ đội ngũ IT."
            actionLabel={onNavigateToReport ? 'Gửi báo lỗi mới' : undefined}
            onAction={onNavigateToReport}
          />
        ) : results.length === 0 ? (
          <EmptyState
            icon="🔎"
            title="Không tìm thấy phiếu lỗi phù hợp"
            description="Vui lòng kiểm tra lại Mã phiếu (#ERR-...) hoặc thử tìm theo tên/email học viên."
            actionLabel={onNavigateToReport ? 'Gửi báo lỗi mới' : undefined}
            onAction={onNavigateToReport}
          />
        ) : (
          results.map((ticket) => {
            const sev = ticket.severity || ticket.priority || 'Trung bình';
            const status = ticket.status || 'Mới tiếp nhận';
            const reporter = ticket.reporterName || ticket.senderInfo;
            const note = ticket.resolutionNote || ticket.techNote;
            return (
              <article
                key={ticket.id}
                className="border border-[#DCE1E5] dark:border-slate-700 rounded-[6px] p-3.5 bg-[#FAFAFA] dark:bg-slate-900/60"
              >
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
                  </div>
                  <span className="text-[12px] text-[#66676D]">
                    {formatDateTimeVN(ticket.createdAt)}
                  </span>
                </div>

                <div className="text-[13px] flex flex-col gap-1 break-words">
                  <div>
                    <strong>Học viên: </strong>
                    {ticket.studentInfo}
                  </div>
                  {reporter && (
                    <div>
                      <strong>Người báo lỗi: </strong>
                      {reporter}
                    </div>
                  )}
                  <div>
                    <strong>Người phụ trách IT: </strong>
                    {ticket.assignee || 'Chưa phân công'}
                  </div>
                  <div>
                    <strong>Ghi chú xử lý: </strong>
                    {note || 'Chưa có ghi chú từ IT'}
                  </div>
                  {ticket.description && (
                    <div>
                      <strong>Mô tả lỗi: </strong>
                      {ticket.description}
                    </div>
                  )}
                </div>
              </article>
            );
          })
        )}
      </div>
    </div>
  );
}
