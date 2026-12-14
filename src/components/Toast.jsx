import React from 'react';
import { CheckCircle2, AlertCircle, X } from 'lucide-react';

export default function Toast({ toast, onDismiss }) {
  if (!toast?.message) return null;

  const isError = toast.type === 'error';

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-4 left-1/2 -translate-x-1/2 sm:left-auto sm:right-5 sm:translate-x-0 z-50 w-[92vw] sm:w-auto sm:max-w-[380px]"
    >
      <div
        className={`flex items-center gap-2.5 px-3.5 py-2.5 rounded-[8px] border shadow-lg text-[13.5px] font-medium transition-all duration-200 ${
          isError
            ? 'bg-[#FDF2F2] dark:bg-red-950/95 border-[#F5C2C7] dark:border-red-800 text-[#DC2626] dark:text-red-200'
            : 'bg-white dark:bg-slate-800 border-[#B7E6DA] dark:border-teal-700 text-[#1F2937] dark:text-slate-100'
        }`}
      >
        {isError ? (
          <AlertCircle className="w-4 h-4 shrink-0 text-[#DC2626] dark:text-red-400" />
        ) : (
          <CheckCircle2 className="w-4 h-4 shrink-0 text-[#0D9448] dark:text-[#43B89C]" />
        )}
        <span className="flex-1 break-words">{toast.message}</span>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Đóng thông báo"
          className="p-1 rounded hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer shrink-0"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}
