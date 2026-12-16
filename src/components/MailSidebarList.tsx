import { useEffect, useRef } from 'react';
import { Plus, RotateCcw, Trash2 } from 'lucide-react';
import { DraftItem, MailFolder, Role, Ticket } from '../types/ngflow';
import {
  formatDateTime,
  formatPhaseDateTime,
  PRIORITY_META,
  summarizeComplaintTitle,
} from '../utils/ngflow';

interface MailSidebarListProps {
  folder: MailFolder;
  role: Role;
  nowMs: number;
  tickets: Ticket[];
  drafts: DraftItem[];
  totalFolderCount: number;
  selectedTicketId: string | null;
  selectedDraftId: string | null;
  expanded?: boolean;
  submitting?: boolean;
  onSelectTicket: (ticketId: string) => void;
  onSelectDraft: (draft: DraftItem) => void;
  onDeleteDraft: (draftId: string) => void;
  onStartCompose?: () => void;
  onMoveToTrash?: (ticket: Ticket) => void;
  onRestoreFromTrash?: (ticket: Ticket) => void;
  onPermanentDelete?: (ticket: Ticket) => void;
  onEmptyTrash?: () => void;
}

export function MailSidebarList({
  folder,
  role,
  tickets,
  drafts,
  totalFolderCount,
  selectedTicketId,
  selectedDraftId,
  expanded = false,
  submitting = false,
  onSelectTicket,
  onSelectDraft,
  onDeleteDraft,
  onStartCompose,
  onMoveToTrash,
  onRestoreFromTrash,
  onPermanentDelete,
  onEmptyTrash,
}: MailSidebarListProps) {
  const isDrafts = folder === 'drafts';
  const isTrash = folder === 'trash';
  const isInbox = folder === 'inbox';
  const listScrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!selectedTicketId || !listScrollRef.current) return;
    const target = Array.from(
      listScrollRef.current.querySelectorAll<HTMLElement>('[data-ticket-id]')
    ).find((el) => el.dataset.ticketId === selectedTicketId);
    target?.scrollIntoView({ block: 'nearest' });
  }, [selectedTicketId, expanded]);

  if (isDrafts) {
    if (drafts.length === 0) {
      return (
        <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-3 bg-white">
          <div className="space-y-1">
            <p className="text-xs font-medium text-slate-400">Folder Draf</p>
            <p className="text-sm font-semibold text-slate-800">Belum ada draf tersimpan</p>
            <p className="text-xs text-slate-500 max-w-[240px] leading-relaxed">
              Pesan yang ditunda dari form Report NG Document akan tersimpan otomatis di sini.
            </p>
          </div>
          {onStartCompose && (
            <button
              type="button"
              onClick={onStartCompose}
              className="px-3.5 py-2 text-xs font-semibold text-white bg-orange-600 rounded-lg hover:bg-orange-700 cursor-pointer inline-flex items-center gap-1.5 transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              Buat Report NG
            </button>
          )}
        </div>
      );
    }

    return (
      <div className="divide-y divide-slate-100 flex-1 min-h-0 overflow-y-auto bg-white">
        {drafts.map((draft) => {
          const isSelected = selectedDraftId === draft.id;
          const draftTitle = summarizeComplaintTitle(draft.rawText, draft.tags[0] || 'Draf NG');

          return (
            <div
              key={draft.id}
              onClick={() => onSelectDraft(draft)}
              className={`${expanded ? 'px-4 sm:px-5 py-3.5' : 'px-3.5 py-3'} cursor-pointer transition-colors space-y-1 ${
                isSelected ? 'bg-amber-50/90' : 'bg-white hover:bg-slate-50'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[0.68rem] font-semibold text-amber-700">Draf</span>
                <div className="flex items-center gap-1.5 shrink-0">
                  <span className="font-mono-tabular text-[0.68rem] text-slate-400 whitespace-nowrap">
                    {formatPhaseDateTime(draft.updatedAtMs)}
                  </span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onDeleteDraft(draft.id);
                    }}
                    title="Hapus Draf"
                    className="p-0.5 text-slate-400 hover:text-red-600 rounded cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <p
                className="text-[0.8125rem] font-semibold text-slate-900 leading-snug break-words"
                title={draft.rawText}
              >
                {draftTitle}
              </p>

              {expanded && draft.rawText.trim() && (
                <p title={draft.rawText} className="text-xs text-slate-500 truncate leading-relaxed">
                  {draft.rawText.replace(/\s+/g, ' ').trim()}
                </p>
              )}
            </div>
          );
        })}
      </div>
    );
  }

  // Empty Inbox / Outbox / Trash
  if (totalFolderCount === 0) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-3 bg-white">
        <div className="space-y-1">
          <p className="text-xs font-medium text-slate-400">
            {isTrash ? 'Kotak Sampah' : isInbox ? 'Kotak Masuk' : 'Kotak Keluar'}
          </p>
          <p className="text-sm font-semibold text-slate-800">
            {isTrash
              ? 'Kotak sampah kosong'
              : isInbox
                ? 'Belum ada pesan masuk'
                : 'Belum ada pesan keluar'}
          </p>
          <p className="text-xs text-slate-500 max-w-[230px] leading-relaxed">
            {isTrash
              ? 'Pesan yang dihapus dari Kotak Masuk atau Kotak Keluar akan tersimpan di sini.'
              : isInbox
                ? role === 'produksi'
                  ? 'Balasan dan solusi dari Engineering akan muncul di sini.'
                  : 'Laporan NG masuk dari Produksi akan muncul di sini.'
                : 'Pesan yang sudah dikirim akan tercatat beserta progres validasinya.'}
          </p>
        </div>
        {!isTrash && role === 'produksi' && onStartCompose && (
          <button
            type="button"
            onClick={onStartCompose}
            className="px-3.5 py-2 text-xs font-semibold text-white bg-orange-600 rounded-lg hover:bg-orange-700 cursor-pointer inline-flex items-center gap-1.5 transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            Buat Report NG
          </button>
        )}
      </div>
    );
  }

  if (tickets.length === 0) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center p-8 text-center bg-white">
        <p className="text-sm font-semibold text-slate-700">Tidak ada pesan yang cocok</p>
        <p className="text-xs text-slate-400 mt-1">
          Coba ubah kata kunci pencarian atau filter kategori.
        </p>
      </div>
    );
  }

  return (
    <div className="flex-1 flex flex-col min-h-0 overflow-hidden bg-white">
      {/* Trash Empty Action Bar */}
      {isTrash && totalFolderCount > 0 && onEmptyTrash && (
        <div className="px-3.5 py-2 bg-rose-50/70 border-b border-rose-200/70 flex items-center justify-between gap-2 shrink-0">
          <span className="text-xs font-medium text-rose-800">
            {totalFolderCount} pesan di Sampah
          </span>
          <button
            type="button"
            disabled={submitting}
            onClick={onEmptyTrash}
            className="px-2.5 py-1 text-xs font-semibold text-rose-700 bg-white border border-rose-200 rounded-md hover:bg-rose-50 cursor-pointer disabled:opacity-50"
          >
            Kosongkan
          </button>
        </div>
      )}

      <div ref={listScrollRef} className="divide-y divide-slate-100 flex-1 min-h-0 overflow-y-auto">
        {tickets.map((ticket, idx) => {
          const isSelected = selectedTicketId === ticket.id;
          const isUnread =
            !isTrash && (role === 'produksi' ? ticket.unreadForProd : ticket.unreadForEng);
          const isSolved = ticket.status === 'solved';
          const isNeedInfo = ticket.status === 'need_info';
          const prevTicket = idx > 0 ? tickets[idx - 1] : null;
          const showUnsolvedHeader = !isTrash && idx === 0 && !isSolved;
          const showSolvedDivider =
            !isTrash && isSolved && prevTicket !== null && prevTicket.status !== 'solved';
          const unsolvedCountInList = showUnsolvedHeader
            ? tickets.filter((t) => t.status !== 'solved').length
            : 0;
          const solvedCountInList = showSolvedDivider
            ? tickets.filter((t) => t.status === 'solved').length
            : 0;
          const pMeta = PRIORITY_META[ticket.priority];
          const summaryTitle = summarizeComplaintTitle(ticket.rawText, ticket.tags[0]);

          const unreadTextLabel =
            role === 'produksi'
              ? isSolved
                ? 'Solusi baru'
                : 'Balasan baru'
              : ticket.messageCount > 1
                ? 'Balasan baru'
                : 'Baru';

          const accentDotClass =
            role === 'engineering'
              ? 'bg-blue-600'
              : isNeedInfo
                ? 'bg-amber-500'
                : 'bg-orange-500';

          const unreadLabelTone =
            role === 'engineering'
              ? 'text-blue-700'
              : isNeedInfo
                ? 'text-amber-700'
                : 'text-orange-700';

          const rowSurfaceClass = isSelected
            ? role === 'engineering'
              ? 'bg-blue-50/90 border-l-2 border-l-blue-600'
              : 'bg-orange-50/90 border-l-2 border-l-orange-500'
            : isUnread
              ? role === 'engineering'
                ? 'bg-blue-50/45 hover:bg-blue-50/80 border-l-2 border-l-blue-500/70'
                : isNeedInfo
                  ? 'bg-amber-50/55 hover:bg-amber-50/90 border-l-2 border-l-amber-500/70'
                  : 'bg-orange-50/45 hover:bg-orange-50/80 border-l-2 border-l-orange-500/70'
              : 'bg-white hover:bg-slate-50 border-l-2 border-l-transparent';

          return (
            <div key={ticket.id}>
              {showUnsolvedHeader && (
                <div className="px-3.5 py-1.5 bg-slate-50 border-b border-slate-200/80 flex items-center justify-between text-[0.68rem] font-semibold text-slate-600">
                  <span>Belum Tersolved ({unsolvedCountInList})</span>
                  <span className="text-slate-400 font-medium">Aktif</span>
                </div>
              )}
              {showSolvedDivider && (
                <div className="px-3.5 py-1.5 bg-slate-50 border-y border-slate-200/80 flex items-center justify-between text-[0.68rem] font-semibold text-slate-500">
                  <span>Sudah Tersolved ({solvedCountInList})</span>
                </div>
              )}
              <article
                data-ticket-id={ticket.id}
                onClick={() => onSelectTicket(ticket.id)}
                className={`group ${expanded ? 'px-4 sm:px-5 py-3.5' : 'px-3.5 py-3'} cursor-pointer transition-colors space-y-1 ${rowSurfaceClass}`}
              >
                {/* Row 1: Quiet unboxed metadata (Left) + Time & Hover actions (Right) */}
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 min-w-0 truncate text-[0.68rem]">
                    {isUnread && (
                      <span
                        className={`inline-flex items-center gap-1 font-semibold shrink-0 ${unreadLabelTone}`}
                      >
                        <span className={`w-1.5 h-1.5 rounded-full ${accentDotClass}`} />
                        {unreadTextLabel}
                      </span>
                    )}

                    {ticket.priority !== 'normal' && (
                      <>
                        {isUnread && <span className="text-slate-300">·</span>}
                        <span
                          title={`Prioritas: ${pMeta.fullLabel}`}
                          className={`font-semibold shrink-0 ${
                            ticket.priority === 'critical' ? 'text-red-600' : 'text-amber-700'
                          }`}
                        >
                          {ticket.priority === 'critical' ? 'Kritis' : 'Tinggi'}
                        </span>
                      </>
                    )}

                    {(isUnread || ticket.priority !== 'normal') && (
                      <span className="text-slate-300">·</span>
                    )}
                    <span className="font-mono-tabular font-medium text-slate-500 truncate">
                      {ticket.assyNo}
                      {ticket.cctNo ? ` · ${ticket.cctNo}` : ''}
                    </span>
                  </div>

                  {/* Top-Right: Date & Time + Hover Actions */}
                  <div className="flex items-center gap-1 shrink-0">
                    <span
                      title={formatDateTime(
                        isTrash
                          ? ticket.deletedAtMs || ticket.lastMessageAtMs
                          : ticket.lastMessageAtMs
                      )}
                      className={`font-mono-tabular text-[0.66rem] whitespace-nowrap ${
                        isUnread ? 'font-semibold text-slate-700' : 'text-slate-400'
                      }`}
                    >
                      {formatPhaseDateTime(
                        isTrash
                          ? ticket.deletedAtMs || ticket.lastMessageAtMs
                          : ticket.lastMessageAtMs
                      )}
                    </span>

                    {isTrash ? (
                      <>
                        {onRestoreFromTrash && (
                          <button
                            type="button"
                            disabled={submitting}
                            onClick={(e) => {
                              e.stopPropagation();
                              onRestoreFromTrash(ticket);
                            }}
                            title="Pulihkan Pesan"
                            className="p-0.5 text-slate-400 hover:text-emerald-700 rounded cursor-pointer"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {onPermanentDelete && (
                          <button
                            type="button"
                            disabled={submitting}
                            onClick={(e) => {
                              e.stopPropagation();
                              onPermanentDelete(ticket);
                            }}
                            title="Hapus Permanen"
                            className="p-0.5 text-slate-400 hover:text-red-600 rounded cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </>
                    ) : (
                      onMoveToTrash && (
                        <button
                          type="button"
                          disabled={submitting}
                          onClick={(e) => {
                            e.stopPropagation();
                            onMoveToTrash(ticket);
                          }}
                          title="Pindahkan ke Kotak Sampah"
                          className="p-0.5 opacity-0 group-hover:opacity-100 focus:opacity-100 rounded cursor-pointer transition-opacity text-slate-400 hover:text-red-600"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      )
                    )}
                  </div>
                </div>

                {/* Row 2: Crisp Title + Unboxed Semantic Status */}
                <div className="flex items-start justify-between gap-2.5">
                  <p
                    title={ticket.rawText}
                    className={`text-[0.8125rem] leading-snug break-words min-w-0 flex-1 ${
                      isUnread
                        ? 'font-bold text-slate-950'
                        : isSolved
                          ? 'font-medium text-slate-600'
                          : 'font-semibold text-slate-800'
                    }`}
                  >
                    {summaryTitle}
                  </p>

                  {(isSolved || isNeedInfo) && (
                    <span
                      className={`shrink-0 pt-0.5 text-[0.68rem] font-semibold ${
                        isSolved ? 'text-emerald-700' : 'text-amber-700'
                      }`}
                    >
                      {isSolved ? 'Solved' : 'Perlu Info'}
                    </span>
                  )}
                </div>

                {/* Row 3 (Expanded list): Single-line message excerpt */}
                {expanded &&
                  (() => {
                    const fullMessageText = (
                      role === 'produksi' && isInbox
                        ? (ticket.status === 'solved'
                            ? ticket.engSolution
                            : ticket.status === 'need_info'
                              ? ticket.revisionNote
                              : '') || ticket.rawText
                        : role === 'engineering' &&
                            isInbox &&
                            ticket.messageCount > 1 &&
                            ticket.lastSenderRole === 'produksi' &&
                            ticket.revisionReply.trim()
                          ? ticket.revisionReply
                          : ticket.rawText
                    )
                      .replace(/\s+/g, ' ')
                      .trim();

                    if (!fullMessageText) return null;

                    return (
                      <p
                        title={fullMessageText}
                        className="text-xs truncate leading-relaxed text-slate-500"
                      >
                        {fullMessageText}
                      </p>
                    );
                  })()}
              </article>
            </div>
          );
        })}
      </div>
    </div>
  );
}
