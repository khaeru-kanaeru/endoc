import { Plus, RotateCcw, Trash2 } from 'lucide-react';
import { DraftItem, MailFolder, Role, Ticket } from '../types/ngflow';
import {
  formatDateTime,
  formatPhaseDateTime,
  PRIORITY_META,
  summarizeComplaintTitle,
} from '../utils/ngflow';
import { ValidationStampBadge } from './ValidationStampBadge';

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
  nowMs,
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

  if (isDrafts) {
    if (drafts.length === 0) {
      return (
        <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-3 card-backdrop-neutral">
          <div className="space-y-1">
            <p className="text-xs font-semibold text-slate-400">Folder Draf</p>
            <p className="text-sm font-bold text-slate-800">Belum Ada Draf Tersimpan</p>
            <p className="text-xs text-slate-500 max-w-[240px] leading-relaxed">
              Pesan yang ditunda pengirimannya dari form Report NG Document akan tersimpan otomatis di sini.
            </p>
          </div>
          {onStartCompose && (
            <button
              type="button"
              onClick={onStartCompose}
              className="px-3.5 py-2 text-xs font-bold text-white bg-orange-500/95 rounded-xl hover:bg-orange-600 shadow-xs shadow-orange-500/20 cursor-pointer inline-flex items-center gap-1.5 transition-all"
            >
              <Plus className="w-3.5 h-3.5" />
              Buat Report NG Document
            </button>
          )}
        </div>
      );
    }

    return (
      <div className="divide-y divide-white/75 flex-1 min-h-0 overflow-y-auto">
        {drafts.map((draft) => {
          const isSelected = selectedDraftId === draft.id;
          const draftTitle = summarizeComplaintTitle(draft.rawText, draft.tags[0] || 'Draf NG');

          return (
            <div
              key={draft.id}
              onClick={() => onSelectDraft(draft)}
              className={`${expanded ? 'px-4 sm:px-5 py-3.5' : 'px-3.5 py-3'} cursor-pointer transition-all space-y-1.5 ${
                isSelected
                  ? 'bg-amber-100/70 ring-1 ring-inset ring-amber-300/80'
                  : 'bg-white/50 hover:bg-white/85'
              }`}
            >
              {/* Row 1: Draft Badge aligned with Date & Time */}
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span
                    title="Draf Tersimpan"
                    className="inline-flex items-center justify-center px-1.5 py-0.5 rounded text-[0.6rem] font-extrabold uppercase tracking-wide bg-amber-200/85 text-amber-900 shrink-0"
                  >
                    Draf
                  </span>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <span className="font-mono-tabular text-[0.65rem] text-slate-400 whitespace-nowrap">
                    {formatPhaseDateTime(draft.updatedAtMs)}
                  </span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onDeleteDraft(draft.id);
                    }}
                    title="Hapus Draf"
                    className="p-0.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Row 2: Full Bold Summary Title */}
              <p
                className="text-xs font-bold text-slate-900 leading-snug break-words"
                title={draft.rawText}
              >
                {draftTitle}
              </p>

              {/* Row 3 (Expanded full-screen list): Full draft text in 1 line */}
              {expanded && draft.rawText.trim() && (
                <p
                  title={draft.rawText}
                  className="text-xs text-slate-600 truncate leading-relaxed"
                >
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
      <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-3 card-backdrop-neutral">
        <div className="space-y-1">
          <p className="text-xs font-semibold text-slate-400">
            {isTrash ? 'Kotak Sampah' : isInbox ? 'Kotak Masuk' : 'Kotak Keluar'}
          </p>
          <p className="text-sm font-bold text-slate-800">
            {isTrash
              ? 'Kotak Sampah Kosong'
              : isInbox
                ? 'Kotak Masuk Kosong'
                : 'Belum Ada Pesan Keluar'}
          </p>
          <p className="text-xs text-slate-500 max-w-[230px] leading-relaxed">
            {isTrash
              ? 'Pesan yang dihapus dari Kotak Masuk atau Kotak Keluar akan tersimpan di sini.'
              : isInbox
                ? role === 'produksi'
                  ? 'Balasan dan solusi dari Engineering akan muncul di sini.'
                  : 'Laporan NG masuk dari Produksi akan muncul di sini.'
                : 'Pesan yang sudah dikirim akan tercatat beserta 4 fase progresnya.'}
          </p>
        </div>
        {!isTrash && role === 'produksi' && onStartCompose && (
          <button
            type="button"
            onClick={onStartCompose}
            className="px-3.5 py-2 text-xs font-bold text-white bg-orange-500/95 rounded-xl hover:bg-orange-600 shadow-xs shadow-orange-500/20 cursor-pointer inline-flex items-center gap-1.5 transition-all"
          >
            <Plus className="w-3.5 h-3.5" />
            Buat Report NG Document
          </button>
        )}
      </div>
    );
  }

  if (tickets.length === 0) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
        <p className="text-sm font-semibold text-slate-700">Tidak ada pesan yang cocok</p>
        <p className="text-xs text-slate-400 mt-1">
          Coba ubah kata kunci pencarian atau filter kategori tag.
        </p>
      </div>
    );
  }

  return (
    <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
      {/* Trash Empty Action Bar */}
      {isTrash && totalFolderCount > 0 && onEmptyTrash && (
        <div className="px-3.5 py-2 bg-rose-50/75 border-b border-rose-200/80 flex items-center justify-between gap-2 shrink-0">
          <span className="text-[0.72rem] font-semibold text-rose-900">
            {totalFolderCount} pesan di Kotak Sampah
          </span>
          <button
            type="button"
            disabled={submitting}
            onClick={onEmptyTrash}
            className="px-2.5 py-1 text-[0.7rem] font-bold text-rose-700 bg-white/90 border border-rose-200 rounded-lg hover:bg-rose-100 cursor-pointer disabled:opacity-50"
          >
            Kosongkan Sampah
          </button>
        </div>
      )}

      <div className="divide-y divide-white/75 flex-1 min-h-0 overflow-y-auto">
        {!isTrash &&
          tickets.some((t) => (role === 'produksi' ? t.unreadForProd : t.unreadForEng)) && (
            <div
              className={`px-3.5 py-2 border-b flex items-center justify-between text-xs font-extrabold ${
                role === 'engineering'
                  ? 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white border-blue-500/50 shadow-xs'
                  : 'bg-gradient-to-r from-orange-600 to-amber-500 text-white border-orange-500/50 shadow-xs'
              }`}
            >
              <span className="inline-flex items-center gap-2">
                <span className="relative flex h-2.5 w-2.5 shrink-0">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-white opacity-85" />
                  <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-white" />
                </span>
                <span>Pesan Baru Belum Dibaca</span>
              </span>
              <span className="px-2 py-0.5 rounded-md bg-white/25 font-mono-tabular text-[0.72rem]">
                {
                  tickets.filter((t) =>
                    role === 'produksi' ? t.unreadForProd : t.unreadForEng
                  ).length
                }{' '}
                BARU
              </span>
            </div>
          )}

        {tickets.map((ticket, idx) => {
          const isSelected = selectedTicketId === ticket.id;
          const isUnread =
            !isTrash && (role === 'produksi' ? ticket.unreadForProd : ticket.unreadForEng);
          const isSolved = ticket.status === 'solved';
          const isNeedInfo = ticket.status === 'need_info';
          const isCritical = ticket.priority === 'critical';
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

          const priorityLabel =
            ticket.priority === 'critical'
              ? 'Kritis'
              : ticket.priority === 'high'
                ? 'Tinggi'
                : 'Normal';
          const priorityBadgeClass =
            ticket.priority === 'critical'
              ? 'bg-red-600 text-white ring-1 ring-red-400/60'
              : ticket.priority === 'high'
                ? 'bg-amber-200/90 text-amber-950 ring-1 ring-amber-300'
                : 'bg-slate-200/80 text-slate-700';

          const unreadBadgeLabel =
            role === 'produksi'
              ? isSolved
                ? 'SOLUSI BARU'
                : 'BALASAN BARU'
              : ticket.messageCount > 1
                ? 'BALASAN BARU'
                : 'PESAN BARU';

          const isInboxRead = isInbox && !isUnread;
          const isInboxUnread = isInbox && isUnread;
          const isDarkMatteUnread = isUnread;

          // Unread: solid matte ("doff full") by role & message type:
          // - Engineering new message -> Envelope Brown (#7C5230)
          // - Production need_info -> Matte Orange (#C84B0F)
          // - Production new message/solution -> Navy Blue (#162D59)
          // Read rows remain exactly as they are.
          const unreadMatteClass =
            role === 'engineering'
              ? isSelected
                ? 'bg-[#664225] ring-2 ring-inset ring-amber-200/90'
                : 'bg-[#7C5230] hover:bg-[#6E4728]'
              : isNeedInfo
                ? isSelected
                  ? 'bg-[#A83B09] ring-2 ring-inset ring-amber-200/90'
                  : 'bg-[#C84B0F] hover:bg-[#B2400A]'
                : isSelected
                  ? 'bg-[#102244] ring-2 ring-inset ring-sky-300/90'
                  : 'bg-[#162D59] hover:bg-[#112347]';

          const rowSurfaceClass = isTrash
            ? isSelected
              ? 'bg-rose-100/75 ring-1 ring-inset ring-rose-300/80'
              : 'bg-white/45 hover:bg-white/80'
            : isUnread
              ? unreadMatteClass
              : isInbox
                ? isSelected
                  ? 'bg-slate-200/60 ring-1 ring-inset ring-slate-300/80'
                  : 'bg-slate-100/40 hover:bg-slate-100/70'
                : !isSolved
                  ? isSelected
                    ? isCritical
                      ? 'bg-rose-100/85 ring-1 ring-inset ring-rose-300/90'
                      : isNeedInfo
                        ? 'bg-amber-100/85 ring-1 ring-inset ring-amber-300/90'
                        : 'bg-orange-100/85 ring-1 ring-inset ring-orange-300/90'
                    : isCritical
                      ? 'bg-rose-50/70 hover:bg-rose-100/75'
                      : isNeedInfo
                        ? 'bg-amber-50/70 hover:bg-amber-100/75'
                        : 'bg-orange-50/65 hover:bg-orange-100/70'
                  : isSelected
                    ? role === 'engineering'
                      ? 'bg-sky-100/70 ring-1 ring-inset ring-blue-300/80'
                      : 'bg-orange-50/85 ring-1 ring-inset ring-orange-200/80'
                    : 'bg-white/45 hover:bg-white/80';

          const unreadSubtitleTone =
            role === 'engineering'
              ? 'text-amber-100'
              : isNeedInfo
                ? 'text-orange-100'
                : 'text-sky-100';

          return (
            <div key={ticket.id}>
              {showUnsolvedHeader && (
                <div className="px-3 py-1.5 bg-orange-100/65 backdrop-blur-xs border-b border-orange-200/70 flex items-center justify-between text-[0.66rem] font-bold text-orange-950">
                  <span>Belum Tersolved ({unsolvedCountInList})</span>
                  <span className="text-orange-700 font-semibold">Prioritas Atas</span>
                </div>
              )}
              {showSolvedDivider && (
                <div className="px-3 py-1.5 bg-slate-100/70 backdrop-blur-xs border-y border-slate-200/70 flex items-center justify-between text-[0.66rem] font-bold text-slate-600">
                  <span>Sudah Tersolved ({solvedCountInList})</span>
                </div>
              )}
              <article
                onClick={() => onSelectTicket(ticket.id)}
                className={`group ${expanded ? 'px-4 sm:px-5 py-3.5' : 'px-3.5 py-3'} cursor-pointer transition-all space-y-1.5 ${rowSurfaceClass}`}
              >
                {/* Row 1: Priority/Status Full Badges (Left) aligned horizontally with Date & Time (Right) */}
                <div className="flex items-center justify-between gap-2">
                  <div
                    className={`flex items-center gap-1.5 min-w-0 flex-wrap transition-opacity ${
                      isInboxRead ? 'opacity-55' : ''
                    }`}
                  >
                    {/* Priority Full Badge (Kritis, Tinggi, Normal) */}
                    <span
                      title={`Prioritas: ${pMeta.fullLabel}`}
                      className={`inline-flex items-center justify-center px-1.5 py-0.5 rounded text-[0.6rem] font-extrabold uppercase tracking-wide shrink-0 ${
                        isDarkMatteUnread && ticket.priority === 'normal'
                          ? 'bg-white/20 text-white'
                          : priorityBadgeClass
                      }`}
                    >
                      {priorityLabel}
                    </span>

                    {isUnread && (
                      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[0.58rem] font-sans font-extrabold tracking-wide uppercase bg-white/20 text-white shrink-0 ring-1 ring-white/30">
                        <span className="relative flex h-1.5 w-1.5 shrink-0">
                          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-white opacity-90" />
                          <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-white" />
                        </span>
                        {unreadBadgeLabel}
                      </span>
                    )}
                  </div>

                  {/* Top-Right: Date & Time + Hover Actions */}
                  <div className="flex items-center gap-1 shrink-0">
                    <span
                      title={formatDateTime(
                        isTrash
                          ? ticket.deletedAtMs || ticket.lastMessageAtMs
                          : ticket.lastMessageAtMs
                      )}
                      className={`font-mono-tabular text-[0.65rem] whitespace-nowrap ${
                        isDarkMatteUnread
                          ? `font-bold ${unreadSubtitleTone}`
                          : isInboxRead
                            ? 'text-slate-400/75'
                            : 'text-slate-400'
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
                            className="p-0.5 text-slate-500 hover:text-emerald-700 hover:bg-emerald-50 rounded cursor-pointer"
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
                            className="p-0.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded cursor-pointer"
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
                          className={`p-0.5 opacity-0 group-hover:opacity-100 focus:opacity-100 rounded cursor-pointer transition-opacity ${
                            isDarkMatteUnread
                              ? 'text-white/75 hover:text-white hover:bg-white/15'
                              : 'text-slate-400 hover:text-red-600 hover:bg-red-50'
                          }`}
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      )
                    )}
                  </div>
                </div>

                {/* Row 2: Complete Bold One-Sentence Summary Title (Left) + Stamp Badge right below Timestamp (Right) */}
                <div className="flex items-start justify-between gap-2.5">
                  <p
                    title={ticket.rawText}
                    className={`text-xs leading-snug break-words min-w-0 flex-1 ${
                      isDarkMatteUnread
                        ? 'font-extrabold text-white'
                        : isInboxRead
                          ? 'font-semibold text-slate-400'
                          : 'font-bold text-slate-900'
                    }`}
                  >
                    {summaryTitle}
                  </p>

                  {(isSolved || isNeedInfo) && (
                    <div className={`shrink-0 pt-0.5 ${isInboxRead ? 'opacity-80' : ''}`}>
                      <ValidationStampBadge
                        variant={isSolved ? 'solved' : 'need_info'}
                        size="list"
                        inverted={isDarkMatteUnread}
                      />
                    </div>
                  )}
                </div>

                {/* Row 3 (Expanded full-screen list): Full message on 1 line (cutoff cleanly without wrapping) */}
                {expanded && (() => {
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
                      className={`text-xs truncate leading-relaxed ${
                        isDarkMatteUnread
                          ? `font-medium ${unreadSubtitleTone}`
                          : isInboxRead
                            ? 'text-slate-400/80'
                            : 'text-slate-600'
                      }`}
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
