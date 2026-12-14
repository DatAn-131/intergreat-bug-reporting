import React from 'react';
import { downloadFromUrl } from '../utils/mediaHelpers.js';

export default function MediaModal({ media, onClose }) {
  if (!media?.src) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Xem bằng chứng"
    >
      <div className="absolute inset-0 bg-[#111827]/70" onClick={onClose} />
      <div className="relative z-10 max-w-[92vw] max-h-[90vh] bg-white dark:bg-slate-800 border border-transparent dark:border-slate-700 rounded-[6px] p-3 flex flex-col gap-2.5 shadow-2xl">
        <div className="flex items-center justify-between gap-3">
          <span className="text-[14px] font-semibold text-[#333333] dark:text-slate-100 break-all">
            {media.title || 'Bằng chứng'}
          </span>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => downloadFromUrl(media.src, media.downloadName)}
              className="px-3 py-1.5 text-[13px] font-bold rounded-[4px] bg-[#43B89C] hover:bg-[#2C8A74] text-white cursor-pointer transition-colors"
            >
              ⬇ Tải về máy
            </button>
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 text-[13px] font-semibold rounded-[4px] border border-[#CCCCCC] dark:border-slate-600 bg-white dark:bg-slate-700 text-[#333333] dark:text-slate-100 hover:bg-[#F4F6F7] dark:hover:bg-slate-600 cursor-pointer"
            >
              Đóng
            </button>
          </div>
        </div>

        {media.isVideo ? (
          <video
            src={media.src}
            controls
            playsInline
            className="max-w-full max-h-[75vh] object-contain rounded-[8px] bg-black"
          />
        ) : (
          <img
            src={media.src}
            alt="Ảnh bằng chứng phóng to"
            className="max-w-full max-h-[75vh] object-contain rounded-[8px]"
          />
        )}
      </div>
    </div>
  );
}
