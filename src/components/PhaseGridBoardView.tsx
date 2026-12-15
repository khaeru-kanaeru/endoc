import React, { useMemo } from 'react';
import {
  Archive,
  CheckCheck,
  CheckCircle2,
  Eye,
  FileCheck2,
  Mail,
  MailOpen,
  Send,
} from 'lucide-react';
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
  subtitle: string;
  topBarClass: string;
  iconBgClass: string;
  countLabel: string;
  items: Ticket[];
  totalCount: number;
  icon: React.ReactNode;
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

    // Sender for this phase letter
    const senderName =
      phaseIndex <= 2
        ? ticket.prodPic
        : isNeedInfo
          ? ticket.revisionRequestedBy || ticket.lastSenderName || ticket.prodPic
          : ticket.engPic || ticket.lastSenderName || ticket.prodPic;

    // Unread: solid matte ("doff full") envelope colors by role & message type
    // Read: existing clean white paper (or amber paper for need_info)
    const cardSurfaceClass = isUnread
      ? role === 'engineering'
        ? isSelected
          ? 'bg-[#664225] border-[#4A2D15] ring-2 ring-amber-200/90 shadow-sm'
          : 'bg-[#7C5230] hover:bg-[#6E4728] border-[#5C3A1E] shadow-sm'
        : isNeedInfo
          ? isSelected
            ? 'bg-[#A83B09] border-[#7C2D12] ring-2 ring-amber-200/90 shadow-sm'
            : 'bg-[#C84B0F] hover:bg-[#B2400A] border-[#9A3408] shadow-sm'
          : isSelected
            ? 'bg-[#102244] border-[#09152B] ring-2 ring-sky-300/90 shadow-sm'
            : 'bg-[#162D59] hover:bg-[#112347] border-[#0C1933] shadow-sm'
      : isNeedInfo
        ? isSelected
          ? 'bg-amber-100 border-amber-400 ring-2 ring-amber-300/80 shadow-xs'
          : 'bg-amber-100/90 hover:bg-amber-100 border-amber-300/95 shadow-xs'
        : isSelected
          ? role === 'engineering'
            ? 'bg-sky-50 border-blue-400 ring-2 ring-blue-300/80 shadow-xs'
            : 'bg-orange-50/90 border-orange-400 ring-2 ring-orange-300/80 shadow-xs'
          : 'bg-white/95 hover:bg-white border-slate-200/85 hover:border-slate-300 shadow-2xs';

    // Complete static Tailwind classes for crisp text contrast on matte envelopes
    const unreadMetaTone =
      role === 'engineering'
        ? 'text-amber-100'
        : isNeedInfo
          ? 'text-orange-100'
          : 'text-sky-100';

    const flapFill = isUnread
      ? 'rgba(255, 255, 255, 0.08)'
      : isNeedInfo
        ? 'rgba(217, 119, 6, 0.08)'
        : 'rgba(15, 23, 42, 0.03)';

    const flapStroke = isUnread
      ? 'rgba(255, 255, 255, 0.24)'
      : isNeedInfo
        ? 'rgba(217, 119, 6, 0.35)'
        : 'rgba(148, 163, 184, 0.4)';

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
        className={`relative rounded-xl border cursor-pointer transition-all overflow-hidden focus:outline-none focus-visible:ring-2 ${
          role === 'engineering'
            ? 'focus-visible:ring-blue-500'
            : 'focus-visible:ring-orange-500'
        } ${cardSurfaceClass}`}
      >
        {/* Envelope Flap Geometry */}
        <svg
          viewBox="0 0 320 22"
          preserveAspectRatio="none"
          aria-hidden="true"
          className="w-full h-[18px] block pointer-events-none"
        >
          <polygon points="0,0 320,0 160,18" fill={flapFill} />
          <polyline
            points="0,0 160,18 320,0"
            fill="none"
            stroke={flapStroke}
            strokeWidth="1.25"
          />
        </svg>

        <div className="px-3.5 pt-1 pb-3 space-y-2">
          {/* 1. Ket Assy dll (Left) + 2. Waktu (Right) */}
          <div className="flex items-center justify-between gap-2 text-[0.68rem]">
            <div className="flex items-center gap-1 min-w-0 truncate">
              <span
                className={`font-mono-tabular font-extrabold truncate ${
                  isUnread ? 'text-white' : 'text-slate-800'
                }`}
              >
                {ticket.assyNo} · {ticket.cctNo}
              </span>
              {ticket.wpNo && (
                <span
                  className={`font-mono-tabular font-semibold shrink-0 ${
                    isUnread ? unreadMetaTone : 'text-slate-500'
                  }`}
                >
                  · {ticket.wpNo.toUpperCase().startsWith('WP') ? ticket.wpNo : `WP ${ticket.wpNo}`}
                </span>
              )}
            </div>

            <span
              title={formatDateTime(phaseTimeMs)}
              className={`font-mono-tabular text-[0.65rem] font-semibold whitespace-nowrap shrink-0 ${
                isUnread ? unreadMetaTone : 'text-slate-500'
              }`}
            >
              {formatPhaseDateTime(phaseTimeMs)}
            </span>
          </div>

          {/* 3. Judul Surat */}
          <p
            className={`text-[0.8rem] leading-snug line-clamp-2 break-words ${
              isUnread ? 'font-extrabold text-white' : 'font-bold text-slate-900'
            }`}
          >
            {summaryTitle}
          </p>

          {/* 4. Pengirim (Bottom Envelope From-Line) */}
          <div
            className={`pt-1.5 border-t flex items-center justify-between gap-2 text-[0.68rem] ${
              isUnread
                ? 'border-white/20'
                : isNeedInfo
                  ? 'border-amber-300/70'
                  : 'border-slate-200/75'
            }`}
          >
            <div className="flex items-center gap-1.5 min-w-0 truncate">
              {isUnread ? (
                <Mail className="w-3 h-3 text-white shrink-0" aria-hidden="true" />
              ) : (
                <MailOpen
                  className={`w-3 h-3 shrink-0 ${
                    isNeedInfo ? 'text-amber-700' : 'text-slate-400'
                  }`}
                  aria-hidden="true"
                />
              )}
              <span
                className={`truncate ${
                  isUnread
                    ? 'font-semibold text-white'
                    : isNeedInfo
                      ? 'font-semibold text-amber-950'
                      : 'font-medium text-slate-700'
                }`}
              >
                {senderName}
              </span>
            </div>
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
            title: '01. Request Dikirim',
            subtitle: 'Menunggu dibuka Engineering',
            topBarClass: 'bg-orange-500',
            iconBgClass: 'text-orange-600',
            countLabel: String(buckets.col1.length),
            items: buckets.col1,
            totalCount: buckets.col1Total,
            icon: <Send className="w-3.5 h-3.5 text-orange-600 shrink-0" />,
          },
          {
            phase: 2,
            title: '02. Validasi Engineering',
            subtitle: 'Sedang diperiksa Engineering',
            topBarClass: 'bg-blue-600',
            iconBgClass: 'text-blue-600',
            countLabel: String(buckets.col2.length),
            items: buckets.col2,
            totalCount: buckets.col2Total,
            icon: <Eye className="w-3.5 h-3.5 text-blue-600 shrink-0" />,
          },
          {
            phase: 3,
            title: '03. Document NG Validation Report',
            subtitle: 'Hasil validasi & butuh validasi lanjutan (maks. 33)',
            topBarClass: 'bg-emerald-600',
            iconBgClass: 'text-emerald-700',
            countLabel: `${buckets.col3Total}/${LATEST_REPORT_LIMIT}`,
            items: buckets.col3,
            totalCount: buckets.col3Total,
            icon: <FileCheck2 className="w-3.5 h-3.5 text-emerald-700 shrink-0" />,
            showHistoryButton: true,
          },
        ]
      : [
          {
            phase: 1,
            title: '01. Request Validasi',
            subtitle: 'Request masuk dari Produksi',
            topBarClass: 'bg-orange-500',
            iconBgClass: 'text-orange-600',
            countLabel: String(buckets.col1.length),
            items: buckets.col1,
            totalCount: buckets.col1Total,
            icon: <Send className="w-3.5 h-3.5 text-orange-600 shrink-0" />,
          },
          {
            phase: 2,
            title: '02. Proses Validasi',
            subtitle: 'Sedang dicek Engineering',
            topBarClass: 'bg-blue-600',
            iconBgClass: 'text-blue-600',
            countLabel: String(buckets.col2.length),
            items: buckets.col2,
            totalCount: buckets.col2Total,
            icon: <Eye className="w-3.5 h-3.5 text-blue-600 shrink-0" />,
          },
          {
            phase: 3,
            title: '03. Hasil Validasi',
            subtitle: 'Solusi dikirim / butuh info lanjutan',
            topBarClass: 'bg-teal-600',
            iconBgClass: 'text-teal-700',
            countLabel: String(buckets.col3.length),
            items: buckets.col3,
            totalCount: buckets.col3Total,
            icon: <CheckCircle2 className="w-3.5 h-3.5 text-teal-600 shrink-0" />,
          },
          {
            phase: 4,
            title: '04. Diterima User',
            subtitle: 'Sudah dibuka User (maks. 33 terbaru)',
            topBarClass: 'bg-emerald-600',
            iconBgClass: 'text-emerald-700',
            countLabel: `${buckets.col4Total}/${LATEST_REPORT_LIMIT}`,
            items: buckets.col4,
            totalCount: buckets.col4Total,
            icon: <CheckCheck className="w-3.5 h-3.5 text-emerald-700 shrink-0" />,
            showHistoryButton: true,
          },
        ];

  return (
    <div className="flex-1 min-h-0 flex flex-col">
      {/* PHASE PIPELINE GRID BOARD (3 COLUMNS FOR PRODUKSI, 4 COLUMNS FOR ENGINEERING) */}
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
            className={`glass-panel rounded-2xl overflow-hidden flex flex-col min-h-0 ${
              role === 'produksi' ? 'h-[460px] lg:h-full' : 'h-[440px] xl:h-full'
            }`}
          >
            <div className={`h-[3px] w-full shrink-0 ${col.topBarClass}`} aria-hidden="true" />

            <div className="px-3.5 py-2.5 bg-white/70 border-b border-white/85 flex items-center justify-between gap-2 shrink-0">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  {col.icon}
                  <h2 className="text-xs sm:text-[0.8rem] font-extrabold text-slate-900 truncate">
                    {col.title}
                  </h2>
                </div>
                <p className="text-[0.68rem] font-medium text-slate-500 truncate mt-0.5">
                  {col.subtitle}
                </p>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {col.showHistoryButton && (
                  <button
                    type="button"
                    onClick={onOpenHistoryModal}
                    title="Buka pencarian History (data diambil sesuai pencarian)"
                    className="px-2 py-1 text-[0.68rem] font-bold text-slate-700 bg-white hover:bg-slate-50 border border-slate-200/90 rounded-lg cursor-pointer inline-flex items-center gap-1 whitespace-nowrap shadow-2xs transition-colors"
                  >
                    <Archive className="w-3 h-3 text-slate-600" />
                    <span>
                      History
                      {buckets.overflowHistoryTotal > 0
                        ? ` (${buckets.overflowHistoryTotal})`
                        : ''}
                    </span>
                  </button>
                )}

                <span
                  className={`font-mono-tabular text-xs font-extrabold px-2 py-0.5 rounded-lg bg-white/90 border border-slate-200/80 shrink-0 ${col.iconBgClass}`}
                >
                  {col.countLabel}
                </span>
              </div>
            </div>

            <div className="p-2.5 space-y-2.5 flex-1 min-h-0 overflow-y-auto">
              {col.items.length === 0 ? (
                <div className="h-full min-h-[200px] flex flex-col items-center justify-center p-5 text-center border border-dashed border-slate-200/80 rounded-xl bg-white/35">
                  <p className="text-xs font-bold text-slate-600">
                    {col.totalCount === 0
                      ? 'Belum ada pesan di fase ini'
                      : 'Tidak ada yang cocok dengan filter'}
                  </p>
                  <p className="text-[0.68rem] text-slate-400 mt-1 leading-relaxed">
                    {col.showHistoryButton
                      ? `Menampilkan maksimal ${LATEST_REPORT_LIMIT} dokumen terbaru. Klik tombol History di atas kolom ini untuk mencari arsip lama.`
                      : 'Pesan akan bergerak otomatis mengikuti progres validasi.'}
                  </p>
                </div>
              ) : (
                col.items.map((ticket) => renderPhaseCard(ticket, col.phase))
              )}
            </div>
          </section>
        ))}
      </div>

      {/* ON-DEMAND HISTORY SEARCH MODAL (ONLY FETCHES SEARCHED DATA FROM SERVER) */}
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
