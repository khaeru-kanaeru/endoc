import React, { useEffect, useRef, useState } from 'react';
import {
  Bell,
  BellOff,
  Database,
  Download,
  FileEdit,
  Inbox,
  Keyboard,
  LogOut,
  Mail,
  Plus,
  Search,
  Send,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { DesktopNotificationPermission } from '../utils/desktopNotifications';
import { FilterDropdown } from '../components/FilterDropdown';
import { InlineComposePanel, InlineComposePanelHandle } from '../components/InlineComposePanel';
import { KebabMenu, KebabMenuGroup } from '../components/KebabMenu';
import { MailSidebarList } from '../components/MailSidebarList';
import { MailThreadView } from '../components/MailThreadView';
import { ReportNgEdgeDock } from '../components/ReportNgEdgeDock';
import {
  DateRangeFilter,
  DraftItem,
  MailFolder,
  QueueStatusFilter,
  ThreadMessage,
  Ticket,
  TicketPriority,
  ToastType,
  Workspace,
  WorkspaceMember,
} from '../types/ngflow';

interface ProductionPortalProps {
  userDisplayName: string;
  activeCode: string;
  workspace: Workspace | null;
  members: WorkspaceMember[];
  activeFolder: MailFolder;
  nowMs: number;
  loading: boolean;
  syncError: string | null;
  inboxTotalCount: number;
  inboxUnreadCount: number;
  outboxTotalCount: number;
  trashTotalCount: number;
  drafts: DraftItem[];
  existingTickets: Ticket[];
  filteredInboxTickets: Ticket[];
  filteredOutboxTickets: Ticket[];
  filteredTrashTickets: Ticket[];
  availableFolderTags: { tag: string; count: number }[];
  selectedTagFilter: string;
  activeThreadTicket: Ticket | null;
  activeThreadMessages: ThreadMessage[];
  composeOpen: boolean;
  activeDraft: DraftItem | null;
  assyHistory: string[];
  cctHistory: string[];
  wpHistory: string[];
  prodPicHistory: string[];
  defaultProdPic: string;
  submitting: boolean;
  globalWorkspaceQuery: string;
  priorityFilter: 'all' | TicketPriority;
  queueStatusFilter: QueueStatusFilter;
  dateRangeFilter: DateRangeFilter;
  hasActiveFilters: boolean;
  photoCache: Record<string, string>;
  globalSearchRef: React.RefObject<HTMLInputElement | null>;
  importFileRef: React.RefObject<HTMLInputElement | null>;
  composePanelRef: React.RefObject<InlineComposePanelHandle | null>;
  onChangeFolder: (folder: MailFolder) => void;
  onSelectTagFilter: (tag: string) => void;
  onStartCompose: (draft?: DraftItem | null) => void;
  onCancelCompose: () => void;
  onSaveDraft: (
    draftPayload: {
      id?: string;
      assyNo: string;
      cctNo: string;
      wpNo: string;
      priority: TicketPriority;
      prodPic: string;
      rawText: string;
      tags: string[];
      prodPhotoDataUrl: string | null;
    },
    options?: { openDraftsFolder?: boolean }
  ) => void;
  onDeleteDraft: (draftId: string) => void;
  onCreateTicket: (
    payload: {
      assyNo: string;
      cctNo: string;
      wpNo: string;
      priority: TicketPriority;
      prodPic: string;
      rawText: string;
      tags: string[];
      prodPhotoDataUrl: string | null;
    },
    sourceDraftId?: string
  ) => Promise<void>;
  onOpenTicket: (ticketId: string) => void;
  onCloseThread: () => void;
  onSendProdReply: (payload: {
    ticketId: string;
    senderName: string;
    rawText: string;
    revisionReply: string;
    priority: TicketPriority;
    tags: string[];
    newProdPhotoDataUrl: string | null;
    removeProdPhoto: boolean;
    keepPhotoId?: string;
    isRevision?: boolean;
  }) => Promise<void>;
  onMoveToTrash: (ticket: Ticket) => void;
  onRestoreFromTrash: (ticket: Ticket) => void;
  onRequestDeleteTicket: (ticket: Ticket) => void;
  onEmptyTrash: () => void;
  onOpenGlobalSearch: (initialQuery?: string) => void;
  onOpenShortcutsModal: () => void;
  onLoadSampleData: () => void;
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
  onShowToast: (message: string, type?: ToastType) => void;
}

export function ProductionPortal(props: ProductionPortalProps) {
  const {
    activeFolder,
    nowMs,
    loading,
    syncError,
    inboxTotalCount,
    inboxUnreadCount,
    outboxTotalCount,
    trashTotalCount,
    drafts,
    existingTickets,
    filteredInboxTickets,
    filteredOutboxTickets,
    filteredTrashTickets,
    availableFolderTags,
    selectedTagFilter,
    activeThreadTicket,
    activeThreadMessages,
    composeOpen,
    activeDraft,
    assyHistory,
    cctHistory,
    wpHistory,
    prodPicHistory,
    defaultProdPic,
    submitting,
    globalWorkspaceQuery,
    priorityFilter,
    queueStatusFilter,
    dateRangeFilter,
    hasActiveFilters,
    photoCache,
    globalSearchRef,
    importFileRef,
    composePanelRef,
    onChangeFolder,
    onSelectTagFilter,
    onStartCompose,
    onCancelCompose,
    onSaveDraft,
    onDeleteDraft,
    onCreateTicket,
    onOpenTicket,
    onCloseThread,
    onSendProdReply,
    onMoveToTrash,
    onRestoreFromTrash,
    onRequestDeleteTicket,
    onEmptyTrash,
    onOpenGlobalSearch,
    onOpenShortcutsModal,
    onLoadSampleData,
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

  const folderTickets =
    activeFolder === 'inbox'
      ? filteredInboxTickets
      : activeFolder === 'outbox'
        ? filteredOutboxTickets
        : activeFolder === 'trash'
          ? filteredTrashTickets
          : [];
  const folderTotal =
    activeFolder === 'inbox'
      ? inboxTotalCount
      : activeFolder === 'outbox'
        ? outboxTotalCount
        : activeFolder === 'trash'
          ? trashTotalCount
          : drafts.length;

  const [composeDrawerMounted, setComposeDrawerMounted] = useState(composeOpen);
  const [composeDrawerVisible, setComposeDrawerVisible] = useState(composeOpen);
  const drawerCloseTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (drawerCloseTimerRef.current !== null) {
      window.clearTimeout(drawerCloseTimerRef.current);
      drawerCloseTimerRef.current = null;
    }

    if (composeOpen) {
      setComposeDrawerMounted(true);
      const raf = window.requestAnimationFrame(() => {
        window.requestAnimationFrame(() => {
          setComposeDrawerVisible(true);
        });
      });
      return () => window.cancelAnimationFrame(raf);
    }

    setComposeDrawerVisible(false);
    drawerCloseTimerRef.current = window.setTimeout(() => {
      setComposeDrawerMounted(false);
      drawerCloseTimerRef.current = null;
    }, 320);

    return () => {
      if (drawerCloseTimerRef.current !== null) {
        window.clearTimeout(drawerCloseTimerRef.current);
        drawerCloseTimerRef.current = null;
      }
    };
  }, [composeOpen]);

  const hasOpenRightPane = Boolean(activeThreadTicket);

  const guardComposeThen = (action: () => void) => {
    if (composeOpen && composePanelRef.current) {
      composePanelRef.current.requestClose(action);
      return;
    }
    action();
  };

  const handleFolderTabClick = (folder: MailFolder) => {
    guardComposeThen(() => {
      onChangeFolder(folder);
    });
  };

  const handleSelectTicketFromList = (ticketId: string) => {
    guardComposeThen(() => {
      onOpenTicket(ticketId);
    });
  };

  return (
    <div className="min-h-screen app-canvas flex flex-col">
      {/* LEVEL 1: SLEEK FROSTED PASTEL GLASS HEADER (PRODUKSI) */}
      <header className="sticky top-0 z-40 glass-header-prod text-slate-900">
        {/* Soft Pastel Apricot Top Hairline */}
        <div
          className="h-[2px] w-full bg-gradient-to-r from-orange-400/90 via-amber-300/90 to-rose-300/90"
          aria-hidden="true"
        />

        <div className="max-w-[1480px] mx-auto px-4 sm:px-5 h-13 flex items-center justify-between gap-3 sm:gap-5">
          {/* Left: Clean Brand Identity + Pesan NG Nav */}
          <div className="flex items-center gap-3 sm:gap-4 min-w-0 shrink-0">
            <div className="flex items-baseline gap-2 min-w-0" title="ENDOC (Engineering NG Document)">
              <span className="text-sm sm:text-[0.95rem] font-extrabold tracking-tight text-slate-900">
                ENDOC
              </span>
              <span className="hidden xl:inline text-[0.7rem] font-semibold text-slate-500">
                (Engineering NG Document)
              </span>
              <span className="text-slate-300">/</span>
              <span className="text-xs font-bold text-orange-700">Produksi</span>
            </div>

            <div className="hidden md:block h-5 w-px bg-orange-200/70" aria-hidden="true" />

            {/* Production Menu: Pesan NG only */}
            <nav className="hidden md:flex items-center" aria-label="Navigasi Portal Produksi">
              <button
                type="button"
                onClick={() =>
                  guardComposeThen(() => {
                    onCancelCompose();
                    onCloseThread();
                  })
                }
                className="px-3 py-1.5 text-xs font-bold rounded-xl bg-white/80 text-orange-950 border border-orange-200/80 shadow-2xs hover:bg-white cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap transition-all"
              >
                <Mail className="w-3.5 h-3.5 text-orange-600 shrink-0" />
                <span>Pesan NG</span>
                {inboxUnreadCount > 0 && (
                  <span className="ml-0.5 inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-orange-600 text-white font-mono-tabular text-[0.66rem] font-extrabold shadow-2xs ring-1 ring-orange-300">
                    <span className="relative flex h-1.5 w-1.5 shrink-0">
                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-white opacity-90" />
                      <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-white" />
                    </span>
                    {inboxUnreadCount} BARU
                  </span>
                )}
              </button>
            </nav>
          </div>

          {/* Center: Frosted Pastel Glass Global Search Trigger (Ctrl+K) */}
          <button
            type="button"
            onClick={() => onOpenGlobalSearch('')}
            title="Cari Global di semua pesan & riwayat solusi (Ctrl+K)"
            className="flex-1 max-w-md h-9 px-3.5 rounded-xl bg-white/70 hover:bg-white/95 border border-white/90 shadow-2xs text-slate-600 hover:text-slate-900 transition-all cursor-pointer flex items-center justify-between gap-2 min-w-0"
          >
            <span className="inline-flex items-center gap-2 min-w-0 text-xs">
              <Search className="w-3.5 h-3.5 text-orange-500 shrink-0" />
              <span className="truncate text-slate-500">
                Cari global Assy, terminal, solusi lama...
              </span>
            </span>
            <kbd className="hidden sm:inline-flex items-center px-1.5 py-0.5 text-[0.62rem] font-mono-tabular font-bold text-slate-500 bg-orange-50/70 border border-orange-200/70 rounded-md shrink-0">
              Ctrl K
            </kbd>
          </button>

          {/* Right: Primary Input NG + Desktop Notification + Utility Kebab */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onStartCompose(null)}
              title="Buat Report NG Document Baru (Alt+Q)"
              className="h-9 px-3.5 text-xs font-bold text-white bg-orange-500/95 hover:bg-orange-600 rounded-xl shadow-xs shadow-orange-500/20 cursor-pointer inline-flex items-center gap-1.5 transition-all whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5 shrink-0" />
              <span>Report NG Document</span>
              <kbd className="hidden sm:inline-flex items-center px-1.5 py-0.5 text-[0.6rem] font-mono-tabular font-bold text-orange-50 bg-white/20 border border-white/25 rounded-md leading-none">
                Alt+Q
              </kbd>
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
                      ? 'bg-orange-50/85 border-orange-200/90 text-orange-800 hover:bg-orange-100/80'
                      : 'bg-white/70 border-slate-200/80 text-slate-400 hover:text-slate-700 hover:bg-white'
                }`}
              >
                {notificationPermission === 'granted' && desktopNotifEnabled ? (
                  <Bell className="w-3.5 h-3.5 text-emerald-600" />
                ) : notificationPermission === 'default' ? (
                  <>
                    <Bell className="w-3.5 h-3.5 text-orange-600" />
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
              ariaLabel="Menu Utilitas Produksi"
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
        <div className="bg-red-50/90 backdrop-blur-md border-b border-red-200 px-5 py-2.5">
          <div className="max-w-[1480px] mx-auto text-xs font-semibold text-red-800 flex items-center justify-between gap-4">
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
          <div className="bg-orange-50/90 backdrop-blur-md border-b border-orange-200/80 px-5 py-2">
            <div className="max-w-[1480px] mx-auto text-xs font-semibold text-orange-950 flex items-center justify-between gap-3 flex-wrap">
              <span className="inline-flex items-center gap-2">
                <Bell className="w-3.5 h-3.5 text-orange-600 shrink-0" />
                {notificationPermission === 'denied'
                  ? 'Izin notifikasi desktop diblokir browser. Aktifkan izin Notifikasi di pengaturan situs browser agar balasan Engineering tetap masuk saat tab diminimize atau idle.'
                  : notificationPermission === 'default'
                    ? 'Aktifkan notifikasi desktop agar balasan dan solusi Engineering tetap muncul meski tab diminimize atau idle.'
                    : 'Notifikasi desktop sedang dijeda untuk perangkat ini.'}
              </span>
              {notificationPermission !== 'denied' && (
                <button
                  type="button"
                  onClick={onToggleDesktopNotification}
                  className="px-3 py-1 text-xs font-bold text-white bg-orange-600 hover:bg-orange-700 rounded-lg cursor-pointer shrink-0 transition-colors"
                >
                  Aktifkan Notifikasi Desktop
                </button>
              )}
            </div>
          </div>
        )}

      {/* LEVEL 2: FROSTED GLASS FOLDER RAIL & QUICK FILTER BAR */}
      <div className="glass-subbar">
        <div className="max-w-[1480px] mx-auto px-4 sm:px-5 py-2 flex items-center justify-between gap-3 flex-wrap">
          {/* Folder Segmented Switch */}
          <div
            className="flex items-center gap-1 p-1 bg-white/60 border border-white/90 rounded-xl shadow-2xs overflow-x-auto"
            role="tablist"
            aria-label="Folder Pesan Produksi"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeFolder === 'inbox'}
              onClick={() => handleFolderTabClick('inbox')}
              className={`px-3 py-1.5 text-xs font-bold rounded-lg cursor-pointer inline-flex items-center gap-1.5 transition-all whitespace-nowrap ${
                activeFolder === 'inbox'
                  ? 'bg-orange-50/90 text-orange-950 shadow-2xs ring-1 ring-orange-200/80'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
              }`}
            >
              <Inbox className="w-3.5 h-3.5 text-orange-600 shrink-0" />
              <span>Kotak Masuk</span>
              {inboxUnreadCount > 0 ? (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-gradient-to-r from-orange-600 to-amber-500 text-white font-mono-tabular text-[0.68rem] font-extrabold shadow-xs shadow-orange-500/25 ring-1 ring-orange-300">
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
              aria-selected={activeFolder === 'outbox'}
              onClick={() => handleFolderTabClick('outbox')}
              className={`px-3 py-1.5 text-xs font-bold rounded-lg cursor-pointer inline-flex items-center gap-1.5 transition-all whitespace-nowrap ${
                activeFolder === 'outbox'
                  ? 'bg-orange-50/90 text-orange-950 shadow-2xs ring-1 ring-orange-200/80'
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
              aria-selected={activeFolder === 'drafts'}
              onClick={() => handleFolderTabClick('drafts')}
              className={`px-3 py-1.5 text-xs font-bold rounded-lg cursor-pointer inline-flex items-center gap-1.5 transition-all whitespace-nowrap ${
                activeFolder === 'drafts'
                  ? 'bg-amber-50/90 text-amber-950 shadow-2xs ring-1 ring-amber-200/80'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
              }`}
            >
              <FileEdit className="w-3.5 h-3.5 text-amber-600 shrink-0" />
              <span>Draf</span>
              <span
                className={`font-mono-tabular text-[0.7rem] font-bold ${
                  drafts.length > 0 ? 'text-amber-700' : 'text-slate-400'
                }`}
              >
                {drafts.length}
              </span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeFolder === 'trash'}
              onClick={() => handleFolderTabClick('trash')}
              className={`px-3 py-1.5 text-xs font-bold rounded-lg cursor-pointer inline-flex items-center gap-1.5 transition-all whitespace-nowrap ${
                activeFolder === 'trash'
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

          {/* Utility Filters & Sign Out */}
          <div className="flex items-center gap-2 justify-end flex-wrap">
            {activeFolder !== 'drafts' && (
              <>
                <FilterDropdown
                  priorityFilter={priorityFilter}
                  queueStatusFilter={queueStatusFilter}
                  dateRangeFilter={dateRangeFilter}
                  accentColor="orange"
                  onPriorityChange={onPriorityFilterChange}
                  onQueueStatusChange={onQueueStatusFilterChange}
                  onDateRangeChange={onDateRangeFilterChange}
                  onReset={onResetFilters}
                />

                {hasActiveFilters && (
                  <button
                    type="button"
                    onClick={onResetFilters}
                    className="px-2.5 py-1.5 text-xs font-semibold text-orange-700 bg-orange-50/90 border border-orange-200/80 rounded-xl hover:bg-orange-100/80 cursor-pointer whitespace-nowrap"
                  >
                    Reset
                  </button>
                )}
              </>
            )}

            <button
              type="button"
              onClick={onSignOut}
              title="Keluar Portal Produksi"
              className="px-3.5 py-1.5 text-xs font-bold text-white bg-red-600 border border-red-600 rounded-xl hover:bg-red-700 hover:border-red-700 cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap shadow-xs shadow-red-600/20 transition-colors"
            >
              <LogOut className="w-3.5 h-3.5 shrink-0" />
              <span>Keluar Portal</span>
            </button>
          </div>
        </div>
      </div>

      {/* MAIN CONTENT AREA (Extra right clearance only when docked edge card is shown) */}
      <main
        className={`max-w-[1480px] w-full mx-auto pl-4 sm:pl-5 py-4 flex-1 flex flex-col ${
          !loading && !activeThreadTicket ? 'pr-16 sm:pr-[78px]' : 'pr-4 sm:pr-5'
        }`}
      >
        {loading ? (
          <div className="flex flex-col flex-1">
            <div className="h-[calc(100vh-142px)] min-h-[420px] glass-panel rounded-2xl animate-pulse" />
          </div>
        ) : (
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
              {activeFolder !== 'drafts' && (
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
                      className="w-full pl-8 pr-7 py-1.5 text-xs border border-slate-200/90 rounded-xl bg-white/90 text-slate-900 focus:outline-none focus:bg-white focus:border-orange-400 shadow-2xs transition-all"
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
                        htmlFor="prodFolderTagFilter"
                        className="text-xs font-semibold text-slate-500 whitespace-nowrap"
                      >
                        Kategori
                      </label>
                      <div className="flex items-center gap-1.5 flex-1 justify-end min-w-0">
                        <select
                          id="prodFolderTagFilter"
                          value={selectedTagFilter}
                          onChange={(e) => onSelectTagFilter(e.target.value)}
                          className="w-full px-2.5 py-1 text-xs font-semibold text-slate-800 bg-white/90 border border-slate-200/90 rounded-lg focus:outline-none focus:border-orange-500 cursor-pointer truncate"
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
                            className="text-xs text-orange-700 hover:underline cursor-pointer font-bold shrink-0"
                          >
                            Reset
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}

              <MailSidebarList
                folder={activeFolder}
                role="produksi"
                nowMs={nowMs}
                tickets={folderTickets}
                drafts={drafts}
                totalFolderCount={folderTotal}
                selectedTicketId={composeOpen ? null : activeThreadTicket?.id || null}
                selectedDraftId={composeOpen ? activeDraft?.id || null : null}
                expanded={!hasOpenRightPane}
                submitting={submitting}
                onSelectTicket={handleSelectTicketFromList}
                onSelectDraft={(draft) => {
                  guardComposeThen(() => {
                    onStartCompose(draft);
                  });
                }}
                onDeleteDraft={onDeleteDraft}
                onStartCompose={() => {
                  guardComposeThen(() => {
                    onStartCompose(null);
                  });
                }}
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
                  role="produksi"
                  defaultSenderName={defaultProdPic}
                  photoCache={photoCache}
                  submitting={submitting}
                  onCloseThread={onCloseThread}
                  onEnsurePhoto={onEnsurePhoto}
                  onZoomImage={onZoomImage}
                  onSendProdReply={onSendProdReply}
                  onMoveToTrash={onMoveToTrash}
                  onRestoreFromTrash={onRestoreFromTrash}
                  onRequestDeleteTicket={onRequestDeleteTicket}
                  onShowToast={onShowToast}
                />
              ) : null}
            </section>
          </div>
        )}
      </main>

      {/* FLOATING RIGHT-EDGE DOCKED REPORT NG DOCUMENT CARD (HIDDEN WHEN A MAIL THREAD IS OPEN) */}
      {!loading && !composeOpen && !activeThreadTicket && (
        <ReportNgEdgeDock onOpen={() => guardComposeThen(() => onStartCompose(null))} />
      )}

      {/* SMOOTH SLIDE-IN / SLIDE-OUT REPORT NG DOCUMENT MODAL DRAWER */}
      {composeDrawerMounted && (
        <div
          className={`fixed inset-0 z-50 flex justify-end transition-opacity duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
            composeDrawerVisible ? 'opacity-100' : 'opacity-0 pointer-events-none'
          }`}
          role="dialog"
          aria-modal="true"
          aria-label="Buat Report NG Document Baru"
        >
          {/* Dimmed Backdrop */}
          <div
            onClick={() => guardComposeThen(onCancelCompose)}
            className="absolute inset-0 bg-slate-950/35 backdrop-blur-[2px]"
          />

          {/* Sliding Panel from Right to Left */}
          <div
            className={`relative w-full max-w-[920px] h-full p-2 sm:p-4 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] will-change-transform ${
              composeDrawerVisible ? 'translate-x-0' : 'translate-x-full'
            }`}
          >
            <div className="glass-panel rounded-2xl h-full overflow-hidden shadow-2xl border border-white/95 bg-white/90">
              <InlineComposePanel
                ref={composePanelRef}
                activeDraft={activeDraft}
                draftsCount={drafts.length}
                existingTickets={existingTickets}
                assyHistory={assyHistory}
                cctHistory={cctHistory}
                wpHistory={wpHistory}
                prodPicHistory={prodPicHistory}
                defaultProdPic={defaultProdPic}
                submitting={submitting}
                onCancel={onCancelCompose}
                onOpenDraftsFolder={() => {
                  onCancelCompose();
                  onChangeFolder('drafts');
                }}
                onSaveDraft={onSaveDraft}
                onDeleteDraft={onDeleteDraft}
                onInspectDuplicate={(ticketId) => onOpenTicket(ticketId)}
                onSubmitTicket={onCreateTicket}
                onShowToast={onShowToast}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
