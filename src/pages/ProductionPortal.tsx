import React from 'react';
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

  const mobileShowingRightPane = composeOpen || Boolean(activeThreadTicket);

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
              className="h-9 px-3.5 text-xs font-bold text-white bg-orange-500/95 hover:bg-orange-600 rounded-xl shadow-xs shadow-orange-500/20 cursor-pointer inline-flex items-center gap-1.5 transition-all whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5 shrink-0" />
              <span>Input NG</span>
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
              title="Keluar Sesi"
              className="px-3 py-1.5 text-xs font-bold text-slate-700 bg-white/80 border border-slate-200/90 rounded-xl hover:bg-white hover:text-red-700 cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap shadow-2xs transition-colors"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Keluar</span>
            </button>
          </div>
        </div>
      </div>

      {/* MAIN CONTENT AREA */}
      <main className="max-w-[1480px] w-full mx-auto px-4 sm:px-5 py-4 flex-1 flex flex-col">
        {loading ? (
          <div className="grid grid-cols-1 lg:grid-cols-[270px_minmax(0,1fr)] xl:grid-cols-[295px_minmax(0,1fr)] gap-4 flex-1">
            <div className="h-[580px] glass-panel rounded-2xl animate-pulse" />
            <div className="h-[580px] glass-panel rounded-2xl animate-pulse" />
          </div>
        ) : (
          <div className="relative grid grid-cols-1 lg:grid-cols-[270px_minmax(0,1fr)] xl:grid-cols-[295px_minmax(0,1fr)] items-start gap-4 flex-1">
            {/* LEFT PANE: SEARCH FILTER + TAG FILTER + MESSAGE LIST (DYNAMIC HEIGHT BY ITEM COUNT) */}
            <aside
              className={`glass-panel rounded-2xl overflow-hidden flex-col min-w-0 w-full self-start h-auto max-h-[calc(100vh-142px)] ${
                mobileShowingRightPane ? 'hidden lg:flex' : 'flex'
              }`}
            >
              {activeFolder !== 'drafts' && (
                <div className="px-3 py-2 bg-white/65 border-b border-white/80 space-y-2 shrink-0">
                  <div className="relative w-full">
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
                    <div className="flex items-center justify-between gap-2">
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

            {/* RIGHT PANE (2/3 RATIO): MESSAGE DISPLAY / COMPOSER / PASTEL GLASS DRAFTING GRID EMPTY STATE */}
            <section
              className={`glass-panel rounded-2xl overflow-hidden flex-col min-w-0 w-full min-h-[600px] lg:h-[calc(100vh-142px)] ${
                mobileShowingRightPane ? 'flex' : 'hidden lg:flex'
              }`}
            >
              {composeOpen ? (
                <InlineComposePanel
                  ref={composePanelRef}
                  activeDraft={activeDraft}
                  draftsCount={drafts.length}
                  existingTickets={existingTickets}
                  assyHistory={assyHistory}
                  cctHistory={cctHistory}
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
              ) : activeThreadTicket ? (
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
              ) : (
                <div className="flex-1 flex flex-col items-center justify-center p-10 text-center card-backdrop-orange">
                  <div className="max-w-md w-full space-y-4">
                    <div className="text-xs font-bold text-orange-700">
                      Dokumen Komunikasi NG · Produksi
                    </div>
                    <div className="space-y-1.5">
                      <h2 className="text-lg font-extrabold tracking-tight text-slate-900">
                        Pilih Pesan atau Buat Laporan NG Baru
                      </h2>
                      <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                        Klik salah satu pesan di panel kiri untuk meninjau percakapan side-by-side
                        dengan Engineering, atau kirim temuan NG baru dari lini produksi.
                      </p>
                    </div>
                    <div className="flex items-center gap-2.5 flex-wrap justify-center pt-2">
                      <button
                        type="button"
                        onClick={() => onStartCompose(null)}
                        className="px-4 py-2 text-xs sm:text-sm font-bold text-white bg-orange-500/95 rounded-xl hover:bg-orange-600 shadow-xs shadow-orange-500/20 cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap transition-all"
                      >
                        <Plus className="w-4 h-4" />
                        Buat Input NG Baru
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenGlobalSearch('')}
                        className="px-3.5 py-2 text-xs sm:text-sm font-bold text-slate-700 bg-white/85 border border-white/95 rounded-xl hover:bg-white shadow-2xs cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap transition-all"
                      >
                        <Search className="w-3.5 h-3.5 text-orange-500" />
                        Cari Riwayat &amp; Solusi (Ctrl+K)
                      </button>
                      {drafts.length > 0 && (
                        <button
                          type="button"
                          onClick={() => onChangeFolder('drafts')}
                          className="px-3.5 py-2 text-xs sm:text-sm font-bold text-amber-900 bg-amber-50/85 border border-amber-200/90 rounded-xl hover:bg-amber-100/80 cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap transition-all"
                        >
                          <FileEdit className="w-4 h-4 text-amber-700" />
                          Draf ({drafts.length})
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </section>
          </div>
        )}
      </main>
    </div>
  );
}
