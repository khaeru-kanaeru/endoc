import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  Database,
  Keyboard,
  LogOut,
  Paperclip,
  PauseCircle,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import endocWordmarkImg from '../assets/endoc-wordmark.png';
import { KebabMenu, KebabMenuGroup } from '../components/KebabMenu';
import { PicSectionTaskModal } from '../components/PicSectionTaskModal';
import {
  ENG_SECTION_IDS,
  EngSectionId,
  SectionTaskStatus,
  Ticket,
  TicketPriority,
  ToastType,
} from '../types/ngflow';
import {
  ENG_SECTION_META,
  formatDateTime,
  formatPhaseDateTime,
  getTicketSectionState,
  matchesSmartQuery,
  PRIORITY_META,
  PRIORITY_ORDER,
  summarizeComplaintTitle,
} from '../utils/ngflow';

interface PicEngPortalProps {
  defaultPicName: string;
  loading: boolean;
  syncError: string | null;
  allActiveTickets: Ticket[];
  photoCache: Record<string, string>;
  submitting: boolean;
  onEnsurePhoto: (photoId: string) => void;
  onZoomImage: (src: string, caption: string) => void;
  onSaveSectionTask: (
    ticket: Ticket,
    sectionId: EngSectionId,
    payload: {
      status: SectionTaskStatus;
      picName: string;
      note: string;
      pendingReason: string;
      evidencePhotoDataUrl: string | null;
      keepExistingEvidence: boolean;
    }
  ) => Promise<void>;
  onOpenShortcutsModal: () => void;
  onLoadSampleData: () => void;
  onClearSampleData: () => void;
  onSignOut: () => void;
  onShowToast: (message: string, type: ToastType) => void;
}

const SECTION_BLADE_TITLE: Record<EngSectionId, string> = {
  'Part List': 'PART LIST',
  WOS: 'WOS',
  PPCS: 'PPCS',
  JointDrawing: 'JOINT DRAWING',
  HousingDrawing: 'HOUSING DRAWING',
  JigDrawing: 'JIG DRAWING',
  DrawingVisual: 'DRAWING VISUAL',
  JobStationACC: 'JOB STATION ACC',
  JobStationFin: 'JOB STATION FIN',
};

