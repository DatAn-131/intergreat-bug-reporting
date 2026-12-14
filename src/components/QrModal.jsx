import React, { useEffect, useRef, useState } from 'react';
import { renderQrToCanvas } from '../utils/qrGenerator.js';
import { copyTextToClipboard } from '../utils/zaloFormatter.js';
import logoImg from '../../assets/intergreat-logo.png';

const PRODUCTION_APP_URL = 'https://intergreat-bug-reporting.vercel.app/';

function getCleanAppUrl() {
  if (typeof window !== 'undefined') {
    const origin = window.location.origin || '';
    const hostname = window.location.hostname || '';
    const isLocal =
      !origin ||
      origin === 'null' ||
      hostname === 'localhost' ||
      hostname === '127.0.0.1' ||
      hostname === '[::1]';

    if (!isLocal) {
      const path = window.location.pathname && window.location.pathname !== '/'
        ? window.location.pathname
        : '/';
      return `${origin}${path}`;
    }
  }
  return PRODUCTION_APP_URL;
}

export default function QrModal({ isOpen, onClose, onToast }) {
  const canvasRef = useRef(null);
  const [urlValue, setUrlValue] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setUrlValue(getCleanAppUrl());
      setCopied(false);
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen || !canvasRef.current) return;
    try {
      renderQrToCanvas(canvasRef.current, urlValue, { targetSize: 240, quietZone: 4 });
      setErrorMsg('');
    } catch (err) {
      const ctx = canvasRef.current.getContext('2d');
      if (ctx) ctx.clearRect(0, 0, canvasRef.current.width, canvasRef.current.height);
      setErrorMsg(err?.message || 'Không thể tạo mã QR.');
    }
  }, [isOpen, urlValue]);

  if (!isOpen) return null;

  async function handleCopyUrl() {
    const target = urlValue.trim() || getCleanAppUrl();
    if (!target) return;
    const ok = await copyTextToClipboard(target);
    if (ok) {
      setCopied(true);
      onToast?.('Đã sao chép đường link cổng báo lỗi!');
      setTimeout(() => setCopied(false), 2000);
    }
  }

  function handleDownloadPng() {
    if (!canvasRef.current || errorMsg) return;
    const link = document.createElement('a');
    link.href = canvasRef.current.toDataURL('image/png');
    link.download = 'InterGreat-Helpdesk-QR.png';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Mã QR truy cập nhanh"
    >
      <div className="absolute inset-0 bg-[#111827]/70" onClick={onClose} />
      <div className="relative z-10 w-[380px] max-w-[94vw] rounded-[10px] bg-white dark:bg-slate-800 border border-transparent dark:border-slate-700 p-4 text-center shadow-2xl flex flex-col gap-3">
        <div className="flex items-center justify-between gap-3">
          <span className="text-[14px] font-semibold text-[#333333] dark:text-slate-100">
            Mã QR truy cập nhanh
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 text-[13px] font-semibold rounded-[4px] border border-[#CCCCCC] dark:border-slate-600 bg-white dark:bg-slate-700 text-[#333333] dark:text-slate-100 hover:bg-[#F4F6F7] dark:hover:bg-slate-600 cursor-pointer"
          >
            Đóng
          </button>
        </div>

        <div className="flex justify-center py-1">
          <img
            src={logoImg}
            alt="InterGreat Education Group"
            className="h-[30px] w-auto object-contain dark:bg-white/95 dark:px-2 dark:py-0.5 dark:rounded-[4px]"
          />
        </div>

        <div className="flex justify-center items-center p-3 bg-white border-2 border-[#43B89C] rounded-[8px]">
          <canvas
            ref={canvasRef}
            width={240}
            height={240}
            className="block w-[240px] h-[240px]"
            style={{ imageRendering: 'pixelated' }}
          />
        </div>

        <div className="flex flex-col gap-1 text-left">
          <label
            htmlFor="qr-url-input"
            className="text-[12.5px] font-semibold text-[#333333] dark:text-slate-200"
          >
            Đường dẫn tạo mã QR (có thể chỉnh sửa):
          </label>
          <input
            id="qr-url-input"
            type="url"
            value={urlValue}
            onChange={(e) => setUrlValue(e.target.value)}
            placeholder="https://..."
            className="w-full h-[38px] px-2.5 text-[14px] text-[#333333] dark:text-slate-100 bg-white dark:bg-slate-900 border border-[#CCCCCC] dark:border-slate-600 rounded-[4px] outline-none focus:border-[#3B82F6] focus:ring-2 focus:ring-[#3B82F6]/15"
          />
          {errorMsg && (
            <p className="text-[13px] font-medium text-[#DC2626] dark:text-red-400 m-0" role="alert">
              {errorMsg}
            </p>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <button
            type="button"
            onClick={handleCopyUrl}
            className={`min-h-11 sm:min-h-9 px-3 py-2 text-[13px] font-semibold text-white rounded-[4px] cursor-pointer transition-colors ${
              copied ? 'bg-[#2C8A74]' : 'bg-[#0D9448] hover:bg-[#0A7A3B]'
            }`}
          >
            {copied ? 'Đã copy!' : 'Copy đường link'}
          </button>
          <button
            type="button"
            onClick={handleDownloadPng}
            disabled={Boolean(errorMsg)}
            className="min-h-11 sm:min-h-9 px-3 py-2 text-[13px] font-semibold rounded-[4px] border border-[#CCCCCC] dark:border-slate-600 bg-white dark:bg-slate-700 text-[#333333] dark:text-slate-100 hover:bg-[#F4F6F7] dark:hover:bg-slate-600 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
          >
            Tải ảnh QR (.png)
          </button>
        </div>
      </div>
    </div>
  );
}
