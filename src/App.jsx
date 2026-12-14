import React, { useState, useRef, useCallback, useEffect } from 'react';
import {
  Sun,
  Moon,
  Menu,
  X,
  QrCode,
  Send,
  Search,
  History,
  Lock,
} from 'lucide-react';
import { getTickets } from './utils/storage.js';
import ReportFormTab from './components/ReportFormTab.jsx';
import LookupTab from './components/LookupTab.jsx';
import HistoryTab from './components/HistoryTab.jsx';
import AdminTab from './components/AdminTab.jsx';
import QrModal from './components/QrModal.jsx';
import MediaModal from './components/MediaModal.jsx';
import TicketSuccessModal from './components/TicketSuccessModal.jsx';
import Toast from './components/Toast.jsx';
import logoImg from '../assets/intergreat-logo.png';

const THEME_STORAGE_KEY = 'err_theme_v1';

const TABS = [
  { id: 'report', label: 'Gửi báo lỗi', Icon: Send },
  { id: 'lookup', label: 'Tra cứu tiến độ', Icon: Search },
  { id: 'history', label: 'Lịch sử cục bộ', Icon: History, hasBadge: true },
  { id: 'admin', label: 'Quản trị IT', Icon: Lock },
];

function getInitialTheme() {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'dark' || saved === 'light') return saved;
    if (window.matchMedia?.('(prefers-color-scheme: dark)').matches) return 'dark';
  } catch {
    // Ignore storage errors
  }
  return 'light';
}

