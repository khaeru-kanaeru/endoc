import React, { useMemo } from 'react';
import { Archive } from 'lucide-react';
import {
  DateRangeFilter,
  QueueStatusFilter,
  Role,
  Ticket,
  TicketPriority,
} from '../types/ngflow';
import {
  FALLBACK_TAG,
  formatDateTime,
  formatPhaseDateTime,
  matchesDateRange,
  matchesSmartQuery,
  PRIORITY_ORDER,
  summarizeComplaintTitle,
} from '../utils/ngflow';
import { HistorySearchModal } from './HistorySearchModal';

const LATEST_REPORT_LIMIT = 33;

interface PhaseGridBoardViewProps {
  workspaceId: string;
  role: Role;
  tickets: Ticket[];
  nowMs: number;
  selectedTicketId: string | null;
  searchQuery: string;
  priorityFilter: 'all' | TicketPriority;
  queueStatusFilter: QueueStatusFilter;
  dateRangeFilter: DateRangeFilter;
  selectedTag: string;
  historyModalOpen: boolean;
  onOpenHistoryModal: () => void;
  onCloseHistoryModal: () => void;
  onOpenTicket: (ticketId: string) => void;
}

interface GridColumnDef {
  phase: 1 | 2 | 3 | 4;
  title: string;
  topBarClass: string;
  countClass: string;
  countLabel: string;
  items: Ticket[];
  totalCount: number;
  showHistoryButton?: boolean;
}

