import React, { useState } from 'react';
import { CheckCircle2, Copy, Search, X } from 'lucide-react';
import { copyTextToClipboard } from '../utils/zaloFormatter.js';

export default function TicketSuccessModal({ ticket, onClose, onGoToLookup, onToast }) {
  const [copiedId, setCopiedId] = useState(false);

  if (!ticket) return null;

  async function handleCopyId() {
    const ok = await copyTextToClipboard(ticket.id);
    if (ok) {
      setCopiedId(true);
      onToast?.(`Đã sao chép mã phiếu ${ticket.id}`);
      setTimeout(() => setCopiedId(false), 2000);
    } else {
      onToast?.('Không thể sao chép tự động.', 'error');
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Cấp mã phiếu thành công"
    >
      <div className="absolute inset-0 bg-[#111827]/70" onClick={onClose} />
      <div className="relative z-10 w-[400px] max-w-[94vw] rounded-[10px] bg-white dark:bg-slate-800 border border-[#DCE1E5] dark:border-slate-700 p-5 text-center shadow-2xl flex flex-col gap-3.5">
        <button
          type="button"
          onClick={onClose}
          aria-label="Đóng hộp thoại"
          className="absolute top-3 right-3 p-1.5 rounded-[4px] text-[#66676D] dark:text-slate-400 hover:bg-[#F4F6F7] dark:hover:bg-slate-700 cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="flex justify-center">
          <span className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-[#EFF8EC] dark:bg-emerald-950/70 text-[#0D9448] dark:text-[#43B89C]">
            <CheckCircle2 className="w-7 h-7" />
          </span>
        </div>

        <div>
          <h2 className="m-0 text-[18px] font-bold text-[#333333] dark:text-slate-100">
            Tiếp nhận sự cố thành công!
          </h2>
          <p className="mt-1 mb-0 text-[13px] text-[#66676D] dark:text-slate-400">
            Vui lòng lưu lại mã phiếu bên dưới để theo dõi tiến độ xử lý từ IT.
          </p>
        </div>

        <div className="py-3 px-4 rounded-[8px] bg-[#EBF8F5] dark:bg-teal-950/60 border border-[#B7E6DA] dark:border-teal-800">
          <div className="text-[11.5px] font-semibold uppercase tracking-wider text-[#2C8A74] dark:text-[#43B89C] mb-1">
            Mã phiếu của bạn
          </div>
          <div className="text-[22px] font-extrabold text-[#111827] dark:text-white tracking-wide break-all">
            {ticket.id}
          </div>
        </div>

        <div className="flex flex-col gap-2">
          <button
            type="button"
            onClick={handleCopyId}
            className="w-full min-h-11 px-4 py-2.5 text-[14px] font-semibold text-white bg-[#43B89C] hover:bg-[#2C8A74] rounded-[6px] inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
          >
            <Copy className="w-4 h-4 shrink-0" />
            <span>{copiedId ? 'Đã sao chép mã phiếu!' : 'Sao chép mã phiếu'}</span>
          </button>

          <button
            type="button"
            onClick={() => onGoToLookup(ticket.id)}
            className="w-full min-h-11 px-4 py-2.5 text-[14px] font-semibold text-[#333333] dark:text-slate-100 bg-white dark:bg-slate-700 border border-[#CCCCCC] dark:border-slate-600 hover:bg-[#F4F6F7] dark:hover:bg-slate-600 rounded-[6px] inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
          >
            <Search className="w-4 h-4 shrink-0 text-[#2C8A74] dark:text-[#43B89C]" />
            <span>Chuyển sang Tra cứu tiến độ</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            className="w-full min-h-10 px-4 py-2 text-[13px] font-semibold text-[#66676D] dark:text-slate-300 hover:text-[#333333] dark:hover:text-white cursor-pointer"
          >
            Xem mẫu gửi Zalo
          </button>
        </div>
      </div>
    </div>
  );
}
