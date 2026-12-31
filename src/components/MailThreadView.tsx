import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Copy,
  FileText,
  History,
  MessageSquarePlus,
  MessageSquareWarning,
  Paperclip,
  Pencil,
  RotateCcw,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import {
  EngSectionId,
  PicEngUser,
  Role,
  SectionPicAssignmentMap,
  SlaConfig,
  ThreadMessage,
  Ticket,
  TicketPriority,
  ToastType,
} from '../types/ngflow';
import {
  compressImageFile,
  DOC_TYPE_META,
  extractTagsFromText,
  FALLBACK_TAG,
  formatAssyCctWpSummary,
  formatDateTime,
  formatPhaseDateTime,
  getMessagePhotoIds,
  getTicketDisplayRegNo,
  getTicketDocType,
  getTicketEngPhotoIds,
  getTicketProdPhotoIds,
  groupMessagesIntoRounds,
  MAX_PHOTOS_PER_ENTRY,
  parseCctItems,
  PRIORITY_META,
  summarizeComplaintTitle,
} from '../utils/ngflow';
import { evaluateTicketSla } from '../utils/slaAndExport';
import { MailProgressStepper } from './MailProgressStepper';
import { PhotoCaptureControls } from './PhotoCaptureControls';
import { PicSectionRemarksCard } from './PicSectionRemarksCard';
import { SectionFilterSelector } from './SectionFilterSelector';
import { TicketAuditTimeline } from './TicketAuditTimeline';
import { TicketStatusMarker } from './TicketStatusMarker';
import { ValidationStampBadge } from './ValidationStampBadge';