export function PhaseGridBoardView({
  workspaceId,
  role,
  tickets,
  nowMs,
  selectedTicketId,
  searchQuery,
  priorityFilter,
  queueStatusFilter,
  dateRangeFilter,
  selectedTag,
  historyModalOpen,
  onOpenHistoryModal,
  onCloseHistoryModal,
  onOpenTicket,
}: PhaseGridBoardViewProps) {
  const availableTags = useMemo(() => {
    const counts = new Map<string, number>();
    tickets.forEach((t) => {
      const list = t.tags.length > 0 ? t.tags : [FALLBACK_TAG];
      list.forEach((tag) => {
        counts.set(tag, (counts.get(tag) || 0) + 1);
      });
    });
    return Array.from(counts.entries())
      .map(([tag, count]) => ({ tag, count }))
      .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag));
  }, [tickets]);

  const effectiveTag = useMemo(() => {
    if (selectedTag === 'ALL') return 'ALL';
    return availableTags.some((item) => item.tag === selectedTag) ? selectedTag : 'ALL';
  }, [selectedTag, availableTags]);

  const buckets = useMemo(() => {
    const col1Raw: Ticket[] = [];
    const col2Raw: Ticket[] = [];
    const col3Raw: Ticket[] = [];
    const col4Raw: Ticket[] = [];

    for (const t of tickets) {
      const isSolved = t.status === 'solved';
      const isNeedInfo = t.status === 'need_info';
      const isEngViewed = Boolean(t.engViewedAtMs);

      if (role === 'produksi') {
        if (!isSolved && !isNeedInfo && !isEngViewed) {
          col1Raw.push(t);
        } else if (!isSolved && !isNeedInfo && isEngViewed) {
          col2Raw.push(t);
        } else {
          col3Raw.push(t);
        }
      } else {
        if (!isSolved && !isNeedInfo && !isEngViewed) {
          col1Raw.push(t);
        } else if (!isSolved && !isNeedInfo && isEngViewed) {
          col2Raw.push(t);
        } else if (isNeedInfo || (isSolved && !t.prodReceivedAtMs)) {
          col3Raw.push(t);
        } else {
          col4Raw.push(t);
        }
      }
    }

    col1Raw.sort((a, b) => {
      const pDiff = PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority];
      if (pDiff !== 0) return pDiff;
      return (b.reportedAtMs || b.lastMessageAtMs) - (a.reportedAtMs || a.lastMessageAtMs);
    });

    col2Raw.sort((a, b) => {
      const aUnread = role === 'produksi' ? a.unreadForProd : a.unreadForEng;
      const bUnread = role === 'produksi' ? b.unreadForProd : b.unreadForEng;
      if (aUnread !== bUnread) return aUnread ? -1 : 1;
      const pDiff = PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority];
      if (pDiff !== 0) return pDiff;
      return b.lastMessageAtMs - a.lastMessageAtMs;
    });

    col3Raw.sort((a, b) => {
      const aNeedInfo = a.status === 'need_info' ? 0 : 1;
      const bNeedInfo = b.status === 'need_info' ? 0 : 1;
      if (aNeedInfo !== bNeedInfo) return aNeedInfo - bNeedInfo;

      const aUnread = role === 'produksi' ? a.unreadForProd : a.unreadForEng;
      const bUnread = role === 'produksi' ? b.unreadForProd : b.unreadForEng;
      if (aUnread !== bUnread) return aUnread ? -1 : 1;

      const bTime = b.validatedAtMs || b.revisionRequestedAtMs || b.lastMessageAtMs;
      const aTime = a.validatedAtMs || a.revisionRequestedAtMs || a.lastMessageAtMs;
      return bTime - aTime;
    });

    col4Raw.sort((a, b) => {
      const bTime = b.prodReceivedAtMs || b.validatedAtMs || b.lastMessageAtMs;
      const aTime = a.prodReceivedAtMs || a.validatedAtMs || a.lastMessageAtMs;
      return bTime - aTime;
    });

    const prodCol3LatestRaw =
      role === 'produksi' ? col3Raw.slice(0, LATEST_REPORT_LIMIT) : col3Raw;
    const prodCol3OverflowTotal =
      role === 'produksi' ? Math.max(0, col3Raw.length - LATEST_REPORT_LIMIT) : 0;

    const engCol4LatestRaw =
      role === 'engineering' ? col4Raw.slice(0, LATEST_REPORT_LIMIT) : col4Raw;
    const engCol4OverflowTotal =
      role === 'engineering' ? Math.max(0, col4Raw.length - LATEST_REPORT_LIMIT) : 0;

    const matchesFilter = (t: Ticket) => {
      if (priorityFilter !== 'all' && t.priority !== priorityFilter) return false;
      if (queueStatusFilter !== 'all' && t.status !== queueStatusFilter) return false;
      if (!matchesDateRange(t.lastMessageAtMs || t.reportedAtMs, dateRangeFilter, nowMs)) {
        return false;
      }
      if (effectiveTag !== 'ALL') {
        const tags = t.tags.length > 0 ? t.tags : [FALLBACK_TAG];
        if (!tags.includes(effectiveTag)) return false;
      }
      return matchesSmartQuery(t, searchQuery);
    };

    const liveHistoryColumnItems =
      role === 'produksi' ? prodCol3LatestRaw : engCol4LatestRaw;
    const liveBoardIds = liveHistoryColumnItems
      .filter((t) => t.status === 'solved')
      .map((t) => t.id);

    return {
      col1Total: col1Raw.length,
      col2Total: col2Raw.length,
      col3Total: prodCol3LatestRaw.length,
      col4Total: engCol4LatestRaw.length,
      overflowHistoryTotal:
        role === 'produksi' ? prodCol3OverflowTotal : engCol4OverflowTotal,
      liveBoardCount: liveHistoryColumnItems.length,
      liveBoardIds,
      col1: col1Raw.filter(matchesFilter),
      col2: col2Raw.filter(matchesFilter),
      col3: prodCol3LatestRaw.filter(matchesFilter),
      col4: engCol4LatestRaw.filter(matchesFilter),
    };
  }, [
    tickets,
    role,
    priorityFilter,
    queueStatusFilter,
    dateRangeFilter,
    nowMs,
    effectiveTag,
    searchQuery,
  ]);

  const renderPhaseCard = (ticket: Ticket, phaseIndex: 1 | 2 | 3 | 4) => {
    const isSelected = selectedTicketId === ticket.id;
    const isUnread = role === 'produksi' ? ticket.unreadForProd : ticket.unreadForEng;
    const isNeedInfo = ticket.status === 'need_info';
    const summaryTitle = summarizeComplaintTitle(ticket.rawText, ticket.tags[0]);

    const phaseTimeMs =
      phaseIndex === 1
        ? ticket.reportedAtMs
        : phaseIndex === 2
          ? ticket.engViewedAtMs || ticket.lastMessageAtMs
          : phaseIndex === 3
            ? isNeedInfo
              ? ticket.revisionRequestedAtMs || ticket.lastMessageAtMs
              : ticket.validatedAtMs || ticket.lastMessageAtMs
            : ticket.prodReceivedAtMs || ticket.validatedAtMs || ticket.lastMessageAtMs;

    const senderName =
      phaseIndex <= 2
        ? ticket.prodPic
        : isNeedInfo
          ? ticket.revisionRequestedBy || ticket.lastSenderName || ticket.prodPic
          : ticket.engPic || ticket.lastSenderName || ticket.prodPic;

    const cardSurfaceClass = isSelected
      ? role === 'engineering'
        ? 'bg-blue-50/80 border-blue-400 ring-1 ring-blue-300'
        : 'bg-orange-50/80 border-orange-400 ring-1 ring-orange-300'
      : isUnread
        ? role === 'engineering'
          ? 'bg-blue-50/55 hover:bg-blue-50 border-blue-200/90'
          : isNeedInfo
            ? 'bg-amber-50/70 hover:bg-amber-50 border-amber-200/90'
            : 'bg-orange-50/55 hover:bg-orange-50 border-orange-200/90'
        : isNeedInfo
          ? 'bg-amber-50/35 hover:bg-amber-50/65 border-amber-200/80'
          : 'bg-white hover:bg-slate-50/80 border-slate-200 hover:border-slate-300';

    const unreadDotClass =
      role === 'engineering'
        ? 'bg-blue-600'
        : isNeedInfo
          ? 'bg-amber-500'
          : 'bg-orange-500';

    const unreadToneClass =
      role === 'engineering'
        ? 'text-blue-700'
        : isNeedInfo
          ? 'text-amber-700'
          : 'text-orange-700';

    return (
      <article
        key={ticket.id}
        onClick={() => onOpenTicket(ticket.id)}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onOpenTicket(ticket.id);
          }
        }}
        className={`rounded-lg border p-3 space-y-2 cursor-pointer transition-colors focus:outline-none focus-visible:ring-2 ${
          role === 'engineering'
            ? 'focus-visible:ring-blue-500'
            : 'focus-visible:ring-orange-500'
        } ${cardSurfaceClass}`}
      >
        {/* Row 1: Assy · CCT · WP + Time */}
        <div className="flex items-center justify-between gap-2 text-[0.68rem]">
          <div className="flex items-center gap-1 min-w-0 truncate">
            <span className="font-mono-tabular font-semibold text-slate-700 truncate">
              {ticket.assyNo}
              {ticket.cctNo ? ` · ${ticket.cctNo}` : ''}
            </span>
            {ticket.wpNo && (
              <span className="font-mono-tabular text-slate-400 shrink-0">
                · {ticket.wpNo.toUpperCase().startsWith('WP') ? ticket.wpNo : `WP ${ticket.wpNo}`}
              </span>
            )}
          </div>

          <span
            title={formatDateTime(phaseTimeMs)}
            className="font-mono-tabular text-[0.66rem] text-slate-400 whitespace-nowrap shrink-0"
          >
            {formatPhaseDateTime(phaseTimeMs)}
          </span>
        </div>

        {/* Row 2: Complaint Title */}
        <p
          className={`text-[0.8125rem] leading-snug line-clamp-2 break-words ${
            isUnread ? 'font-bold text-slate-950' : 'font-medium text-slate-800'
          }`}
        >
          {summaryTitle}
        </p>

        {/* Row 3: Sender + quiet inline status */}
        <div className="pt-1.5 border-t border-slate-100 flex items-center justify-between gap-2 text-[0.68rem]">
          <span className="text-slate-500 truncate">{senderName}</span>

          <div className="flex items-center gap-2 shrink-0">
            {ticket.priority === 'critical' && (
              <span className="font-semibold text-red-600">Kritis</span>
            )}
            {isNeedInfo && <span className="font-semibold text-amber-700">Perlu Info</span>}
            {isUnread && (
              <span className={`inline-flex items-center gap-1 font-semibold ${unreadToneClass}`}>
                <span className={`w-1.5 h-1.5 rounded-full ${unreadDotClass}`} />
                Baru
              </span>
            )}
          </div>
        </div>
      </article>
    );
  };

  const columns: GridColumnDef[] =
    role === 'produksi'
      ? [
          {
            phase: 1,
            title: '01 · Request Dikirim',
            topBarClass: 'bg-orange-500',
            countClass: 'text-orange-700',
            countLabel: String(buckets.col1.length),
            items: buckets.col1,
            totalCount: buckets.col1Total,
          },
          {
            phase: 2,
            title: '02 · Validasi Engineering',
            topBarClass: 'bg-blue-600',
            countClass: 'text-blue-700',
            countLabel: String(buckets.col2.length),
            items: buckets.col2,
            totalCount: buckets.col2Total,
          },
          {
            phase: 3,
            title: '03 · Hasil Validasi',
            topBarClass: 'bg-emerald-600',
            countClass: 'text-emerald-700',
            countLabel: `${buckets.col3Total}/${LATEST_REPORT_LIMIT}`,
            items: buckets.col3,
            totalCount: buckets.col3Total,
            showHistoryButton: true,
          },
        ]
      : [
          {
            phase: 1,
            title: '01 · Request Masuk',
            topBarClass: 'bg-orange-500',
            countClass: 'text-orange-700',
            countLabel: String(buckets.col1.length),
            items: buckets.col1,
            totalCount: buckets.col1Total,
          },
          {
            phase: 2,
            title: '02 · Proses Validasi',
            topBarClass: 'bg-blue-600',
            countClass: 'text-blue-700',
            countLabel: String(buckets.col2.length),
            items: buckets.col2,
            totalCount: buckets.col2Total,
          },
          {
            phase: 3,
            title: '03 · Hasil Validasi',
            topBarClass: 'bg-teal-600',
            countClass: 'text-teal-700',
            countLabel: String(buckets.col3.length),
            items: buckets.col3,
            totalCount: buckets.col3Total,
          },
          {
            phase: 4,
            title: '04 · Diterima User',
            topBarClass: 'bg-emerald-600',
            countClass: 'text-emerald-700',
            countLabel: `${buckets.col4Total}/${LATEST_REPORT_LIMIT}`,
            items: buckets.col4,
            totalCount: buckets.col4Total,
            showHistoryButton: true,
          },
        ];

  return (
    <div className="flex-1 min-h-0 flex flex-col">
      {/* PHASE PIPELINE BOARD */}
      <div
        className={`flex-1 min-h-0 grid gap-3.5 items-stretch ${
          role === 'produksi'
            ? 'grid-cols-1 lg:grid-cols-3'
            : 'grid-cols-1 md:grid-cols-2 xl:grid-cols-4'
        }`}
      >
        {columns.map((col) => (
          <section
            key={col.phase}
            aria-label={col.title}
            className={`glass-panel rounded-xl overflow-hidden flex flex-col min-h-0 ${
              role === 'produksi' ? 'h-[460px] lg:h-full' : 'h-[440px] xl:h-full'
            }`}
          >
            <div className={`h-[2px] w-full shrink-0 ${col.topBarClass}`} aria-hidden="true" />

            <div className="px-3.5 py-2.5 bg-white border-b border-slate-200 flex items-center justify-between gap-2 shrink-0">
              <h2 className="text-xs font-bold text-slate-900 truncate">{col.title}</h2>

              <div className="flex items-center gap-2 shrink-0">
                {col.showHistoryButton && (
                  <button
                    type="button"
                    onClick={onOpenHistoryModal}
                    title="Cari arsip lama di History"
                    className="px-2 py-1 text-[0.68rem] font-semibold text-slate-600 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-md cursor-pointer inline-flex items-center gap-1 whitespace-nowrap transition-colors"
                  >
                    <Archive className="w-3 h-3 text-slate-500" />
                    <span>
                      History
                      {buckets.overflowHistoryTotal > 0 ? ` (${buckets.overflowHistoryTotal})` : ''}
                    </span>
                  </button>
                )}

                <span className={`font-mono-tabular text-xs font-bold shrink-0 ${col.countClass}`}>
                  {col.countLabel}
                </span>
              </div>
            </div>

            <div className="p-2.5 space-y-2 flex-1 min-h-0 overflow-y-auto bg-slate-50/40">
              {col.items.length === 0 ? (
                <div className="h-full min-h-[180px] flex flex-col items-center justify-center p-5 text-center">
                  <p className="text-xs font-medium text-slate-500">
                    {col.totalCount === 0
                      ? 'Belum ada pesan di fase ini'
                      : 'Tidak ada yang cocok dengan filter'}
                  </p>
                </div>
              ) : (
                col.items.map((ticket) => renderPhaseCard(ticket, col.phase))
              )}
            </div>
          </section>
        ))}
      </div>

      {/* ON-DEMAND HISTORY SEARCH MODAL */}
      <HistorySearchModal
        open={historyModalOpen}
        workspaceId={workspaceId}
        role={role}
        liveBoardIds={buckets.liveBoardIds}
        liveBoardCount={buckets.liveBoardCount}
        overflowHistoryCount={buckets.overflowHistoryTotal}
        availableTags={availableTags}
        onClose={onCloseHistoryModal}
        onOpenTicket={onOpenTicket}
      />
    </div>
  );
}
