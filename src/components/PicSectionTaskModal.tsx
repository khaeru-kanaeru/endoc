import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  Clock,
  Eye,
  Paperclip,
  PauseCircle,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import {
  EngSectionId,
  SectionTaskStatus,
  Ticket,
  ToastType,
} from '../types/ngflow';
import {
  compressImageFile,
  ENG_SECTION_META,
  formatDateTime,
  formatPhaseDateTime,
  getTicketSectionState,
  PRIORITY_META,
  summarizeComplaintTitle,
} from '../utils/ngflow';

interface PicSectionTaskModalProps {
  open: boolean;
  ticket: Ticket | null;
  sectionId: EngSectionId | null;
  defaultPicName: string;
  photoCache: Record<string, string>;
  submitting: boolean;
  onClose: () => void;
  onEnsurePhoto: (photoId: string) => void;
  onZoomImage: (src: string, caption: string) => void;
  onSaveTask: (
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
  onShowToast: (message: string, type: ToastType) => void;
}

export function PicSectionTaskModal({
  open,
  ticket,
  sectionId,
  defaultPicName,
  photoCache,
  submitting,
  onClose,
  onEnsurePhoto,
  onZoomImage,
  onSaveTask,
  onShowToast,
}: PicSectionTaskModalProps) {
  const [status, setStatus] = useState<SectionTaskStatus>('open');
  const [picName, setPicName] = useState('');
  const [note, setNote] = useState('');
  const [pendingReason, setPendingReason] = useState('');
  const [evidencePreview, setEvidencePreview] = useState<string | null>(null);
  const [keepExistingEvidence, setKeepExistingEvidence] = useState(true);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const picInputRef = useRef<HTMLInputElement>(null);
  const noteInputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (!open || !ticket || !sectionId) return;
    const state = getTicketSectionState(ticket, sectionId);
    setStatus(state.status);
    setPicName(state.picName || defaultPicName || '');
    setNote(state.note || '');
    setPendingReason(state.pendingReason || '');
    setEvidencePreview(null);
    setKeepExistingEvidence(Boolean(state.hasEvidence && state.evidencePhotoId));

    if (ticket.hasProdPhoto && ticket.prodPhotoId && !(ticket.prodPhotoId in photoCache)) {
      onEnsurePhoto(ticket.prodPhotoId);
    }
    if (state.hasEvidence && state.evidencePhotoId && !(state.evidencePhotoId in photoCache)) {
      onEnsurePhoto(state.evidencePhotoId);
    }
  }, [open, ticket?.id, sectionId]);

  useEffect(() => {
    if (!open || !ticket || !sectionId) return;
    const state = getTicketSectionState(ticket, sectionId);
    if (ticket.hasProdPhoto && ticket.prodPhotoId && !(ticket.prodPhotoId in photoCache)) {
      onEnsurePhoto(ticket.prodPhotoId);
    }
    if (state.hasEvidence && state.evidencePhotoId && !(state.evidencePhotoId in photoCache)) {
      onEnsurePhoto(state.evidencePhotoId);
    }
  }, [open, ticket, sectionId, photoCache, onEnsurePhoto]);

  // Esc key to close (defer to Lightbox if open)
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) {
        if (document.querySelector('[data-lightbox-open="true"]')) return;
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [open, submitting, onClose]);

  // Ctrl+V paste support for evidence photo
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
              setEvidencePreview(compressed);
              setKeepExistingEvidence(false);
              onShowToast('Foto evidence berhasil ditempel.', 'success');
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

  if (!open || !ticket || !sectionId) return null;

  const sectionMeta = ENG_SECTION_META[sectionId];
  const currentState = getTicketSectionState(ticket, sectionId);
  const pMeta = PRIORITY_META[ticket.priority];
  const prodPhotoSrc =
    ticket.hasProdPhoto && ticket.prodPhotoId ? photoCache[ticket.prodPhotoId] || null : null;
  const savedEvidenceSrc =
    keepExistingEvidence && currentState.hasEvidence && currentState.evidencePhotoId
      ? photoCache[currentState.evidencePhotoId] || null
      : null;
  const effectiveEvidenceSrc = evidencePreview || savedEvidenceSrc;

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const compressed = await compressImageFile(file);
      setEvidencePreview(compressed);
      setKeepExistingEvidence(false);
    } catch (err) {
      onShowToast(err instanceof Error ? err.message : 'Gagal memproses gambar evidence.', 'error');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanPic = picName.trim();
    const cleanNote = note.trim();
    const cleanPendingReason = pendingReason.trim();

    if (!cleanPic) {
      onShowToast('Nama PIC Section wajib diisi.', 'error');
      picInputRef.current?.focus();
      return;
    }

    if (status === 'pending' && !cleanPendingReason) {
      onShowToast('Isi alasan / perlakuan khusus Pending terlebih dahulu.', 'error');
      return;
    }

    if (status === 'close' && !cleanNote) {
      onShowToast('Isi catatan tindakan penyelesaian untuk Admin ENG sebelum Close.', 'error');
      noteInputRef.current?.focus();
      return;
    }

    const retainExisting =
      !evidencePreview &&
      keepExistingEvidence &&
      Boolean(currentState.hasEvidence && currentState.evidencePhotoId);

    await onSaveTask(ticket, sectionId, {
      status,
      picName: cleanPic,
      note: cleanNote,
      pendingReason: cleanPendingReason,
      evidencePhotoDataUrl: evidencePreview,
      keepExistingEvidence: retainExisting,
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-80 bg-slate-950/55 backdrop-blur-xs flex items-center justify-center p-2 sm:p-5 overflow-hidden"
      role="dialog"
      aria-modal="true"
      aria-label={`Detail Section ${sectionMeta.label} · ${ticket.assyNo}`}
      onClick={() => {
        if (!submitting) onClose();
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-5xl max-h-[92vh] glass-panel bg-white/95 rounded-2xl overflow-hidden shadow-2xl border border-white flex flex-col animate-modal-enter"
      >
        {/* Top Modal Header */}
        <div className="px-5 py-3.5 glass-header-eng border-b border-blue-200/80 flex items-center justify-between gap-3 flex-wrap shrink-0">
          <div className="min-w-0 space-y-0.5">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="px-2.5 py-0.5 text-xs font-extrabold rounded-lg bg-indigo-600 text-white">
                Section: {sectionMeta.label}
              </span>
              <span className="font-mono-tabular text-sm sm:text-base font-extrabold text-slate-900">
                {ticket.assyNo} · {ticket.cctNo}
                {ticket.wpNo ? ` · ${ticket.wpNo}` : ''}
              </span>
              <span className={`font-mono-tabular text-xs font-bold ${pMeta.textClass}`}>
                {pMeta.shortLabel}
              </span>
            </div>
            <p className="text-xs font-semibold text-slate-600 line-clamp-1">
              {summarizeComplaintTitle(ticket.rawText, ticket.tags[0])}
            </p>
          </div>

          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            aria-label="Tutup detail task (Esc)"
            className="h-9 px-2.5 text-xs font-bold text-slate-700 bg-white border border-slate-200 rounded-xl hover:bg-slate-100 cursor-pointer inline-flex items-center gap-1"
          >
            <kbd className="px-1 py-0.5 text-[0.62rem] font-mono-tabular bg-slate-100 border border-slate-200 rounded">
              Esc
            </kbd>
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Side-by-Side Body */}
        <form onSubmit={handleSubmit} className="flex-1 min-h-0 flex flex-col overflow-hidden">
          <div className="flex-1 overflow-y-auto grid grid-cols-1 lg:grid-cols-2 divide-y lg:divide-y-0 lg:divide-x divide-slate-200/80">
            {/* LEFT: READ-ONLY QUEUE DETAIL FROM ADMIN ENG (NO PRODUKSI CHAT) */}
            <div className="p-4 sm:p-5 space-y-4 bg-slate-50/50">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2 text-xs text-slate-500 flex-wrap">
                  <span>
                    Filter dari: <strong className="text-blue-800">{ticket.affectedSectionsBy || 'Admin ENG'}</strong>
                  </span>
                  <span className="font-mono-tabular">
                    Masuk: {formatDateTime(ticket.affectedSectionsUpdatedAtMs || ticket.reportedAtMs)}
                  </span>
                </div>
                <div className="p-3.5 rounded-xl bg-white border border-slate-200/90 space-y-2.5">
                  <div className="grid grid-cols-3 gap-2 pb-2.5 border-b border-slate-100 text-xs">
                    <div>
                      <div className="text-[0.65rem] font-semibold text-slate-400 uppercase">No. Assy</div>
                      <div className="font-mono-tabular font-extrabold text-slate-900">{ticket.assyNo}</div>
                    </div>
                    <div>
                      <div className="text-[0.65rem] font-semibold text-slate-400 uppercase">No. CCT</div>
                      <div className="font-mono-tabular font-extrabold text-slate-900">{ticket.cctNo}</div>
                    </div>
                    <div>
                      <div className="text-[0.65rem] font-semibold text-slate-400 uppercase">WP</div>
                      <div className="font-mono-tabular font-extrabold text-slate-900">{ticket.wpNo || '-'}</div>
                    </div>
                  </div>

                  <div className="space-y-1">
                    <div className="text-[0.7rem] font-bold text-slate-500">Masalah Document NG:</div>
                    <p className="text-sm text-slate-900 whitespace-pre-wrap leading-relaxed break-words">
                      {ticket.rawText}
                    </p>
                  </div>

                  {ticket.tags.length > 0 && (
                    <div className="flex flex-wrap gap-1 pt-1">
                      {ticket.tags.map((tag) => (
                        <span
                          key={tag}
                          className="px-2 py-0.5 text-[0.68rem] font-semibold bg-slate-100 text-slate-700 rounded-md"
                        >
                          {tag}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Production Evidence Photo (Read-only reference) */}
              {ticket.hasProdPhoto && (
                <div className="space-y-1.5">
                  <div className="text-xs font-bold text-slate-700 inline-flex items-center gap-1.5">
                    <Paperclip className="w-3.5 h-3.5 text-slate-500" />
                    <span>Foto Temuan Lapangan</span>
                  </div>
                  {prodPhotoSrc ? (
                    <div className="flex items-center gap-3 p-2.5 rounded-xl bg-white border border-slate-200/80">
                      <img
                        src={prodPhotoSrc}
                        alt={`Foto temuan ${ticket.assyNo}`}
                        onClick={() => onZoomImage(prodPhotoSrc, `Foto Temuan ${ticket.assyNo}`)}
                        className="h-20 w-28 object-cover rounded-lg cursor-zoom-in bg-slate-950 shrink-0"
                      />
                      <button
                        type="button"
                        onClick={() => onZoomImage(prodPhotoSrc, `Foto Temuan ${ticket.assyNo}`)}
                        className="text-xs font-bold text-blue-700 hover:underline cursor-pointer inline-flex items-center gap-1"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>Perbesar Foto Temuan</span>
                      </button>
                    </div>
                  ) : (
                    <div className="text-xs text-slate-400">
                      {ticket.prodPhotoId in photoCache && !photoCache[ticket.prodPhotoId]
                        ? 'Foto temuan tidak tersedia.'
                        : 'Memuat foto temuan...'}
                    </div>
                  )}
                </div>
              )}

              {/* Other affected sections overview (Read-only) */}
              {ticket.affectedSections.length > 1 && (
                <div className="p-3 rounded-xl bg-white border border-slate-200/80 space-y-2">
                  <div className="text-[0.7rem] font-bold text-slate-600">
                    Section Lain yang Juga Terdampak ({ticket.affectedSections.length} total):
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {ticket.affectedSections.map((sec) => {
                      const st = getTicketSectionState(ticket, sec);
                      const isCurrent = sec === sectionId;
                      const chipCls =
                        st.status === 'close'
                          ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                          : st.status === 'pending'
                            ? 'bg-amber-50 text-amber-900 border-amber-300'
                            : 'bg-slate-50 text-slate-700 border-slate-200';
                      return (
                        <span
                          key={sec}
                          className={`px-2 py-0.5 text-[0.68rem] font-bold rounded-md border ${chipCls} ${
                            isCurrent ? 'ring-1 ring-indigo-500' : ''
                          }`}
                        >
                          {ENG_SECTION_META[sec].label} ·{' '}
                          {st.status === 'close'
                            ? 'Close'
                            : st.status === 'pending'
                              ? 'Pending'
                              : 'Open'}
                        </span>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="p-3 rounded-xl bg-indigo-50/70 border border-indigo-200/80 text-[0.72rem] text-indigo-950 leading-relaxed">
                <strong>Catatan Peran PIC ENG:</strong> Section hanya mengerjakan temuan pada modul
                ini dan melaporkan status serta evidence langsung ke <strong>Admin ENG</strong>.
              </div>
            </div>

            {/* RIGHT: PIC SECTION RESOLUTION & EVIDENCE REPORT TO ADMIN ENG */}
            <div className="p-4 sm:p-5 space-y-4 bg-white flex flex-col">
              {/* Status Selector */}
              <div className="space-y-1.5">
                <span className="text-xs font-extrabold text-slate-800">
                  Status Pengerjaan Section ({sectionMeta.label})
                </span>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      {
                        value: 'open',
                        label: 'Open',
                        desc: 'Belum selesai',
                        icon: <Clock className="w-3.5 h-3.5" />,
                        activeCls: 'bg-orange-600 text-white border-orange-600 shadow-xs',
                      },
                      {
                        value: 'pending',
                        label: 'Pending',
                        desc: 'Perlakuan khusus',
                        icon: <PauseCircle className="w-3.5 h-3.5" />,
                        activeCls: 'bg-amber-600 text-white border-amber-600 shadow-xs',
                      },
                      {
                        value: 'close',
                        label: 'Close',
                        desc: 'Selesai & evidence',
                        icon: <CheckCircle2 className="w-3.5 h-3.5" />,
                        activeCls: 'bg-emerald-600 text-white border-emerald-600 shadow-xs',
                      },
                    ] as const
                  ).map((opt) => {
                    const active = status === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => setStatus(opt.value)}
                        className={`p-2.5 rounded-xl border text-left cursor-pointer transition-all ${
                          active
                            ? opt.activeCls
                            : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        <div className="flex items-center gap-1.5 text-xs font-extrabold">
                          {opt.icon}
                          <span>{opt.label}</span>
                        </div>
                        <div
                          className={`text-[0.65rem] mt-0.5 ${
                            active ? 'text-white/90' : 'text-slate-500'
                          }`}
                        >
                          {opt.desc}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* PIC Name */}
              <div className="space-y-1">
                <label htmlFor="picSectionInput" className="text-xs font-extrabold text-slate-800">
                  Nama PIC Section <span className="text-red-600">*</span>
                </label>
                <input
                  ref={picInputRef}
                  id="picSectionInput"
                  type="text"
                  value={picName}
                  onChange={(e) => setPicName(e.target.value)}
                  maxLength={80}
                  required
                  placeholder={`Contoh: Budi (PIC ${sectionMeta.label})`}
                  className="w-full px-3 py-2 text-xs sm:text-sm font-semibold border border-slate-300 rounded-xl bg-white text-slate-900 focus:outline-none focus:border-indigo-600"
                />
              </div>

              {/* Pending Reason if status === pending */}
              {status === 'pending' && (
                <div className="space-y-1">
                  <label
                    htmlFor="picSectionPendingReason"
                    className="text-xs font-extrabold text-amber-900"
                  >
                    Alasan / Perlakuan Khusus Pending <span className="text-red-600">*</span>
                  </label>
                  <input
                    id="picSectionPendingReason"
                    type="text"
                    value={pendingReason}
                    onChange={(e) => setPendingReason(e.target.value)}
                    maxLength={500}
                    required
                    placeholder="Jelaskan kendala khusus mengapa item ini ditetapkan Pending..."
                    className="w-full px-3 py-2 text-xs sm:text-sm border border-amber-300 rounded-xl bg-amber-50/50 text-slate-900 focus:outline-none focus:border-amber-600"
                  />
                </div>
              )}

              {/* Note / Action Report to Admin ENG */}
              <div className="space-y-1 flex-1 flex flex-col">
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="picSectionNote" className="text-xs font-extrabold text-slate-800">
                    Laporan Tindakan / Catatan ke Admin ENG{' '}
                    {status === 'close' && <span className="text-red-600">*</span>}
                  </label>
                  <span className="text-[0.65rem] text-slate-400">
                    {currentState.closedAtMs
                      ? `Closed ${formatPhaseDateTime(currentState.closedAtMs)}`
                      : 'Maks 1500 karakter'}
                  </span>
                </div>
                <textarea
                  ref={noteInputRef}
                  id="picSectionNote"
                  rows={4}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  onKeyDown={(e) => {
                    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                      e.preventDefault();
                      e.currentTarget.form?.requestSubmit();
                    }
                  }}
                  maxLength={1500}
                  required={status === 'close'}
                  placeholder="Tuliskan hasil perbaikan/revisi dokumen atau catatan laporan untuk Admin ENG..."
                  className="w-full flex-1 min-h-[110px] px-3 py-2 text-xs sm:text-sm border border-slate-300 rounded-xl bg-white text-slate-900 leading-relaxed focus:outline-none focus:border-indigo-600"
                />
              </div>

              {/* Evidence Upload / Paste */}
              <div className="pt-2 border-t border-slate-200/80 space-y-2">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-extrabold text-slate-800 inline-flex items-center gap-1.5">
                    <Paperclip className="w-3.5 h-3.5 text-indigo-600" />
                    <span>Foto Evidence Penyelesaian</span>
                  </span>
                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="text-xs font-bold text-indigo-700 hover:text-indigo-900 cursor-pointer inline-flex items-center gap-1"
                    >
                      <Camera className="w-3.5 h-3.5" />
                      <span>{effectiveEvidenceSrc ? 'Ganti Evidence' : 'Upload / Paste (Ctrl+V)'}</span>
                    </button>
                    {effectiveEvidenceSrc && (
                      <button
                        type="button"
                        onClick={() => {
                          setEvidencePreview(null);
                          setKeepExistingEvidence(false);
                        }}
                        className="text-xs font-bold text-red-600 hover:underline cursor-pointer inline-flex items-center gap-1"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Hapus</span>
                      </button>
                    )}
                  </div>
                </div>

                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleFileChange}
                  className="hidden"
                />

                {effectiveEvidenceSrc ? (
                  <div className="flex items-center gap-3 p-2 rounded-xl bg-slate-50 border border-slate-200/80">
                    <img
                      src={effectiveEvidenceSrc}
                      alt={`Evidence ${sectionMeta.label}`}
                      onClick={() =>
                        onZoomImage(
                          effectiveEvidenceSrc,
                          `Evidence ${sectionMeta.label} · ${ticket.assyNo}`
                        )
                      }
                      className="h-16 w-24 object-cover rounded-lg cursor-zoom-in bg-slate-950 shrink-0"
                    />
                    <div className="space-y-0.5 text-xs">
                      <button
                        type="button"
                        onClick={() =>
                          onZoomImage(
                            effectiveEvidenceSrc,
                            `Evidence ${sectionMeta.label} · ${ticket.assyNo}`
                          )
                        }
                        className="font-bold text-indigo-700 hover:underline cursor-pointer inline-flex items-center gap-1"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>Lihat Foto Evidence</span>
                      </button>
                      <p className="text-[0.68rem] text-slate-500">
                        {evidencePreview
                          ? 'Foto evidence baru siap dilaporkan ke Admin ENG.'
                          : 'Foto evidence tersimpan.'}
                      </p>
                    </div>
                  </div>
                ) : (
                  <p className="text-[0.72rem] text-slate-400">
                    Opsional — lampirkan screenshot / foto evidence hasil perbaikan untuk dilihat Admin ENG.
                  </p>
                )}
              </div>
            </div>
          </div>

          {/* Footer Action Bar */}
          <div className="px-5 py-3 bg-white border-t border-slate-200 flex items-center justify-between gap-3 shrink-0">
            <button
              type="button"
              disabled={submitting}
              onClick={onClose}
              className="px-4 py-2 text-xs sm:text-sm font-bold text-slate-700 bg-white border border-slate-300 rounded-xl hover:bg-slate-100 cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={submitting}
              className={`px-5 py-2 text-xs sm:text-sm font-extrabold text-white rounded-xl cursor-pointer inline-flex items-center gap-2 shadow-sm disabled:opacity-50 transition-all ${
                status === 'close'
                  ? 'bg-emerald-600 hover:bg-emerald-700'
                  : status === 'pending'
                    ? 'bg-amber-600 hover:bg-amber-700'
                    : 'bg-indigo-600 hover:bg-indigo-700'
              }`}
            >
              <Save className="w-4 h-4" />
              <span>
                {submitting
                  ? 'Menyimpan...'
                  : status === 'close'
                    ? 'Simpan & Close Section'
                    : status === 'pending'
                      ? 'Simpan Status Pending'
                      : 'Simpan Status Open'}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
