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
  Layers,
  LayoutGrid,
  LogOut,
  Mail,
  Search,
  Send,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  computeAssyGroupMonitoringStatus,
  FALLBACK_TAG,
  normalizeAssyKey,
} from '../utils/ngflow';
import endocWordmarkImg from '../assets/endoc-wordmark.png';
import { DesktopNotificationPermission } from '../utils/desktopNotifications';
import { AdminSectionMonitoringView } from '../components/AdminSectionMonitoringView';
import { EngineeringDashboardView } from '../components/EngineeringDashboardView';
import { FilterDropdown } from '../components/FilterDropdown';
import { KebabMenu, KebabMenuGroup } from '../components/KebabMenu';
import { MailSidebarList } from '../components/MailSidebarList';
import { MailThreadView } from '../components/MailThreadView';
import { PhaseGridBoardView } from '../components/PhaseGridBoardView';
import {
  ActiveView,
  DateRangeFilter,
  EngSectionId,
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
  onOpenEngValidationForTicket: (ticketId: string) => void;
  onSaveAffectedSections: (
    ticket: Ticket,
    selectedSections: EngSectionId[],
    adminPicName: string
  ) => Promise<void>;
  onToggleAdminSectionPending: (
    ticket: Ticket,
    pending: boolean,
    pendingNote: string
  ) => Promise<void>;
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
    onOpenEngValidationForTicket,
    onSaveAffectedSections,
    onToggleAdminSectionPending,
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

  const monitoringPendingCount = useMemo(() => {
    const byAssy = new Map<string, Ticket[]>();
    for (const t of allActiveTickets) {
      if (!t.affectedSections || t.affectedSections.length === 0) continue;
      const key = normalizeAssyKey(t.assyNo) || t.id;
      const bucket = byAssy.get(key);
      if (bucket) bucket.push(t);
      else byAssy.set(key, [t]);
    }
    let count = 0;
    for (const groupTickets of byAssy.values()) {
      const mStatus = computeAssyGroupMonitoringStatus(groupTickets);
      if (mStatus === 'open' || mStatus === 'on_progress' || mStatus === 'pending') {
        count += 1;
      }
    }
    return count;
  }, [allActiveTickets]);

  const hasOpenRightPane = Boolean(activeThreadTicket);

  const handleFolderTabClick = (folder: MailFolder) => {
    onChangeFolder(folder);
  };

  const handleSelectTicketFromList = (ticketId: string) => {
    onOpenTicket(ticketId);
  };

  const isBoardViewportLocked = activeView === 'grid' || activeView === 'monitoring';

  return (
    <div
      className={`${
        isBoardViewportLocked ? 'xl:h-screen xl:overflow-hidden ' : ''
      }min-h-screen app-canvas flex flex-col`}
    >
      {/* TOP NAVIGATION BAR */}
      <header className="sticky top-0 z-40 glass-header-eng text-slate-900 shrink-0">
        <div className="w-full px-4 sm:px-6 h-14 flex items-center justify-between gap-6">
          {/* Zone 1: Brand + Role */}
          <div className="flex items-center gap-2.5 shrink-0" title="ENDOC — Engineering NG Document">
            <img
              src={endocWordmarkImg}
              alt="ENDOC"
              className="h-[18px] sm:h-5 w-auto object-contain shrink-0 select-none"
            />
            <span className="text-slate-300 select-none" aria-hidden="true">/</span>
            <span className="text-xs font-semibold text-blue-700 whitespace-nowrap">Admin ENG</span>
          </div>

          {/* Zone 2: Clean Single-Line Text Navigation */}
          <nav
            className="flex items-center gap-1 sm:gap-5 h-full overflow-x-auto"
            aria-label="Navigasi Portal Admin Engineering"
          >
            <button
              type="button"
              onClick={() => onChangeView('mail')}
              className={`relative h-full px-2 sm:px-1 text-xs sm:text-[0.8125rem] font-semibold cursor-pointer inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 border-b-2 ${
                activeView === 'mail'
                  ? 'border-blue-600 text-slate-950'
                  : 'border-transparent text-slate-500 hover:text-slate-900'
              }`}
            >
              <Mail className="w-3.5 h-3.5 shrink-0 opacity-75" />
              <span>Mail</span>
              {inboxUnreadCount > 0 ? (
                <span className="font-mono-tabular text-[0.7rem] font-bold text-blue-600">
                  {inboxUnreadCount}
                </span>
              ) : inboxTotalCount > 0 ? (
                <span className="font-mono-tabular text-[0.7rem] text-slate-400">
                  {inboxTotalCount}
                </span>
              ) : null}
            </button>

            <button
              type="button"
              onClick={() => onChangeView('grid')}
              className={`relative h-full px-2 sm:px-1 text-xs sm:text-[0.8125rem] font-semibold cursor-pointer inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 border-b-2 ${
                activeView === 'grid'
                  ? 'border-blue-600 text-slate-950'
                  : 'border-transparent text-slate-500 hover:text-slate-900'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5 shrink-0 opacity-75" />
              <span>Board</span>
              <span className="hidden sm:inline font-mono-tabular text-[0.7rem] text-slate-400">
                {allActiveTickets.length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => onChangeView('monitoring')}
              className={`relative h-full px-2 sm:px-1 text-xs sm:text-[0.8125rem] font-semibold cursor-pointer inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 border-b-2 ${
                activeView === 'monitoring'
                  ? 'border-blue-600 text-slate-950'
                  : 'border-transparent text-slate-500 hover:text-slate-900'
              }`}
            >
              <Layers className="w-3.5 h-3.5 shrink-0 opacity-75" />
              <span>Monitoring</span>
              {monitoringPendingCount > 0 && (
                <span className="font-mono-tabular text-[0.7rem] font-bold text-blue-600">
                  {monitoringPendingCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => onChangeView('dashboard')}
              className={`relative h-full px-2 sm:px-1 text-xs sm:text-[0.8125rem] font-semibold cursor-pointer inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 border-b-2 ${
                activeView === 'dashboard'
                  ? 'border-blue-600 text-slate-950'
                  : 'border-transparent text-slate-500 hover:text-slate-900'
              }`}
            >
              <BarChart3 className="w-3.5 h-3.5 shrink-0 opacity-75" />
              <span>Dashboard</span>
            </button>
          </nav>

          {/* Zone 3: Compact Search + Quiet Utilities */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onOpenGlobalSearch('')}
              title="Cari global Assy, terminal, solusi lama (Ctrl+K)"
              className="h-8 px-2.5 sm:px-3 rounded-lg bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-500 hover:text-slate-900 transition-colors cursor-pointer inline-flex items-center gap-2 text-xs whitespace-nowrap shrink-0"
            >
              <Search className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden md:inline">Cari...</span>
              <kbd className="hidden lg:inline-flex items-center px-1 py-0.5 text-[0.62rem] font-mono-tabular font-semibold text-slate-400 bg-white border border-slate-200 rounded">
                Ctrl K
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
                      : 'Aktifkan Notifikasi Desktop'
                }
                aria-label="Notifikasi Desktop"
                className={`h-8 w-8 rounded-lg border cursor-pointer inline-flex items-center justify-center transition-colors shrink-0 ${
                  notificationPermission === 'granted' && desktopNotifEnabled
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-700 hover:bg-emerald-100'
                    : 'bg-white border-slate-200 text-slate-500 hover:text-slate-900 hover:bg-slate-50'
                }`}
              >
                {notificationPermission === 'granted' && desktopNotifEnabled ? (
                  <Bell className="w-3.5 h-3.5" />
                ) : notificationPermission === 'default' ? (
                  <Bell className="w-3.5 h-3.5" />
                ) : (
                  <BellOff className="w-3.5 h-3.5" />
                )}
              </button>
            )}

            <button
              type="button"
              onClick={onSignOut}
              title="Keluar Portal Engineering"
              className="h-8 px-2.5 text-xs font-semibold text-slate-600 hover:text-red-700 bg-white hover:bg-red-50 border border-slate-200 hover:border-red-200 rounded-lg cursor-pointer inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
            >
              <LogOut className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden sm:inline">Keluar</span>
            </button>

            <KebabMenu
              variant="light"
              groups={headerUtilityGroups}
              ariaLabel="Menu Utilitas Engineering"
              buttonClassName="h-8 w-8 bg-white border-slate-200 hover:bg-slate-50 rounded-lg"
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
        <div className="bg-red-50 border-b border-red-200 px-4 sm:px-6 py-2 shrink-0">
          <div className="w-full text-xs font-medium text-red-800 flex items-center justify-between gap-4">
            <span>Kendala sinkronisasi cloud: {syncError}</span>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="underline font-semibold cursor-pointer shrink-0"
            >
              Muat Ulang
            </button>
          </div>
        </div>
      )}

      {/* SINGLE UNIFIED WORKSPACE TOOLBAR (MODE MAIL & MODE BOARD) */}
      {activeView !== 'dashboard' && activeView !== 'monitoring' && (
        <div className="glass-subbar shrink-0">
          <div className="w-full px-4 sm:px-6 py-2.5 flex items-center justify-between gap-3 flex-wrap">
            {activeView === 'mail' ? (
              <div className="flex items-center gap-3 flex-wrap flex-1 min-w-0">
                {/* Folder Segmented Switch */}
                <div
                  className="flex items-center gap-0.5 p-0.5 bg-slate-100 rounded-lg overflow-x-auto shrink-0"
                  role="tablist"
                  aria-label="Folder Pesan Engineering"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={effectiveFolder === 'inbox'}
                    onClick={() => handleFolderTabClick('inbox')}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                      effectiveFolder === 'inbox'
                        ? 'bg-white text-slate-950 shadow-2xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Inbox className="w-3.5 h-3.5 shrink-0 opacity-75" />
                    <span>Masuk</span>
                    <span
                      className={`font-mono-tabular text-[0.7rem] ${
                        inboxUnreadCount > 0 ? 'font-bold text-blue-600' : 'text-slate-400'
                      }`}
                    >
                      {inboxUnreadCount > 0 ? `${inboxUnreadCount} baru` : inboxTotalCount}
                    </span>
                  </button>

                  <button
                    type="button"
                    role="tab"
                    aria-selected={effectiveFolder === 'outbox'}
                    onClick={() => handleFolderTabClick('outbox')}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                      effectiveFolder === 'outbox'
                        ? 'bg-white text-slate-950 shadow-2xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Send className="w-3.5 h-3.5 shrink-0 opacity-75" />
                    <span>Keluar</span>
                    <span className="font-mono-tabular text-[0.7rem] text-slate-400">
                      {outboxTotalCount}
                    </span>
                  </button>

                  <button
                    type="button"
                    role="tab"
                    aria-selected={effectiveFolder === 'trash'}
                    onClick={() => handleFolderTabClick('trash')}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                      effectiveFolder === 'trash'
                        ? 'bg-white text-slate-950 shadow-2xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Trash2 className="w-3.5 h-3.5 shrink-0 opacity-75" />
                    <span>Sampah</span>
                    <span className="font-mono-tabular text-[0.7rem] text-slate-400">
                      {trashTotalCount}
                    </span>
                  </button>
                </div>

                {/* Single Clean Inline Search & Category */}
                <div className="relative flex-1 min-w-[180px] max-w-xs">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    ref={globalSearchRef}
                    type="text"
                    value={globalWorkspaceQuery}
                    onChange={(e) => onGlobalQueryChange(e.target.value)}
                    placeholder="Filter Assy, CCT, PIC... (/)"
                    className="w-full pl-8 pr-7 py-1.5 text-xs border border-slate-200 rounded-lg bg-slate-50 text-slate-900 focus:outline-none focus:bg-white focus:border-blue-500 transition-colors"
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

                {availableFolderTags.length > 0 && (
                  <select
                    id="engFolderTagFilter"
                    aria-label="Filter Kategori"
                    value={selectedTagFilter}
                    onChange={(e) => onSelectTagFilter(e.target.value)}
                    className="px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500 cursor-pointer max-w-[180px] truncate"
                  >
                    <option value="ALL">Semua Kategori ({folderTotal})</option>
                    {availableFolderTags.map(({ tag, count }) => (
                      <option key={tag} value={tag}>
                        {tag} ({count})
                      </option>
                    ))}
                  </select>
                )}
              </div>
            ) : (
              /* Shared Workspace Search & Category Filter (Mode Board) */
              <div className="flex items-center gap-2.5 flex-wrap flex-1 min-w-0">
                <div className="relative flex-1 min-w-[200px] max-w-sm">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    ref={globalSearchRef}
                    type="text"
                    value={globalWorkspaceQuery}
                    onChange={(e) => onGlobalQueryChange(e.target.value)}
                    placeholder="Filter pesan aktif (Assy, CCT, PIC, isi)... (/)"
                    className="w-full pl-8 pr-7 py-1.5 text-xs border border-slate-200 rounded-lg bg-slate-50 text-slate-900 focus:outline-none focus:bg-white focus:border-blue-500 transition-colors"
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
                    aria-label="Filter Kategori Mode Board"
                    value={effectiveGridTag}
                    onChange={(e) => onSelectTagFilter(e.target.value)}
                    className="px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500 cursor-pointer max-w-[200px] truncate"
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
                  className={`px-2.5 py-1.5 text-xs font-mono-tabular font-semibold rounded-lg border cursor-pointer transition-colors whitespace-nowrap ${
                    priorityFilter === 'critical'
                      ? 'bg-red-600 text-white border-red-600'
                      : 'bg-white text-red-700 border-red-200 hover:bg-red-50'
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

              {(hasActiveFilters || selectedTagFilter !== 'ALL') && (
                <button
                  type="button"
                  onClick={() => {
                    onResetFilters();
                    onSelectTagFilter('ALL');
                  }}
                  className="px-2.5 py-1.5 text-xs font-medium text-blue-700 hover:underline cursor-pointer whitespace-nowrap"
                >
                  Reset
                </button>
              )}

              {activeView === 'grid' && (
                <button
                  type="button"
                  onClick={() => setHistoryModalOpen(true)}
                  className="px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <Archive className="w-3.5 h-3.5 text-slate-500" />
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
          isBoardViewportLocked ? 'xl:overflow-hidden' : ''
        }`}
      >
        {loading ? (
          <div className="flex flex-col flex-1">
            <div className="h-[calc(100vh-142px)] min-h-[420px] glass-panel rounded-xl animate-pulse" />
          </div>
        ) : activeView === 'mail' ? (
          <div
            className={`relative flex flex-col lg:flex-row lg:items-stretch flex-1 ${
              hasOpenRightPane ? 'gap-4' : 'gap-0'
            }`}
          >
            {/* LEFT PANE: FULL-WIDTH LIST WHEN IDLE, SLIM SIDEBAR WHEN THREAD OPENED */}
            <aside
              className={`glass-panel rounded-xl overflow-hidden flex-col min-w-0 ${
                hasOpenRightPane
                  ? 'hidden lg:flex w-full lg:w-[290px] xl:w-[320px] lg:shrink-0 lg:h-[calc(100vh-136px)] min-h-[420px]'
                  : 'flex w-full h-[calc(100vh-136px)] min-h-[420px]'
              }`}
            >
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

            {/* RIGHT PANE: REVEALED MESSAGE DISPLAY */}
            {hasOpenRightPane && activeThreadTicket && (
              <section className="glass-panel rounded-2xl overflow-hidden flex flex-col min-w-0 w-full lg:flex-1 min-h-[600px] lg:h-[calc(100vh-142px)] animate-modal-enter">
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
                  onSaveAffectedSections={onSaveAffectedSections}
                  onMoveToTrash={onMoveToTrash}
                  onRestoreFromTrash={onRestoreFromTrash}
                  onRequestDeleteTicket={onRequestDeleteTicket}
                  onShowToast={onShowToast}
                />
              </section>
            )}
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
        ) : activeView === 'monitoring' ? (
          <AdminSectionMonitoringView
            tickets={allActiveTickets}
            defaultAdminPic={defaultEngPic}
            photoCache={photoCache}
            submitting={submitting}
            onEnsurePhoto={onEnsurePhoto}
            onZoomImage={onZoomImage}
            onSaveAffectedSections={onSaveAffectedSections}
            onToggleAdminSectionPending={onToggleAdminSectionPending}
            onOpenTicketThread={onOpenTicket}
            onOpenEngValidationForTicket={onOpenEngValidationForTicket}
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
              onSaveAffectedSections={onSaveAffectedSections}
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
