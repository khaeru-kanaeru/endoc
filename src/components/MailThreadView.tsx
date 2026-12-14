import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Camera,
  CheckCircle2,
  ClipboardCheck,
  History,
  MessageSquarePlus,
  MessageSquareWarning,
  Paperclip,
  Pencil,
  RotateCcw,
  Send,
  Trash2,
} from 'lucide-react';
import { Role, ThreadMessage, Ticket, TicketPriority, ToastType } from '../types/ngflow';
import {
  compressImageFile,
  extractTagsFromText,
  FALLBACK_TAG,
  formatDateTime,
  formatPhaseDateTime,
  groupMessagesIntoRounds,
  PRIORITY_META,
  summarizeComplaintTitle,
} from '../utils/ngflow';
import { MailProgressStepper } from './MailProgressStepper';
import { TicketStatusMarker } from './TicketStatusMarker';
import { ValidationStampBadge } from './ValidationStampBadge';

interface MailThreadViewProps {
  ticket: Ticket;
  messages: ThreadMessage[];
  role: Role;
  defaultSenderName: string;
  photoCache: Record<string, string>;
  submitting: boolean;
  onCloseThread: () => void;
  onEnsurePhoto: (photoId: string) => void;
  onZoomImage: (src: string, caption: string) => void;
  onOpenEngValidationModal?: () => void;
  onSendProdReply?: (payload: {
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
  onMoveToTrash?: (ticket: Ticket) => void;
  onRestoreFromTrash?: (ticket: Ticket) => void;
  onRequestDeleteTicket?: (ticket: Ticket) => void;
  onShowToast: (message: string, type: ToastType) => void;
}

export function MailThreadView({
  ticket,
  messages,
  role,
  defaultSenderName,
  photoCache,
  submitting,
  onCloseThread,
  onEnsurePhoto,
  onZoomImage,
  onOpenEngValidationModal,
  onSendProdReply,
  onMoveToTrash,
  onRestoreFromTrash,
  onRequestDeleteTicket,
  onShowToast,
}: MailThreadViewProps) {
  const [showFollowUpComposer, setShowFollowUpComposer] = useState(false);
  const [editingProdInput, setEditingProdInput] = useState(false);
  const [replyText, setReplyText] = useState('');
  const [senderName, setSenderName] = useState(defaultSenderName);
  const [priority, setPriority] = useState<TicketPriority>(ticket.priority);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [keepExistingProdPhoto, setKeepExistingProdPhoto] = useState(true);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const replyTextareaRef = useRef<HTMLTextAreaElement>(null);

  const rounds = useMemo(() => groupMessagesIntoRounds(ticket, messages), [ticket, messages]);
  const solvedRoundsCount = useMemo(() => rounds.filter((r) => r.isSolved).length, [rounds]);
  const latestRound = rounds[rounds.length - 1] || null;
  const latestProdMessage = useMemo(() => {
    if (!latestRound || latestRound.prodMessages.length === 0) return null;
    return latestRound.prodMessages[latestRound.prodMessages.length - 1];
  }, [latestRound]);

  const latestProdPhotoId = useMemo(() => {
    if (latestProdMessage?.hasPhoto && latestProdMessage.photoId) {
      return latestProdMessage.photoId;
    }
    if (ticket.hasProdPhoto && ticket.prodPhotoId) {
      return ticket.prodPhotoId;
    }
    return '';
  }, [latestProdMessage, ticket.hasProdPhoto, ticket.prodPhotoId]);

  const isSolved = ticket.status === 'solved';
  const hasSentEngAnswerInLatestRound = Boolean(
    latestRound && latestRound.engMessages.length > 0
  );
  const isProdInputLocked =
    isSolved || ticket.status === 'need_info' || hasSentEngAnswerInLatestRound;

  useEffect(() => {
    setReplyText('');
    setPhotoPreview(null);
    setKeepExistingProdPhoto(true);
    setPriority(ticket.priority);
    setShowFollowUpComposer(false);
    setEditingProdInput(false);
    setSenderName(defaultSenderName || ticket.prodPic || '');
  }, [ticket.id, defaultSenderName]);

  useEffect(() => {
    if (isProdInputLocked) {
      setEditingProdInput(false);
    }
  }, [isProdInputLocked]);

  // Lazy-load all photos referenced in any round
  useEffect(() => {
    rounds.forEach((round) => {
      [...round.prodMessages, ...round.engMessages].forEach((m) => {
        if (m.hasPhoto && m.photoId && !photoCache[m.photoId]) {
          onEnsurePhoto(m.photoId);
        }
      });
    });
  }, [rounds, photoCache, onEnsurePhoto]);

  // Clipboard paste for Production reply / edit composer
  useEffect(() => {
    if (role !== 'produksi' || ticket.isDeleted) return;
    const composerVisible =
      ticket.status !== 'solved' ? true : showFollowUpComposer;
    if (!composerVisible) return;

    const handlePaste = async (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (let i = 0; i < items.length; i++) {
        if (items[i].type.startsWith('image/')) {
          const file = items[i].getAsFile();
          if (file) {
            e.preventDefault();
            try {
              const compressed = await compressImageFile(file);
              setPhotoPreview(compressed);
              setKeepExistingProdPhoto(false);
              onShowToast('Foto lampiran berhasil ditempel.', 'success');
            } catch (err) {
              onShowToast(
                err instanceof Error ? err.message : 'Gagal memproses gambar.',
                'error'
              );
            }
          }
          break;
        }
      }
    };

    window.addEventListener('paste', handlePaste);
    return () => window.removeEventListener('paste', handlePaste);
  }, [
    role,
    ticket.status,
    ticket.isDeleted,
    showFollowUpComposer,
    onShowToast,
  ]);

  const handleStartEditProdInput = () => {
    if (isProdInputLocked) return;
    setShowFollowUpComposer(false);
    setEditingProdInput(true);
    setReplyText(latestProdMessage ? latestProdMessage.body : ticket.rawText);
    setSenderName(defaultSenderName || latestProdMessage?.senderName || ticket.prodPic || '');
    setPhotoPreview(null);
    setKeepExistingProdPhoto(Boolean(latestProdPhotoId));
    window.setTimeout(() => replyTextareaRef.current?.focus(), 60);
  };

  const handleCancelEditProdInput = () => {
    setEditingProdInput(false);
    setReplyText('');
    setPhotoPreview(null);
    setKeepExistingProdPhoto(true);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const compressed = await compressImageFile(file);
      setPhotoPreview(compressed);
      setKeepExistingProdPhoto(false);
    } catch (err) {
      onShowToast(err instanceof Error ? err.message : 'Gagal memproses gambar.', 'error');
    }
  };

  const handleSubmitProdReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onSendProdReply) return;
    const cleanBody = replyText.trim();
    const cleanSender = senderName.trim();
    if (!cleanSender) {
      onShowToast('Nama PIC wajib diisi terlebih dahulu.', 'error');
      return;
    }
    if (!cleanBody) {
      onShowToast('Tulis isi pesan atau revisi input terlebih dahulu.', 'error');
      return;
    }