export default function App() {
  const [activeTab, setActiveTab] = useState('report');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [localTickets, setLocalTickets] = useState(() => getTickets());
  const [qrOpen, setQrOpen] = useState(false);
  const [modalMedia, setModalMedia] = useState(null);
  const [successModalTicket, setSuccessModalTicket] = useState(null);
  const [lookupPrefill, setLookupPrefill] = useState('');
  const [toast, setToast] = useState(null);
  const [theme, setTheme] = useState(getInitialTheme);

  const sessionVideoMapRef = useRef(new Map());
  const toastTimerRef = useRef(null);

  const showToast = useCallback((message, type = 'success') => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToast({ message, type });
    toastTimerRef.current = setTimeout(() => {
      setToast(null);
    }, 3200);
  }, []);

  useEffect(() => {
    const isDark = theme === 'dark';
    document.documentElement.classList.toggle('dark', isDark);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // Ignore storage errors
    }
  }, [theme]);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  const refreshLocalTickets = useCallback(() => {
    setLocalTickets(getTickets());
  }, []);

  const selectTab = useCallback(
    (tabId) => {
      setActiveTab(tabId);
      setMobileMenuOpen(false);
      if (tabId === 'history') refreshLocalTickets();
    },
    [refreshLocalTickets]
  );

  const activeTabObj = TABS.find((t) => t.id === activeTab) || TABS[0];
  const ActiveTabIcon = activeTabObj.Icon;

  return (
    <div className="max-w-[960px] w-full mx-auto px-3 sm:px-4 pt-3 sm:pt-4 pb-10 overflow-x-hidden">
      {/* Top Header Bar */}
      <header className="mb-3 sm:mb-4 bg-white dark:bg-slate-800 border border-[#DCE1E5] dark:border-slate-700 border-b-[#E2E8F0] dark:border-b-slate-700 rounded-[8px] p-3.5 sm:px-5 sm:py-4 transition-all duration-200">
        <div className="flex items-center justify-between gap-2.5 sm:gap-4 flex-wrap">
          <div className="flex items-center shrink-0">
            <img
              src={logoImg}
              alt="InterGreat Education Group"
              className="block h-[36px] sm:h-[44px] w-auto object-contain dark:bg-white/95 dark:px-2 dark:py-1 dark:rounded-[6px]"
            />
          </div>

          <div className="flex items-center gap-2 shrink-0 md:order-3">
            <button
              type="button"
              id="btn-theme-toggle"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'Chuyển sang chế độ sáng' : 'Chuyển sang chế độ tối'}
              title={theme === 'dark' ? 'Chế độ sáng' : 'Chế độ tối'}
              className="inline-flex items-center justify-center w-10 h-10 sm:w-9 sm:h-9 rounded-[6px] border border-[#CCCCCC] dark:border-slate-600 bg-white dark:bg-slate-700 text-[#333333] dark:text-amber-300 hover:bg-[#F4F6F7] dark:hover:bg-slate-600 cursor-pointer transition-all duration-200"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={() => setQrOpen(true)}
              className="inline-flex items-center gap-1.5 whitespace-nowrap min-h-10 sm:min-h-9 px-3 py-1.5 text-[13px] font-semibold rounded-[6px] border border-[#CCCCCC] dark:border-slate-600 bg-white dark:bg-slate-700 text-[#333333] dark:text-slate-100 hover:bg-[#F4F6F7] dark:hover:bg-slate-600 cursor-pointer transition-all duration-200"
            >
              <QrCode className="w-4 h-4 shrink-0 text-[#2C8A74] dark:text-[#43B89C]" />
              <span>Mã QR truy cập</span>
            </button>
          </div>

          <div className="flex flex-col items-start gap-1 w-full md:w-auto md:flex-1 min-w-0 md:order-2">
            <span className="inline-block px-2.5 py-0.5 text-[11px] font-semibold tracking-wide text-[#2C8A74] dark:text-[#43B89C] bg-[#EBF8F5] dark:bg-teal-950/60 border border-[#B7E6DA] dark:border-teal-800 rounded-[6px]">
              IT HELPDESK PORTAL
            </span>
            <h1 className="m-0 text-[18px] sm:text-[21px] font-semibold tracking-[-0.015em] text-[#333333] dark:text-slate-100 leading-[1.35] break-words">
              CỔNG HỖ TRỢ KỸ THUẬT NỘI BỘ
            </h1>
          </div>
        </div>

        <p className="mt-2.5 mb-0 pt-2.5 border-t border-[#DCE1E5] dark:border-slate-700 text-[13px] sm:text-[13.5px] text-[#66676D] dark:text-slate-300/90 leading-relaxed break-words">
          Tiếp nhận sự cố hệ thống chuẩn hóa — Tự động cấp mã phiếu{' '}
          <strong className="text-[#2C8A74] dark:text-[#43B89C]">#ERR</strong> &amp; đồng bộ dữ liệu xử lý
        </p>
      </header>

      {/* Mobile Hamburger Navigation (< md) */}
      <div className="md:hidden mb-3">
        <button
          type="button"
          id="btn-mobile-menu"
          aria-expanded={mobileMenuOpen}
          aria-controls="mobile-nav-drawer"
          onClick={() => setMobileMenuOpen((prev) => !prev)}
          className="w-full min-h-11 px-3.5 py-2.5 bg-white dark:bg-slate-800 border border-[#DCE1E5] dark:border-slate-700 rounded-[8px] flex items-center justify-between gap-2 text-[14px] font-semibold text-[#333333] dark:text-slate-100 cursor-pointer transition-all duration-200"
        >
          <span className="flex items-center gap-2 min-w-0 truncate text-[#2C8A74] dark:text-[#43B89C]">
            <ActiveTabIcon className="w-[18px] h-[18px] shrink-0" />
            <span className="truncate">{activeTabObj.label}</span>
            {activeTabObj.hasBadge && (
              <span className="inline-flex items-center justify-center min-w-[20px] h-[20px] px-1.5 text-[11px] font-bold rounded-full bg-[#EBF8F5] dark:bg-teal-950/70 text-[#2C8A74] dark:text-[#43B89C]">
                {localTickets.length}
              </span>
            )}
          </span>
          <span className="inline-flex items-center gap-1.5 text-[12.5px] text-[#66676D] dark:text-slate-400 shrink-0">
            <span>Menu</span>
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </span>
        </button>

        {mobileMenuOpen && (
          <nav
            id="mobile-nav-drawer"
            role="tablist"
            aria-label="Menu điều hướng di động"
            className="mt-1.5 bg-white dark:bg-slate-800 border border-[#DCE1E5] dark:border-slate-700 rounded-[8px] p-1.5 flex flex-col gap-1 shadow-lg"
          >
            {TABS.map((tab) => {
              const isSelected = activeTab === tab.id;
              const TabIcon = tab.Icon;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => selectTab(tab.id)}
                  className={`w-full min-h-11 px-3 py-2.5 rounded-[6px] flex items-center justify-between text-[14px] font-semibold cursor-pointer transition-all duration-200 ${
                    isSelected
                      ? 'bg-[#EBF8F5] dark:bg-teal-950/60 text-[#2C8A74] dark:text-[#43B89C]'
                      : 'bg-transparent text-[#333333] dark:text-slate-200 hover:bg-[#F4F6F7] dark:hover:bg-slate-700/60'
                  }`}
                >
                  <span className="inline-flex items-center gap-2.5">
                    <TabIcon className="w-[18px] h-[18px] shrink-0" />
                    <span>{tab.label}</span>
                  </span>
                  {tab.hasBadge && (
                    <span className="inline-flex items-center justify-center min-w-[22px] h-[22px] px-1.5 text-[11.5px] font-bold rounded-full bg-white dark:bg-slate-900 text-[#2C8A74] dark:text-[#43B89C] border border-[#B7E6DA] dark:border-teal-800">
                      {localTickets.length}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        )}
      </div>

      {/* Desktop Horizontal Admin Tab Navigation (>= md) */}
      <nav
        className="hidden md:flex flex-wrap gap-1 bg-[#F4F6F7] dark:bg-[#0F172A] px-1 border-b border-[#DCE1E5] dark:border-slate-700 mb-4 transition-all duration-200"
        role="tablist"
        aria-label="Điều hướng chính"
      >
        {TABS.map((tab) => {
          const isSelected = activeTab === tab.id;
          const TabIcon = tab.Icon;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isSelected}
              onClick={() => selectTab(tab.id)}
              className={`shrink-0 whitespace-nowrap inline-flex items-center justify-center gap-2 border border-b-0 text-[14px] font-semibold px-3.5 py-2.5 -mb-px rounded-t-[6px] cursor-pointer transition-all duration-200 ${
                isSelected
                  ? 'bg-white dark:bg-slate-800 text-[#2C8A74] dark:text-[#43B89C] border-[#DCE1E5] dark:border-slate-700 border-b border-b-white dark:border-b-slate-800'
                  : 'bg-transparent border-transparent text-[#66676D] dark:text-slate-400 hover:text-[#333333] dark:hover:text-slate-200 hover:bg-[#EAEEF1] dark:hover:bg-slate-800/60'
              }`}
            >
              <TabIcon className="w-[18px] h-[18px] shrink-0" />
              <span>{tab.label}</span>
              {tab.hasBadge && (
                <span className="inline-flex items-center justify-center min-w-[20px] h-[20px] px-1.5 text-[11px] font-bold rounded-full bg-[#EBF8F5] dark:bg-teal-950/70 text-[#2C8A74] dark:text-[#43B89C]">
                  {localTickets.length}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Main Content Panels */}
      <main className="min-w-0">
        <section hidden={activeTab !== 'report'}>
          <ReportFormTab
            isActive={activeTab === 'report'}
            sessionVideoMap={sessionVideoMapRef.current}
            onTicketCreated={refreshLocalTickets}
            onTicketSuccessModal={setSuccessModalTicket}
            onToast={showToast}
          />
        </section>

        <section hidden={activeTab !== 'lookup'}>
          <LookupTab
            prefillQuery={lookupPrefill}
            onNavigateToReport={() => selectTab('report')}
          />
        </section>

        <section hidden={activeTab !== 'history'}>
          <HistoryTab
            tickets={localTickets}
            sessionVideoMap={sessionVideoMapRef.current}
            onTicketsChange={refreshLocalTickets}
            onOpenMedia={setModalMedia}
            onNavigateToReport={() => selectTab('report')}
            onToast={showToast}
          />
        </section>

        <section hidden={activeTab !== 'admin'}>
          <AdminTab
            isActive={activeTab === 'admin'}
            sessionVideoMap={sessionVideoMapRef.current}
            onOpenMedia={setModalMedia}
            onToast={showToast}
          />
        </section>
      </main>

      {/* Footer */}
      <footer className="mt-6 pt-3.5 border-t border-[#DCE1E5] dark:border-slate-700 text-center text-[12.5px] text-[#66676D] dark:text-slate-400 break-words">
        Hệ thống Tiếp nhận &amp; Xử lý Sự cố Nội bộ • InterGreat Education Group
      </footer>

      {/* Modals & Toast */}
      <QrModal isOpen={qrOpen} onClose={() => setQrOpen(false)} onToast={showToast} />
      <MediaModal media={modalMedia} onClose={() => setModalMedia(null)} />
      <TicketSuccessModal
        ticket={successModalTicket}
        onClose={() => setSuccessModalTicket(null)}
        onGoToLookup={(ticketId) => {
          setSuccessModalTicket(null);
          setLookupPrefill(ticketId);
          selectTab('lookup');
        }}
        onToast={showToast}
      />
      <Toast toast={toast} onDismiss={() => setToast(null)} />
    </div>
  );
}
