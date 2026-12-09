import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Camera,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Cpu,
  Eye,
  Factory,
  History,
  Maximize2,
  MessageSquareWarning,
  Paperclip,
  Pencil,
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
  const [step, setStep] = useState<'draft' | 'confirm_fullscreen'>('draft');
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

  const isRevisingSentEngAnswer = Boolean(latestEngMsgInRound);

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
    setStep('draft');
    const latestEng =
      activeRound && activeRound.engMessages.length > 0
        ? activeRound.engMessages[activeRound.engMessages.length - 1]
        : null;

    const initialMode: 'solution' | 'need_info' =
      latestEng?.kind === 'need_info' && ticket.status === 'need_info' ? 'need_info' : 'solution';

    setActionMode(initialMode);
    setEngPic(defaultEngPic || ticket.engPic || ticket.revisionRequestedBy || '');

    if (latestEng) {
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
    setKeepExistingPhoto(true);
    setShowEarlierRounds(false);
  }, [open, ticket?.id]);

  // Focus & select PIC input when entering Step 2 (full-screen confirmation)
  useEffect(() => {
    if (!open || step !== 'confirm_fullscreen') return;
    const timer = window.setTimeout(() => {
      picConfirmInputRef.current?.focus();
      picConfirmInputRef.current?.select();
    }, 60);
    return () => window.clearTimeout(timer);
  }, [open, step]);

  // Ensure incoming round photos (both Prod and Eng) are loaded
  useEffect(() => {
    if (!open || !activeRound) return;
    [...activeRound.prodMessages, ...activeRound.engMessages].forEach((m) => {
      if (m.hasPhoto && m.photoId && !photoCache[m.photoId]) {
        onEnsurePhoto(m.photoId);
      }
    });
    if (existingEngPhotoId && !photoCache[existingEngPhotoId]) {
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

  if (!open || !ticket || !activeRound) return null;

  const isSolved = ticket.status === 'solved';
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

  // Step 1 -> Step 2 (Open Full-Screen Side-by-Side Comparison & PIC Confirmation Modal)
  const handleProceedToConfirm = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanBody = body.trim();
    if (!cleanBody) {
      onShowToast('Isi solusi atau pesan permintaan info wajib diisi terlebih dahulu.', 'error');
      bodyTextareaRef.current?.focus();
      return;
    }
    setStep('confirm_fullscreen');
  };

  // Step 2 -> Final Submit to Firestore after PIC input & full-screen comparison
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
      setStep('draft');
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
    onClose();
  };

  // ===========================================================================
  // STEP 2: FULL-SCREEN RE-CONFIRMATION & SIDE-BY-SIDE COMPARISON MODAL
  //         (ROW-SYNCHRONIZED 2-COLUMN GRID + HIGHLIGHTED PIC INPUT)
  // ===========================================================================
  if (step === 'confirm_fullscreen') {
    const isNeedInfoAction = actionMode === 'need_info' && !isSolved;
    const isPicFilled = Boolean(engPic.trim());

    return (
      <div
        className="fixed inset-0 bg-slate-900/65 backdrop-blur-md z-120 flex flex-col p-2 sm:p-4 lg:p-5 overflow-hidden"
        role="dialog"
        aria-modal="true"
        aria-labelledby="engFullscreenConfirmTitle"
      >
        <div className="w-full h-full max-w-[1680px] mx-auto glass-panel rounded-2xl overflow-hidden shadow-2xl animate-modal-enter flex flex-col border border-white/90">
          {/* Top Full-Screen Header Bar */}
          <div className="px-5 py-3 glass-header-eng border-b border-blue-200/80 flex items-center justify-between gap-3 flex-wrap shrink-0">
            <div className="flex items-center gap-2.5 flex-wrap min-w-0">
              <span className="px-2.5 py-1 text-xs font-extrabold text-blue-900 bg-white/90 border border-blue-200/90 rounded-lg inline-flex items-center gap-1.5 shadow-2xs">
                <Maximize2 className="w-3.5 h-3.5 text-blue-600" />
                Konfirmasi Ulang & Komparasi Layar Penuh
              </span>

              <h2
                id="engFullscreenConfirmTitle"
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

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={submitting}
                onClick={() => setStep('draft')}
                className="px-3.5 py-1.5 text-xs font-bold text-slate-800 bg-white/90 border border-slate-300/90 rounded-xl hover:bg-white cursor-pointer inline-flex items-center gap-1.5 shadow-2xs transition-colors"
              >
                <Pencil className="w-3.5 h-3.5 text-blue-600" />
                <span>Kembali & Edit Jawaban</span>
              </button>

              <button
                type="button"
                disabled={submitting}
                onClick={onClose}
                aria-label="Tutup konfirmasi"
                className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-white/80 rounded-xl cursor-pointer transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* ROW 1: SYNCHRONIZED 2-COLUMN HEADERS (100% FLUSH HEIGHT) */}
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

            {/* Right Header: Engineering */}
            <div className="px-5 h-11 bg-sky-50/85 border-t-2 border-t-blue-500 border-b border-b-blue-200/80 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <Cpu className="w-4 h-4 text-blue-700 shrink-0" />
                <span className="text-xs sm:text-sm font-extrabold text-blue-950 truncate">
                  Kolom Engineering · Preview Jawaban & Lampiran #{activeRound.roundNumber}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setStep('draft')}
                className="px-2.5 py-1 text-xs font-bold text-blue-800 bg-white/95 border border-blue-200 rounded-lg hover:bg-white cursor-pointer inline-flex items-center gap-1 shrink-0"
              >
                <Pencil className="w-3 h-3" />
                Edit Jawaban
              </button>
            </div>
          </div>

          {/* SCROLLABLE SYNCHRONIZED COMPARISON BODY (ROW 2: TEXT CARDS + ROW 3: IMAGE FRAMES) */}
          <div className="flex-1 overflow-y-auto flex flex-col bg-white/40">
            {/* ROW 2: SIDE-BY-SIDE MESSAGE CARDS (EQUAL HEIGHT, SEJAJAR KIRI & KANAN) */}
            <div className="grid grid-cols-1 lg:grid-cols-2 divide-y lg:divide-y-0 lg:divide-x divide-slate-200/80 border-b border-slate-200/80 items-stretch shrink-0">
              {/* Left Cell: Production Message Card(s) */}
              <div className="p-4 sm:p-5 bg-orange-50/25 flex flex-col">
                <div className="flex-1 flex flex-col gap-3">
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
                        className={`rounded-2xl p-4 flex flex-col justify-between gap-2.5 transition-all ${
                          isLatestProd ? 'flex-1' : ''
                        } ${
                          hasMultipleProd && !isLatestProd
                            ? 'bg-white/65 border border-orange-200/75 opacity-85'
                            : 'bg-white/95 border-2 border-orange-300/90 shadow-xs'
                        }`}
                      >
                        <div className="space-y-2">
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

                          <p className="text-sm text-slate-800 whitespace-pre-wrap leading-relaxed break-words">
                            {msg.body}
                          </p>
                        </div>

                        <div className="pt-2 border-t border-orange-100/90 flex items-center justify-between gap-2 text-[0.7rem] text-slate-500">
                          <span>
                            Assy: <strong className="text-slate-700">{ticket.assyNo}</strong> · CCT:{' '}
                            <strong className="text-slate-700">{ticket.cctNo}</strong>
                          </span>
                          <span className={`font-bold ${pMeta.textClass}`}>
                            Prioritas: {pMeta.shortLabel}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Right Cell: Engineering Draft / Revision Preview Card(s) */}
              <div className="p-4 sm:p-5 bg-sky-50/25 flex flex-col">
                <div className="flex-1 flex flex-col gap-3">
                  {latestEngMsgInRound && (
                    <div className="rounded-2xl p-4 bg-white/65 border border-blue-200/75 space-y-2 opacity-85">
                      <div className="flex items-center justify-between gap-2 flex-wrap text-xs">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="px-2 py-0.5 text-[0.7rem] font-extrabold rounded-md bg-slate-200 text-slate-700 inline-flex items-center gap-1">
                            <History className="w-3 h-3" />
                            Sebelum Revisi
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

                  {/* Drafted Answer about to be sent (Setelah Revisi or Jawaban Baru) */}
                  <div className="flex-1 rounded-2xl p-4 bg-white/95 border-2 border-blue-400/90 shadow-xs flex flex-col justify-between gap-2.5">
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2 flex-wrap text-xs">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="px-2.5 py-0.5 text-[0.7rem] font-extrabold rounded-md bg-blue-600 text-white">
                            {isRevisingSentEngAnswer
                              ? 'Setelah Revisi (Akan Dikirim)'
                              : 'Preview Jawaban Baru (Akan Dikirim)'}
                          </span>
                          <span
                            className={`font-bold ${
                              isPicFilled ? 'text-blue-900' : 'text-amber-700'
                            }`}
                          >
                            {isPicFilled
                              ? `PIC: ${engPic.trim()}`
                              : '⚠ Isi PIC di kotak bawah sebelum kirim'}
                          </span>
                        </div>
                        <span
                          className={`font-bold ${
                            isNeedInfoAction ? 'text-amber-700' : 'text-emerald-700'
                          }`}
                        >
                          {isNeedInfoAction ? 'Permintaan Info' : 'Solusi Final (Solved)'}
                        </span>
                      </div>

                      <p className="text-sm text-slate-900 whitespace-pre-wrap leading-relaxed break-words">
                        {body.trim()}
                      </p>
                    </div>

                    {!isNeedInfoAction ? (
                      <div className="pt-2 border-t border-slate-100 flex items-center gap-1.5 flex-wrap">
                        <span className="text-[0.7rem] font-bold text-slate-500">Kategori:</span>
                        {tags.map((t, idx) => (
                          <span
                            key={`${t}-${idx}`}
                            className="px-2 py-0.5 text-[0.7rem] font-bold bg-sky-50 text-blue-900 border border-blue-200/80 rounded-md"
                          >
                            {t}
                          </span>
                        ))}
                      </div>
                    ) : (
                      <div className="pt-2 border-t border-slate-100 text-[0.7rem] text-amber-800 font-semibold">
                        Status pesan akan berubah menjadi Perlu Info di Kotak Masuk Produksi.
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* ROW 3: SIDE-BY-SIDE ATTACHMENT IMAGE COMPARISON (100% SEJAJAR KIRI & KANAN) */}
            <div className="grid grid-cols-1 lg:grid-cols-2 divide-y lg:divide-y-0 lg:divide-x divide-slate-200/80 flex-1 items-stretch">
              {/* Left Image Cell: Lampiran Produksi */}
              <div className="p-4 sm:p-5 bg-orange-50/15 flex flex-col">
                <div className="h-7 mb-2.5 flex items-center justify-between gap-2 text-xs shrink-0">
                  <span className="font-extrabold text-orange-950 inline-flex items-center gap-1.5">
                    <Paperclip className="w-3.5 h-3.5 text-orange-600" />
                    Gambar Lampiran Produksi
                  </span>
                  {latestProdPhotoSrc && (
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
                      Perbesar Gambar
                    </button>
                  )}
                </div>

                {latestProdPhotoMsg?.hasPhoto ? (
                  latestProdPhotoSrc ? (
                    <div
                      onClick={() =>
                        onZoomImage(
                          latestProdPhotoSrc,
                          `Lampiran Produksi #${activeRound.roundNumber} (${ticket.assyNo})`
                        )
                      }
                      className="flex-1 h-[320px] lg:h-[360px] w-full rounded-2xl bg-slate-950/95 border-2 border-white/90 shadow-sm p-2.5 flex items-center justify-center cursor-zoom-in overflow-hidden"
                    >
                      <img
                        src={latestProdPhotoSrc}
                        referrerPolicy="no-referrer"
                        alt={`Lampiran Produksi ${ticket.assyNo}`}
                        className="max-h-full max-w-full object-contain rounded-lg"
                      />
                    </div>
                  ) : (
                    <div className="flex-1 h-[320px] lg:h-[360px] w-full rounded-2xl bg-white/60 border border-dashed border-orange-300 flex items-center justify-center text-xs text-slate-500">
                      Memuat gambar lampiran Produksi...
                    </div>
                  )
                ) : (
                  <div className="flex-1 h-[320px] lg:h-[360px] w-full rounded-2xl bg-white/65 border-2 border-dashed border-orange-200/90 flex flex-col items-center justify-center p-6 text-center">
                    <p className="text-xs font-bold text-slate-700">
                      Tidak Ada Foto Lampiran Produksi
                    </p>
                    <p className="text-[0.72rem] text-slate-500 mt-1">
                      Produksi tidak melampirkan foto pada putaran masalah ini.
                    </p>
                  </div>
                )}
              </div>

              {/* Right Image Cell: Lampiran Engineering */}
              <div className="p-4 sm:p-5 bg-sky-50/15 flex flex-col">
                <div className="h-7 mb-2.5 flex items-center justify-between gap-2 text-xs shrink-0">
                  <span className="font-extrabold text-blue-950 inline-flex items-center gap-1.5">
                    <Paperclip className="w-3.5 h-3.5 text-blue-600" />
                    Gambar Lampiran Engineering
                  </span>
                  <div className="flex items-center gap-3">
                    {effectiveEngPhotoSrc && (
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
                        Perbesar Gambar
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="text-xs font-bold text-slate-700 hover:text-blue-700 cursor-pointer inline-flex items-center gap-1"
                    >
                      <Camera className="w-3.5 h-3.5" />
                      {effectiveEngPhotoSrc ? 'Ganti Foto' : 'Tambah Foto'}
                    </button>
                  </div>
                </div>

                {effectiveEngPhotoSrc ? (
                  <div
                    onClick={() =>
                      onZoomImage(
                        effectiveEngPhotoSrc,
                        `Preview Lampiran Engineering #${activeRound.roundNumber} (${ticket.assyNo})`
                      )
                    }
                    className="flex-1 h-[320px] lg:h-[360px] w-full rounded-2xl bg-slate-950/95 border-2 border-white/90 shadow-sm p-2.5 flex items-center justify-center cursor-zoom-in overflow-hidden"
                  >
                    <img
                      src={effectiveEngPhotoSrc}
                      referrerPolicy="no-referrer"
                      alt={`Preview Lampiran Engineering ${ticket.assyNo}`}
                      className="max-h-full max-w-full object-contain rounded-lg"
                    />
                  </div>
                ) : (
                  <div className="flex-1 h-[320px] lg:h-[360px] w-full rounded-2xl bg-white/65 border-2 border-dashed border-blue-200/90 flex flex-col items-center justify-center p-6 text-center">
                    <p className="text-xs font-bold text-slate-700">
                      Tidak Ada Foto Lampiran Engineering
                    </p>
                    <p className="text-[0.72rem] text-slate-500 mt-1">
                      Anda dapat menempel gambar (Ctrl+V) atau klik tombol Tambah Foto jika ingin
                      menyertakan gambar.
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* hidden file input so user can also swap photo directly from comparison screen */}
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={handleFileChange}
            className="hidden"
          />

          {/* Bottom Confirmation Bar — PROMINENTLY HIGHLIGHTED PIC INPUT BOX */}
          <form
            onSubmit={handleFinalConfirmSubmit}
            className="px-5 py-3.5 bg-white/95 backdrop-blur-md border-t-2 border-slate-200/90 flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-4 shrink-0"
          >
            {/* HIGHLIGHTED PIC CALLOUT CONTAINER */}
            <div
              className={`flex flex-col sm:flex-row items-stretch sm:items-center gap-3 px-4 py-2.5 rounded-2xl border-2 transition-all flex-1 max-w-3xl ${
                isPicFilled
                  ? 'bg-gradient-to-r from-blue-50 via-sky-50 to-indigo-50/90 border-blue-500 ring-4 ring-blue-500/15 shadow-xs'
                  : 'bg-gradient-to-r from-amber-50 via-orange-50 to-amber-50/90 border-amber-500 ring-4 ring-amber-400/25 shadow-sm'
              }`}
            >
              <div className="flex items-center gap-2 shrink-0">
                <span
                  className={`px-2 py-0.5 text-[0.68rem] font-extrabold uppercase tracking-wider rounded-md inline-flex items-center gap-1 ${
                    isPicFilled
                      ? 'bg-blue-600 text-white'
                      : 'bg-amber-600 text-white animate-pulse'
                  }`}
                >
                  {isPicFilled ? (
                    <>
                      <UserCheck className="w-3.5 h-3.5" />
                      PIC Terisi
                    </>
                  ) : (
                    <>
                      <AlertCircle className="w-3.5 h-3.5" />
                      Wajib Isi PIC
                    </>
                  )}
                </span>

                <label
                  htmlFor="confirmEngPicInput"
                  className="text-xs sm:text-sm font-extrabold text-slate-900 whitespace-nowrap"
                >
                  Nama PIC Engineering <span className="text-red-600">*</span>
                </label>
              </div>

              <div className="flex-1 min-w-[220px]">
                <input
                  ref={picConfirmInputRef}
                  id="confirmEngPicInput"
                  type="text"
                  list="engPicConfirmHistoryList"
                  value={engPic}
                  onChange={(e) => setEngPic(e.target.value)}
                  maxLength={80}
                  required
                  placeholder="Ketik nama PIC Engineer di sini sebelum kirim..."
                  className={`w-full px-3.5 py-2 text-sm font-extrabold rounded-xl bg-white text-slate-900 transition-all focus:outline-none ${
                    isPicFilled
                      ? 'border-2 border-blue-600 ring-2 ring-blue-500/20 focus:ring-4 focus:ring-blue-500/25'
                      : 'border-2 border-amber-500 ring-2 ring-amber-400/30 placeholder:text-amber-800/70 focus:border-amber-600 focus:ring-4 focus:ring-amber-500/30'
                  }`}
                />
                <datalist id="engPicConfirmHistoryList">
                  {engPicHistory.map((item) => (
                    <option key={item} value={item} />
                  ))}
                </datalist>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 flex-wrap shrink-0">
              <button
                type="button"
                disabled={submitting}
                onClick={() => setStep('draft')}
                className="px-4 py-2.5 text-xs sm:text-sm font-bold text-slate-700 bg-white border border-slate-300 rounded-xl hover:bg-slate-100 cursor-pointer inline-flex items-center gap-1.5 transition-colors"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Edit Jawaban</span>
              </button>

              <button
                type="submit"
                disabled={submitting || !engPic.trim() || !body.trim()}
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
                      ? 'Konfirmasi & Kirim Permintaan Info'
                      : isRevisingSentEngAnswer
                        ? 'Konfirmasi & Kirim Revisi Jawaban'
                        : `Konfirmasi & Kirim Solusi #${activeRound.roundNumber}`}
                </span>
              </button>
            </div>
          </form>
        </div>
      </div>
    );
  }

  // ===========================================================================
  // STEP 1: INITIAL DRAFTING / VALIDATION MODAL (NO PIC FIELD HERE, ALIGNED HEADERS)
  // ===========================================================================
  return (
    <div
      className="fixed inset-0 bg-slate-900/55 backdrop-blur-xs z-110 flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="engValidationModalTitle"
      onClick={(e) => {
        if (e.target === e.currentTarget && !submitting) onClose();
      }}
    >
      <div className="glass-panel border border-white/90 rounded-2xl max-w-5xl w-full overflow-hidden shadow-2xl animate-modal-enter my-auto flex flex-col max-h-[92vh]">
        {/* Modal Top Bar */}
        <div className="px-5 py-3.5 glass-header-eng border-b border-blue-200/75 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-2.5 flex-wrap min-w-0">
            <h2
              id="engValidationModalTitle"
              className="text-sm sm:text-base font-extrabold text-slate-900"
            >
              {isRevisingSentEngAnswer
                ? `Edit / Revisi Jawaban Engineering · Masalah #${activeRound.roundNumber}`
                : `Input Validasi Engineering · Masalah #${activeRound.roundNumber}`}
            </h2>
            <span className="font-mono-tabular text-xs font-bold text-slate-700">
              {ticket.assyNo} · {ticket.cctNo}
              {ticket.wpNo ? ` · WP ${ticket.wpNo}` : ''}
            </span>
            <span className={`font-mono-tabular text-xs font-bold ${pMeta.textClass}`}>
              {pMeta.shortLabel}
            </span>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            aria-label="Tutup modal validasi"
            className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-white/80 rounded-xl cursor-pointer transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* SYNCHRONIZED 2-COLUMN HEADER ROW */}
        <div className="grid grid-cols-1 lg:grid-cols-2 divide-y lg:divide-y-0 lg:divide-x divide-slate-200/80 shrink-0">
          <div className="px-5 h-11 bg-orange-50/80 border-b-2 border-orange-400 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <Factory className="w-4 h-4 text-orange-700 shrink-0" />
              <span className="text-xs font-extrabold text-orange-950 truncate">
                Pesan Masuk Produksi · Keluhan #{activeRound.roundNumber}
              </span>
            </div>
            <span className="font-mono-tabular text-[0.7rem] font-semibold text-orange-800 shrink-0">
              {activeRound.prodMessages[0]
                ? formatDateTime(activeRound.prodMessages[0].sentAtMs)
                : formatDateTime(ticket.reportedAtMs)}
            </span>
          </div>

          <div className="px-5 h-11 bg-sky-50/80 border-b-2 border-blue-500 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <Cpu className="w-4 h-4 text-blue-700 shrink-0" />
              <span className="text-xs font-extrabold text-blue-950 truncate">
                {isRevisingSentEngAnswer
                  ? 'Form Revisi Jawaban Engineering'
                  : 'Form Solusi & Validasi Engineering'}
              </span>
            </div>

            {!isSolved && (
              <div className="flex items-center gap-1 p-0.5 bg-white/90 border border-blue-200 rounded-xl">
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

        {/* SIDE-BY-SIDE BODY: LEFT (INCOMING PRODUKSI) vs RIGHT (OUTGOING ENGINEERING FORM) */}
        <div className="flex-1 overflow-y-auto grid grid-cols-1 lg:grid-cols-2 divide-y lg:divide-y-0 lg:divide-x divide-slate-200/80 bg-white/50 items-stretch">
          {/* LEFT PANE: PESAN MASUK PRODUKSI */}
          <div className="p-5 space-y-4 flex flex-col bg-orange-50/20">
            {activeRound.prodMessages.map((msg, idx) => {
              const photoSrc = msg.hasPhoto && msg.photoId ? photoCache[msg.photoId] : null;
              const hasMultiProd = activeRound.prodMessages.length > 1;
              const isLatestProd = idx === activeRound.prodMessages.length - 1;

              return (
                <div
                  key={msg.id}
                  className={
                    idx > 0 ? 'pt-3.5 border-t border-orange-200/60 space-y-2' : 'space-y-2'
                  }
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-bold text-slate-900 inline-flex items-center gap-1.5 flex-wrap">
                      {hasMultiProd && (
                        <span
                          className={`px-1.5 py-0.5 text-[0.65rem] font-extrabold rounded-md ${
                            isLatestProd
                              ? 'bg-orange-600 text-white'
                              : 'bg-slate-200 text-slate-700'
                          }`}
                        >
                          {isLatestProd ? 'Setelah Revisi' : 'Sebelum Revisi'}
                        </span>
                      )}
                      <span>{msg.senderName}</span>
                    </span>
                    <span className="font-mono-tabular text-[0.7rem] text-slate-400">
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
                              `Lampiran Produksi #${activeRound.roundNumber} (${ticket.assyNo})`
                            )
                          }
                          className="max-w-full max-h-[220px] object-contain rounded-xl border border-slate-200 cursor-zoom-in bg-slate-950"
                        />
                        <div className="inline-flex items-center gap-1 text-[0.7rem] font-semibold text-slate-500">
                          <Paperclip className="w-3 h-3" />
                          Lampiran Produksi (klik untuk perbesar)
                        </div>
                      </div>
                    ) : (
                      <div className="text-xs text-slate-400">Memuat lampiran foto...</div>
                    ))}
                </div>
              );
            })}

            {/* Collapsible Earlier Solved Rounds Reference */}
            {earlierRounds.length > 0 && (
              <div className="pt-3 border-t border-slate-200">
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
                        className="p-3 bg-white/80 border border-slate-200 rounded-xl text-xs space-y-1.5"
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

          {/* RIGHT PANE: FORM VALIDASI / REVISI JAWABAN ENGINEERING (PIC DEFERRED TO STEP 2) */}
          <form onSubmit={handleProceedToConfirm} className="p-5 space-y-4 flex flex-col bg-sky-50/20">
            {/* Show previous sent answer reference if editing an already-sent answer */}
            {latestEngMsgInRound && (
              <div className="p-3 bg-white/75 border border-blue-200/80 rounded-xl space-y-1 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-extrabold text-blue-900 inline-flex items-center gap-1">
                    <History className="w-3.5 h-3.5 text-blue-600" />
                    Jawaban Sebelum Revisi ({latestEngMsgInRound.senderName})
                  </span>
                  <span className="font-mono-tabular text-[0.68rem] text-slate-400">
                    {formatDateTime(latestEngMsgInRound.sentAtMs)}
                  </span>
                </div>
                <p className="text-slate-600 line-clamp-2 whitespace-pre-wrap">
                  {latestEngMsgInRound.body}
                </p>
              </div>
            )}

            {/* Solution / Reply Message Body */}
            <div className="flex-1 flex flex-col">
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <label
                  htmlFor="modalEngBody"
                  className="block text-xs font-extrabold text-slate-900"
                >
                  {actionMode === 'need_info' && !isSolved
                    ? isRevisingSentEngAnswer
                      ? 'Revisi Pesan Permintaan Info'
                      : 'Pesan Permintaan Info ke Produksi'
                    : isRevisingSentEngAnswer
                      ? `Revisi Solusi Teknis & Validasi #${activeRound.roundNumber}`
                      : `Solusi Teknis & Validasi #${activeRound.roundNumber}`}{' '}
                  <span className="text-red-600">*</span>
                </label>
                <span className="text-[0.68rem] font-semibold text-blue-700">
                  Nama PIC diisi pada layar konfirmasi berikutnya
                </span>
              </div>

              <textarea
                ref={bodyTextareaRef}
                id="modalEngBody"
                rows={7}
                value={body}
                onChange={(e) => setBody(e.target.value)}
                maxLength={actionMode === 'need_info' && !isSolved ? 1000 : 2900}
                required
                placeholder={
                  actionMode === 'need_info' && !isSolved
                    ? 'Tuliskan informasi tambahan, pengukuran, atau foto yang dibutuhkan dari Produksi...'
                    : 'Tuliskan solusi teknis, nomor ECN / standar drawing, serta instruksi perbaikan...'
                }
                className="w-full flex-1 px-3.5 py-2.5 text-sm border border-slate-300/90 rounded-xl bg-white/95 text-slate-900 leading-relaxed resize-y focus:outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/15"
              />
            </div>

            {/* Attachment Photo & Tags */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-xl hover:bg-slate-100 cursor-pointer inline-flex items-center gap-1.5"
                >
                  <Camera className="w-3.5 h-3.5 text-slate-500" />
                  <span>
                    {effectiveEngPhotoSrc ? 'Ganti Foto Lampiran (Ctrl+V)' : 'Lampiran Foto (Ctrl+V)'}
                  </span>
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleFileChange}
                  className="hidden"
                />

                {actionMode === 'solution' && (
                  <div className="flex items-center gap-1.5">
                    <select
                      aria-label="Kategori Tag"
                      value={allPresetTags.includes(primaryTag) ? primaryTag : FALLBACK_TAG}
                      onChange={(e) => handlePrimaryTagChange(e.target.value)}
                      className="px-2.5 py-1.5 text-xs font-semibold border border-slate-300 rounded-xl bg-white text-slate-800 cursor-pointer"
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
                      className="px-2.5 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-50 rounded-xl cursor-pointer inline-flex items-center gap-1"
                    >
                      <Tag className="w-3.5 h-3.5" />
                      <span>({tags.length})</span>
                    </button>
                  </div>
                )}
              </div>

              {effectiveEngPhotoSrc && (
                <div className="flex items-center gap-3 p-2.5 bg-white/90 border border-slate-200 rounded-xl">
                  <img
                    src={effectiveEngPhotoSrc}
                    alt="Preview Lampiran Engineering"
                    referrerPolicy="no-referrer"
                    onClick={() =>
                      onZoomImage(
                        effectiveEngPhotoSrc,
                        `Preview Lampiran Engineering (${ticket.assyNo})`
                      )
                    }
                    className="block max-h-[96px] max-w-[160px] object-contain rounded-lg bg-slate-950 cursor-zoom-in"
                  />
                  <div className="flex-1 min-w-0 space-y-1">
                    <p className="text-xs font-bold text-slate-800">
                      {photoPreview ? 'Foto Lampiran Baru Siap Dikirim' : 'Foto Lampiran Tersimpan'}
                    </p>
                    <p className="text-[0.7rem] text-slate-500">
                      Akan ditampilkan berdampingan dalam layar penuh pada langkah konfirmasi.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setPhotoPreview(null);
                      setKeepExistingPhoto(false);
                    }}
                    className="px-2.5 py-1.5 text-xs font-bold text-red-600 hover:bg-red-50 rounded-lg cursor-pointer inline-flex items-center gap-1"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Hapus
                  </button>
                </div>
              )}

              {actionMode === 'solution' && showTagEditor && (
                <div className="p-3 bg-white border border-slate-200 rounded-xl space-y-2">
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
                  <div className="flex gap-1.5">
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
                      placeholder="Tambah tag kustom..."
                      className="flex-1 px-2.5 py-1 text-xs border border-slate-300 rounded-lg bg-white text-slate-900"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        addTag(customTag);
                        setCustomTag('');
                      }}
                      className="px-2.5 py-1 text-xs font-semibold bg-slate-100 border border-slate-300 rounded-lg cursor-pointer"
                    >
                      + Tambah
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Footer Buttons: Left-Right Justified (Batal on Left, Kirim & Review on Right) */}
            <div className="pt-3.5 mt-auto border-t border-slate-200/80 flex items-center justify-between gap-3 w-full">
              <button
                type="button"
                onClick={onClose}
                disabled={submitting}
                className="px-4 py-2 text-xs sm:text-sm font-semibold text-slate-700 bg-white border border-slate-300 rounded-xl hover:bg-slate-100 cursor-pointer shrink-0"
              >
                Batal
              </button>

              <button
                type="submit"
                disabled={submitting || !body.trim()}
                className={`px-4 py-2 text-xs sm:text-sm font-bold text-white rounded-xl cursor-pointer inline-flex items-center justify-center gap-1.5 disabled:opacity-50 transition-colors whitespace-nowrap shadow-xs shrink-0 ${
                  actionMode === 'need_info' && !isSolved
                    ? 'bg-amber-600 hover:bg-amber-700'
                    : 'bg-blue-600 hover:bg-blue-700'
                }`}
              >
                <Maximize2 className="w-3.5 h-3.5" />
                <span>
                  {actionMode === 'need_info' && !isSolved
                    ? 'Kirim Permintaan Info & Review'
                    : isRevisingSentEngAnswer
                      ? 'Simpan Revisi & Review Layar Penuh'
                      : `Kirim Solusi #${activeRound.roundNumber} & Review`}
                </span>
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
