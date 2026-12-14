import React from 'react';

export default function EmptyState({ icon, title, description, actionLabel, onAction }) {
  return (
    <div className="text-center py-8 px-4 text-[#66676D] dark:text-slate-400 text-[14px] border border-dashed border-[#DCE1E5] dark:border-slate-700 rounded-[6px] bg-[#FAFBFC] dark:bg-slate-900/50 flex flex-col items-center gap-2.5">
      <div className="text-[28px] leading-none" aria-hidden="true">
        {icon}
      </div>
      <p className="m-0 text-[15px] font-semibold text-[#333333] dark:text-slate-100">{title}</p>
      <p className="m-0 text-[13px] text-[#66676D] dark:text-slate-400 max-w-[380px]">
        {description}
      </p>
      {actionLabel && onAction && (
        <button
          type="button"
          onClick={onAction}
          className="mt-1 min-h-10 px-4 py-2 text-[13px] font-semibold text-white bg-[#0D9448] hover:bg-[#0A7A3B] rounded-[6px] cursor-pointer transition-colors"
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
}
