import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  Check,
  ChevronDown,
  ChevronRight,
  Cpu,
  Eye,
  Factory,
  History,
  Maximize2,
  MessageSquareWarning,
  Paperclip,
  Send,
  Tag,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import { ThreadMessage, Ticket, ToastType } from '../types/ngflow';
import {
  compressImageFile,
  FALLBACK_TAG,
  formatDateTime,
  groupMessagesIntoRounds,
  PRIORITY_META,
  TAG_RULES,
} from '../utils/ngflow';
import { ValidationStampBadge } from './ValidationStampBadge';

interface EngineeringValidationModalProps {
  open: boolean;
  ticket: Ticket | null;
  messages: ThreadMessage[];
  defaultEngPic: string;
  engPicHistory: string[];
  photoCache: Record<string, string>;
  submitting: boolean;
  onClose: () => void;
  onEnsurePhoto: (photoId: string) => void;
  onZoomImage: (src: string, caption: string) => void;
  onSendEngSolution: (payload: {
    ticketId: string;
    engPic: string;
    engSolution: string;
    tags: string[];
    engPhotoDataUrl: string | null;
    keepExistingEngPhoto: boolean;
    keepPhotoId?: string;
    isRevision?: boolean;
  }) => Promise<void>;
  onSendEngReplyNeedInfo: (payload: {
    ticketId: string;
    revisionRequestedBy: string;
    revisionNote: string;
    photoDataUrl: string | null;
    keepPhotoId?: string;
    isRevision?: boolean;
  }) => Promise<void>;
  onShowToast: (message: string, type: ToastType) => void;
}