interface MailThreadViewProps {
  ticket: Ticket;
  messages: ThreadMessage[];
  role: Role;
  defaultSenderName: string;
  photoCache: Record<string, string>;
  submitting: boolean;
  floatingModal?: boolean;
  slaConfig?: SlaConfig;
  nowMs?: number;
  picUsers?: PicEngUser[];
  onCloseThread: () => void;
  onEnsurePhoto: (photoId: string) => void;
  onZoomImage: (src: string, caption: string) => void;
  onOpenEngValidationModal?: () => void;
  onOpenEnderModal?: (ticket: Ticket) => void;
  onSaveAffectedSections?: (
    ticket: Ticket,
    selectedSections: EngSectionId[],
    adminPicName: string,
    sectionPicAssignments?: SectionPicAssignmentMap
  ) => Promise<void>;
  onSendProdReply?: (payload: {
    ticketId: string;
    senderName: string;
    rawText: string;
    revisionReply: string;
    priority: TicketPriority;
    tags: string[];
    newProdPhotoDataUrl: string | null;
    newProdPhotoDataUrls?: string[];
    removeProdPhoto: boolean;
    keepPhotoId?: string;
    keepPhotoIds?: string[];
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
  floatingModal = false,
  slaConfig,
  nowMs,
  picUsers,
  onCloseThread,
  onEnsurePhoto,
  onZoomImage,
  onOpenEngValidationModal,
  onOpenEnderModal,
  onSaveAffectedSections,
  onSendProdReply,
  onMoveToTrash,
  onRestoreFromTrash,
  onRequestDeleteTicket,
  onShowToast,
}: MailThreadViewProps) {
  const [showFollowUpComposer, setShowFollowUpComposer] = useState(false);
  const [showProdInfoComposer, setShowProdInfoComposer] = useState(
    ticket.status === 'need_info'
  );
  const [editingProdInput, setEditingProdInput] = useState(false);
  const [replyText, setReplyText] = useState('');
  const [senderName, setSenderName] = useState(defaultSenderName || ticket.prodPic || '');
  const [priority, setPriority] = useState<TicketPriority>(ticket.priority);
  const [newProdPhotos, setNewProdPhotos] = useState<string[]>([]);
  const [keptProdPhotoIds, setKeptProdPhotoIds] = useState<string[]>([]);
  const [copiedCct, setCopiedCct] = useState(false);

  const replyTextareaRef = useRef<HTMLTextAreaElement>(null);
  const totalProdComposerPhotosRef = useRef(0);

  const rounds = useMemo(() => groupMessagesIntoRounds(ticket, messages), [ticket, messages]);
  const solvedRoundsCount = useMemo(() => rounds.filter((r) => r.isSolved).length, [rounds]);
  const latestRound = rounds[rounds.length - 1] || null;
  const latestProdMessage = useMemo(() => {
    if (!latestRound || latestRound.prodMessages.length === 0) return null;
    return latestRound.prodMessages[latestRound.prodMessages.length - 1];
  }, [latestRound]);

  const latestProdPhotoIds = useMemo(() => {
    if (latestProdMessage) {
      const msgIds = getMessagePhotoIds(latestProdMessage);
      if (msgIds.length > 0) return msgIds;
    }
    return getTicketProdPhotoIds(ticket);
  }, [latestProdMessage, ticket]);

  const parsedCctItems = useMemo(() => parseCctItems(ticket.cctNo), [ticket.cctNo]);

  const isSolved = ticket.status === 'solved';
  const hasSentEngAnswerInLatestRound = Boolean(
    latestRound && latestRound.engMessages.length > 0
  );
  const isProdInputLocked =
    isSolved || ticket.status === 'need_info' || hasSentEngAnswerInLatestRound;

  const totalProdComposerPhotos = keptProdPhotoIds.length + newProdPhotos.length;
  totalProdComposerPhotosRef.current = totalProdComposerPhotos;

  const appendProdComposerPhotos = (incoming: string[]) => {
    if (incoming.length === 0) return;
    const remaining = Math.max(0, MAX_PHOTOS_PER_ENTRY - totalProdComposerPhotosRef.current);
    if (remaining === 0) {
      onShowToast(`Maksimal ${MAX_PHOTOS_PER_ENTRY} foto lampiran per pesan.`, 'warning');
      return;
    }
    const accepted = incoming.slice(0, remaining);
    setNewProdPhotos((prev) => [...prev, ...accepted]);
    if (incoming.length > remaining) {
      onShowToast(
        `Hanya ${remaining} foto ditambahkan (maksimal ${MAX_PHOTOS_PER_ENTRY} foto per pesan).`,
        'warning'
      );
    }
  };

  const handleCopyCct = async () => {
    const raw = (ticket.cctNo || '').trim();
    if (!raw) return;
    try {
      await navigator.clipboard.writeText(raw);
      setCopiedCct(true);
      onShowToast('Daftar No. CCT / No. Ujung / Posisi disalin.', 'success');
      window.setTimeout(() => setCopiedCct(false), 1800);
    } catch {
      onShowToast('Gagal menyalin ke clipboard.', 'error');
    }
  };

  useEffect(() => {
    setReplyText('');
    setNewProdPhotos([]);
    setKeptProdPhotoIds([]);
    setCopiedCct(false);
    setPriority(ticket.priority);
    setShowFollowUpComposer(false);
    setShowProdInfoComposer(ticket.status === 'need_info');
    setEditingProdInput(false);
    setSenderName(defaultSenderName || ticket.prodPic || '');
  }, [ticket.id]);

  useEffect(() => {
    if (!defaultSenderName) return;
    setSenderName((prev) => (prev.trim() ? prev : defaultSenderName));
  }, [defaultSenderName]);

  useEffect(() => {
    if (ticket.status === 'need_info') {
      setShowProdInfoComposer(true);
    }
  }, [ticket.status]);

  useEffect(() => {
    if (isProdInputLocked) {
      setEditingProdInput(false);
    }
  }, [isProdInputLocked]);

  // Lazy-load all photos referenced in any round or ticket record
  useEffect(() => {
    const ids = new Set<string>([
      ...getTicketProdPhotoIds(ticket),
      ...getTicketEngPhotoIds(ticket),
    ]);
    rounds.forEach((round) => {
      [...round.prodMessages, ...round.engMessages].forEach((m) => {
        getMessagePhotoIds(m).forEach((pid) => ids.add(pid));
      });
    });
    ids.forEach((pid) => {
      if (!(pid in photoCache)) {
        onEnsurePhoto(pid);
      }
    });
  }, [ticket, rounds, photoCache, onEnsurePhoto]);

  // Clipboard paste for Production reply / edit composer
  useEffect(() => {
    if (role !== 'produksi' || ticket.isDeleted) return;
    const composerVisible =
      ticket.status !== 'solved'
        ? showProdInfoComposer || editingProdInput
        : showFollowUpComposer;
    if (!composerVisible) return;

    const handlePaste = async (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (let i = 0; i < items.length; i++) {
        if (items[i].type.startsWith('image/')) {
          const file = items[i].getAsFile();
          if (file) {
            e.preventDefault();
            if (totalProdComposerPhotosRef.current >= MAX_PHOTOS_PER_ENTRY) {
              onShowToast(`Maksimal ${MAX_PHOTOS_PER_ENTRY} foto lampiran per pesan.`, 'warning');
              break;
            }
            try {
              const compressed = await compressImageFile(file);
              setNewProdPhotos((prev) => [...prev, compressed]);
              onShowToast('Foto lampiran berhasil ditambahkan.', 'success');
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
    showProdInfoComposer,
    editingProdInput,
    showFollowUpComposer,
    onShowToast,
  ]);

  const handleStartEditProdInput = () => {
    if (isProdInputLocked) return;
    setShowFollowUpComposer(false);
    setShowProdInfoComposer(false);
    setEditingProdInput(true);
    setReplyText(latestProdMessage ? latestProdMessage.body : ticket.rawText);
    setSenderName(defaultSenderName || latestProdMessage?.senderName || ticket.prodPic || '');
    setNewProdPhotos([]);
    setKeptProdPhotoIds(latestProdPhotoIds);
    window.setTimeout(() => replyTextareaRef.current?.focus(), 60);
  };

  const handleOpenProdInfoComposer = () => {
    setEditingProdInput(false);
    setShowFollowUpComposer(false);
    setShowProdInfoComposer(true);
    setReplyText('');
    setSenderName((prev) => prev.trim() || defaultSenderName || ticket.prodPic || '');
    setNewProdPhotos([]);
    setKeptProdPhotoIds([]);
    window.setTimeout(() => replyTextareaRef.current?.focus(), 60);
  };

  const handleCancelEditProdInput = () => {
    setEditingProdInput(false);
    setShowProdInfoComposer(false);
    setReplyText('');
    setPriority(ticket.priority);
    setNewProdPhotos([]);
    setKeptProdPhotoIds([]);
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

    const ticketDocType = getTicketDocType(ticket);
    const extractedReplyTags = extractTagsFromText(cleanBody, ticket.prodDept, ticketDocType).filter(
      (t) => t !== FALLBACK_TAG
    );
    const mergedTags = Array.from(
      new Set([
        ...ticket.tags.filter((t) => t !== FALLBACK_TAG),
        ...extractedReplyTags,
      ])
    ).slice(0, 10);

    const isEditableRevision = !isProdInputLocked && editingProdInput;
    const effectiveKeptIds = isEditableRevision ? keptProdPhotoIds : [];
    const shouldRemovePhoto =
      isEditableRevision &&
      newProdPhotos.length === 0 &&
      effectiveKeptIds.length === 0 &&
      latestProdPhotoIds.length > 0;

    await onSendProdReply({
      ticketId: ticket.id,
      senderName: cleanSender,
      rawText: isEditableRevision ? cleanBody : ticket.rawText,
      revisionReply: cleanBody,
      priority: isProdInputLocked && !isSolved ? ticket.priority : priority,
      tags: mergedTags.length > 0 ? mergedTags : [FALLBACK_TAG],
      newProdPhotoDataUrl: newProdPhotos[0] || null,
      newProdPhotoDataUrls: newProdPhotos,
      removeProdPhoto: shouldRemovePhoto,
      keepPhotoId: effectiveKeptIds[0],
      keepPhotoIds: effectiveKeptIds,
      isRevision: isEditableRevision,
    });

    setReplyText('');
    setNewProdPhotos([]);
    setKeptProdPhotoIds([]);
    setShowFollowUpComposer(false);
    setShowProdInfoComposer(false);
    setEditingProdInput(false);
  };

  const pMeta = PRIORITY_META[ticket.priority];
  const isTrashed = ticket.isDeleted;
  const summaryTitle = summarizeComplaintTitle(ticket.rawText, ticket.tags[0]);
  const nextRoundNumber = isSolved && !editingProdInput ? rounds.length + 1 : rounds.length;
  const isAwaitingEngAfterClarification =
    !isTrashed &&
    !isSolved &&
    role === 'engineering' &&
    hasSentEngAnswerInLatestRound &&
    ticket.status !== 'need_info' &&
    ticket.lastSenderRole === 'produksi';
  const showEngInputValidasiPrimary =
    !hasSentEngAnswerInLatestRound || isAwaitingEngAfterClarification;

  const renderProdComposerPhotoStrip = () => {
    const activeKept = editingProdInput ? keptProdPhotoIds : [];
    if (activeKept.length === 0 && newProdPhotos.length === 0) return null;
    const totalCount = activeKept.length + newProdPhotos.length;
    return (
      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2 text-[0.68rem]">
          <span className="font-bold text-slate-600">
            Lampiran terpilih ({totalCount}/{MAX_PHOTOS_PER_ENTRY} foto)
          </span>
          {totalCount > 1 && (
            <button
              type="button"
              onClick={() => {
                setKeptProdPhotoIds([]);
                setNewProdPhotos([]);
              }}
              className="font-semibold text-red-600 hover:underline cursor-pointer"
            >
              Hapus semua
            </button>
          )}
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          {activeKept.map((pid, idx) => {
            const src = photoCache[pid];
            return (
              <div
                key={`kept-${pid}`}
                className="relative w-20 h-20 border border-slate-300 rounded-xl overflow-hidden bg-slate-950 flex items-center justify-center shrink-0"
              >
                {src ? (
                  <img
                    src={src}
                    alt={`Lampiran lama #${idx + 1}`}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <span className="text-[0.6rem] text-slate-300 px-1 text-center">Memuat...</span>
                )}
                <span className="absolute bottom-1 left-1 px-1 py-0.5 text-[0.55rem] font-bold bg-slate-900/80 text-white rounded">
                  Lama
                </span>
                <button
                  type="button"
                  onClick={() => setKeptProdPhotoIds((prev) => prev.filter((id) => id !== pid))}
                  aria-label={`Hapus lampiran lama #${idx + 1}`}
                  className="absolute top-1 right-1 bg-slate-900/90 text-white w-5 h-5 rounded-full text-xs cursor-pointer flex items-center justify-center hover:bg-red-600"
                >
                  &times;
                </button>
              </div>
            );
          })}
          {newProdPhotos.map((src, idx) => (
            <div
              key={`new-prod-photo-${idx}`}
              className="relative w-20 h-20 border border-orange-300 rounded-xl overflow-hidden bg-slate-950 flex items-center justify-center shrink-0"
            >
              <img
                src={src}
                alt={`Preview lampiran baru #${idx + 1}`}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
              <span className="absolute bottom-1 left-1 px-1 py-0.5 text-[0.55rem] font-mono-tabular font-bold bg-orange-600/90 text-white rounded">
                #{activeKept.length + idx + 1}
              </span>
              <button
                type="button"
                onClick={() => setNewProdPhotos((prev) => prev.filter((_, i) => i !== idx))}
                aria-label={`Hapus foto lampiran #${activeKept.length + idx + 1}`}
                className="absolute top-1 right-1 bg-slate-900/90 text-white w-5 h-5 rounded-full text-xs cursor-pointer flex items-center justify-center hover:bg-red-600"
              >
                &times;
              </button>
            </div>
          ))}
        </div>
      </div>
    );
  };

  return (
    <div className="h-full flex flex-col bg-white">
      {/* Top Thread Subject & Action Bar */}
      <div
        className={`px-4 sm:px-5 pt-3.5 pb-3 sm:pt-4 sm:pb-3.5 text-white border-b flex items-center justify-between gap-3 shrink-0 ${
          role === 'produksi'
            ? 'bg-gradient-to-r from-[#C2410C] via-[#EA580C] to-[#F97316] border-[#C2410C]/30'
            : 'bg-gradient-to-r from-[#0B162C] via-[#153166] to-[#1D6BFF] border-[#0B162C]/30'
        }`}
      >
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          {!floatingModal && (
            <button
              type="button"
              onClick={onCloseThread}
              className="h-9 px-2.5 sm:px-3 inline-flex items-center gap-1.5 text-xs font-semibold text-white bg-white/15 border border-white/25 rounded-lg hover:bg-white hover:text-[#0B162C] cursor-pointer shrink-0 transition-colors"
              title="Kembali ke daftar pesan (Esc)"
              aria-label="Kembali ke daftar pesan (Esc)"
            >
              <ArrowLeft className="w-4 h-4 shrink-0" />
              <span className="hidden sm:inline">Kembali</span>
              <kbd
                aria-hidden="true"
                className="hidden sm:inline-flex items-center px-1.5 py-0.5 text-[0.6rem] font-mono-tabular font-bold text-white/95 bg-white/15 border border-white/25 rounded leading-none select-none"
              >
                Esc
              </kbd>
            </button>
          )}

          <div className="min-w-0 flex-1 space-y-1">
            <h1 className="font-display text-base sm:text-xl font-extrabold text-white leading-tight break-words">
              {summaryTitle}
            </h1>
            <div className="flex items-center gap-1.5 flex-wrap text-xs">
              <span
                title="No. Registrasi / Dokumen"
                className="font-mono-tabular text-[0.68rem] font-extrabold text-white bg-black/20 border border-white/25 px-1.5 py-0.5 rounded leading-none whitespace-nowrap"
              >
                {getTicketDisplayRegNo(ticket)}
              </span>

              {getTicketDocType(ticket) === 'fulfillment' && (
                <span className="font-mono-tabular text-[0.66rem] font-extrabold text-[#0B162C] bg-[#CCFBF1] border border-[#5EEAD4] px-1.5 py-0.5 rounded leading-none whitespace-nowrap">
                  {DOC_TYPE_META.fulfillment.shortLabel}
                </span>
              )}

              <span className="font-mono-tabular text-[0.68rem] font-extrabold text-white bg-white/18 border border-white/25 px-1.5 py-0.5 rounded leading-none whitespace-nowrap">
                Dept {ticket.prodDept}
              </span>

              <span className="font-mono-tabular font-extrabold text-white whitespace-nowrap">
                {formatAssyCctWpSummary(ticket)}
              </span>

              <span className="text-white/45 select-none">·</span>

              <span className="bg-white/95 rounded-md px-1.5 py-0.5 inline-flex items-center shadow-2xs">
                <TicketStatusMarker status={ticket.status} compact />
              </span>

              <span className="font-mono-tabular text-xs font-bold uppercase text-white/90">
                · {pMeta.shortLabel}
              </span>

              {rounds.length > 1 && (
                <span className="font-mono-tabular text-xs font-semibold text-white/80 whitespace-nowrap">
                  · {rounds.length} Masalah ({solvedRoundsCount} Solve)
                </span>
              )}

              {!isTrashed &&
                role === 'engineering' &&
                slaConfig &&
                (() => {
                  const sla = evaluateTicketSla(ticket, slaConfig, nowMs ?? Date.now());
                  const tone =
                    sla.state === 'overdue'
                      ? 'bg-red-50 text-[#DC2626]'
                      : sla.state === 'warning'
                        ? 'bg-amber-50 text-[#B45309]'
                        : sla.state === 'met'
                          ? 'bg-emerald-50 text-[#059669]'
                          : 'bg-white/95 text-[#334155]';
                  return (
                    <>
                      <span className="text-white/45 select-none">·</span>
                      <span
                        title={`Target SLA Respon ${sla.targetResponseMinutes}m · Solve ${sla.targetResolveMinutes}m`}
                        className={`font-mono-tabular inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[0.68rem] font-extrabold whitespace-nowrap ${tone}`}
                      >
                        {sla.state === 'overdue' ? (
                          <AlertTriangle className="w-3 h-3 shrink-0" />
                        ) : (
                          <Clock className="w-3 h-3 shrink-0" />
                        )}
                        <span>{sla.shortLabel}</span>
                      </span>
                    </>
                  );
                })()}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap shrink-0 self-start sm:self-center">
          {!isTrashed && role === 'engineering' && onOpenEnderModal && (
            <button
              type="button"
              onClick={() => onOpenEnderModal(ticket)}
              title="Pratinjau & Unduh Dokumen ENDER (PDF)"
              className="h-9 px-3 text-xs font-bold text-white bg-white/15 border border-white/25 rounded-lg hover:bg-white hover:text-[#0B162C] cursor-pointer inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors"
            >
              <FileText className="w-3.5 h-3.5 shrink-0" />
              <span>Laporan ENDER</span>
            </button>
          )}

          {!isTrashed && !isSolved && role === 'engineering' && onOpenEngValidationModal && (
            <button
              type="button"
              onClick={onOpenEngValidationModal}
              className="h-9 px-3.5 text-xs font-extrabold text-[#0B162C] bg-white rounded-lg hover:bg-[#EFF6FF] cursor-pointer inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors shadow-sm"
            >
              {showEngInputValidasiPrimary ? (
                <>
                  <ClipboardCheck className="w-4 h-4 shrink-0 text-[#1D6BFF]" />
                  <span>Input Validasi</span>
                </>
              ) : (
                <>
                  <Pencil className="w-3.5 h-3.5 shrink-0 text-[#1D6BFF]" />
                  <span>Edit / Revisi Jawaban</span>
                </>
              )}
            </button>
          )}

          {!isTrashed && !isSolved && role === 'produksi' && onSendProdReply && (
            <button
              type="button"
              onClick={handleOpenProdInfoComposer}
              className="h-9 px-3.5 text-xs font-extrabold text-[#C2410C] bg-white rounded-lg hover:bg-orange-50 cursor-pointer inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors shadow-sm"
            >
              <MessageSquarePlus className="w-4 h-4 shrink-0" />
              <span>Input Info Lanjutan</span>
            </button>
          )}

          {!isTrashed && !isProdInputLocked && role === 'produksi' && (
            <button
              type="button"
              onClick={handleStartEditProdInput}
              className="h-9 px-3 text-xs font-bold text-white bg-white/15 border border-white/25 rounded-lg hover:bg-white hover:text-[#0B162C] cursor-pointer inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors"
            >
              <Pencil className="w-3.5 h-3.5 shrink-0" />
              <span>Edit / Revisi Input</span>
            </button>
          )}

          {!isTrashed && role === 'produksi' && isSolved && (
            <button
              type="button"
              onClick={() => {
                setEditingProdInput(false);
                setShowProdInfoComposer(false);
                setReplyText('');
                setNewProdPhotos([]);
                setKeptProdPhotoIds([]);
                setShowFollowUpComposer(true);
                window.setTimeout(() => replyTextareaRef.current?.focus(), 60);
              }}
              className="h-9 px-3.5 text-xs font-extrabold text-[#C2410C] bg-white rounded-lg hover:bg-orange-50 cursor-pointer inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors shadow-sm"
            >
              <MessageSquarePlus className="w-4 h-4 shrink-0" />
              <span>Balas Masalah #{rounds.length + 1}</span>
            </button>
          )}

          {floatingModal && (
            <button
              type="button"
              onClick={onCloseThread}
              title="Tutup pratinjau pesan (Esc)"
              aria-label="Tutup pratinjau pesan (Esc)"
              className="h-9 px-2.5 inline-flex items-center gap-1.5 text-xs font-semibold text-white bg-white/15 border border-white/25 rounded-lg hover:bg-white hover:text-[#0B162C] cursor-pointer shrink-0 transition-colors"
            >
              <kbd
                aria-hidden="true"
                className="inline-flex items-center px-1.5 py-0.5 text-[0.6rem] font-mono-tabular font-bold text-white/95 bg-white/15 border border-white/25 rounded leading-none select-none"
              >
                Esc
              </kbd>
              <X className="w-4 h-4 shrink-0" />
            </button>
          )}
        </div>
      </div>

      {/* Trash Banner when viewing a deleted message in Kotak Sampah */}
      {isTrashed && (
        <div className="px-5 py-3 bg-red-50 border-b border-red-200 flex items-center justify-between gap-3 flex-wrap shrink-0">
          <div className="flex items-center gap-2 text-xs sm:text-sm font-bold text-[#DC2626]">
            <Trash2 className="w-4 h-4 shrink-0" />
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
                className="px-3 py-1.5 text-xs font-semibold text-[#0B162C] bg-white border border-[#D8E2F0] rounded-lg hover:bg-[#EEF3FA] cursor-pointer inline-flex items-center gap-1.5 disabled:opacity-50 transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5 text-[#059669]" />
                Pulihkan Pesan
              </button>
            )}
          </div>
        </div>
      )}

      {/* Main Content + Right Vertical Phase Timeline */}
      <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
        {/* Side-by-Side Rounds Container (Scrollable) */}
        <div className="flex-1 min-w-0 overflow-y-auto p-4 sm:p-5 flex flex-col gap-4 bg-[#F4F7FC]">
        {/* DEDICATED NO. CCT / NO. UJUNG / POSISI PANEL (Visible in both Mail & Board Floating Modal) */}
        <section
          aria-label="Detail No. CCT / No. Ujung / Posisi Terdampak"
          className="bg-white border border-[#D8E2F0] rounded-xl px-4 py-3 shadow-xs shrink-0 space-y-2"
        >
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2 flex-wrap min-w-0">
              <span className="text-[0.68rem] font-extrabold uppercase tracking-[0.14em] text-[#3B4B68]">
                No. CCT / No. Ujung / Posisi
              </span>
              {parsedCctItems.length > 0 ? (
                <span className="font-mono-tabular text-[0.66rem] font-extrabold text-[#1D6BFF] bg-[#EFF6FF] border border-[#BFDBFE] px-1.5 py-0.5 rounded leading-none">
                  {parsedCctItems.length} Item
                </span>
              ) : (
                <span className="font-mono-tabular text-[0.66rem] font-semibold text-[#64748B] bg-[#F1F5F9] border border-[#D8E2F0] px-1.5 py-0.5 rounded leading-none">
                  Opsional / Kosong
                </span>
              )}
              {ticket.wpNo && (
                <span className="font-mono-tabular text-[0.66rem] font-bold text-[#0B162C] bg-[#F8FAFD] border border-[#D8E2F0] px-1.5 py-0.5 rounded leading-none">
                  {ticket.wpNo.toUpperCase().startsWith('WP') ? ticket.wpNo : `WP ${ticket.wpNo}`}
                </span>
              )}
            </div>

            {parsedCctItems.length > 0 && (
              <button
                type="button"
                onClick={handleCopyCct}
                className="px-2.5 py-1 text-[0.68rem] font-semibold text-[#3B4B68] bg-[#F8FAFD] border border-[#D8E2F0] rounded-lg hover:bg-[#EFF6FF] hover:text-[#1D6BFF] hover:border-[#BFDBFE] cursor-pointer inline-flex items-center gap-1 transition-colors shrink-0"
              >
                {copiedCct ? (
                  <>
                    <Check className="w-3 h-3 text-[#059669]" />
                    <span className="text-[#059669]">Disalin</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3 h-3" />
                    <span>Salin</span>
                  </>
                )}
              </button>
            )}
          </div>

          {parsedCctItems.length === 0 ? (
            <p className="text-xs italic text-[#64748B]">
              Tidak dicantumkan (kolom No. CCT / No. Ujung / Posisi kosong).
            </p>
          ) : parsedCctItems.length === 1 ? (
            <div className="font-mono-tabular text-xs sm:text-sm font-extrabold text-[#0B162C] bg-[#F8FAFD] border border-[#D8E2F0] rounded-lg px-3 py-1.5 inline-block break-all">
              {parsedCctItems[0]}
            </div>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {parsedCctItems.map((item, idx) => (
                <span
                  key={`${item}-${idx}`}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#F8FAFD] border border-[#D8E2F0] font-mono-tabular text-xs font-bold text-[#0B162C] break-all"
                >
                  <span className="text-[0.62rem] font-extrabold text-[#1D6BFF]">
                    {String(idx + 1).padStart(2, '0')}
                  </span>
                  <span>{item}</span>
                </span>
              ))}
            </div>
          )}
        </section>

        {rounds.map((round, roundIdx) => {
          const isLatestRoundItem = roundIdx === rounds.length - 1;
          const firstProd = round.prodMessages[0];
          const lastEng = round.engMessages[round.engMessages.length - 1];
          const hasProdRevisions = round.prodMessages.some((m) => Boolean(m.isRevision));
          const hasProdMultipleMsgs = round.prodMessages.length > 1;
          const canEditProdInRound =
            !isTrashed && role === 'produksi' && isLatestRoundItem && !isProdInputLocked;
          const hasEngMultipleMsgs = round.engMessages.length > 1;
          const hasEngRevisions = round.engMessages.some((m) => Boolean(m.isRevision));
          const hasSectionFilterBelow =
            !isTrashed && role === 'engineering' && Boolean(onSaveAffectedSections);

          return (
            <section
              key={round.roundNumber}
              className={`bg-white border border-[#D8E2F0] rounded-xl overflow-hidden shadow-xs flex flex-col ${
                rounds.length === 1 && !hasSectionFilterBelow ? 'flex-[1_0_auto]' : 'shrink-0'
              }`}
            >
              {/* Multi-Round Header Strip */}
              {rounds.length > 1 && (
                <div className="px-4 py-2 bg-[#0B162C] text-white flex items-center justify-between gap-2 text-xs shrink-0">
                  <span className="font-mono-tabular font-bold uppercase tracking-wider">
                    Putaran Masalah #{round.roundNumber}
                  </span>
                  <span
                    className={`font-semibold ${
                      round.isSolved ? 'text-emerald-300' : 'text-[#7DD3FC]'
                    }`}
                  >
                    {round.isSolved ? `Solved #${round.roundNumber}` : 'Menunggu Validasi'}
                  </span>
                </div>
              )}

              {/* SIDE-BY-SIDE PRODUKSI (LEFT) vs ENGINEERING (RIGHT) */}
              <div
                className={`flex-1 grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-[#D8E2F0] items-stretch ${
                  rounds.length === 1
                    ? hasSectionFilterBelow
                      ? 'min-h-[280px] lg:min-h-[320px]'
                      : 'min-h-[420px] lg:min-h-[480px]'
                    : 'min-h-[280px] lg:min-h-[340px]'
                }`}
              >
                {/* LEFT COLUMN: PRODUKSI ORANGE TOP BAR */}
                <div className="flex flex-col bg-white min-h-full border-t-[3px] border-t-[#EA580C]">
                  <div className="px-4 h-11 bg-[#F8FAFD] border-b border-[#E6EDF7] flex items-center justify-between gap-2 shrink-0">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="text-xs font-extrabold uppercase tracking-wider text-[#0B162C] truncate">
                        Customer {ticket.prodDept} ·{' '}
                        <span className="normal-case font-bold text-[#EA580C]">
                          Keluhan #{round.roundNumber}
                        </span>
                      </span>
                      {hasProdMultipleMsgs && (
                        <span className="font-mono-tabular text-[0.65rem] font-bold text-[#EA580C] shrink-0">
                          ({round.prodMessages.length} {hasProdRevisions ? 'Versi' : 'Pesan'})
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {canEditProdInRound && (
                        <button
                          type="button"
                          onClick={handleStartEditProdInput}
                          className="px-2.5 py-1 text-[0.7rem] font-semibold text-[#0B162C] bg-white border border-[#D8E2F0] rounded-lg hover:bg-[#EEF3FA] cursor-pointer inline-flex items-center gap-1 transition-colors"
                        >
                          <Pencil className="w-3 h-3" />
                          <span>Edit Input</span>
                        </button>
                      )}
                      {firstProd && (
                        <span className="font-mono-tabular text-[0.7rem] font-semibold text-[#64748B]">
                          {formatDateTime(firstProd.sentAtMs)}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="p-4 sm:p-5 space-y-3.5 flex-1 flex flex-col">
                    {round.prodMessages.map((msg, idx) => {
                      const msgPhotoIds = getMessagePhotoIds(msg);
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

                          {msgPhotoIds.length > 0 && (
                            <div className="space-y-1.5">
                              {msgPhotoIds.length === 1 ? (
                                (() => {
                                  const pid = msgPhotoIds[0];
                                  const photoSrc = photoCache[pid];
                                  return photoSrc ? (
                                    <img
                                      src={photoSrc}
                                      referrerPolicy="no-referrer"
                                      alt={`Lampiran Customer ${ticket.assyNo}`}
                                      onClick={() =>
                                        onZoomImage(
                                          photoSrc,
                                          `Lampiran Customer #${round.roundNumber}${
                                            revisionBadgeText ? ` (${revisionBadgeText})` : ''
                                          } · ${ticket.assyNo}`
                                        )
                                      }
                                      className="max-w-full max-h-[210px] object-contain rounded-xl border border-white/90 shadow-xs cursor-zoom-in bg-slate-950"
                                    />
                                  ) : (
                                    <div className="text-xs text-slate-400">
                                      {pid in photoCache && !photoCache[pid]
                                        ? 'Foto lampiran tidak tersedia.'
                                        : 'Memuat lampiran foto...'}
                                    </div>
                                  );
                                })()
                              ) : (
                                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                                  {msgPhotoIds.map((pid, pIdx) => {
                                    const photoSrc = photoCache[pid];
                                    return photoSrc ? (
                                      <button
                                        key={pid}
                                        type="button"
                                        onClick={() =>
                                          onZoomImage(
                                            photoSrc,
                                            `Lampiran Customer #${round.roundNumber} (${pIdx + 1}/${msgPhotoIds.length})${
                                              revisionBadgeText ? ` · ${revisionBadgeText}` : ''
                                            } · ${ticket.assyNo}`
                                          )
                                        }
                                        className="relative aspect-[4/3] rounded-xl overflow-hidden border border-slate-200 bg-slate-950 shadow-xs cursor-zoom-in group"
                                      >
                                        <img
                                          src={photoSrc}
                                          referrerPolicy="no-referrer"
                                          alt={`Lampiran Customer ${ticket.assyNo} #${pIdx + 1}`}
                                          className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform"
                                        />
                                        <span className="absolute top-1 left-1 px-1.5 py-0.5 text-[0.6rem] font-mono-tabular font-extrabold bg-slate-900/80 text-white rounded">
                                          #{pIdx + 1}
                                        </span>
                                      </button>
                                    ) : (
                                      <div
                                        key={pid}
                                        className="aspect-[4/3] rounded-xl border border-dashed border-slate-200 bg-slate-50 flex items-center justify-center text-[0.68rem] text-slate-400 px-2 text-center"
                                      >
                                        {pid in photoCache && !photoCache[pid]
                                          ? 'Foto tidak tersedia'
                                          : 'Memuat foto...'}
                                      </div>
                                    );
                                  })}
                                </div>
                              )}
                              <div className="inline-flex items-center gap-1 text-[0.7rem] font-semibold text-slate-500">
                                <Paperclip className="w-3 h-3" />
                                {msgPhotoIds.length > 1
                                  ? `Lampiran bukti (${msgPhotoIds.length} foto · klik untuk perbesar)`
                                  : 'Lampiran bukti (klik untuk perbesar)'}
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}

                    {/* INLINE PRODUKSI INPUT INFO LANJUTAN SECTION INSIDE PRODUKSI COLUMN */}
                    {!isTrashed &&
                      !isSolved &&
                      isLatestRoundItem &&
                      role === 'produksi' &&
                      onSendProdReply && (
                        <div className="mt-auto pt-2">
                          {showProdInfoComposer || editingProdInput ? (
                            <form
                              onSubmit={handleSubmitProdReply}
                              className="rounded-xl border border-orange-300/90 bg-white/95 shadow-xs overflow-hidden"
                            >
                              <div className="px-3.5 py-2 bg-orange-50/85 border-b border-orange-200/75 flex items-center justify-between gap-2 flex-wrap">
                                <span className="text-xs font-extrabold text-orange-950">
                                  {editingProdInput
                                    ? `Edit / Revisi Input · Masalah #${round.roundNumber}`
                                    : `Input Info Lanjutan · Masalah #${round.roundNumber}`}
                                </span>
                                <div className="flex items-center gap-1.5">
                                  <label
                                    htmlFor="prodInlinePic"
                                    className="text-[0.7rem] font-bold text-slate-700"
                                  >
                                    PIC <span className="text-red-600">*</span>
                                  </label>
                                  <input
                                    id="prodInlinePic"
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
                                    className="w-28 sm:w-32 px-2 py-0.5 text-xs font-semibold border border-orange-200 rounded-lg bg-white text-slate-900 focus:outline-none focus:border-orange-500"
                                  />
                                </div>
                              </div>

                              <div className="p-3 space-y-2.5">
                                {editingProdInput && latestProdMessage && (
                                  <div className="p-2.5 bg-orange-50/70 border border-orange-200/80 rounded-lg text-[0.72rem] space-y-0.5">
                                    <div className="font-extrabold text-orange-900 inline-flex items-center gap-1">
                                      <History className="w-3 h-3 text-orange-700" />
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
                                      {editingProdInput
                                        ? 'Isi Revisi Input'
                                        : 'Isi Info Lanjutan / Klarifikasi'}{' '}
                                      <span className="text-red-600">*</span>
                                    </span>
                                    <span className="inline-flex items-center gap-1 text-[0.62rem] font-medium text-slate-400">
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
                                    maxLength={editingProdInput ? 2000 : 1500}
                                    required
                                    className="w-full px-3 py-2 text-xs sm:text-sm border border-slate-200/90 rounded-xl bg-white text-slate-900 leading-relaxed focus:outline-none focus:border-orange-500"
                                  />
                                </div>

                                {renderProdComposerPhotoStrip()}

                                <div className="flex items-center justify-between gap-2 flex-wrap pt-0.5">
                                  <div className="flex items-center gap-2 flex-wrap">
                                    <PhotoCaptureControls
                                      hasPhoto={totalProdComposerPhotos > 0}
                                      multiple
                                      currentCount={totalProdComposerPhotos}
                                      maxCount={MAX_PHOTOS_PER_ENTRY}
                                      disabled={submitting}
                                      accent="orange"
                                      variant="compact"
                                      onPhotoCaptured={(compressed) =>
                                        appendProdComposerPhotos([compressed])
                                      }
                                      onPhotosCaptured={appendProdComposerPhotos}
                                      onError={(msg) => onShowToast(msg, 'error')}
                                    />

                                    {!isProdInputLocked && (
                                      <div className="flex items-center gap-0.5 p-0.5 bg-slate-50 border border-slate-200/80 rounded-lg">
                                        {(['critical', 'high', 'normal'] as TicketPriority[]).map((p) => (
                                          <button
                                            key={p}
                                            type="button"
                                            onClick={() => setPriority(p)}
                                            className={`px-1.5 py-0.5 text-[0.65rem] font-bold rounded-md cursor-pointer ${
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

                                  <div className="flex items-center gap-1.5">
                                    <button
                                      type="button"
                                      onClick={handleCancelEditProdInput}
                                      className="px-2.5 py-1 text-[0.72rem] font-semibold text-slate-600 bg-white border border-slate-200/90 rounded-lg hover:bg-slate-50 cursor-pointer"
                                    >
                                      Batal
                                    </button>
                                    <button
                                      type="submit"
                                      disabled={submitting || !replyText.trim() || !senderName.trim()}
                                      className="px-3 py-1.5 text-xs font-bold text-white bg-orange-500/95 rounded-lg hover:bg-orange-600 disabled:opacity-50 cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap shadow-xs"
                                    >
                                      <Send className="w-3.5 h-3.5" />
                                      <span>
                                        {submitting
                                          ? 'Mengirim...'
                                          : editingProdInput
                                            ? 'Simpan Revisi Input'
                                            : 'Kirim Info Lanjutan'}
                                      </span>
                                    </button>
                                  </div>
                                </div>
                              </div>
                            </form>
                          ) : (
                            <div className="p-3.5 rounded-xl border border-dashed border-orange-300/85 bg-orange-50/55 flex items-center justify-between gap-3 flex-wrap">
                              <div className="space-y-0.5 min-w-0">
                                <p className="text-xs font-extrabold text-orange-950">
                                  {ticket.status === 'need_info'
                                    ? 'Engineering Meminta Info Tambahan'
                                    : hasSentEngAnswerInLatestRound
                                      ? 'Info Tambahan Terkirim'
                                      : 'Perlu Menambahkan Info Lanjutan?'}
                                </p>
                                <p className="text-[0.7rem] text-slate-600 leading-snug">
                                  {ticket.status === 'need_info'
                                    ? 'Kirim keterangan atau foto klarifikasi agar validasi Engineering dapat dilanjutkan.'
                                    : 'Tambahkan keterangan atau foto tambahan untuk Engineering di sini.'}
                                </p>
                              </div>
                              <button
                                type="button"
                                onClick={handleOpenProdInfoComposer}
                                className="px-3 py-1.5 text-xs font-bold text-white bg-orange-500/95 rounded-xl hover:bg-orange-600 shadow-xs shadow-orange-500/20 cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-all"
                              >
                                <MessageSquarePlus className="w-3.5 h-3.5" />
                                <span>Input Info Lanjutan</span>
                              </button>
                            </div>
                          )}
                        </div>
                      )}
                  </div>
                </div>

                {/* RIGHT COLUMN: ENGINEERING AZURE TOP BAR */}
                <div className="flex flex-col bg-white min-h-full border-t-[3px] border-t-[#1D6BFF]">
                  <div className="px-4 h-11 bg-[#F8FAFD] border-b border-[#E6EDF7] flex items-center justify-between gap-2 shrink-0">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="text-xs font-extrabold uppercase tracking-wider text-[#0B162C] truncate">
                        Engineering ·{' '}
                        <span className="normal-case font-bold text-[#1D6BFF]">
                          {round.isSolved
                            ? `Solusi #${round.roundNumber}`
                            : `Validasi #${round.roundNumber}`}
                        </span>
                      </span>
                      {hasEngRevisions && (
                        <span className="font-mono-tabular text-[0.65rem] font-bold text-[#1D6BFF] shrink-0">
                          ({round.engMessages.length} Versi)
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {!isTrashed &&
                        !isSolved &&
                        role === 'engineering' &&
                        isLatestRoundItem &&
                        round.engMessages.length > 0 &&
                        onOpenEngValidationModal && (
                          <button
                            type="button"
                            onClick={onOpenEngValidationModal}
                            className="px-2.5 py-1 text-[0.7rem] font-semibold text-[#0B162C] bg-white border border-[#D8E2F0] rounded-lg hover:bg-[#EEF3FA] cursor-pointer inline-flex items-center gap-1 transition-colors"
                          >
                            {isAwaitingEngAfterClarification ? (
                              <>
                                <ClipboardCheck className="w-3 h-3" />
                                <span>Input Validasi</span>
                              </>
                            ) : (
                              <>
                                <Pencil className="w-3 h-3" />
                                <span>Edit Jawaban</span>
                              </>
                            )}
                          </button>
                        )}
                      {lastEng && (
                        <span className="font-mono-tabular text-[0.7rem] font-semibold text-[#64748B]">
                          {formatDateTime(lastEng.sentAtMs)}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="p-4 sm:p-5 space-y-3.5 flex-1 flex flex-col">
                    {round.engMessages.length === 0 ? (
                      isLatestRoundItem && ticket.affectedSections.length > 0 ? (
                        <div className="flex-1 flex flex-col gap-3.5">
                          <PicSectionRemarksCard
                            ticket={ticket}
                            photoCache={photoCache}
                            onEnsurePhoto={onEnsurePhoto}
                            onZoomImage={onZoomImage}
                          />
                          <div className="mt-auto p-3.5 rounded-xl border border-dashed border-[#D8E2F0] bg-[#F8FAFD] flex items-center justify-between gap-3 flex-wrap">
                            <div className="space-y-0.5 min-w-0">
                              <p className="font-mono-tabular text-[0.68rem] font-bold uppercase tracking-[0.12em] text-[#1D6BFF]">
                                Status · On Progress / Menunggu Penyelesaian Section
                              </p>
                              <p className="text-xs text-[#64748B] leading-snug">
                                {role === 'engineering'
                                  ? 'Validasi otomatis terkirim ke Customer saat semua section terdampak berstatus Close, atau input validasi manual kapan saja.'
                                  : 'Tim PIC ENG sedang menindaklanjuti section terdampak. Validasi otomatis dikirim setelah semua section selesai.'}
                              </p>
                            </div>
                            {!isTrashed && role === 'engineering' && onOpenEngValidationModal && (
                              <button
                                type="button"
                                onClick={onOpenEngValidationModal}
                                className="px-3.5 py-1.5 text-xs font-bold text-white bg-[#1D6BFF] rounded-lg hover:bg-[#1557D0] cursor-pointer inline-flex items-center gap-1.5 transition-colors shadow-xs shrink-0 whitespace-nowrap"
                              >
                                <ClipboardCheck className="w-3.5 h-3.5" />
                                Input Validasi
                              </button>
                            )}
                          </div>
                        </div>
                      ) : (
                        <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-3 rounded-xl border border-dashed border-[#D8E2F0] bg-[#F8FAFD]">
                          <div className="space-y-1">
                            <p className="font-mono-tabular text-[0.68rem] font-bold uppercase tracking-[0.16em] text-[#1D6BFF]">
                              Status · Menunggu Validasi
                            </p>
                            <p className="font-display text-lg font-extrabold text-[#0B162C]">
                              Belum Ada Respons Engineering
                            </p>
                            <p className="text-xs text-[#64748B] max-w-[260px] leading-relaxed">
                              {role === 'engineering'
                                ? 'Klik Input Validasi untuk mengirim solusi teknis atau meminta klarifikasi ke Customer.'
                                : 'Pesan sudah masuk ke Kotak Masuk Engineering dan menunggu tindakan.'}
                            </p>
                          </div>
                          {!isTrashed && role === 'engineering' && onOpenEngValidationModal && (
                            <button
                              type="button"
                              onClick={onOpenEngValidationModal}
                              className="px-4 py-2 text-xs font-bold text-white bg-[#1D6BFF] rounded-lg hover:bg-[#1557D0] cursor-pointer inline-flex items-center gap-1.5 transition-colors shadow-xs"
                            >
                              <ClipboardCheck className="w-3.5 h-3.5" />
                              Input Validasi
                            </button>
                          )}
                        </div>
                      )
                    ) : (
                      <>
                        {round.engMessages.map((msg, idx) => {
                          const msgPhotoIds = getMessagePhotoIds(msg);
                          const isNeedInfoMsg = msg.kind === 'need_info';
                          const isSolMsg = msg.kind === 'solution';
                          const isLatestEngMsg = idx === round.engMessages.length - 1;
                          const nextEngMsg = round.engMessages[idx + 1];
                          const revisionBadgeText = !hasEngMultipleMsgs
                            ? null
                            : msg.isRevision
                              ? isLatestEngMsg
                                ? 'Setelah Revisi'
                                : 'Revisi'
                              : nextEngMsg?.isRevision
                                ? round.engMessages.filter((m) => m.isRevision).length > 1
                                  ? `Sebelum Revisi #${idx + 1}`
                                  : 'Sebelum Revisi'
                                : isNeedInfoMsg
                                  ? 'Permintaan Info'
                                  : 'Solusi Final';

                          return (
                            <div
                              key={msg.id}
                              className={
                                hasEngMultipleMsgs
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
                                          ? isSolMsg
                                            ? 'bg-emerald-600 text-white'
                                            : 'bg-blue-600 text-white'
                                          : 'bg-slate-200 text-slate-700'
                                      }`}
                                    >
                                      {!isLatestEngMsg && !isNeedInfoMsg && <History className="w-3 h-3" />}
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

                              {msgPhotoIds.length > 0 && (
                                <div className="space-y-1.5">
                                  {msgPhotoIds.length === 1 ? (
                                    (() => {
                                      const pid = msgPhotoIds[0];
                                      const photoSrc = photoCache[pid];
                                      return photoSrc ? (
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
                                      ) : (
                                        <div className="text-xs text-slate-400">
                                          {pid in photoCache && !photoCache[pid]
                                            ? 'Foto lampiran tidak tersedia.'
                                            : 'Memuat lampiran foto...'}
                                        </div>
                                      );
                                    })()
                                  ) : (
                                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                                      {msgPhotoIds.map((pid, pIdx) => {
                                        const photoSrc = photoCache[pid];
                                        return photoSrc ? (
                                          <button
                                            key={pid}
                                            type="button"
                                            onClick={() =>
                                              onZoomImage(
                                                photoSrc,
                                                `Lampiran Engineering #${round.roundNumber} (${pIdx + 1}/${msgPhotoIds.length})${
                                                  revisionBadgeText ? ` · ${revisionBadgeText}` : ''
                                                } · ${ticket.assyNo}`
                                              )
                                            }
                                            className="relative aspect-[4/3] rounded-xl overflow-hidden border border-slate-200 bg-slate-950 shadow-xs cursor-zoom-in group"
                                          >
                                            <img
                                              src={photoSrc}
                                              referrerPolicy="no-referrer"
                                              alt={`Lampiran Engineering ${ticket.assyNo} #${pIdx + 1}`}
                                              className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform"
                                            />
                                            <span className="absolute top-1 left-1 px-1.5 py-0.5 text-[0.6rem] font-mono-tabular font-extrabold bg-slate-900/80 text-white rounded">
                                              #{pIdx + 1}
                                            </span>
                                          </button>
                                        ) : (
                                          <div
                                            key={pid}
                                            className="aspect-[4/3] rounded-xl border border-dashed border-slate-200 bg-slate-50 flex items-center justify-center text-[0.68rem] text-slate-400 px-2 text-center"
                                          >
                                            {pid in photoCache && !photoCache[pid]
                                              ? 'Foto tidak tersedia'
                                              : 'Memuat foto...'}
                                          </div>
                                        );
                                      })}
                                    </div>
                                  )}
                                  <div className="inline-flex items-center gap-1 text-[0.7rem] font-semibold text-slate-500">
                                    <Paperclip className="w-3 h-3" />
                                    {msgPhotoIds.length > 1
                                      ? `Lampiran solusi (${msgPhotoIds.length} foto · klik untuk perbesar)`
                                      : 'Lampiran solusi (klik untuk perbesar)'}
                                  </div>
                                </div>
                              )}
                            </div>
                          );
                        })}

                        {isLatestRoundItem && ticket.affectedSections.length > 0 && (
                          <div className="pt-1">
                            <PicSectionRemarksCard
                              ticket={ticket}
                              photoCache={photoCache}
                              onEnsurePhoto={onEnsurePhoto}
                              onZoomImage={onZoomImage}
                            />
                          </div>
                        )}

                        {!isTrashed &&
                          !isSolved &&
                          isLatestRoundItem &&
                          role === 'engineering' &&
                          onOpenEngValidationModal && (
                            <div className="mt-auto pt-2">
                              <div
                                className={`p-3.5 rounded-xl border border-dashed flex items-center justify-between gap-3 flex-wrap ${
                                  isAwaitingEngAfterClarification
                                    ? 'border-blue-300/95 bg-blue-50/55'
                                    : 'border-slate-300/85 bg-white/70'
                                }`}
                              >
                                <div className="space-y-0.5 min-w-0">
                                  <p
                                    className={`text-xs font-extrabold ${
                                      isAwaitingEngAfterClarification
                                        ? 'text-blue-950'
                                        : 'text-slate-700'
                                    }`}
                                  >
                                    {isAwaitingEngAfterClarification
                                      ? 'Info Tambahan Customer Diterima'
                                      : 'Menunggu Info Tambahan Customer'}
                                  </p>
                                  <p className="text-[0.7rem] text-slate-600 leading-snug">
                                    {isAwaitingEngAfterClarification
                                      ? 'Klik Input Validasi untuk mengirim solusi final atau meminta info kembali.'
                                      : 'Anda tetap dapat langsung input validasi solusi atau merevisi pesan.'}
                                  </p>
                                </div>
                                <button
                                  type="button"
                                  onClick={onOpenEngValidationModal}
                                  className="px-3.5 py-1.5 text-xs font-bold text-white bg-blue-600/95 rounded-xl hover:bg-blue-700 shadow-xs shadow-blue-500/20 cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-all"
                                >
                                  <ClipboardCheck className="w-3.5 h-3.5" />
                                  <span>Input Validasi</span>
                                </button>
                              </div>
                            </div>
                          )}
                      </>
                    )}
                  </div>
                </div>
              </div>
            </section>
          );
        })}

        {!isTrashed && role === 'engineering' && onSaveAffectedSections && (
          <SectionFilterSelector
            ticket={ticket}
            defaultAdminPic={defaultSenderName}
            picUsers={picUsers}
            submitting={submitting}
            compact
            photoCache={photoCache}
            onEnsurePhoto={onEnsurePhoto}
            onZoomImage={onZoomImage}
            onSaveSections={onSaveAffectedSections}
          />
        )}

        {!isTrashed && role === 'engineering' && (
          <TicketAuditTimeline
            workspaceId={ticket.workspaceId}
            ticket={ticket}
            messages={messages}
          />
        )}

        {/* PRODUKSI FOLLOW-UP NEW-ROUND COMPOSER (ONLY WHEN SOLVED & ADDING NEW ROUND) */}
        {!isTrashed &&
          role === 'produksi' &&
          isSolved &&
          showFollowUpComposer &&
          onSendProdReply && (
            <form
              onSubmit={handleSubmitProdReply}
              className="glass-card border-t-2 border-t-orange-400 rounded-2xl overflow-hidden shrink-0"
            >
              <div className="px-4 py-2.5 bg-orange-50/60 border-b border-orange-200/60 flex items-center justify-between gap-2 flex-wrap">
                <span className="text-xs font-extrabold text-orange-950">
                  {editingProdInput
                    ? `Edit / Revisi Input Customer · Masalah #${rounds.length} (Versi Sebelum & Setelah Revisi Akan Ditampilkan)`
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

                {renderProdComposerPhotoStrip()}

                <div className="flex items-center justify-between gap-2 flex-wrap pt-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <PhotoCaptureControls
                      hasPhoto={totalProdComposerPhotos > 0}
                      multiple
                      currentCount={totalProdComposerPhotos}
                      maxCount={MAX_PHOTOS_PER_ENTRY}
                      disabled={submitting}
                      accent="orange"
                      variant="compact"
                      onPhotoCaptured={(compressed) => appendProdComposerPhotos([compressed])}
                      onPhotosCaptured={appendProdComposerPhotos}
                      onError={(msg) => onShowToast(msg, 'error')}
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
          <div className="bg-white border border-[#D8E2F0] border-t-[3px] border-t-[#059669] rounded-xl px-4 py-3 flex items-center justify-between gap-3 flex-wrap shrink-0 shadow-xs">
            <div className="flex items-center gap-2 text-xs sm:text-sm font-bold text-[#059669]">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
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
                setSenderName((prev) => prev.trim() || defaultSenderName || ticket.prodPic || '');
                setPriority(ticket.priority);
                setNewProdPhotos([]);
                setKeptProdPhotoIds([]);
                setShowFollowUpComposer(true);
                window.setTimeout(() => replyTextareaRef.current?.focus(), 60);
              }}
              className="px-3 py-1.5 text-xs font-bold text-white bg-[#EA580C] rounded-lg hover:bg-[#C2410C] cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap transition-colors shadow-xs"
            >
              <MessageSquarePlus className="w-3.5 h-3.5" />
              Masih Ada Masalah? Balas Masalah #{rounds.length + 1}
            </button>
          </div>
        )}

        {/* BOTTOM MESSAGE DELETE ACTION BAR (far from top-right Close button) */}
        {!isTrashed && onMoveToTrash && (
          <div className="mt-auto pt-3 border-t border-[#D8E2F0] flex items-center justify-between gap-3 flex-wrap shrink-0">
            <span className="text-xs text-[#64748B]">
              Pesan yang dihapus akan dipindahkan ke Kotak Sampah terlebih dahulu.
            </span>
            <button
              type="button"
              onClick={() => onMoveToTrash(ticket)}
              disabled={submitting}
              className="px-3.5 py-2 text-xs font-semibold text-[#DC2626] bg-white border border-red-200 rounded-lg hover:bg-[#DC2626] hover:text-white hover:border-[#DC2626] cursor-pointer inline-flex items-center gap-1.5 transition-colors disabled:opacity-50"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Hapus Pesan</span>
            </button>
          </div>
        )}

        {isTrashed && onRequestDeleteTicket && (
          <div className="mt-auto pt-3 border-t border-red-200 flex items-center justify-between gap-3 flex-wrap shrink-0">
            <span className="text-xs font-semibold text-[#DC2626]">
              Penghapusan permanen akan menghilangkan pesan ini dari Kotak Sampah.
            </span>
            <button
              type="button"
              onClick={() => onRequestDeleteTicket(ticket)}
              disabled={submitting}
              className="px-3.5 py-2 text-xs font-bold text-white bg-[#DC2626] rounded-lg hover:bg-[#B91C1C] cursor-pointer inline-flex items-center gap-1.5 transition-colors disabled:opacity-50"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Hapus Permanen</span>
            </button>
          </div>
        )}
        </div>

        {/* Right Side Vertical Phase Timeline (Fase Waktu Vertikal) */}
        <aside className="w-full lg:w-[138px] xl:w-[148px] lg:h-full shrink-0 border-t lg:border-t-0 lg:border-l border-[#D8E2F0] bg-[#F8FAFD] flex flex-col overflow-y-auto pb-safe lg:pb-0">
          <MailProgressStepper ticket={ticket} messages={messages} variant="vertical" />
        </aside>
      </div>
    </div>
  );
}
