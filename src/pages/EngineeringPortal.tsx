import React from 'react';
import {
  BarChart3,
  Bell,
  BellOff,
  Database,
  Download,
  Inbox,
  Keyboard,
  LogOut,
  Mail,
  Search,
  Send,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { DesktopNotificationPermission } from '../utils/desktopNotifications';
import { EngineeringDashboardView } from '../components/EngineeringDashboardView';
import { FilterDropdown } from '../components/FilterDropdown';
import { KebabMenu, KebabMenuGroup } from '../components/KebabMenu';
import { MailSidebarList } from '../components/MailSidebarList';
import { MailThreadView } from '../components/MailThreadView';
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

  const mobileShowingRightPane = Boolean(activeThreadTicket);

  const handleFolderTabClick = (folder: MailFolder) => {
    onChangeFolder(folder);
  };

  const handleSelectTicketFromList = (ticketId: string) => {
    onOpenTicket(ticketId);
  };

  return (
    <div className="min-h-screen app-canvas flex flex-col">
      {/* LEVEL 1: SLEEK FROSTED PASTEL GLASS HEADER (ENGINEERING) */}
      <header className="sticky top-0 z-40 glass-header-eng text-slate-900">
        {/* Soft Pastel Sky-Periwinkle Top Hairline */}
        <div
          className="h-[2px] w-full bg-gradient-to-r from-sky-400/90 via-blue-400/90 to-indigo-400/90"
          aria-hidden="true"
        />

        <div className="max-w-[1480px] mx-auto px-4 sm:px-5 h-13 flex items-center justify-between gap-3 sm:gap-5">
          {/* Left: Clean Brand Identity + Navigation Rail */}
          <div className="flex items-center gap-3 sm:gap-4 min-w-0 shrink-0">
            <div className="flex items-baseline gap-2 min-w-0" title="ENDOC (Engineering NG Document)">
              <span className="text-sm sm:text-[0.95rem] font-extrabold tracking-tight text-slate-900">
                ENDOC
              </span>
              <span className="hidden xl:inline text-[0.7rem] font-semibold text-slate-500">
                (Engineering NG Document)
              </span>
              <span className="text-slate-300">/</span>
              <span className="text-xs font-bold text-blue-700">Engineering</span>
            </div>

            <div className="hidden md:block h-5 w-px bg-blue-200/70" aria-hidden="true" />

            {/* Segmented Pastel Glass Navigation Bar: Pesan NG | Dashboard */}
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
                <span>Pesan NG</span>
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
                <span className="hidden sm:inline font-mono-tabular text-[0.68rem] text-slate-400">
                  {allActiveTickets.length}
                </span>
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
              title="Keluar Sesi"
              className="h-9 px-3.5 text-xs font-bold text-slate-700 bg-white/80 hover:bg-white hover:text-red-700 border border-white/90 rounded-xl shadow-2xs cursor-pointer inline-flex items-center gap-1.5 transition-all whitespace-nowrap shrink-0"
            >
              <LogOut className="w-3.5 h-3.5 shrink-0" />
              <span>Keluar</span>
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
      {activeView === 'mail' && (
        <div className="glass-subbar">
          <div className="max-w-[1480px] mx-auto px-4 sm:px-5 py-2 flex items-center justify-between gap-3 flex-wrap">
            {/* Folder Segmented Switch */}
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

            {/* Utility Filters */}
            <div className="flex items-center gap-2 justify-end flex-wrap">
              {effectiveFolder === 'inbox' && criticalCount > 0 && (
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
            </div>
          </div>
        </div>
      )}

      {/* MAIN CONTENT AREA */}
      <main className="max-w-[1480px] w-full mx-auto px-4 sm:px-5 py-4 flex-1 flex flex-col">
        {loading ? (
          <div className="grid grid-cols-1 lg:grid-cols-[270px_minmax(0,1fr)] xl:grid-cols-[295px_minmax(0,1fr)] gap-4 flex-1">
            <div className="h-[580px] glass-panel rounded-2xl animate-pulse" />
            <div className="h-[580px] glass-panel rounded-2xl animate-pulse" />
          </div>
        ) : activeView === 'mail' ? (
          <div className="relative grid grid-cols-1 lg:grid-cols-[270px_minmax(0,1fr)] xl:grid-cols-[295px_minmax(0,1fr)] items-start gap-4 flex-1">
            {/* LEFT PANE: SEARCH FILTER + TAG FILTER + MESSAGE LIST (DYNAMIC HEIGHT BY ITEM COUNT) */}
            <aside
              className={`glass-panel rounded-2xl overflow-hidden flex-col min-w-0 w-full self-start h-auto max-h-[calc(100vh-142px)] ${
                mobileShowingRightPane ? 'hidden lg:flex' : 'flex'
              }`}
            >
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
                  <div className="flex items-center justify-between gap-2">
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

            {/* RIGHT PANE (2/3 RATIO): MESSAGE DISPLAY / PASTEL GLASS DRAFTING GRID EMPTY STATE */}
            <section
              className={`glass-panel rounded-2xl overflow-hidden flex-col min-w-0 w-full min-h-[600px] lg:h-[calc(100vh-142px)] ${
                mobileShowingRightPane ? 'flex' : 'hidden lg:flex'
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
              ) : (
                <div className="flex-1 flex flex-col items-center justify-center p-10 text-center card-backdrop-blue">
                  <div className="max-w-md w-full space-y-4">
                    <div className="text-xs font-bold text-blue-700">
                      Dokumen Validasi Teknis · Engineering
                    </div>
                    <div className="space-y-1.5">
                      <h2 className="text-lg font-extrabold tracking-tight text-slate-900">
                        Pilih Pesan NG untuk Tinjauan &amp; Validasi
                      </h2>
                      <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                        Pilih salah satu laporan di panel kiri untuk melihat keluhan Produksi dan
                        mengirimkan solusi teknis secara side-by-side.
                      </p>
                    </div>
                    <div className="flex items-center gap-2.5 flex-wrap justify-center pt-2">
                      <button
                        type="button"
                        onClick={() => onChangeView('dashboard')}
                        className="px-4 py-2 text-xs sm:text-sm font-bold text-white bg-blue-600/95 rounded-xl hover:bg-blue-700 shadow-xs shadow-blue-500/20 cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap transition-all"
                      >
                        <BarChart3 className="w-4 h-4" />
                        Buka Dashboard Analitik
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenGlobalSearch('')}
                        className="px-3.5 py-2 text-xs sm:text-sm font-bold text-slate-700 bg-white/85 border border-white/95 rounded-xl hover:bg-white shadow-2xs cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap transition-all"
                      >
                        <Search className="w-3.5 h-3.5 text-blue-600" />
                        Cari Riwayat &amp; Solusi (Ctrl+K)
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </section>
          </div>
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
    </div>
  );
}