export function PicEngPortal({
  defaultPicName,
  loading,
  syncError,
  allActiveTickets,
  photoCache,
  submitting,
  onEnsurePhoto,
  onZoomImage,
  onSaveSectionTask,
  onOpenShortcutsModal,
  onLoadSampleData,
  onClearSampleData,
  onSignOut,
  onShowToast,
}: PicEngPortalProps) {
  const [selectedSection, setSelectedSection] = useState<EngSectionId | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [priorityFilter, setPriorityFilter] = useState<'all' | TicketPriority>('all');
  const [activeTaskTicketId, setActiveTaskTicketId] = useState<string | null>(null);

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
      title: 'Data Contoh',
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

  // Live module counts across the 9 sections strictly filtered by Admin ENG's affectedSections
  const moduleStats = useMemo(() => {
    const map = new Map<
      EngSectionId,
      { open: number; pending: number; close: number; total: number; criticalOpen: number }
    >();
    ENG_SECTION_IDS.forEach((sec) =>
      map.set(sec, { open: 0, pending: 0, close: 0, total: 0, criticalOpen: 0 })
    );

    for (const t of allActiveTickets) {
      if (!t.affectedSections || t.affectedSections.length === 0) continue;
      for (const sec of t.affectedSections) {
        const entry = map.get(sec);
        if (!entry) continue;
        const st = getTicketSectionState(t, sec);
        entry.total += 1;
        if (st.status === 'close') entry.close += 1;
        else if (st.status === 'pending') entry.pending += 1;
        else {
          entry.open += 1;
          if (t.priority === 'critical') entry.criticalOpen += 1;
        }
      }
    }
    return map;
  }, [allActiveTickets]);

  const sectionBuckets = useMemo(() => {
    if (!selectedSection) {
      return { open: [], pending: [], close: [], total: 0 };
    }

    const assignedTickets = allActiveTickets.filter(
      (t) => t.affectedSections && t.affectedSections.includes(selectedSection)
    );

    const openList: Ticket[] = [];
    const pendingList: Ticket[] = [];
    const closeList: Ticket[] = [];

    for (const t of assignedTickets) {
      if (priorityFilter !== 'all' && t.priority !== priorityFilter) continue;
      if (!matchesSmartQuery(t, searchQuery)) continue;
      const st = getTicketSectionState(t, selectedSection);
      if (st.status === 'close') closeList.push(t);
      else if (st.status === 'pending') pendingList.push(t);
      else openList.push(t);
    }

    const sortQueue = (arr: Ticket[]) =>
      [...arr].sort((a, b) => {
        const pDiff = PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority];
        if (pDiff !== 0) return pDiff;
        return (
          (b.affectedSectionsUpdatedAtMs || b.reportedAtMs) -
          (a.affectedSectionsUpdatedAtMs || a.reportedAtMs)
        );
      });

    return {
      open: sortQueue(openList),
      pending: sortQueue(pendingList),
      close: sortQueue(closeList),
      total: assignedTickets.length,
    };
  }, [allActiveTickets, selectedSection, priorityFilter, searchQuery]);

  const activeTaskTicket = useMemo(() => {
    if (!activeTaskTicketId || !selectedSection) return null;
    const found = allActiveTickets.find((t) => t.id === activeTaskTicketId);
    if (!found || !found.affectedSections.includes(selectedSection)) return null;
    return found;
  }, [allActiveTickets, activeTaskTicketId, selectedSection]);

  const [statusTab, setStatusTab] = useState<'all' | SectionTaskStatus>('all');
  const [boardLayout, setBoardLayout] = useState<'list' | 'kanban'>('list');

  const filteredListTickets = useMemo(() => {
    if (statusTab === 'open') return sectionBuckets.open;
    if (statusTab === 'pending') return sectionBuckets.pending;
    if (statusTab === 'close') return sectionBuckets.close;
    return [...sectionBuckets.open, ...sectionBuckets.pending, ...sectionBuckets.close];
  }, [sectionBuckets, statusTab]);

  const renderQueueCard = (ticket: Ticket) => {
    if (!selectedSection) return null;
    const st = getTicketSectionState(ticket, selectedSection);
    const pMeta = PRIORITY_META[ticket.priority];
    const title = summarizeComplaintTitle(ticket.rawText, ticket.tags[0]);

    return (
      <article
        key={ticket.id}
        onClick={() => setActiveTaskTicketId(ticket.id)}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            setActiveTaskTicketId(ticket.id);
          }
        }}
        className="rounded-lg border border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/50 p-3.5 space-y-2 cursor-pointer transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
      >
        <div className="flex items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-1.5 min-w-0 truncate">
            <span className="font-mono-tabular font-bold text-slate-900 truncate">
              {ticket.assyNo} · {ticket.cctNo}
            </span>
            {ticket.wpNo && (
              <span className="font-mono-tabular text-slate-500 shrink-0">
                · {ticket.wpNo.toUpperCase().startsWith('WP') ? ticket.wpNo : `WP ${ticket.wpNo}`}
              </span>
            )}
          </div>
          <span
            title={formatDateTime(st.closedAtMs || st.updatedAtMs || ticket.reportedAtMs)}
            className="font-mono-tabular text-[0.7rem] text-slate-400 shrink-0"
          >
            {formatPhaseDateTime(st.closedAtMs || st.updatedAtMs || ticket.reportedAtMs)}
          </span>
        </div>

        <p className="text-[0.8125rem] font-semibold text-slate-900 leading-snug line-clamp-2 break-words">
          {title}
        </p>

        {st.status === 'pending' && st.pendingReason && (
          <p className="text-xs text-amber-800 line-clamp-1">
            Pending: {st.pendingReason}
          </p>
        )}

        <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2 text-[0.72rem] text-slate-500">
          <div className="flex items-center gap-1.5 min-w-0">
            <span className={`font-semibold ${pMeta.textClass}`}>{pMeta.shortLabel}</span>
            <span aria-hidden="true">·</span>
            <span className="truncate">
              {st.picName || ticket.affectedSectionsBy || 'Admin ENG'}
            </span>
          </div>
          {st.hasEvidence && (
            <span className="inline-flex items-center gap-1 text-emerald-700 font-medium shrink-0">
              <Paperclip className="w-3 h-3" />
              Evidence
            </span>
          )}
        </div>
      </article>
    );
  };

  return (
    <div
      className={`${
        selectedSection && boardLayout === 'kanban' ? 'lg:h-screen lg:overflow-hidden ' : ''
      }min-h-screen app-canvas flex flex-col`}
    >
      {/* TOP NAVIGATION BAR */}
      <header className="sticky top-0 z-40 glass-header-eng text-slate-900 shrink-0">
        <div className="w-full px-4 sm:px-6 h-14 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex items-center gap-2 min-w-0" title="ENDOC — Engineering NG Document">
              <img
                src={endocWordmarkImg}
                alt="ENDOC"
                className="h-[18px] sm:h-5 w-auto object-contain shrink-0 select-none"
              />
              <span className="text-slate-300 select-none" aria-hidden="true">/</span>
              <span className="text-xs font-semibold text-indigo-700 whitespace-nowrap">PIC ENG</span>
              {selectedSection && (
                <>
                  <span className="text-slate-300 select-none" aria-hidden="true">/</span>
                  <span className="text-xs font-semibold text-slate-900 truncate">
                    {ENG_SECTION_META[selectedSection].label}
                  </span>
                </>
              )}
            </div>

            {selectedSection && (
              <button
                type="button"
                onClick={() => {
                  setSelectedSection(null);
                  setSearchQuery('');
                  setPriorityFilter('all');
                  setStatusTab('all');
                }}
                className="px-2.5 py-1 text-xs font-medium text-slate-600 hover:text-slate-900 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Ganti Section</span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onSignOut}
              title="Keluar Portal PIC ENG"
              className="h-8 px-2.5 text-xs font-semibold text-slate-600 hover:text-red-700 bg-white hover:bg-red-50 border border-slate-200 hover:border-red-200 rounded-lg cursor-pointer inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
            >
              <LogOut className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden sm:inline">Keluar</span>
            </button>

            <KebabMenu
              variant="light"
              groups={headerUtilityGroups}
              ariaLabel="Menu Utilitas PIC ENG"
              buttonClassName="h-8 w-8 bg-white border-slate-200 hover:bg-slate-50 rounded-lg"
            />
          </div>
        </div>
      </header>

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

      {/* MAIN CONTENT */}
      <main
        className={`w-full px-4 sm:px-6 py-4 flex-1 min-h-0 flex flex-col ${
          selectedSection && boardLayout === 'kanban' ? 'lg:overflow-hidden' : ''
        }`}
      >
        {loading ? (
          <div className="flex-1 flex items-center justify-center py-8">
            <div className="flex items-center justify-center">
              {ENG_SECTION_IDS.map((secId, idx) => (
                <div
                  key={secId}
                  className={`relative w-[104px] sm:w-[122px] lg:w-[136px] h-[390px] sm:h-[450px] lg:h-[490px] ${
                    idx > 0 ? '-ml-7 sm:-ml-9 lg:-ml-10' : ''
                  }`}
                >
                  <div className="section-blade-bg opacity-60 animate-pulse" />
                </div>
              ))}
            </div>
          </div>
        ) : !selectedSection ? (
          /* 9-SECTION STACKED SLANTED BLADE SELECTOR */
          <div className="flex-1 w-full flex flex-col items-center justify-center py-2">
            <div className="w-full max-w-6xl mx-auto flex flex-col items-center">
              <h1 className="text-lg sm:text-xl font-extrabold text-slate-900 tracking-tight text-center mb-1">
                Pilih Section
              </h1>

              <div className="w-full overflow-x-auto overflow-y-visible">
                <div className="section-blade-deck min-w-[740px] flex items-center justify-center px-6 sm:px-10 py-14 sm:py-16">
                  {ENG_SECTION_IDS.map((secId, idx) => {
                    const orderNum = String(idx + 1).padStart(2, '0');
                    const verticalTitle = SECTION_BLADE_TITLE[secId];

                    return (
                      <button
                        key={secId}
                        type="button"
                        onClick={() => setSelectedSection(secId)}
                        aria-label={`${orderNum} ${ENG_SECTION_META[secId].label}`}
                        className={`section-blade-trigger group relative shrink-0 w-[104px] sm:w-[122px] lg:w-[136px] h-[390px] sm:h-[450px] lg:h-[490px] ${
                          idx > 0 ? '-ml-7 sm:-ml-9 lg:-ml-10' : ''
                        } z-1 hover:z-50 focus-visible:z-50 focus:outline-none pointer-events-none cursor-pointer text-left`}
                      >
                        <div className="section-blade-bg pointer-events-auto" aria-hidden="true" />
                        <div className="pointer-events-none relative z-10 w-full h-full select-none">
                          <span className="absolute top-6 sm:top-7 left-3.5 sm:left-4 text-[1.9rem] sm:text-[2.2rem] lg:text-[2.5rem] font-black leading-none tracking-tight text-white tabular-nums transition-transform duration-300 ease-out group-hover:translate-x-0.5">
                            {orderNum}
                          </span>

                          <span className="section-blade-vertical-title absolute bottom-6 sm:bottom-7 left-4 sm:left-5 text-[1rem] sm:text-[1.15rem] lg:text-[1.28rem] font-extrabold tracking-[0.06em] text-white whitespace-nowrap leading-none">
                            {verticalTitle}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        ) : (
          /* SECTION WORKSPACE: CLEAN LIST (DEFAULT) OR 3-COLUMN KANBAN */
          <div className="flex-1 min-h-0 flex flex-col gap-4 max-w-[1440px] w-full mx-auto">
            {/* Single Clean Section Toolbar */}
            <div className="flex items-center justify-between gap-3 flex-wrap shrink-0">
              <div className="flex items-center gap-2.5 flex-wrap flex-1 min-w-0">
                <select
                  aria-label="Pindah Section"
                  value={selectedSection}
                  onChange={(e) => setSelectedSection(e.target.value as EngSectionId)}
                  className="px-3 py-1.5 text-xs font-semibold text-slate-900 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500 cursor-pointer"
                >
                  {ENG_SECTION_IDS.map((secId) => {
                    const count = moduleStats.get(secId)?.total || 0;
                    return (
                      <option key={secId} value={secId}>
                        {ENG_SECTION_META[secId].label} ({count})
                      </option>
                    );
                  })}
                </select>

                <div className="relative flex-1 min-w-[180px] max-w-xs">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Cari Assy, CCT, WP, masalah..."
                    className="w-full pl-8 pr-7 py-1.5 text-xs border border-slate-200 rounded-lg bg-white text-slate-900 focus:outline-none focus:border-blue-500"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      aria-label="Hapus pencarian"
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-800 cursor-pointer p-0.5"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                <select
                  aria-label="Filter Prioritas"
                  value={priorityFilter}
                  onChange={(e) => setPriorityFilter(e.target.value as 'all' | TicketPriority)}
                  className="px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500 cursor-pointer"
                >
                  <option value="all">Semua Prioritas</option>
                  <option value="critical">Kritis / Stop Line</option>
                  <option value="high">Prioritas Tinggi</option>
                  <option value="normal">Normal</option>
                </select>
              </div>

              <div className="flex items-center gap-1 p-0.5 bg-slate-200/70 rounded-lg shrink-0">
                <button
                  type="button"
                  onClick={() => setBoardLayout('list')}
                  className={`px-2.5 py-1 text-xs font-semibold rounded-md cursor-pointer transition-colors ${
                    boardLayout === 'list'
                      ? 'bg-white text-slate-900 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Daftar
                </button>
                <button
                  type="button"
                  onClick={() => setBoardLayout('kanban')}
                  className={`px-2.5 py-1 text-xs font-semibold rounded-md cursor-pointer transition-colors ${
                    boardLayout === 'kanban'
                      ? 'bg-white text-slate-900 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Kolom
                </button>
              </div>
            </div>

            {boardLayout === 'list' ? (
              <div className="glass-panel rounded-xl overflow-hidden flex flex-col">
                {/* Status Filter Tabs */}
                <div className="px-4 py-2.5 border-b border-slate-200 flex items-center justify-between gap-3 flex-wrap">
                  <div className="flex items-center gap-1 p-0.5 bg-slate-100 rounded-lg overflow-x-auto">
                    {(
                      [
                        { key: 'all', label: 'Semua', count: sectionBuckets.open.length + sectionBuckets.pending.length + sectionBuckets.close.length },
                        { key: 'open', label: 'Open', count: sectionBuckets.open.length },
                        { key: 'pending', label: 'Pending', count: sectionBuckets.pending.length },
                        { key: 'close', label: 'Close', count: sectionBuckets.close.length },
                      ] as const
                    ).map((tab) => (
                      <button
                        key={tab.key}
                        type="button"
                        onClick={() => setStatusTab(tab.key)}
                        className={`px-3 py-1 text-xs font-semibold rounded-md cursor-pointer inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                          statusTab === tab.key
                            ? 'bg-white text-slate-950 shadow-2xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        <span>{tab.label}</span>
                        <span className="font-mono-tabular text-[0.7rem] text-slate-400">
                          {tab.count}
                        </span>
                      </button>
                    ))}
                  </div>
                  <span className="text-xs text-slate-500 font-mono-tabular">
                    {filteredListTickets.length} tugas
                  </span>
                </div>

                {filteredListTickets.length === 0 ? (
                  <div className="py-14 px-6 text-center space-y-1">
                    <p className="text-sm font-semibold text-slate-700">Belum ada tugas di tampilan ini</p>
                    <p className="text-xs text-slate-400">
                      Report NG yang diarahkan Admin ENG ke section {ENG_SECTION_META[selectedSection].label} akan muncul di sini.
                    </p>
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {filteredListTickets.map((ticket) => {
                      const st = getTicketSectionState(ticket, selectedSection);
                      const pMeta = PRIORITY_META[ticket.priority];
                      const title = summarizeComplaintTitle(ticket.rawText, ticket.tags[0]);
                      const statusLabel =
                        st.status === 'close' ? 'Close' : st.status === 'pending' ? 'Pending' : 'Open';
                      const statusTone =
                        st.status === 'close'
                          ? 'text-emerald-700'
                          : st.status === 'pending'
                            ? 'text-amber-700'
                            : 'text-orange-700';

                      return (
                        <button
                          key={ticket.id}
                          type="button"
                          onClick={() => setActiveTaskTicketId(ticket.id)}
                          className="w-full text-left px-4 sm:px-5 py-3.5 hover:bg-slate-50 transition-colors cursor-pointer grid grid-cols-1 md:grid-cols-12 gap-2 md:gap-4 items-center"
                        >
                          <div className="md:col-span-3 min-w-0">
                            <div className="font-mono-tabular text-xs font-bold text-slate-900 truncate">
                              {ticket.assyNo}
                            </div>
                            <div className="font-mono-tabular text-[0.7rem] text-slate-500 truncate">
                              {ticket.cctNo}
                              {ticket.wpNo ? ` · ${ticket.wpNo}` : ''}
                            </div>
                          </div>

                          <div className="md:col-span-5 min-w-0 space-y-0.5">
                            <p className="text-[0.8125rem] font-semibold text-slate-900 truncate">
                              {title}
                            </p>
                            <div className="flex items-center gap-1.5 text-xs text-slate-500 truncate">
                              <span className={`font-medium ${pMeta.textClass}`}>
                                {pMeta.shortLabel}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span className="truncate">
                                {st.picName || ticket.affectedSectionsBy || 'Admin ENG'}
                              </span>
                              {st.hasEvidence && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="text-emerald-700 font-medium inline-flex items-center gap-0.5">
                                    <Paperclip className="w-3 h-3" />
                                    Evidence
                                  </span>
                                </>
                              )}
                            </div>
                          </div>

                          <div className="md:col-span-2 flex items-center md:justify-end">
                            <span className={`text-xs font-semibold ${statusTone}`}>
                              {statusLabel}
                            </span>
                          </div>

                          <div className="md:col-span-2 text-left md:text-right font-mono-tabular text-xs text-slate-400">
                            {formatPhaseDateTime(st.closedAtMs || st.updatedAtMs || ticket.reportedAtMs)}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            ) : (
              /* 3 FIXED-HEIGHT SCROLLABLE COLUMNS: OPEN / PENDING / CLOSE */
              <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-3 gap-4 items-stretch">
                {(
                  [
                    {
                      key: 'open',
                      title: 'Open',
                      topBarClass: 'bg-orange-500',
                      countClass: 'text-orange-700',
                      icon: <Clock className="w-3.5 h-3.5 text-orange-600 shrink-0" />,
                      items: sectionBuckets.open,
                    },
                    {
                      key: 'pending',
                      title: 'Pending',
                      topBarClass: 'bg-amber-500',
                      countClass: 'text-amber-700',
                      icon: <PauseCircle className="w-3.5 h-3.5 text-amber-600 shrink-0" />,
                      items: sectionBuckets.pending,
                    },
                    {
                      key: 'close',
                      title: 'Close',
                      topBarClass: 'bg-emerald-600',
                      countClass: 'text-emerald-700',
                      icon: <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />,
                      items: sectionBuckets.close,
                    },
                  ] as const
                ).map((col) => (
                  <section
                    key={col.key}
                    aria-label={col.title}
                    className="glass-panel rounded-xl overflow-hidden flex flex-col min-h-0 h-[440px] lg:h-full"
                  >
                    <div className={`h-[2px] w-full shrink-0 ${col.topBarClass}`} aria-hidden="true" />
                    <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between gap-2 shrink-0">
                      <div className="flex items-center gap-2 min-w-0">
                        {col.icon}
                        <h2 className="text-xs font-bold text-slate-900 truncate">{col.title}</h2>
                      </div>
                      <span className={`font-mono-tabular text-xs font-bold shrink-0 ${col.countClass}`}>
                        {col.items.length}
                      </span>
                    </div>

                    <div className="p-3 space-y-2.5 flex-1 min-h-0 overflow-y-auto bg-slate-50/50">
                      {col.items.length === 0 ? (
                        <div className="h-full min-h-[160px] flex items-center justify-center p-4 text-center">
                          <p className="text-xs text-slate-400">Belum ada item</p>
                        </div>
                      ) : (
                        col.items.map(renderQueueCard)
                      )}
                    </div>
                  </section>
                ))}
              </div>
            )}
          </div>
        )}
      </main>

      {/* PIC SECTION RESOLUTION & EVIDENCE MODAL */}
      <PicSectionTaskModal
        open={Boolean(activeTaskTicket && selectedSection)}
        ticket={activeTaskTicket}
        sectionId={selectedSection}
        defaultPicName={defaultPicName}
        photoCache={photoCache}
        submitting={submitting}
        onClose={() => setActiveTaskTicketId(null)}
        onEnsurePhoto={onEnsurePhoto}
        onZoomImage={onZoomImage}
        onSaveTask={onSaveSectionTask}
        onShowToast={onShowToast}
      />
    </div>
  );
}