    const mergedTags = Array.from(
      new Set([...ticket.tags.filter((t) => t !== FALLBACK_TAG), ...extractTagsFromText(cleanBody)])
    ).slice(0, 10);

    const isEditableRevision = !isProdInputLocked && editingProdInput;
    const retainExistingPhoto =
      isEditableRevision && !photoPreview && keepExistingProdPhoto && Boolean(latestProdPhotoId);
    const shouldRemovePhoto =
      isEditableRevision && !photoPreview && !keepExistingProdPhoto && Boolean(latestProdPhotoId);

    await onSendProdReply({
      ticketId: ticket.id,
      senderName: cleanSender,
      rawText: isEditableRevision ? cleanBody : ticket.rawText,
      revisionReply: cleanBody,
      priority: isProdInputLocked && !isSolved ? ticket.priority : priority,
      tags: mergedTags.length > 0 ? mergedTags : [FALLBACK_TAG],
      newProdPhotoDataUrl: photoPreview,
      removeProdPhoto: shouldRemovePhoto,
      keepPhotoId: retainExistingPhoto ? latestProdPhotoId : undefined,
      isRevision: isEditableRevision,
    });

    setReplyText('');
    setPhotoPreview(null);
    setKeepExistingProdPhoto(true);
    setShowFollowUpComposer(false);
    setEditingProdInput(false);
  };

  const pMeta = PRIORITY_META[ticket.priority];
  const isTrashed = ticket.isDeleted;
  const summaryTitle = summarizeComplaintTitle(ticket.rawText, ticket.tags[0]);
  const nextRoundNumber = isSolved && !editingProdInput ? rounds.length + 1 : rounds.length;

  const retainedProdPhotoSrc =
    editingProdInput && keepExistingProdPhoto && latestProdPhotoId
      ? photoCache[latestProdPhotoId] || null
      : null;
  const effectiveProdComposerPhotoSrc = photoPreview || retainedProdPhotoSrc;

  return (
    <div className="h-full flex flex-col bg-transparent">
      {/* Top Thread Subject & Action Bar — Frosted Pastel Glass Document Header */}
      <div className="px-4 sm:px-5 pt-3.5 pb-3 sm:pt-4 sm:pb-3.5 bg-white/75 backdrop-blur-md border-b border-white/85 flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          <button
            type="button"
            onClick={onCloseThread}
            className="h-9 px-2.5 sm:px-3 inline-flex items-center gap-1.5 text-xs font-bold text-slate-700 bg-white/85 border border-slate-200/90 rounded-xl hover:bg-white hover:text-slate-900 cursor-pointer shrink-0 shadow-2xs transition-colors"
            title="Kembali ke daftar pesan (Esc)"
            aria-label="Kembali ke daftar pesan (Esc)"
          >
            <ArrowLeft className="w-4 h-4 shrink-0" />
            <span className="hidden sm:inline">Kembali</span>
            <kbd
              aria-hidden="true"
              className="hidden sm:inline-flex items-center px-1.5 py-0.5 text-[0.62rem] font-mono-tabular font-bold text-slate-500 bg-slate-100/90 border border-slate-200/90 rounded-md leading-none select-none"
            >
              Esc
            </kbd>
          </button>

          <div className="min-w-0 flex-1 space-y-1">
            <h1 className="text-sm sm:text-base font-extrabold text-slate-900 leading-snug break-words">
              {summaryTitle}
            </h1>
            <div className="flex items-center gap-1.5 flex-wrap text-xs">
              <span className="font-mono-tabular font-bold text-slate-600 whitespace-nowrap">
                {ticket.assyNo} · {ticket.cctNo}
                {ticket.wpNo
                  ? ` · ${ticket.wpNo.toUpperCase().startsWith('WP') ? ticket.wpNo : `WP ${ticket.wpNo}`}`
                  : ''}
              </span>

              <span className="text-slate-300 select-none">·</span>

              <TicketStatusMarker status={ticket.status} />

              <span className={`font-mono-tabular text-xs font-bold ${pMeta.textClass}`}>
                {pMeta.shortLabel}
              </span>

              {rounds.length > 1 && (
                <span className="font-mono-tabular text-xs font-bold text-slate-500 whitespace-nowrap">
                  · {rounds.length} Masalah ({solvedRoundsCount} Solve)
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0 self-center">
          {!isTrashed && !isSolved && role === 'engineering' && onOpenEngValidationModal && (
            <button
              type="button"
              onClick={onOpenEngValidationModal}
              className="h-9 px-3.5 text-xs sm:text-sm font-bold text-white bg-blue-600/95 rounded-xl hover:bg-blue-700 shadow-xs shadow-blue-500/20 cursor-pointer inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition-all"
            >
              {hasSentEngAnswerInLatestRound ? (
                <>
                  <Pencil className="w-3.5 h-3.5 shrink-0" />
                  <span>Edit / Revisi Jawaban</span>
                </>
              ) : (
                <>
                  <ClipboardCheck className="w-4 h-4 shrink-0" />
                  <span>Input Validasi</span>
                </>
              )}
            </button>
          )}

          {!isTrashed && !isProdInputLocked && role === 'produksi' && (
            <button
              type="button"
              onClick={handleStartEditProdInput}
              className="h-9 px-3 text-xs sm:text-sm font-bold text-orange-900 bg-orange-50/90 border border-orange-300/90 rounded-xl hover:bg-orange-100 cursor-pointer inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition-all"
            >
              <Pencil className="w-3.5 h-3.5 text-orange-700 shrink-0" />
              <span>Edit / Revisi Input</span>
            </button>
          )}

          {!isTrashed && role === 'produksi' && isSolved && (
            <button
              type="button"
              onClick={() => {
                setEditingProdInput(false);
                setReplyText('');
                setPhotoPreview(null);
                setShowFollowUpComposer(true);
                window.setTimeout(() => replyTextareaRef.current?.focus(), 60);
              }}
              className="h-9 px-3.5 text-xs sm:text-sm font-bold text-white bg-orange-500/95 rounded-xl hover:bg-orange-600 shadow-xs shadow-orange-500/20 cursor-pointer inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition-all"
            >
              <MessageSquarePlus className="w-4 h-4 shrink-0" />
              <span>Balas Masalah #{rounds.length + 1}</span>
            </button>
          )}

        </div>
      </div>

      {/* Trash Banner when viewing a deleted message in Kotak Sampah */}
      {isTrashed && (
        <div className="px-5 py-3 bg-rose-50/85 border-b border-rose-200/80 flex items-center justify-between gap-3 flex-wrap shrink-0">
          <div className="flex items-center gap-2 text-xs sm:text-sm font-bold text-rose-900">
            <Trash2 className="w-4 h-4 text-red-600 shrink-0" />
            <span>
              Pesan berada di Kotak Sampah
              {ticket.deletedAtMs ? ` · ${formatPhaseDateTime(ticket.deletedAtMs)}` : ''}
            </span>
          </div>
          <div className="flex items-center gap-2">
            {onRestoreFromTrash && (
              <button
                type="button"
                disabled={submitting}
                onClick={() => onRestoreFromTrash(ticket)}
                className="px-3 py-1.5 text-xs font-bold text-slate-900 bg-white/90 border border-slate-200/90 rounded-xl hover:bg-white cursor-pointer inline-flex items-center gap-1.5 disabled:opacity-50"
              >
                <RotateCcw className="w-3.5 h-3.5 text-emerald-600" />
                Pulihkan Pesan
              </button>
            )}
          </div>
        </div>
      )}

      {/* Main Content + Right Vertical Phase Timeline */}
      <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
        {/* Side-by-Side Rounds Container (Scrollable) */}
        <div className="flex-1 min-w-0 overflow-y-auto p-4 sm:p-5 space-y-5 bg-white/25">
        {rounds.map((round, roundIdx) => {
          const isLatestRoundItem = roundIdx === rounds.length - 1;
          const firstProd = round.prodMessages[0];
          const lastEng = round.engMessages[round.engMessages.length - 1];
          const hasProdRevisions = round.prodMessages.some((m) => Boolean(m.isRevision));
          const hasProdMultipleMsgs = round.prodMessages.length > 1;
          const canEditProdInRound =
            !isTrashed && role === 'produksi' && isLatestRoundItem && !isProdInputLocked;
          const hasEngRevisions = round.engMessages.length > 1;

          return (
            <section key={round.roundNumber} className="glass-card rounded-2xl overflow-hidden">
              {/* Multi-Round Header Strip */}
              {rounds.length > 1 && (
                <div className="px-4 py-2 bg-white/65 border-b border-white/80 flex items-center justify-between gap-2 text-xs">
                  <span className="font-mono-tabular font-extrabold text-slate-800">
                    Putaran Masalah #{round.roundNumber}
                  </span>
                  <span
                    className={`font-bold ${
                      round.isSolved ? 'text-emerald-700' : 'text-orange-700'
                    }`}
                  >
                    {round.isSolved ? `Solved #${round.roundNumber}` : 'Menunggu Validasi'}
                  </span>
                </div>
              )}

              {/* SIDE-BY-SIDE PRODUKSI (LEFT) vs ENGINEERING (RIGHT) */}
              <div
                className={`grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-slate-200/70 items-stretch ${
                  rounds.length === 1
                    ? 'min-h-[380px] lg:min-h-[460px]'
                    : 'min-h-[280px] lg:min-h-[340px]'
                }`}
              >
                {/* LEFT COLUMN: PRODUKSI PASTEL PEACH GLASS */}
                <div className="flex flex-col bg-orange-50/25 min-h-full border-t-2 border-t-orange-400">
                  <div className="px-4 h-11 bg-orange-50/60 border-b border-orange-200/60 flex items-center justify-between gap-2 shrink-0">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="text-xs font-extrabold text-orange-950 truncate">
                        Produksi · Keluhan #{round.roundNumber}
                      </span>
                      {hasProdMultipleMsgs && (
                        <span className="px-2 py-0.5 text-[0.65rem] font-extrabold bg-orange-200/80 text-orange-950 rounded-md shrink-0">
                          {hasProdRevisions
                            ? `${round.prodMessages.length} Versi (Ada Revisi)`
                            : `${round.prodMessages.length} Pesan (Ada Klarifikasi)`}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {canEditProdInRound && (
                        <button
                          type="button"
                          onClick={handleStartEditProdInput}
                          className="px-2.5 py-1 text-[0.7rem] font-bold text-orange-900 bg-white/90 border border-orange-200/90 rounded-lg hover:bg-white cursor-pointer inline-flex items-center gap-1 shadow-2xs"
                        >
                          <Pencil className="w-3 h-3 text-orange-600" />
                          <span>Edit Input</span>
                        </button>
                      )}
                      {firstProd && (
                        <span className="font-mono-tabular text-[0.7rem] font-semibold text-orange-800/80">
                          {formatDateTime(firstProd.sentAtMs)}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="p-4 sm:p-5 space-y-3.5 flex-1 flex flex-col">
                    {round.prodMessages.map((msg, idx) => {
                      const photoSrc =
                        msg.hasPhoto && msg.photoId ? photoCache[msg.photoId] : null;
                      const isLatestProdMsg = idx === round.prodMessages.length - 1;
                      const revisionBadgeText = !hasProdMultipleMsgs
                        ? null
                        : !hasProdRevisions
                          ? idx === 0
                            ? 'Keluhan Awal'
                            : 'Balasan / Klarifikasi'
                          : msg.isRevision
                            ? isLatestProdMsg
                              ? 'Setelah Revisi'
                              : 'Revisi Input'
                            : idx === 0 && round.prodMessages[1]?.isRevision
                              ? round.prodMessages.filter((m) => m.isRevision).length > 1
                                ? 'Sebelum Revisi #1'
                                : 'Sebelum Revisi'
                              : idx === 0
                                ? 'Keluhan Awal'
                                : 'Balasan / Klarifikasi';

                      return (
                        <div
                          key={msg.id}
                          className={
                            hasProdMultipleMsgs
                              ? isLatestProdMsg
                                ? 'p-3.5 rounded-xl bg-white/95 border-2 border-orange-300/90 shadow-xs space-y-2.5'
                                : 'p-3.5 rounded-xl bg-white/60 border border-orange-200/75 space-y-2 opacity-85'
                              : 'space-y-2.5'
                          }
                        >
                          <div className="flex items-center justify-between gap-2 flex-wrap text-xs">
                            <span className="font-bold text-slate-900 inline-flex items-center gap-1.5 flex-wrap">
                              {revisionBadgeText && (
                                <span
                                  className={`px-2 py-0.5 text-[0.68rem] font-extrabold rounded-md inline-flex items-center gap-1 ${
                                    isLatestProdMsg
                                      ? 'bg-orange-600 text-white'
                                      : 'bg-slate-200 text-slate-700'
                                  }`}
                                >
                                  {!isLatestProdMsg && <History className="w-3 h-3" />}
                                  {revisionBadgeText}
                                </span>
                              )}
                              <span>{msg.senderName}</span>
                            </span>
                            <span className="font-mono-tabular text-[0.7rem] text-slate-500">
                              {formatDateTime(msg.sentAtMs)}
                            </span>
                          </div>

                          <p className="text-sm text-slate-800 whitespace-pre-wrap leading-relaxed break-words">
                            {msg.body}
                          </p>

                          {msg.hasPhoto &&
                            (photoSrc ? (
                              <div className="space-y-1">
                                <img
                                  src={photoSrc}
                                  referrerPolicy="no-referrer"
                                  alt={`Lampiran Produksi ${ticket.assyNo}`}
                                  onClick={() =>
                                    onZoomImage(
                                      photoSrc,
                                      `Lampiran Produksi #${round.roundNumber}${
                                        revisionBadgeText ? ` (${revisionBadgeText})` : ''
                                      } · ${ticket.assyNo}`
                                    )
                                  }
                                  className="max-w-full max-h-[210px] object-contain rounded-xl border border-white/90 shadow-xs cursor-zoom-in bg-slate-950"
                                />
                                <div className="inline-flex items-center gap-1 text-[0.7rem] font-semibold text-slate-500">
                                  <Paperclip className="w-3 h-3" />
                                  Lampiran bukti (klik untuk perbesar)
                                </div>
                              </div>
                            ) : (
                              <div className="text-xs text-slate-400">Memuat lampiran foto...</div>
                            ))}
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* RIGHT COLUMN: ENGINEERING PASTEL SKY GLASS */}
                <div className="flex flex-col bg-sky-50/25 min-h-full border-t-2 border-t-blue-400">
                  <div className="px-4 h-11 bg-sky-50/60 border-b border-blue-200/60 flex items-center justify-between gap-2 shrink-0">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="text-xs font-extrabold text-blue-950 truncate">
                        Engineering ·{' '}
                        {round.isSolved
                          ? `Solusi #${round.roundNumber}`
                          : `Validasi #${round.roundNumber}`}
                      </span>
                      {hasEngRevisions && (
                        <span className="px-2 py-0.5 text-[0.65rem] font-extrabold bg-blue-200/80 text-blue-950 rounded-md shrink-0">
                          {round.engMessages.length} Versi (Ada Revisi)
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {!isTrashed &&
                        role === 'engineering' &&
                        isLatestRoundItem &&
                        round.engMessages.length > 0 &&
                        onOpenEngValidationModal && (
                          <button
                            type="button"
                            onClick={onOpenEngValidationModal}
                            className="px-2.5 py-1 text-[0.7rem] font-bold text-blue-900 bg-white/90 border border-blue-200/90 rounded-lg hover:bg-white cursor-pointer inline-flex items-center gap-1 shadow-2xs"
                          >
                            <Pencil className="w-3 h-3 text-blue-600" />
                            <span>Edit Jawaban</span>
                          </button>
                        )}
                      {lastEng && (
                        <span className="font-mono-tabular text-[0.7rem] font-semibold text-blue-800/80">
                          {formatDateTime(lastEng.sentAtMs)}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="p-4 sm:p-5 space-y-3.5 flex-1 flex flex-col">
                    {round.engMessages.length === 0 ? (
                      <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-3 rounded-xl border border-dashed border-blue-200/80 card-backdrop-blue">
                        <div className="space-y-1">
                          <p className="text-xs font-bold text-blue-700">
                            Status · Menunggu Validasi
                          </p>
                          <p className="text-xs font-bold text-slate-800">
                            Belum Ada Respons Engineering
                          </p>
                          <p className="text-[0.72rem] text-slate-500 max-w-[260px] leading-relaxed">
                            {role === 'engineering'
                              ? 'Klik Input Validasi untuk mengirim solusi teknis atau meminta klarifikasi ke Produksi.'
                              : 'Pesan sudah masuk ke Kotak Masuk Engineering dan menunggu tindakan.'}
                          </p>
                        </div>
                        {!isTrashed && role === 'engineering' && onOpenEngValidationModal && (
                          <button
                            type="button"
                            onClick={onOpenEngValidationModal}
                            className="px-3.5 py-1.5 text-xs font-bold text-white bg-blue-600/95 rounded-xl hover:bg-blue-700 shadow-xs shadow-blue-500/20 cursor-pointer inline-flex items-center gap-1.5 transition-all"
                          >
                            <ClipboardCheck className="w-3.5 h-3.5" />
                            Input Validasi
                          </button>
                        )}
                      </div>
                    ) : (
                      round.engMessages.map((msg, idx) => {
                        const photoSrc =
                          msg.hasPhoto && msg.photoId ? photoCache[msg.photoId] : null;
                        const isNeedInfoMsg = msg.kind === 'need_info';
                        const isSolMsg = msg.kind === 'solution';
                        const isLatestEngMsg = idx === round.engMessages.length - 1;
                        const revisionBadgeText = hasEngRevisions
                          ? isLatestEngMsg
                            ? 'Setelah Revisi'
                            : round.engMessages.length === 2
                              ? 'Sebelum Revisi'
                              : `Sebelum Revisi #${idx + 1}`
                          : null;

                        return (
                          <div
                            key={msg.id}
                            className={
                              hasEngRevisions
                                ? isLatestEngMsg
                                  ? 'p-3.5 rounded-xl bg-white/95 border-2 border-blue-300/90 shadow-xs space-y-2.5'
                                  : 'p-3.5 rounded-xl bg-white/60 border border-blue-200/75 space-y-2 opacity-85'
                                : 'space-y-2.5'
                            }
                          >
                            <div className="flex items-center justify-between gap-2 flex-wrap text-xs">
                              <span className="font-bold text-slate-900 inline-flex items-center gap-1.5 flex-wrap">
                                {revisionBadgeText && (
                                  <span
                                    className={`px-2 py-0.5 text-[0.68rem] font-extrabold rounded-md inline-flex items-center gap-1 ${
                                      isLatestEngMsg
                                        ? 'bg-blue-600 text-white'
                                        : 'bg-slate-200 text-slate-700'
                                    }`}
                                  >
                                    {!isLatestEngMsg && <History className="w-3 h-3" />}
                                    {revisionBadgeText}
                                  </span>
                                )}
                                {isSolMsg && (
                                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                                )}
                                {isNeedInfoMsg && (
                                  <MessageSquareWarning className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                                )}
                                <span>{msg.senderName}</span>
                                <span
                                  className={`font-semibold ${
                                    isSolMsg
                                      ? 'text-emerald-700'
                                      : isNeedInfoMsg
                                        ? 'text-amber-700'
                                        : 'text-blue-700'
                                  }`}
                                >
                                  · {isSolMsg ? 'Solusi Final' : 'Permintaan Info'}
                                </span>
                              </span>
                              <span className="font-mono-tabular text-[0.7rem] text-slate-500 shrink-0">
                                {formatDateTime(msg.sentAtMs)}
                              </span>
                            </div>

                            {(() => {
                              const isLongEngBody =
                                msg.body.length > 280 || msg.body.split('\n').length > 6;

                              return (
                                <div className="relative">
                                  <p className="relative z-10 text-sm text-slate-900 whitespace-pre-wrap leading-relaxed break-words">
                                    {msg.body}
                                  </p>
                                  <div
                                    aria-hidden="true"
                                    className={
                                      isLongEngBody
                                        ? 'pointer-events-none absolute inset-x-0 bottom-5 z-0 flex items-end justify-center px-4'
                                        : 'pointer-events-none pt-6 pb-5 px-4 flex items-center justify-center'
                                    }
                                  >
                                    <ValidationStampBadge
                                      variant={isSolMsg ? 'solved' : 'need_info'}
                                      size="stamp"
                                    />
                                  </div>
                                </div>
                              );
                            })()}

                            {msg.hasPhoto &&
                              (photoSrc ? (
                                <div className="space-y-1">
                                  <img
                                    src={photoSrc}
                                    referrerPolicy="no-referrer"
                                    alt={`Lampiran Engineering ${ticket.assyNo}`}
                                    onClick={() =>
                                      onZoomImage(
                                        photoSrc,
                                        `Lampiran Engineering #${round.roundNumber}${
                                          revisionBadgeText ? ` (${revisionBadgeText})` : ''
                                        } · ${ticket.assyNo}`
                                      )
                                    }
                                    className="max-w-full max-h-[210px] object-contain rounded-xl border border-white/90 shadow-xs cursor-zoom-in bg-slate-950"
                                  />
                                  <div className="inline-flex items-center gap-1 text-[0.7rem] font-semibold text-slate-500">
                                    <Paperclip className="w-3 h-3" />
                                    Lampiran solusi (klik untuk perbesar)
                                  </div>
                                </div>
                              ) : (
                                <div className="text-xs text-slate-400">
                                  Memuat lampiran foto...
                                </div>
                              ))}
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              </div>
            </section>
          );
        })}

        {/* PRODUKSI INLINE EDIT / REPLY / FOLLOW-UP COMPOSER */}
        {!isTrashed &&
          role === 'produksi' &&
          (!isSolved || showFollowUpComposer) &&
          onSendProdReply && (
            <form
              onSubmit={handleSubmitProdReply}
              className="glass-card border-t-2 border-t-orange-400 rounded-2xl overflow-hidden"
            >
              <div className="px-4 py-2.5 bg-orange-50/60 border-b border-orange-200/60 flex items-center justify-between gap-2 flex-wrap">
                <span className="text-xs font-extrabold text-orange-950">
                  {editingProdInput
                    ? `Edit / Revisi Input Produksi · Masalah #${rounds.length} (Versi Sebelum & Setelah Revisi Akan Ditampilkan)`
                    : isSolved
                      ? `Kirim Balasan / Masalah #${nextRoundNumber} (Lanjutan dari Solusi #${rounds.length})`
                      : ticket.status === 'need_info' || hasSentEngAnswerInLatestRound
                        ? `Pesan Lanjutan · Balas Masalah / Isi Klarifikasi (Masalah #${rounds.length})`
                        : `Tambah Catatan / Revisi untuk Masalah #${rounds.length}`}
                </span>
                <div className="flex items-center gap-2">
                  <label htmlFor="prodReplyPic" className="text-xs font-bold text-slate-700">
                    PIC <span className="text-red-600">*</span>
                  </label>
                  <input
                    id="prodReplyPic"
                    type="text"
                    value={senderName}
                    onChange={(e) => setSenderName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        replyTextareaRef.current?.focus();
                      }
                    }}
                    maxLength={80}
                    required
                    className="w-36 sm:w-40 px-2.5 py-1 text-xs font-semibold border border-white/90 rounded-lg bg-white/85 text-slate-900 focus:outline-none focus:bg-white focus:border-orange-500"
                  />
                  <span className="hidden sm:inline-flex items-center gap-1 text-[0.65rem] font-medium text-slate-500">
                    <kbd className="px-1 py-0.5 font-mono-tabular font-semibold text-slate-600 bg-white/90 border border-orange-200/80 rounded leading-none">
                      Enter ↵
                    </kbd>
                    <span>Lanjut</span>
                  </span>
                </div>
              </div>

              <div className="p-4 space-y-3">
                {!isSolved && (ticket.status === 'need_info' || hasSentEngAnswerInLatestRound) && (
                  <div className="px-3 py-2 rounded-xl bg-amber-50/80 border border-amber-200/80 text-xs font-medium text-amber-950 flex items-center gap-2">
                    <MessageSquareWarning className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                    <span>
                      Input keluhan awal tidak dapat diedit karena sudah direspons Engineering. Kirim pesan lanjutan di bawah untuk balas masalah atau isi klarifikasi.
                    </span>
                  </div>
                )}

                {editingProdInput && latestProdMessage && (
                  <div className="p-3 bg-orange-50/60 border border-orange-200/80 rounded-xl text-xs space-y-1">
                    <div className="font-extrabold text-orange-900 inline-flex items-center gap-1">
                      <History className="w-3.5 h-3.5 text-orange-700" />
                      Teks Sebelum Revisi ({latestProdMessage.senderName})
                    </div>
                    <p className="text-slate-600 line-clamp-2 whitespace-pre-wrap">
                      {latestProdMessage.body}
                    </p>
                  </div>
                )}

                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[0.68rem] font-bold text-slate-700">
                      Isi Pesan / Klarifikasi <span className="text-red-600">*</span>
                    </span>
                    <span className="inline-flex items-center gap-1 text-[0.65rem] font-medium text-slate-400">
                      <kbd className="px-1 py-0.5 font-mono-tabular font-semibold text-slate-500 bg-slate-100 border border-slate-200 rounded leading-none">
                        Ctrl+Enter
                      </kbd>
                      <span>Kirim</span>
                    </span>
                  </div>
                  <textarea
                    ref={replyTextareaRef}
                    rows={3}
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    onKeyDown={(e) => {
                      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                        e.preventDefault();
                        e.currentTarget.form?.requestSubmit();
                      }
                    }}
                    maxLength={1500}
                    required
                    className="w-full px-3 py-2 text-sm border border-slate-200/90 rounded-xl bg-white/85 text-slate-900 leading-relaxed focus:outline-none focus:bg-white focus:border-orange-500"
                  />
                </div>

                {effectiveProdComposerPhotoSrc && (
                  <div className="relative inline-block border border-slate-300 rounded-xl overflow-hidden bg-slate-950">
                    <img
                      src={effectiveProdComposerPhotoSrc}
                      alt="Preview lampiran Produksi"
                      referrerPolicy="no-referrer"
                      className="block max-h-[110px] max-w-full object-contain"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        setPhotoPreview(null);
                        setKeepExistingProdPhoto(false);
                      }}
                      className="absolute top-1 right-1 bg-slate-900/90 text-white w-5 h-5 rounded-full text-xs cursor-pointer flex items-center justify-center hover:bg-red-600"
                    >
                      &times;
                    </button>
                  </div>
                )}

                <div className="flex items-center justify-between gap-2 flex-wrap pt-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white/85 border border-slate-200/90 rounded-xl hover:bg-white cursor-pointer inline-flex items-center gap-1.5"
                    >
                      <Camera className="w-3.5 h-3.5 text-slate-500" />
                      <span>
                        {effectiveProdComposerPhotoSrc
                          ? 'Ganti Foto (Ctrl+V)'
                          : 'Lampiran Foto (Ctrl+V)'}
                      </span>
                    </button>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/*"
                      onChange={handleFileChange}
                      className="hidden"
                    />

                    {(!isProdInputLocked || isSolved) && (
                      <div className="flex items-center gap-0.5 p-0.5 bg-white/70 border border-slate-200/80 rounded-xl">
                        {(['critical', 'high', 'normal'] as TicketPriority[]).map((p) => (
                          <button
                            key={p}
                            type="button"
                            onClick={() => setPriority(p)}
                            className={`px-2 py-1 text-[0.7rem] font-bold rounded-lg cursor-pointer ${
                              priority === p
                                ? p === 'critical'
                                  ? 'bg-red-600 text-white'
                                  : p === 'high'
                                    ? 'bg-amber-600 text-white'
                                    : 'bg-slate-900 text-white'
                                : 'text-slate-600 hover:bg-white'
                            }`}
                          >
                            {PRIORITY_META[p].shortLabel}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    {(isSolved || editingProdInput) && (
                      <button
                        type="button"
                        onClick={() => {
                          if (editingProdInput) {
                            handleCancelEditProdInput();
                          } else {
                            setShowFollowUpComposer(false);
                          }
                        }}
                        className="px-3 py-1.5 text-xs font-semibold text-slate-600 bg-white/85 border border-slate-200/90 rounded-xl hover:bg-white cursor-pointer"
                      >
                        Batal
                      </button>
                    )}
                    <button
                      type="submit"
                      disabled={submitting || !replyText.trim() || !senderName.trim()}
                      className="px-4 py-1.5 text-xs font-bold text-white bg-orange-500/95 rounded-xl hover:bg-orange-600 disabled:opacity-50 cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap shadow-xs shadow-orange-500/20"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>
                        {submitting
                          ? 'Mengirim...'
                          : editingProdInput
                            ? 'Simpan Revisi Input'
                            : isSolved
                              ? `Kirim Masalah #${nextRoundNumber}`
                              : ticket.status === 'need_info' || hasSentEngAnswerInLatestRound
                                ? 'Kirim Balasan / Klarifikasi'
                                : 'Kirim Catatan / Revisi'}
                      </span>
                    </button>
                  </div>
                </div>
              </div>
            </form>
          )}

        {/* SOLVED RECEIPT FOOTER FOR PRODUKSI (when follow-up composer collapsed) */}
        {!isTrashed && role === 'produksi' && isSolved && !showFollowUpComposer && (
          <div className="bg-emerald-50/75 backdrop-blur-xs border border-emerald-200/80 rounded-2xl px-4 py-3 flex items-center justify-between gap-3 flex-wrap">
            <div className="flex items-center gap-2 text-xs sm:text-sm font-bold text-emerald-900">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>
                Solusi #{rounds.length} diterima
                {ticket.prodReceivedAtMs
                  ? ` · ${formatPhaseDateTime(ticket.prodReceivedAtMs)}`
                  : ''}
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                setEditingProdInput(false);
                setReplyText('');
                setPhotoPreview(null);
                setShowFollowUpComposer(true);
                window.setTimeout(() => replyTextareaRef.current?.focus(), 60);
              }}
              className="px-3 py-1.5 text-xs font-bold text-orange-800 bg-white/90 border border-orange-200/90 rounded-xl hover:bg-orange-50 cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <MessageSquarePlus className="w-3.5 h-3.5" />
              Masih Ada Masalah? Balas Masalah #{rounds.length + 1}
            </button>
          </div>
        )}

        {/* BOTTOM MESSAGE DELETE ACTION BAR (far from top-right Close button) */}
        {!isTrashed && onMoveToTrash && (
          <div className="pt-4 mt-2 border-t border-slate-200/70 flex items-center justify-between gap-3 flex-wrap">
            <span className="text-xs text-slate-500">
              Pesan yang dihapus akan dipindahkan ke Kotak Sampah terlebih dahulu.
            </span>
            <button
              type="button"
              onClick={() => onMoveToTrash(ticket)}
              disabled={submitting}
              className="px-3.5 py-2 text-xs font-bold text-red-700 bg-white/85 border border-red-200/90 rounded-xl hover:bg-red-50 hover:border-red-300 cursor-pointer inline-flex items-center gap-1.5 transition-colors disabled:opacity-50"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Hapus Pesan</span>
            </button>
          </div>
        )}

        {isTrashed && onRequestDeleteTicket && (
          <div className="pt-4 mt-2 border-t border-red-200/80 flex items-center justify-between gap-3 flex-wrap">
            <span className="text-xs text-red-800">
              Penghapusan permanen akan menghilangkan pesan ini dari Kotak Sampah.
            </span>
            <button
              type="button"
              onClick={() => onRequestDeleteTicket(ticket)}
              disabled={submitting}
              className="px-3.5 py-2 text-xs font-bold text-white bg-red-600 rounded-xl hover:bg-red-700 cursor-pointer inline-flex items-center gap-1.5 transition-colors disabled:opacity-50"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Hapus Permanen</span>
            </button>
          </div>
        )}
        </div>

        {/* Right Side Vertical Phase Timeline (Fase Waktu Vertikal) */}
        <aside className="w-full lg:w-[138px] xl:w-[148px] lg:h-full shrink-0 border-t lg:border-t-0 lg:border-l border-white/80 bg-white/50 flex flex-col overflow-y-auto">
          <MailProgressStepper ticket={ticket} messages={messages} variant="vertical" />
        </aside>
      </div>
    </div>
  );
}