export function EngineeringValidationModal({
  open,
  ticket,
  messages,
  defaultEngPic,
  engPicHistory,
  photoCache,
  submitting,
  onClose,
  onEnsurePhoto,
  onZoomImage,
  onSendEngSolution,
  onSendEngReplyNeedInfo,
  onShowToast,
}: EngineeringValidationModalProps) {
  const [picConfirmOpen, setPicConfirmOpen] = useState(false);
  const [actionMode, setActionMode] = useState<'solution' | 'need_info'>('solution');
  const [engPic, setEngPic] = useState(defaultEngPic);
  const [body, setBody] = useState('');
  const [tags, setTags] = useState<string[]>([FALLBACK_TAG]);
  const [showTagEditor, setShowTagEditor] = useState(false);
  const [customTag, setCustomTag] = useState('');
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [keepExistingPhoto, setKeepExistingPhoto] = useState(true);
  const [showEarlierRounds, setShowEarlierRounds] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const picConfirmInputRef = useRef<HTMLInputElement>(null);
  const bodyTextareaRef = useRef<HTMLTextAreaElement>(null);

  const rounds = useMemo(
    () => (ticket ? groupMessagesIntoRounds(ticket, messages) : []),
    [ticket, messages]
  );
  const activeRound = rounds[rounds.length - 1] || null;
  const earlierRounds = rounds.slice(0, Math.max(0, rounds.length - 1));

  const latestEngMsgInRound = useMemo(() => {
    if (!activeRound || activeRound.engMessages.length === 0) return null;
    return activeRound.engMessages[activeRound.engMessages.length - 1];
  }, [activeRound]);

  const isRespondingAfterClarification = Boolean(
    latestEngMsgInRound &&
      latestEngMsgInRound.kind === 'need_info' &&
      ticket?.status !== 'need_info' &&
      ticket?.lastSenderRole === 'produksi'
  );
  const isRevisingSentEngAnswer = Boolean(
    latestEngMsgInRound && !isRespondingAfterClarification
  );

  // Existing Engineering photo ID from the latest Eng message in this round or ticket
  const existingEngPhotoId = useMemo(() => {
    if (latestEngMsgInRound?.hasPhoto && latestEngMsgInRound.photoId) {
      return latestEngMsgInRound.photoId;
    }
    if (ticket?.hasEngPhoto && ticket.engPhotoId) {
      return ticket.engPhotoId;
    }
    return '';
  }, [latestEngMsgInRound, ticket]);

  // Initialize modal state when opened
  useEffect(() => {
    if (!open || !ticket) return;
    setPicConfirmOpen(false);
    const latestEng =
      activeRound && activeRound.engMessages.length > 0
        ? activeRound.engMessages[activeRound.engMessages.length - 1]
        : null;

    const respondingAfterClarification = Boolean(
      latestEng &&
        latestEng.kind === 'need_info' &&
        ticket.status !== 'need_info' &&
        ticket.lastSenderRole === 'produksi'
    );

    const initialMode: 'solution' | 'need_info' =
      !respondingAfterClarification &&
      latestEng?.kind === 'need_info' &&
      ticket.status === 'need_info'
        ? 'need_info'
        : 'solution';

    setActionMode(initialMode);
    setEngPic(defaultEngPic || ticket.engPic || ticket.revisionRequestedBy || '');

    if (respondingAfterClarification) {
      setBody('');
    } else if (latestEng) {
      setBody(latestEng.body);
    } else if (ticket.status === 'solved' && ticket.engSolution) {
      setBody(ticket.engSolution);
    } else if (ticket.status === 'need_info' && ticket.revisionNote) {
      setBody(ticket.revisionNote);
    } else {
      setBody('');
    }

    setTags(ticket.tags.length > 0 ? [...ticket.tags] : [FALLBACK_TAG]);
    setShowTagEditor(false);
    setCustomTag('');
    setPhotoPreview(null);
    setKeepExistingPhoto(!respondingAfterClarification);
    setShowEarlierRounds(false);

    const focusTimer = window.setTimeout(() => {
      bodyTextareaRef.current?.focus();
    }, 60);
    return () => window.clearTimeout(focusTimer);
  }, [open, ticket?.id]);

  // Focus & select PIC input when the separate floating PIC confirmation modal opens
  useEffect(() => {
    if (!open || !picConfirmOpen) return;
    const timer = window.setTimeout(() => {
      picConfirmInputRef.current?.focus();
      picConfirmInputRef.current?.select();
    }, 60);
    return () => window.clearTimeout(timer);
  }, [open, picConfirmOpen]);

  // Allow Escape to close the floating PIC confirmation modal without closing everything behind it
  useEffect(() => {
    if (!open || !picConfirmOpen) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) {
        if (document.querySelector('[data-lightbox-open="true"]')) return;
        e.preventDefault();
        e.stopPropagation();
        setPicConfirmOpen(false);
      }
    };
    window.addEventListener('keydown', handleEsc, true);
    return () => window.removeEventListener('keydown', handleEsc, true);
  }, [open, picConfirmOpen, submitting]);

  // Ensure incoming round photos (both Prod and Eng) are loaded
  useEffect(() => {
    if (!open || !activeRound) return;
    [...activeRound.prodMessages, ...activeRound.engMessages].forEach((m) => {
      if (m.hasPhoto && m.photoId && !(m.photoId in photoCache)) {
        onEnsurePhoto(m.photoId);
      }
    });
    if (existingEngPhotoId && !(existingEngPhotoId in photoCache)) {
      onEnsurePhoto(existingEngPhotoId);
    }
  }, [open, activeRound, existingEngPhotoId, photoCache, onEnsurePhoto]);

  // Ctrl+V paste support inside modal
  useEffect(() => {
    if (!open) return;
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
              setKeepExistingPhoto(false);
              onShowToast('Foto lampiran Engineering berhasil ditempel.', 'success');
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
  }, [open, onShowToast]);

  const allPresetTags = useMemo(() => [...TAG_RULES.map((r) => r.tag), FALLBACK_TAG], []);

  if (!open || !ticket || !activeRound || ticket.status === 'solved') return null;

  const isSolved = false;
  const pMeta = PRIORITY_META[ticket.priority];
  const primaryTag = tags[0] || FALLBACK_TAG;

  const existingEngPhotoSrc =
    keepExistingPhoto && existingEngPhotoId ? photoCache[existingEngPhotoId] || null : null;
  const effectiveEngPhotoSrc = photoPreview || existingEngPhotoSrc;

  // Latest Production photo in this round for side-by-side comparison
  const latestProdPhotoMsg = [...activeRound.prodMessages]
    .reverse()
    .find((m) => m.hasPhoto && m.photoId);
  const latestProdPhotoSrc =
    latestProdPhotoMsg && latestProdPhotoMsg.photoId
      ? photoCache[latestProdPhotoMsg.photoId] || null
      : null;

  const handleModeSwitch = (nextMode: 'solution' | 'need_info') => {
    setActionMode(nextMode);
    if (isRespondingAfterClarification) return;
    if (nextMode === 'need_info' && latestEngMsgInRound?.kind === 'need_info' && !body.trim()) {
      setBody(latestEngMsgInRound.body);
    } else if (
      nextMode === 'solution' &&
      latestEngMsgInRound?.kind === 'solution' &&
      !body.trim()
    ) {
      setBody(latestEngMsgInRound.body);
    }
  };

  const handlePrimaryTagChange = (val: string) => {
    const rest = tags.filter((t) => t !== val && t !== FALLBACK_TAG);
    setTags(val === FALLBACK_TAG ? [FALLBACK_TAG] : [val, ...rest].slice(0, 10));
  };

  const addTag = (raw: string) => {
    const cleaned = raw.trim().replace(/^#/, '').slice(0, 60);
    if (!cleaned) return;
    setTags((prev) => {
      const base = prev.filter((t) => t !== FALLBACK_TAG);
      if (base.some((t) => t.toLowerCase() === cleaned.toLowerCase())) return prev;
      return [...base, cleaned].slice(0, 10);
    });
  };

  const removeTagAt = (idx: number) => {
    setTags((prev) => {
      const next = prev.filter((_, i) => i !== idx);
      return next.length > 0 ? next : [FALLBACK_TAG];
    });
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const compressed = await compressImageFile(file);
      setPhotoPreview(compressed);
      setKeepExistingPhoto(false);
    } catch (err) {
      onShowToast(err instanceof Error ? err.message : 'Gagal memproses gambar.', 'error');
    }
  };

  // Validate body and open separate floating PIC confirmation modal
  const handleOpenPicConfirm = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanBody = body.trim();
    if (!cleanBody) {
      onShowToast('Isi solusi atau pesan permintaan info wajib diisi terlebih dahulu.', 'error');
      bodyTextareaRef.current?.focus();
      return;
    }
    setPicConfirmOpen(true);
  };

  // Floating Confirmation Modal -> Final Submit to Firestore after PIC input
  const handleFinalConfirmSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanPic = engPic.trim();
    const cleanBody = body.trim();
    if (!cleanPic) {
      onShowToast('Nama PIC Engineering wajib diisi untuk konfirmasi pengiriman.', 'error');
      picConfirmInputRef.current?.focus();
      return;
    }
    if (!cleanBody) {
      onShowToast('Isi pesan/solusi tidak boleh kosong.', 'error');
      setPicConfirmOpen(false);
      bodyTextareaRef.current?.focus();
      return;
    }

    const retainExisting = !photoPreview && keepExistingPhoto && Boolean(existingEngPhotoId);

    if (actionMode === 'need_info' && !isSolved) {
      await onSendEngReplyNeedInfo({
        ticketId: ticket.id,
        revisionRequestedBy: cleanPic,
        revisionNote: cleanBody,
        photoDataUrl: photoPreview,
        keepPhotoId: retainExisting ? existingEngPhotoId : '',
        isRevision: isRevisingSentEngAnswer,
      });
    } else {
      await onSendEngSolution({
        ticketId: ticket.id,
        engPic: cleanPic,
        engSolution: cleanBody,
        tags: tags.length > 0 ? tags : [FALLBACK_TAG],
        engPhotoDataUrl: photoPreview,
        keepExistingEngPhoto: retainExisting,
        keepPhotoId: retainExisting ? existingEngPhotoId : '',
        isRevision: isRevisingSentEngAnswer,
      });
    }
    setPicConfirmOpen(false);
    onClose();
  };

  const isNeedInfoAction = actionMode === 'need_info' && !isSolved;

  return (
    <>
      <div
        className="fixed inset-0 bg-slate-900/65 backdrop-blur-md z-120 flex flex-col p-2 sm:p-4 lg:p-5 overflow-hidden"
        role="dialog"
        aria-modal="true"
        aria-labelledby="engValidationComparisonTitle"
      >
        <div className="w-full h-full max-w-[1680px] mx-auto glass-panel rounded-2xl overflow-hidden shadow-2xl animate-modal-enter flex flex-col border border-white/90">
          {/* Top Full-Screen Header Bar */}
          <div className="px-5 py-3 glass-header-eng border-b border-blue-200/80 flex items-center justify-between gap-3 flex-wrap shrink-0">
            <div className="flex items-center gap-2.5 flex-wrap min-w-0">
              <span className="px-2.5 py-1 text-xs font-extrabold text-blue-900 bg-white/90 border border-blue-200/90 rounded-lg inline-flex items-center gap-1.5 shadow-2xs">
                <Maximize2 className="w-3.5 h-3.5 text-blue-600" />
                {isRevisingSentEngAnswer
                  ? 'Edit & Komparasi Layar Penuh'
                  : 'Validasi & Komparasi Layar Penuh'}
              </span>

              <h2
                id="engValidationComparisonTitle"
                className="font-mono-tabular text-sm sm:text-base font-extrabold text-slate-900"
              >
                {ticket.assyNo} · {ticket.cctNo}
                {ticket.wpNo ? ` · WP ${ticket.wpNo}` : ''}
              </h2>

              <span className={`font-mono-tabular text-xs font-bold ${pMeta.textClass}`}>
                {pMeta.shortLabel}
              </span>

              <span
                className={`px-2.5 py-0.5 text-xs font-bold rounded-lg border ${
                  isNeedInfoAction
                    ? 'bg-amber-50/90 text-amber-900 border-amber-300'
                    : 'bg-emerald-50/90 text-emerald-900 border-emerald-300'
                }`}
              >
                {isNeedInfoAction
                  ? isRevisingSentEngAnswer
                    ? 'Revisi Permintaan Info'
                    : 'Kirim Permintaan Info'
                  : isRevisingSentEngAnswer
                    ? `Revisi Solusi #${activeRound.roundNumber}`
                    : `Solusi Final #${activeRound.roundNumber} (Solved)`}
              </span>
            </div>

            <button
              type="button"
              disabled={submitting}
              onClick={() => {
                setPicConfirmOpen(false);
                onClose();
              }}
              aria-label="Tutup modal validasi"
              className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-white/80 rounded-xl cursor-pointer transition-colors shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* SYNCHRONIZED 2-COLUMN HEADERS */}
          <div className="grid grid-cols-1 lg:grid-cols-2 divide-y lg:divide-y-0 lg:divide-x divide-slate-200/80 shrink-0">
            {/* Left Header: Produksi */}
            <div className="px-5 h-11 bg-orange-50/85 border-t-2 border-t-orange-400 border-b border-b-orange-200/80 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <Factory className="w-4 h-4 text-orange-700 shrink-0" />
                <span className="text-xs sm:text-sm font-extrabold text-orange-950 truncate">
                  Kolom Produksi · Keluhan & Lampiran #{activeRound.roundNumber}
                </span>
              </div>
              <span className="font-mono-tabular text-xs font-semibold text-orange-900/80 shrink-0">
                {activeRound.prodMessages.length > 1
                  ? `${activeRound.prodMessages.length} Versi Input`
                  : formatDateTime(activeRound.prodMessages[0]?.sentAtMs || ticket.reportedAtMs)}
              </span>
            </div>

            {/* Right Header: Engineering + Mode Switcher */}
            <div className="px-5 h-11 bg-sky-50/85 border-t-2 border-t-blue-500 border-b border-b-blue-200/80 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <Cpu className="w-4 h-4 text-blue-700 shrink-0" />
                <span className="text-xs sm:text-sm font-extrabold text-blue-950 truncate">
                  Kolom Engineering · Edit Jawaban & Lampiran #{activeRound.roundNumber}
                </span>
              </div>

              {!isSolved && (
                <div className="flex items-center gap-1 p-0.5 bg-white/90 border border-blue-200 rounded-xl shrink-0">
                  <button
                    type="button"
                    onClick={() => handleModeSwitch('solution')}
                    className={`px-2.5 py-1 text-[0.7rem] font-bold rounded-lg cursor-pointer inline-flex items-center gap-1 transition-colors whitespace-nowrap ${
                      actionMode === 'solution'
                        ? 'bg-emerald-600 text-white'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Check className="w-3 h-3" />
                    Solusi & Solve
                  </button>
                  <button
                    type="button"
                    onClick={() => handleModeSwitch('need_info')}
                    className={`px-2.5 py-1 text-[0.7rem] font-bold rounded-lg cursor-pointer inline-flex items-center gap-1 transition-colors whitespace-nowrap ${
                      actionMode === 'need_info'
                        ? 'bg-amber-600 text-white'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <MessageSquareWarning className="w-3 h-3" />
                    Minta Info
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* UNIFIED SIDE-BY-SIDE COMPARISON & EDITING BODY */}
          <form
            onSubmit={handleOpenPicConfirm}
            className="flex-1 flex flex-col min-h-0 overflow-hidden"
          >
            <div className="flex-1 overflow-y-auto grid grid-cols-1 lg:grid-cols-2 divide-y lg:divide-y-0 lg:divide-x divide-slate-200/80 bg-white/55 items-stretch">
              {/* LEFT COLUMN: KELUHAN PRODUKSI + COMPACT ATTACHMENT */}
              <div className="p-5 sm:p-6 bg-orange-50/15 flex flex-col justify-between gap-5">
                <div className="space-y-4">
                  {activeRound.prodMessages.map((msg, idx) => {
                    const hasMultipleProd = activeRound.prodMessages.length > 1;
                    const isLatestProd = idx === activeRound.prodMessages.length - 1;
                    const revisionLabel = hasMultipleProd
                      ? isLatestProd
                        ? 'Setelah Revisi'
                        : activeRound.prodMessages.length === 2
                          ? 'Sebelum Revisi'
                          : `Sebelum Revisi #${idx + 1}`
                      : 'Input Produksi';

                    return (
                      <div
                        key={msg.id}
                        className={`space-y-2 ${
                          idx > 0 ? 'pt-4 border-t border-orange-200/60' : ''
                        } ${hasMultipleProd && !isLatestProd ? 'opacity-70' : ''}`}
                      >
                        <div className="flex items-center justify-between gap-2 flex-wrap text-xs">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span
                              className={`px-2 py-0.5 text-[0.7rem] font-extrabold rounded-md ${
                                hasMultipleProd
                                  ? isLatestProd
                                    ? 'bg-orange-600 text-white'
                                    : 'bg-slate-200 text-slate-700'
                                  : 'bg-orange-100 text-orange-900'
                              }`}
                            >
                              {revisionLabel}
                            </span>
                            <span className="font-bold text-slate-900">{msg.senderName}</span>
                          </div>
                          <span className="font-mono-tabular text-[0.7rem] text-slate-500">
                            {formatDateTime(msg.sentAtMs)}
                          </span>
                        </div>

                        <p className="text-sm sm:text-[0.95rem] text-slate-900 whitespace-pre-wrap leading-relaxed break-words">
                          {msg.body}
                        </p>
                      </div>
                    );
                  })}

                  {/* Collapsible Earlier Solved Rounds Reference */}
                  {earlierRounds.length > 0 && (
                    <div className="pt-3 border-t border-orange-200/50">
                      <button
                        type="button"
                        onClick={() => setShowEarlierRounds((v) => !v)}
                        className="text-xs font-bold text-slate-600 hover:text-slate-900 inline-flex items-center gap-1 cursor-pointer"
                      >
                        {showEarlierRounds ? (
                          <ChevronDown className="w-3.5 h-3.5" />
                        ) : (
                          <ChevronRight className="w-3.5 h-3.5" />
                        )}
                        <span>Riwayat {earlierRounds.length} Masalah Sebelumnya</span>
                      </button>

                      {showEarlierRounds && (
                        <div className="mt-2.5 space-y-2.5">
                          {earlierRounds.map((er) => (
                            <div
                              key={er.roundNumber}
                              className="pt-2 border-t border-slate-200/70 text-xs space-y-1"
                            >
                              <div className="font-bold text-slate-700">
                                Masalah #{er.roundNumber} (Solved)
                              </div>
                              {er.prodMessages[0] && (
                                <p className="text-slate-600 line-clamp-2">
                                  <strong className="text-orange-800">Produksi:</strong>{' '}
                                  {er.prodMessages[0].body}
                                </p>
                              )}
                              {er.solutionMessage && (
                                <p className="text-slate-600 line-clamp-2">
                                  <strong className="text-blue-800">Solusi #{er.roundNumber}:</strong>{' '}
                                  {er.solutionMessage.body}
                                </p>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* Compact Production Attachment Preview */}
                <div className="pt-3 border-t border-orange-200/50 space-y-2">
                  <div className="flex items-center justify-between gap-2 text-xs text-slate-600">
                    <span className="font-bold text-orange-950 inline-flex items-center gap-1.5">
                      <Paperclip className="w-3.5 h-3.5 text-orange-600" />
                      Lampiran Produksi
                    </span>
                    <span className="text-[0.7rem] text-slate-500">
                      Assy <strong className="text-slate-700">{ticket.assyNo}</strong> · CCT{' '}
                      <strong className="text-slate-700">{ticket.cctNo}</strong>
                    </span>
                  </div>

                  {latestProdPhotoMsg?.hasPhoto ? (
                    latestProdPhotoSrc ? (
                      <div className="flex items-center gap-3">
                        <img
                          src={latestProdPhotoSrc}
                          referrerPolicy="no-referrer"
                          alt={`Lampiran Produksi ${ticket.assyNo}`}
                          onClick={() =>
                            onZoomImage(
                              latestProdPhotoSrc,
                              `Lampiran Produksi #${activeRound.roundNumber} (${ticket.assyNo})`
                            )
                          }
                          className="block max-h-[96px] max-w-[160px] object-contain rounded-lg bg-slate-950 cursor-zoom-in shrink-0"
                        />
                        <div className="space-y-1">
                          <button
                            type="button"
                            onClick={() =>
                              onZoomImage(
                                latestProdPhotoSrc,
                                `Lampiran Produksi #${activeRound.roundNumber} (${ticket.assyNo})`
                              )
                            }
                            className="text-xs font-bold text-orange-800 hover:underline cursor-pointer inline-flex items-center gap-1"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            Klik gambar untuk perbesar
                          </button>
                          <p className="text-[0.7rem] text-slate-500">
                            Lampiran tetap ringkas agar fokus teks keluhan tetap jelas.
                          </p>
                        </div>
                      </div>
                    ) : (
                      <p className="text-xs text-slate-500">
                        {latestProdPhotoMsg.photoId &&
                        latestProdPhotoMsg.photoId in photoCache &&
                        !photoCache[latestProdPhotoMsg.photoId]
                          ? 'Foto lampiran Produksi tidak tersedia.'
                          : 'Memuat gambar lampiran Produksi...'}
                      </p>
                    )
                  ) : (
                    <p className="text-xs text-slate-400">
                      Tidak ada foto lampiran Produksi pada putaran ini.
                    </p>
                  )}
                </div>
              </div>

              {/* RIGHT COLUMN: DIRECT ENGINEERING EDITOR + COMPACT ATTACHMENT */}
              <div className="p-5 sm:p-6 bg-sky-50/15 flex flex-col justify-between gap-4">
                <div className="flex-1 flex flex-col gap-4">
                  {/* Previous Sent Engineering Answer Reference (when revising or after Prod clarification) */}
                  {latestEngMsgInRound && (
                    <div
                      className={`pb-4 border-b border-blue-200/60 space-y-1.5 ${
                        isRespondingAfterClarification ? 'opacity-90' : 'opacity-75'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 flex-wrap text-xs">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span
                            className={`px-2 py-0.5 text-[0.7rem] font-extrabold rounded-md inline-flex items-center gap-1 ${
                              isRespondingAfterClarification
                                ? 'bg-amber-100 text-amber-900'
                                : 'bg-slate-200 text-slate-700'
                            }`}
                          >
                            <History className="w-3 h-3" />
                            {isRespondingAfterClarification
                              ? 'Permintaan Info Sebelumnya'
                              : 'Sebelum Revisi'}
                          </span>
                          <span className="font-bold text-slate-800">
                            {latestEngMsgInRound.senderName}
                          </span>
                          <span className="text-slate-500 font-semibold">
                            ·{' '}
                            {latestEngMsgInRound.kind === 'solution'
                              ? 'Solusi Final'
                              : 'Permintaan Info'}
                          </span>
                        </div>
                        <span className="font-mono-tabular text-[0.7rem] text-slate-500">
                          {formatDateTime(latestEngMsgInRound.sentAtMs)}
                        </span>
                      </div>
                      <p className="text-sm text-slate-700 whitespace-pre-wrap leading-relaxed break-words">
                        {latestEngMsgInRound.body}
                      </p>
                    </div>
                  )}

                  {/* Direct Answer Textarea */}
                  <div className="flex-1 flex flex-col gap-2">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <label
                        htmlFor="modalEngBody"
                        className="text-xs font-extrabold text-slate-900"
                      >
                        {isNeedInfoAction
                          ? isRevisingSentEngAnswer
                            ? 'Revisi Pesan Permintaan Info'
                            : 'Pesan Permintaan Info ke Produksi'
                          : isRevisingSentEngAnswer
                            ? `Revisi Solusi Teknis & Validasi #${activeRound.roundNumber}`
                            : `Solusi Teknis & Validasi #${activeRound.roundNumber}`}{' '}
                        <span className="text-red-600">*</span>
                      </label>
                      <div className="flex items-center gap-2.5">
                        <span
                          className={`text-xs font-bold ${
                            isNeedInfoAction ? 'text-amber-700' : 'text-emerald-700'
                          }`}
                        >
                          {isNeedInfoAction ? 'Permintaan Info' : 'Solusi Final (Solved)'}
                        </span>
                        <span className="inline-flex items-center gap-1 text-[0.65rem] font-medium text-slate-400">
                          <kbd className="px-1 py-0.5 font-mono-tabular font-semibold text-slate-500 bg-slate-100 border border-slate-200 rounded leading-none">
                            Ctrl+Enter
                          </kbd>
                          <span>Lanjut</span>
                        </span>
                      </div>
                    </div>

                    <div className="relative overflow-hidden flex-1 flex flex-col rounded-xl border border-slate-300/90 bg-white/95 transition-colors focus-within:border-blue-600 focus-within:ring-2 focus-within:ring-blue-600/15">
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-x-0 bottom-6 z-0 flex items-end justify-center px-6"
                      >
                        <ValidationStampBadge
                          variant={isNeedInfoAction ? 'need_info' : 'solved'}
                          size="stamp"
                        />
                      </div>
                      <textarea
                        ref={bodyTextareaRef}
                        id="modalEngBody"
                        rows={8}
                        value={body}
                        onChange={(e) => setBody(e.target.value)}
                        onKeyDown={(e) => {
                          if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                            e.preventDefault();
                            e.currentTarget.form?.requestSubmit();
                          }
                        }}
                        maxLength={isNeedInfoAction ? 1000 : 2900}
                        required
                        className="relative z-10 w-full flex-1 min-h-[250px] px-4 py-3 text-sm sm:text-[0.95rem] border-0 bg-transparent text-slate-900 leading-relaxed resize-y focus:outline-none"
                      />
                    </div>

                    {/* Category Tags Selector */}
                    {actionMode === 'solution' ? (
                      <div className="space-y-2 pt-1">
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <span className="text-[0.72rem] font-bold text-slate-600">
                            Kategori Solusi:
                          </span>
                          <div className="flex items-center gap-1.5">
                            <select
                              aria-label="Kategori Tag"
                              value={allPresetTags.includes(primaryTag) ? primaryTag : FALLBACK_TAG}
                              onChange={(e) => handlePrimaryTagChange(e.target.value)}
                              className="px-2.5 py-1 text-xs font-semibold border border-slate-300 rounded-lg bg-white text-slate-800 cursor-pointer"
                            >
                              {allPresetTags.map((t) => (
                                <option key={t} value={t}>
                                  {t}
                                </option>
                              ))}
                            </select>
                            <button
                              type="button"
                              onClick={() => setShowTagEditor((v) => !v)}
                              className="px-2.5 py-1 text-xs font-semibold text-blue-700 hover:bg-blue-50 rounded-lg cursor-pointer inline-flex items-center gap-1"
                            >
                              <Tag className="w-3.5 h-3.5" />
                              <span>({tags.length})</span>
                            </button>
                          </div>
                        </div>

                        {showTagEditor && (
                          <div className="p-3 bg-white/90 border border-slate-200 rounded-xl space-y-2">
                            <div className="flex flex-wrap gap-1.5">
                              {tags.map((t, idx) => (
                                <span
                                  key={`${t}-${idx}`}
                                  className="inline-flex items-center gap-1 px-2 py-0.5 text-xs font-semibold bg-slate-50 border border-slate-200 rounded-md text-blue-800"
                                >
                                  {t}
                                  <button
                                    type="button"
                                    onClick={() => removeTagAt(idx)}
                                    className="text-slate-400 hover:text-red-600 cursor-pointer font-bold"
                                  >
                                    &times;
                                  </button>
                                </span>
                              ))}
                            </div>
                            <div className="flex gap-1.5 items-center">
                              <input
                                type="text"
                                value={customTag}
                                onChange={(e) => setCustomTag(e.target.value)}
                                maxLength={60}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') {
                                    e.preventDefault();
                                    addTag(customTag);
                                    setCustomTag('');
                                  }
                                }}
                                className="flex-1 px-2.5 py-1 text-xs border border-slate-300 rounded-lg bg-white text-slate-900"
                              />
                              <button
                                type="button"
                                onClick={() => {
                                  addTag(customTag);
                                  setCustomTag('');
                                }}
                                className="px-2.5 py-1 text-xs font-semibold bg-slate-100 border border-slate-300 rounded-lg cursor-pointer inline-flex items-center gap-1"
                              >
                                <span>+ Tambah</span>
                                <kbd className="px-1 py-0.5 text-[0.6rem] font-mono-tabular text-slate-500 bg-white border border-slate-200 rounded leading-none">
                                  Enter ↵
                                </kbd>
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    ) : (
                      <p className="text-[0.72rem] text-amber-800 font-semibold">
                        Status pesan akan berubah menjadi Perlu Info di Kotak Masuk Produksi.
                      </p>
                    )}
                  </div>
                </div>

                {/* Compact Engineering Attachment Preview */}
                <div className="pt-3 border-t border-blue-200/50 space-y-2">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-bold text-blue-950 inline-flex items-center gap-1.5">
                      <Paperclip className="w-3.5 h-3.5 text-blue-600" />
                      Lampiran Engineering
                    </span>
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="text-xs font-bold text-slate-700 hover:text-blue-700 cursor-pointer inline-flex items-center gap-1"
                      >
                        <Camera className="w-3.5 h-3.5" />
                        {effectiveEngPhotoSrc ? 'Ganti Foto' : 'Tambah Foto (Ctrl+V)'}
                      </button>
                      {effectiveEngPhotoSrc && (
                        <button
                          type="button"
                          onClick={() => {
                            setPhotoPreview(null);
                            setKeepExistingPhoto(false);
                          }}
                          className="text-xs font-bold text-red-600 hover:underline cursor-pointer inline-flex items-center gap-1"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Hapus
                        </button>
                      )}
                    </div>
                  </div>

                  {effectiveEngPhotoSrc ? (
                    <div className="flex items-center gap-3">
                      <img
                        src={effectiveEngPhotoSrc}
                        referrerPolicy="no-referrer"
                        alt={`Preview Lampiran Engineering ${ticket.assyNo}`}
                        onClick={() =>
                          onZoomImage(
                            effectiveEngPhotoSrc,
                            `Preview Lampiran Engineering #${activeRound.roundNumber} (${ticket.assyNo})`
                          )
                        }
                        className="block max-h-[96px] max-w-[160px] object-contain rounded-lg bg-slate-950 cursor-zoom-in shrink-0"
                      />
                      <div className="space-y-1">
                        <button
                          type="button"
                          onClick={() =>
                            onZoomImage(
                              effectiveEngPhotoSrc,
                              `Preview Lampiran Engineering #${activeRound.roundNumber} (${ticket.assyNo})`
                            )
                          }
                          className="text-xs font-bold text-blue-800 hover:underline cursor-pointer inline-flex items-center gap-1"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          Klik gambar untuk perbesar
                        </button>
                        <p className="text-[0.7rem] text-slate-500">
                          {photoPreview
                            ? 'Foto lampiran baru siap dikirim.'
                            : 'Foto lampiran tersimpan.'}
                        </p>
                      </div>
                    </div>
                  ) : (
                    <p className="text-xs text-slate-400">
                      Tidak ada foto lampiran Engineering (opsional — tempel Ctrl+V atau klik Tambah Foto).
                    </p>
                  )}
                </div>
              </div>
            </div>

            {/* hidden file input for Engineering photo */}
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handleFileChange}
              className="hidden"
            />

            {/* Clean Bottom Action Bar */}
            <div className="px-5 py-3.5 bg-white/95 backdrop-blur-md border-t border-slate-200/90 flex items-center justify-between gap-3 flex-wrap shrink-0">
              <button
                type="button"
                disabled={submitting}
                onClick={() => {
                  setPicConfirmOpen(false);
                  onClose();
                }}
                className="px-4 py-2 text-xs sm:text-sm font-bold text-slate-700 bg-white border border-slate-300 rounded-xl hover:bg-slate-100 cursor-pointer transition-colors"
              >
                Batal
              </button>

              <button
                type="submit"
                disabled={submitting || !body.trim()}
                className={`px-5 py-2.5 text-xs sm:text-sm font-extrabold text-white rounded-xl cursor-pointer inline-flex items-center gap-2 disabled:opacity-50 shadow-sm transition-all whitespace-nowrap ${
                  isNeedInfoAction
                    ? 'bg-amber-600 hover:bg-amber-700 shadow-amber-500/20'
                    : 'bg-blue-600 hover:bg-blue-700 shadow-blue-500/20'
                }`}
              >
                <Send className="w-4 h-4" />
                <span>
                  {submitting
                    ? 'Mengirim ke Produksi...'
                    : isNeedInfoAction
                      ? 'Kirim Permintaan Info'
                      : isRevisingSentEngAnswer
                        ? 'Kirim Revisi Jawaban'
                        : `Kirim Solusi #${activeRound.roundNumber}`}
                </span>
              </button>
            </div>
          </form>
        </div>
      </div>

      {/* SEPARATE FLOATING CONFIRMATION MODAL FOR PIC ENGINEERING INPUT */}
      {picConfirmOpen && (
        <div
          className="fixed inset-0 bg-slate-900/55 backdrop-blur-xs z-130 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="picConfirmModalTitle"
          onClick={(e) => {
            if (e.target === e.currentTarget && !submitting) {
              setPicConfirmOpen(false);
            }
          }}
        >
          <form
            onSubmit={handleFinalConfirmSubmit}
            className="glass-panel border border-white/95 rounded-2xl max-w-md w-full overflow-hidden shadow-2xl animate-modal-enter"
          >
            <div className="px-5 py-3.5 glass-header-eng border-b border-blue-200/80 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 min-w-0">
                <UserCheck className="w-4 h-4 text-blue-700 shrink-0" />
                <h3
                  id="picConfirmModalTitle"
                  className="text-sm font-extrabold text-slate-900 truncate"
                >
                  Konfirmasi PIC Engineering
                </h3>
              </div>
              <button
                type="button"
                disabled={submitting}
                onClick={() => setPicConfirmOpen(false)}
                aria-label="Tutup konfirmasi PIC"
                className="p-1 text-slate-500 hover:text-slate-900 hover:bg-white/80 rounded-lg cursor-pointer transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 bg-white/85">
              <div className="text-xs text-slate-600 space-y-1">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="font-mono-tabular font-bold text-slate-800">
                    {ticket.assyNo} · {ticket.cctNo}
                  </span>
                  <span
                    className={`font-bold ${
                      isNeedInfoAction ? 'text-amber-700' : 'text-emerald-700'
                    }`}
                  >
                    {isNeedInfoAction
                      ? 'Permintaan Info'
                      : isRevisingSentEngAnswer
                        ? `Revisi Solusi #${activeRound.roundNumber}`
                        : `Solusi Final #${activeRound.roundNumber}`}
                  </span>
                </div>
                <p className="text-slate-500">
                  Masukkan nama PIC Engineering penanggung jawab sebelum mengirim ke Produksi.
                </p>
              </div>

              <div>
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <label
                    htmlFor="confirmEngPicInput"
                    className="text-xs font-extrabold text-slate-900"
                  >
                    Nama PIC Engineering <span className="text-red-600">*</span>
                  </label>
                  <span className="inline-flex items-center gap-1 text-[0.65rem] font-medium text-slate-400">
                    <kbd className="px-1 py-0.5 font-mono-tabular font-semibold text-slate-500 bg-slate-100 border border-slate-200 rounded leading-none">
                      Enter ↵
                    </kbd>
                    <span>Kirim</span>
                  </span>
                </div>
                <input
                  ref={picConfirmInputRef}
                  id="confirmEngPicInput"
                  type="text"
                  list="engPicConfirmHistoryList"
                  value={engPic}
                  onChange={(e) => setEngPic(e.target.value)}
                  maxLength={80}
                  required
                  className="w-full px-3.5 py-2.5 text-sm font-bold border border-blue-400 rounded-xl bg-white text-slate-900 focus:outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20"
                />
                <datalist id="engPicConfirmHistoryList">
                  {engPicHistory.map((item) => (
                    <option key={item} value={item} />
                  ))}
                </datalist>
              </div>

              <div className="pt-2 flex items-center justify-between gap-2.5">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => setPicConfirmOpen(false)}
                  className="px-4 py-2 text-xs sm:text-sm font-semibold text-slate-700 bg-white border border-slate-300 rounded-xl hover:bg-slate-100 cursor-pointer"
                >
                  Batal
                </button>

                <button
                  type="submit"
                  disabled={submitting || !engPic.trim() || !body.trim()}
                  className={`px-4 py-2 text-xs sm:text-sm font-extrabold text-white rounded-xl cursor-pointer inline-flex items-center gap-1.5 disabled:opacity-50 shadow-sm transition-colors ${
                    isNeedInfoAction
                      ? 'bg-amber-600 hover:bg-amber-700'
                      : 'bg-blue-600 hover:bg-blue-700'
                  }`}
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{submitting ? 'Mengirim...' : 'Konfirmasi & Kirim'}</span>
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </>
  );
}
