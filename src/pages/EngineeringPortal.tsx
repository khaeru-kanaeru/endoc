import React, { useMemo, useState } from 'react';
import {
  Archive,
  BarChart3,
  Bell,
  BellOff,
  Database,
  Download,
  Inbox,
  Keyboard,
  LayoutGrid,
  LogOut,
  Mail,
  Search,
  Send,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { FALLBACK_TAG } from '../utils/ngflow';
import endocWordmarkImg from '../assets/endoc-wordmark.png';
import { DesktopNotificationPermission } from '../utils/desktopNotifications';
import { EngineeringDashboardView } from '../components/EngineeringDashboardView';
import { FilterDropdown } from '../components/FilterDropdown';
import { KebabMenu, KebabMenuGroup } from '../components/KebabMenu';
import { MailSidebarList } from '../components/MailSidebarList';
import { MailThreadView } from '../components/MailThreadView';
import { PhaseGridBoardView } from '../components/PhaseGridBoardView';
import {
  ActiveView,
  DateRangeFilter,
  MailFolder,
  QueueStatusFilter,
  ThreadMessage,
  Ticket,
  TicketPriority,
  ToastType,
  Workspace,
  WorkspaceMember,
} from '../types/ngflow';

interface EngineeringPortalProps {
  userDisplayName: string;
  activeCode: string;
  workspace: Workspace | null;
  members: WorkspaceMember[];
  activeView: ActiveView;
  activeFolder: MailFolder;
  nowMs: number;
  loading: boolean;
  syncError: string | null;
  allActiveTickets: Ticket[];
  inboxTotalCount: number;
  inboxUnreadCount: number;
  outboxTotalCount: number;
  trashTotalCount: number;
  criticalCount: number;
  filteredInboxTickets: Ticket[];
  filteredOutboxTickets: Ticket[];
  filteredTrashTickets: Ticket[];
  availableFolderTags: { tag: string; count: number }[];
  selectedTagFilter: string;
  activeThreadTicket: Ticket | null;
  activeThreadMessages: ThreadMessage[];
  defaultEngPic: string;
  submitting: boolean;
  globalWorkspaceQuery: string;
  priorityFilter: 'all' | TicketPriority;
  queueStatusFilter: QueueStatusFilter;
  dateRangeFilter: DateRangeFilter;
  hasActiveFilters: boolean;
  photoCache: Record<string, string>;
  globalSearchRef: React.RefObject<HTMLInputElement | null>;
  importFileRef: React.RefObject<HTMLInputElement | null>;
  onChangeView: (view: ActiveView) => void;
  onChangeFolder: (folder: MailFolder) => void;
  onSelectTagFilter: (tag: string) => void;
  onOpenTicket: (ticketId: string) => void;
  onCloseThread: () => void;
  onOpenEngValidationModal: () => void;
  onMoveToTrash: (ticket: Ticket) => void;
  onRestoreFromTrash: (ticket: Ticket) => void;
  onRequestDeleteTicket: (ticket: Ticket) => void;
  onEmptyTrash: () => void;
  onOpenGlobalSearch: (initialQuery?: string) => void;
  onOpenShortcutsModal: () => void;
  onLoadSampleData: () => void;
  onClearSampleData: () => void;
  onExportJson: () => void;
  onImportJson: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onSignOut: () => void;
  onGlobalQueryChange: (q: string) => void;
  onPriorityFilterChange: (p: 'all' | TicketPriority) => void;
  onQueueStatusFilterChange: (s: QueueStatusFilter) => void;
  onDateRangeFilterChange: (d: DateRangeFilter) => void;
  onResetFilters: () => void;
  notificationPermission: DesktopNotificationPermission;
  desktopNotifEnabled: boolean;
  onToggleDesktopNotification: () => void;
  onEnsurePhoto: (photoId: string) => void;
  onZoomImage: (src: string, caption: string) => void;
  onShowToast: (message: string, type: ToastType) => void;
}

export function EngineeringPortal(props: EngineeringPortalProps) {
  const {
    workspace,
    activeView,
    activeFolder,
    nowMs,
    loading,
    syncError,
    allActiveTickets,
    inboxTotalCount,
    inboxUnreadCount,
    outboxTotalCount,
    trashTotalCount,
    criticalCount,
    filteredInboxTickets,
    filteredOutboxTickets,
    filteredTrashTickets,
    availableFolderTags,
    selectedTagFilter,
    activeThreadTicket,
    activeThreadMessages,
    defaultEngPic,
    submitting,
    globalWorkspaceQuery,
    priorityFilter,
    queueStatusFilter,
    dateRangeFilter,
    hasActiveFilters,
    photoCache,
    globalSearchRef,
    importFileRef,
    onChangeView,
    onChangeFolder,
    onSelectTagFilter,
    onOpenTicket,
    onCloseThread,
    onOpenEngValidationModal,
    onMoveToTrash,
    onRestoreFromTrash,
    onRequestDeleteTicket,
    onEmptyTrash,
    onOpenGlobalSearch,
    onOpenShortcutsModal,
    onLoadSampleData,
    onClearSampleData,
    onExportJson,
    onImportJson,
    onSignOut,
    onGlobalQueryChange,
    onPriorityFilterChange,
    onQueueStatusFilterChange,
    onDateRangeFilterChange,
    onResetFilters,
    notificationPermission,
    desktopNotifEnabled,
    onToggleDesktopNotification,
    onEnsurePhoto,
    onZoomImage,
    onShowToast,
  } = props;

  const headerUtilityGroups: KebabMenuGroup[] = [
    {
      title: 'Bantuan',
      items: [
        {
          id: 'shortcuts',
          label: 'Pintasan Keyboard (?)',
          icon: <Keyboard className="w-3.5 h-3.5" />,
          onClick: onOpenShortcutsModal,
        },
      ],
    },
    {
      title: 'Data & Cadangan',
      items: [
        {
          id: 'sample-data',
          label: 'Muat Contoh Data',
          icon: <Database className="w-3.5 h-3.5" />,
          onClick: onLoadSampleData,
        },
        {
          id: 'clear-sample-data',
          label: 'Hapus Data Contoh (Alt+Delete)',
          icon: <Trash2 className="w-3.5 h-3.5" />,
          danger: true,
          onClick: onClearSampleData,
        },
        {
          id: 'backup-json',
          label: 'Backup Data (JSON)',
          icon: <Download className="w-3.5 h-3.5" />,
          onClick: onExportJson,
        },
        {
          id: 'restore-json',
          label: 'Restore Data (JSON)',
          icon: <Upload className="w-3.5 h-3.5" />,
          onClick: () => importFileRef.current?.click(),
        },
      ],
    },
    {
      title: 'Sesi',
      items: [
        {
          id: 'sign-out',
          label: 'Keluar',
          icon: <LogOut className="w-3.5 h-3.5" />,
          danger: true,
          onClick: onSignOut,
        },
      ],
    },
  ];

  const effectiveFolder: MailFolder =
    activeFolder === 'outbox' || activeFolder === 'trash' ? activeFolder : 'inbox';
  const folderTickets =
    effectiveFolder === 'inbox'
      ? filteredInboxTickets
      : effectiveFolder === 'outbox'
        ? filteredOutboxTickets
        : filteredTrashTickets;
  const folderTotal =
    effectiveFolder === 'inbox'
      ? inboxTotalCount
      : effectiveFolder === 'outbox'
        ? outboxTotalCount
        : trashTotalCount;

  const [historyModalOpen, setHistoryModalOpen] = useState(false);

  const availableGridTags = useMemo(() => {
    const counts = new Map<string, number>();
    allActiveTickets.forEach((t) => {
      const list = t.tags.length > 0 ? t.tags : [FALLBACK_TAG];
      list.forEach((tag) => {
        counts.set(tag, (counts.get(tag) || 0) + 1);
      });
    });
    return Array.from(counts.entries())
      .map(([tag, count]) => ({ tag, count }))
      .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag));
  }, [allActiveTickets]);

  const effectiveGridTag = useMemo(() => {
    if (selectedTagFilter === 'ALL') return 'ALL';
    return availableGridTags.some((item) => item.tag === selectedTagFilter)
      ? selectedTagFilter
      : 'ALL';
  }, [selectedTagFilter, availableGridTags]);

  const hasOpenRightPane = Boolean(activeThreadTicket);

  const handleFolderTabClick = (folder: MailFolder) => {
    onChangeFolder(folder);
  };

  const handleSelectTicketFromList = (ticketId: string) => {
    onOpenTicket(ticketId);
  };

  return (
    <div
      className={`${
        activeView === 'grid' ? 'xl:h-screen xl:overflow-hidden ' : ''
      }min-h-screen app-canvas flex flex-col`}
    >
      {/* LEVEL 1: SLEEK FROSTED PASTEL GLASS HEADER (ENGINEERING) */}
      <header className="sticky top-0 z-40 glass-header-eng text-slate-900 shrink-0">
        {/* Soft Pastel Sky-Periwinkle Top Hairline */}
        <div
          className="h-[2px] w-full bg-gradient-to-r from-sky-400/90 via-blue-400/90 to-indigo-400/90"
          aria-hidden="true"
        />

        <div className="w-full px-4 sm:px-6 h-13 flex items-center justify-between gap-3 sm:gap-5">
          {/* Left: Clean Brand Identity + Navigation Rail */}
          <div className="flex items-center gap-3 sm:gap-4 min-w-0 shrink-0">
            <div className="flex items-center gap-2 min-w-0" title="ENDOC (Engineering NG Document)">
              <img
                src={endocWordmarkImg}
                alt="ENDOC"
                className="h-[18px] sm:h-5 w-auto object-contain shrink-0 select-none"
              />
              <span className="hidden xl:inline text-[0.7rem] font-semibold text-slate-500 whitespace-nowrap">
                (Engineering NG Document)
              </span>
              <span className="text-slate-300">/</span>
              <span className="text-xs font-bold text-blue-700 whitespace-nowrap">Engineering</span>
            </div>

            <div className="hidden md:block h-5 w-px bg-blue-200/70" aria-hidden="true" />

            {/* Segmented Pastel Glass Navigation Bar: Mode Mail | Mode Grid | Dashboard */}
            <nav
              className="flex items-center gap-1 p-1 bg-white/60 border border-white/90 rounded-xl shadow-2xs"
              aria-label="Navigasi Portal Engineering"
            >
              <button
                type="button"
                onClick={() => onChangeView('mail')}
                className={`px-2.5 sm:px-3 py-1.5 text-xs font-bold rounded-lg cursor-pointer inline-flex items-center gap-1.5 transition-all whitespace-nowrap shrink-0 ${
                  activeView === 'mail'
                    ? 'bg-sky-50/95 text-blue-950 shadow-2xs ring-1 ring-blue-200/80'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
                }`}
              >
                <Mail
                  className={`w-3.5 h-3.5 shrink-0 ${
                    activeView === 'mail' ? 'text-blue-600' : 'text-slate-500'
                  }`}
                />
                <span>Mode Mail</span>
                {inboxUnreadCount > 0 ? (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-blue-600 text-white font-mono-tabular text-[0.66rem] font-extrabold shadow-2xs ring-1 ring-sky-300">
                    <span className="relative flex h-1.5 w-1.5 shrink-0">
                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-white opacity-90" />
                      <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-white" />
                    </span>
                    {inboxUnreadCount} BARU
                  </span>
                ) : inboxTotalCount > 0 ? (
                  <span className="font-mono-tabular text-[0.68rem] text-slate-400">
                    {inboxTotalCount}
                  </span>
                ) : null}
              </button>

              <button
                type="button"
                onClick={() => onChangeView('grid')}
                className={`px-2.5 sm:px-3 py-1.5 text-xs font-bold rounded-lg cursor-pointer inline-flex items-center gap-1.5 transition-all whitespace-nowrap shrink-0 ${
                  activeView === 'grid'
                    ? 'bg-sky-50/95 text-blue-950 shadow-2xs ring-1 ring-blue-200/80'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
                }`}
              >
                <LayoutGrid
                  className={`w-3.5 h-3.5 shrink-0 ${
                    activeView === 'grid' ? 'text-blue-600' : 'text-slate-500'
                  }`}
                />
                <span>Mode Grid</span>
                <span className="hidden sm:inline font-mono-tabular text-[0.68rem] text-slate-400">
                  {allActiveTickets.length}
                </span>
              </button>

              <span className="h-4 w-px bg-blue-200/75 mx-0.5 shrink-0" aria-hidden="true" />

              <button
                type="button"
                onClick={() => onChangeView('dashboard')}
                className={`px-2.5 sm:px-3 py-1.5 text-xs font-bold rounded-lg cursor-pointer inline-flex items-center gap-1.5 transition-all whitespace-nowrap shrink-0 ${
                  activeView === 'dashboard'
                    ? 'bg-sky-50/95 text-blue-950 shadow-2xs ring-1 ring-blue-200/80'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
                }`}
              >
                <BarChart3
                  className={`w-3.5 h-3.5 shrink-0 ${
                    activeView === 'dashboard' ? 'text-blue-600' : 'text-slate-500'
                  }`}
                />
                <span>Dashboard</span>
              </button>
            </nav>
          </div>

          {/* Center: Frosted Pastel Glass Global Search Trigger (Ctrl+K) */}
          <button
            type="button"
            onClick={() => onOpenGlobalSearch('')}
            title="Cari Global di semua pesan & riwayat solusi (Ctrl+K)"
            className="hidden sm:flex flex-1 max-w-md h-9 px-3.5 rounded-xl bg-white/70 hover:bg-white/95 border border-white/90 shadow-2xs text-slate-600 hover:text-slate-900 transition-all cursor-pointer items-center justify-between gap-2 min-w-0"
          >
            <span className="inline-flex items-center gap-2 min-w-0 text-xs">
              <Search className="w-3.5 h-3.5 text-blue-600 shrink-0" />
              <span className="truncate text-slate-500">
                Cari global Assy, terminal, solusi lama...
              </span>
            </span>
            <kbd className="hidden md:inline-flex items-center px-1.5 py-0.5 text-[0.62rem] font-mono-tabular font-bold text-slate-500 bg-sky-50/75 border border-blue-200/70 rounded-md shrink-0">
              Ctrl K
            </kbd>
          </button>

          {/* Right: Mobile Search + Workspace Code + Desktop Notification + Utility Kebab */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onOpenGlobalSearch('')}
              aria-label="Cari Global"
              className="sm:hidden h-9 w-9 rounded-xl bg-white/75 border border-white/90 text-blue-600 hover:bg-white flex items-center justify-center cursor-pointer shadow-2xs"
            >
              <Search className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={onSignOut}
              title="Keluar Portal Engineering"
              className="h-9 px-3.5 text-xs font-bold text-white bg-red-600 hover:bg-red-700 border border-red-600 hover:border-red-700 rounded-xl shadow-xs shadow-red-600/20 cursor-pointer inline-flex items-center gap-1.5 transition-all whitespace-nowrap shrink-0"
            >
              <LogOut className="w-3.5 h-3.5 shrink-0" />
              <span>Keluar Portal</span>
            </button>

            {notificationPermission !== 'unsupported' && (
              <button
                type="button"
                onClick={onToggleDesktopNotification}
                title={
                  notificationPermission === 'granted'
                    ? desktopNotifEnabled
                      ? 'Notifikasi Desktop Aktif (klik untuk nonaktifkan)'
                      : 'Notifikasi Desktop Nonaktif (klik untuk aktifkan)'
                    : notificationPermission === 'denied'
                      ? 'Izin Notifikasi Desktop diblokir browser'
                      : 'Aktifkan Notifikasi Desktop untuk Kotak Masuk'
                }
                aria-label="Notifikasi Desktop"
                className={`relative h-9 px-2.5 rounded-xl border cursor-pointer inline-flex items-center justify-center gap-1.5 text-xs font-semibold transition-all whitespace-nowrap shrink-0 ${
                  notificationPermission === 'granted' && desktopNotifEnabled
                    ? 'bg-emerald-50/85 border-emerald-200/90 text-emerald-700 hover:bg-emerald-100/80'
                    : notificationPermission === 'default'
                      ? 'bg-sky-50/85 border-blue-200/90 text-blue-800 hover:bg-sky-100/80'
                      : 'bg-white/70 border-slate-200/80 text-slate-400 hover:text-slate-700 hover:bg-white'
                }`}
              >
                {notificationPermission === 'granted' && desktopNotifEnabled ? (
                  <Bell className="w-3.5 h-3.5 text-emerald-600" />
                ) : notificationPermission === 'default' ? (
                  <>
                    <Bell className="w-3.5 h-3.5 text-blue-600" />
                    <span className="hidden xl:inline">Notif</span>
                  </>
                ) : (
                  <BellOff className="w-3.5 h-3.5 text-slate-400" />
                )}
              </button>
            )}

            <KebabMenu
              variant="light"
              groups={headerUtilityGroups}
              ariaLabel="Menu Utilitas Engineering"
              buttonClassName="h-9 w-9 bg-white/70 border-white/90 hover:bg-white rounded-xl"
            />
          </div>
        </div>
      </header>

      <input
        ref={importFileRef}
        type="file"
        accept=".json,application/json"
        onChange={onImportJson}
        className="hidden"
      />

      {syncError && (
        <div className="bg-red-50/90 backdrop-blur-md border-b border-red-200 px-4 sm:px-6 py-2.5 shrink-0">
          <div className="w-full text-xs font-semibold text-red-800 flex items-center justify-between gap-4">
            <span>Kendala sinkronisasi cloud: {syncError}</span>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="underline cursor-pointer shrink-0"
            >
              Muat Ulang
            </button>
          </div>
        </div>
      )}

      {notificationPermission !== 'unsupported' &&
        (notificationPermission !== 'granted' || !desktopNotifEnabled) && (
          <div className="bg-sky-50/90 backdrop-blur-md border-b border-blue-200/80 px-4 sm:px-6 py-2 shrink-0">
            <div className="w-full text-xs font-semibold text-blue-950 flex items-center justify-between gap-3 flex-wrap">
              <span className="inline-flex items-center gap-2">
                <Bell className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                {notificationPermission === 'denied'
                  ? 'Izin notifikasi desktop diblokir browser. Aktifkan izin Notifikasi di pengaturan situs browser agar laporan Produksi tetap masuk saat tab diminimize atau idle.'
                  : notificationPermission === 'default'
                    ? 'Aktifkan notifikasi desktop agar laporan & balasan NG dari Produksi tetap muncul meski tab diminimize atau idle.'
                    : 'Notifikasi desktop sedang dijeda untuk perangkat ini.'}
              </span>
              {notificationPermission !== 'denied' && (
                <button
                  type="button"
                  onClick={onToggleDesktopNotification}
                  className="px-3 py-1 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-lg cursor-pointer shrink-0 transition-colors"
                >
                  Aktifkan Notifikasi Desktop
                </button>
              )}
            </div>
          </div>
        )}

      {/* LEVEL 2: UNIFIED FROSTED GLASS WORKSPACE TOOLBAR (SHARED ACROSS MODE MAIL & MODE GRID) */}
      {activeView !== 'dashboard' && (
        <div className="glass-subbar shrink-0">
          <div className="w-full px-4 sm:px-6 py-2 flex items-center justify-between gap-3 flex-wrap">
            {activeView === 'mail' ? (
              /* Folder Segmented Switch (Mode Mail) */
              <div
                className="flex items-center gap-1 p-1 bg-white/60 border border-white/90 rounded-xl shadow-2xs overflow-x-auto"
                role="tablist"
                aria-label="Folder Pesan Engineering"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={effectiveFolder === 'inbox'}
                  onClick={() => handleFolderTabClick('inbox')}
                  className={`px-3 py-1.5 text-xs font-bold rounded-lg cursor-pointer inline-flex items-center gap-1.5 transition-all whitespace-nowrap ${
                    effectiveFolder === 'inbox'
                      ? 'bg-sky-50/95 text-blue-950 shadow-2xs ring-1 ring-blue-200/80'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
                  }`}
                >
                  <Inbox className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                  <span>Kotak Masuk</span>
                  {inboxUnreadCount > 0 ? (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-gradient-to-r from-blue-600 to-indigo-600 text-white font-mono-tabular text-[0.68rem] font-extrabold shadow-xs shadow-blue-500/25 ring-1 ring-sky-300">
                      <span className="relative flex h-1.5 w-1.5 shrink-0">
                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-white opacity-90" />
                        <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-white" />
                      </span>
                      {inboxUnreadCount} BARU
                    </span>
                  ) : (
                    <span className="font-mono-tabular text-[0.7rem] font-bold text-slate-400">
                      {inboxTotalCount}
                    </span>
                  )}
                </button>

                <button
                  type="button"
                  role="tab"
                  aria-selected={effectiveFolder === 'outbox'}
                  onClick={() => handleFolderTabClick('outbox')}
                  className={`px-3 py-1.5 text-xs font-bold rounded-lg cursor-pointer inline-flex items-center gap-1.5 transition-all whitespace-nowrap ${
                    effectiveFolder === 'outbox'
                      ? 'bg-sky-50/95 text-blue-950 shadow-2xs ring-1 ring-blue-200/80'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
                  }`}
                >
                  <Send className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                  <span>Kotak Keluar</span>
                  <span className="font-mono-tabular text-[0.7rem] font-bold text-slate-400">
                    {outboxTotalCount}
                  </span>
                </button>

                <button
                  type="button"
                  role="tab"
                  aria-selected={effectiveFolder === 'trash'}
                  onClick={() => handleFolderTabClick('trash')}
                  className={`px-3 py-1.5 text-xs font-bold rounded-lg cursor-pointer inline-flex items-center gap-1.5 transition-all whitespace-nowrap ${
                    effectiveFolder === 'trash'
                      ? 'bg-rose-50/90 text-rose-950 shadow-2xs ring-1 ring-rose-200/80'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
                  }`}
                >
                  <Trash2 className="w-3.5 h-3.5 text-red-600 shrink-0" />
                  <span>Sampah</span>
                  <span
                    className={`font-mono-tabular text-[0.7rem] font-bold ${
                      trashTotalCount > 0 ? 'text-red-600' : 'text-slate-400'
                    }`}
                  >
                    {trashTotalCount}
                  </span>
                </button>
              </div>
            ) : (
              /* Shared Workspace Search & Category Filter (Mode Grid) */
              <div className="flex items-center gap-2.5 flex-wrap flex-1 min-w-0">
                <div className="relative flex-1 min-w-[200px] max-w-sm">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    ref={globalSearchRef}
                    type="text"
                    value={globalWorkspaceQuery}
                    onChange={(e) => onGlobalQueryChange(e.target.value)}
                    placeholder="Filter pesan aktif (Assy, CCT, PIC, isi)... (/)"
                    className="w-full pl-8 pr-7 py-1.5 text-xs border border-slate-200/90 rounded-xl bg-white/90 text-slate-900 focus:outline-none focus:bg-white focus:border-blue-500 shadow-2xs"
                  />
                  {globalWorkspaceQuery && (
                    <button
                      type="button"
                      onClick={() => {
                        onGlobalQueryChange('');
                        globalSearchRef.current?.focus();
                      }}
                      aria-label="Hapus pencarian"
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-800 cursor-pointer p-0.5"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                {availableGridTags.length > 0 && (
                  <select
                    aria-label="Filter Kategori Mode Grid"
                    value={effectiveGridTag}
                    onChange={(e) => onSelectTagFilter(e.target.value)}
                    className="px-2.5 py-1.5 text-xs font-semibold text-slate-800 bg-white/90 border border-slate-200/90 rounded-xl focus:outline-none focus:border-blue-500 cursor-pointer max-w-[200px] truncate"
                  >
                    <option value="ALL">Semua Kategori ({allActiveTickets.length})</option>
                    {availableGridTags.map(({ tag, count }) => (
                      <option key={tag} value={tag}>
                        {tag} ({count})
                      </option>
                    ))}
                  </select>
                )}
              </div>
            )}

            {/* Shared Utility Filters */}
            <div className="flex items-center gap-2 justify-end flex-wrap">
              {(activeView === 'grid' || effectiveFolder === 'inbox') && criticalCount > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    onPriorityFilterChange(priorityFilter === 'critical' ? 'all' : 'critical')
                  }
                  className={`px-2.5 py-1.5 text-xs font-mono-tabular font-bold rounded-xl border cursor-pointer transition-colors whitespace-nowrap ${
                    priorityFilter === 'critical'
                      ? 'bg-red-600 text-white border-red-600'
                      : 'bg-red-50/90 text-red-700 border-red-200 hover:bg-red-100/90'
                  }`}
                >
                  {criticalCount} Kritis
                </button>
              )}

              <FilterDropdown
                priorityFilter={priorityFilter}
                queueStatusFilter={queueStatusFilter}
                dateRangeFilter={dateRangeFilter}
                accentColor="blue"
                onPriorityChange={onPriorityFilterChange}
                onQueueStatusChange={onQueueStatusFilterChange}
                onDateRangeChange={onDateRangeFilterChange}
                onReset={onResetFilters}
              />

              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={onResetFilters}
                  className="px-2.5 py-1.5 text-xs font-semibold text-blue-700 bg-sky-50/90 border border-blue-200/80 rounded-xl hover:bg-sky-100/80 cursor-pointer whitespace-nowrap"
                >
                  Reset
                </button>
              )}

              {activeView === 'grid' && (
                <button
                  type="button"
                  onClick={() => setHistoryModalOpen(true)}
                  className="px-3 py-1.5 text-xs font-bold text-slate-800 bg-white/90 border border-slate-200/90 rounded-xl hover:bg-white cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap shadow-2xs"
                >
                  <Archive className="w-3.5 h-3.5 text-slate-600" />
                  <span>History</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* MAIN CONTENT AREA */}
      <main
        className={`w-full px-4 sm:px-6 py-4 flex-1 min-h-0 flex flex-col ${
          activeView === 'grid' ? 'xl:overflow-hidden' : ''
        }`}
      >
        {loading ? (
          <div className="flex flex-col flex-1">
            <div className="h-[calc(100vh-142px)] min-h-[420px] glass-panel rounded-2xl animate-pulse" />
          </div>
        ) : activeView === 'mail' ? (
          <div
            className={`relative flex flex-col lg:flex-row lg:items-stretch flex-1 transition-[gap] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
              hasOpenRightPane ? 'gap-4 lg:gap-4' : 'gap-0 lg:gap-0'
            }`}
          >
            {/* LEFT PANE: FULL-SCREEN SCROLLABLE LIST WHEN IDLE, SMOOTHLY SHRINKS TO SLIM SIDEBAR WHEN OPENED */}
            <aside
              className={`glass-panel rounded-2xl overflow-hidden flex-col min-w-0 transition-[width] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] will-change-[width] ${
                hasOpenRightPane
                  ? 'hidden lg:flex w-full lg:w-[270px] xl:w-[295px] lg:shrink-0 lg:h-[calc(100vh-142px)] min-h-[420px]'
                  : 'flex w-full h-[calc(100vh-142px)] min-h-[420px]'
              }`}
            >
              <div
                className={`bg-white/65 border-b border-white/80 shrink-0 ${
                  hasOpenRightPane
                    ? 'px-3 py-2 space-y-2'
                    : 'px-4 py-2.5 flex flex-col sm:flex-row sm:items-center gap-2.5'
                }`}
              >
                <div className={hasOpenRightPane ? 'relative w-full' : 'relative flex-1 min-w-0'}>
                  <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none">
                    <Search className="w-3.5 h-3.5" />
                  </span>
                  <input
                    ref={globalSearchRef}
                    type="text"
                    value={globalWorkspaceQuery}
                    onChange={(e) => onGlobalQueryChange(e.target.value)}
                    placeholder="Filter folder ini... (/)"
                    className="w-full pl-8 pr-7 py-1.5 text-xs border border-slate-200/90 rounded-xl bg-white/90 text-slate-900 focus:outline-none focus:bg-white focus:border-blue-400 shadow-2xs transition-all"
                  />
                  {globalWorkspaceQuery && (
                    <button
                      type="button"
                      onClick={() => {
                        onGlobalQueryChange('');
                        globalSearchRef.current?.focus();
                      }}
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-900 p-0.5 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                {availableFolderTags.length > 0 && (
                  <div
                    className={`flex items-center justify-between gap-2 ${
                      hasOpenRightPane ? '' : 'sm:w-72 shrink-0'
                    }`}
                  >
                    <label
                      htmlFor="engFolderTagFilter"
                      className="text-xs font-semibold text-slate-500 whitespace-nowrap"
                    >
                      Kategori
                    </label>
                    <div className="flex items-center gap-1.5 flex-1 justify-end min-w-0">
                      <select
                        id="engFolderTagFilter"
                        value={selectedTagFilter}
                        onChange={(e) => onSelectTagFilter(e.target.value)}
                        className="w-full px-2.5 py-1 text-xs font-semibold text-slate-800 bg-white/90 border border-slate-200/90 rounded-lg focus:outline-none focus:border-blue-500 cursor-pointer truncate"
                      >
                        <option value="ALL">Semua Kategori ({folderTotal})</option>
                        {availableFolderTags.map(({ tag, count }) => (
                          <option key={tag} value={tag}>
                            {tag} ({count})
                          </option>
                        ))}
                      </select>
                      {selectedTagFilter !== 'ALL' && (
                        <button
                          type="button"
                          onClick={() => onSelectTagFilter('ALL')}
                          className="text-xs text-blue-700 hover:underline cursor-pointer font-bold shrink-0"
                        >
                          Reset
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>

              <MailSidebarList
                folder={effectiveFolder}
                role="engineering"
                nowMs={nowMs}
                tickets={folderTickets}
                drafts={[]}
                totalFolderCount={folderTotal}
                selectedTicketId={activeThreadTicket?.id || null}
                selectedDraftId={null}
                expanded={!hasOpenRightPane}
                submitting={submitting}
                onSelectTicket={handleSelectTicketFromList}
                onSelectDraft={() => {}}
                onDeleteDraft={() => {}}
                onMoveToTrash={onMoveToTrash}
                onRestoreFromTrash={onRestoreFromTrash}
                onPermanentDelete={onRequestDeleteTicket}
                onEmptyTrash={onEmptyTrash}
              />
            </aside>

            {/* RIGHT PANE: SMOOTHLY REVEALED MESSAGE DISPLAY */}
            <section
              aria-hidden={!hasOpenRightPane}
              className={`rounded-2xl overflow-hidden flex-col min-w-0 transition-[opacity,transform] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                hasOpenRightPane
                  ? 'glass-panel flex w-full lg:flex-1 min-h-[600px] lg:h-[calc(100vh-142px)] opacity-100 translate-x-0'
                  : 'hidden lg:flex lg:flex-none lg:w-0 lg:h-[calc(100vh-142px)] opacity-0 translate-x-2 pointer-events-none border-0 bg-transparent shadow-none'
              }`}
            >
              {activeThreadTicket ? (
                <MailThreadView
                  ticket={activeThreadTicket}
                  messages={activeThreadMessages}
                  role="engineering"
                  defaultSenderName={defaultEngPic}
                  photoCache={photoCache}
                  submitting={submitting}
                  onCloseThread={onCloseThread}
                  onEnsurePhoto={onEnsurePhoto}
                  onZoomImage={onZoomImage}
                  onOpenEngValidationModal={onOpenEngValidationModal}
                  onMoveToTrash={onMoveToTrash}
                  onRestoreFromTrash={onRestoreFromTrash}
                  onRequestDeleteTicket={onRequestDeleteTicket}
                  onShowToast={onShowToast}
                />
              ) : null}
            </section>
          </div>
        ) : activeView === 'grid' ? (
          <PhaseGridBoardView
            workspaceId={workspace?.id || allActiveTickets[0]?.workspaceId || ''}
            role="engineering"
            tickets={allActiveTickets}
            nowMs={nowMs}
            selectedTicketId={activeThreadTicket?.id || null}
            searchQuery={globalWorkspaceQuery}
            priorityFilter={priorityFilter}
            queueStatusFilter={queueStatusFilter}
            dateRangeFilter={dateRangeFilter}
            selectedTag={effectiveGridTag}
            historyModalOpen={historyModalOpen}
            onOpenHistoryModal={() => setHistoryModalOpen(true)}
            onCloseHistoryModal={() => setHistoryModalOpen(false)}
            onOpenTicket={onOpenTicket}
          />
        ) : (
          <EngineeringDashboardView
            workspaceName={workspace?.name || 'Ruang Kerja Engineering'}
            tickets={allActiveTickets}
            nowMs={nowMs}
            dateRangeFilter={dateRangeFilter}
            onDateRangeFilterChange={onDateRangeFilterChange}
            onOpenTicket={onOpenTicket}
            onOpenGlobalSearch={onOpenGlobalSearch}
            onBackToMail={() => onChangeView('mail')}
          />
        )}
      </main>

      {/* FLOATING THREAD DETAIL MODAL (WHEN OPENING A MESSAGE IN MODE GRID) */}
      {!loading && activeView === 'grid' && activeThreadTicket && (
        <div
          className="fixed inset-0 z-60 bg-slate-950/45 backdrop-blur-xs flex items-center justify-center p-2 sm:p-5"
          role="dialog"
          aria-modal="true"
          aria-label={`Detail Pesan ${activeThreadTicket.assyNo}`}
          onClick={onCloseThread}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-6xl h-[90vh] max-h-[900px] min-h-[480px] glass-panel rounded-2xl overflow-hidden shadow-2xl border border-white/95 flex flex-col animate-modal-enter"
          >
            <MailThreadView
              ticket={activeThreadTicket}
              messages={activeThreadMessages}
              role="engineering"
              defaultSenderName={defaultEngPic}
              photoCache={photoCache}
              submitting={submitting}
              floatingModal
              onCloseThread={onCloseThread}
              onEnsurePhoto={onEnsurePhoto}
              onZoomImage={onZoomImage}
              onOpenEngValidationModal={onOpenEngValidationModal}
              onMoveToTrash={onMoveToTrash}
              onRestoreFromTrash={onRestoreFromTrash}
              onRequestDeleteTicket={onRequestDeleteTicket}
              onShowToast={onShowToast}
            />
          </div>
        </div>
      )}
    </div>
  );
}
