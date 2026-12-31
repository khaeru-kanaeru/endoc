import React, { forwardRef, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ExternalLink,
  FileCheck2,
  FileEdit,
  Paperclip,
  Save,
  Send,
  Trash2,
} from 'lucide-react';
import { DocType, DraftItem, ProdDept, Ticket, TicketPriority, ToastType } from '../types/ngflow';
import {
  compressImageFile,
  DOC_TYPE_META,
  extractTagsFromText,
  FALLBACK_TAG,
  findDuplicateTickets,
  formatAgingDuration,
  FULFILLMENT_SECTION_ITEMS,
  getCategoryGroupsForDocType,
  getTicketSectionProgress,
  MAX_PHOTOS_PER_ENTRY,
  parseCctItems,
  partitionDuplicateTickets,
  PRIORITY_META,
  PROD_DEPT_META,
} from '../utils/ngflow';
import { HistoryFilterInput } from './HistoryFilterInput';
import { PhotoCaptureControls } from './PhotoCaptureControls';
import { TicketStatusMarker } from './TicketStatusMarker';

export interface InlineComposePanelHandle {
  requestClose: (afterClose: () => void) => void;
  hasUnsavedInput: () => boolean;
}

interface InlineComposePanelProps {
  prodDept: ProdDept;
  defaultDocType?: DocType;
  activeDraft: DraftItem | null;
  draftsCount: number;
  existingTickets: Ticket[];
  assyHistory: string[];
  cctHistory: string[];
  wpHistory: string[];
  prodPicHistory: string[];
  defaultProdPic: string;
  submitting: boolean;
  onCancel: () => void;
  onOpenDraftsFolder: () => void;
  onSaveDraft: (
    draftPayload: {
      id?: string;
      docType?: DocType;
      assyNo: string;
      cctNo: string;
      wpNo: string;
      priority: TicketPriority;
      prodPic: string;
      rawText: string;
      tags: string[];
      prodPhotoDataUrl: string | null;
      prodPhotoDataUrls?: string[];
    },
    options?: { openDraftsFolder?: boolean }
  ) => void;
  onDeleteDraft?: (draftId: string) => void;
  onInspectDuplicate: (ticketId: string) => void;
  onSubmitTicket: (
    payload: {
      docType?: DocType;
      assyNo: string;
      cctNo: string;
      wpNo: string;
      priority: TicketPriority;
      prodPic: string;
      rawText: string;
      tags: string[];
      prodPhotoDataUrl: string | null;
      prodPhotoDataUrls?: string[];
    },
    sourceDraftId?: string
  ) => Promise<void>;
  onShowToast: (message: string, type?: ToastType) => void;
}

const PRIORITIES: TicketPriority[] = ['critical', 'high', 'normal'];

export const InlineComposePanel = forwardRef<InlineComposePanelHandle, InlineComposePanelProps>(
  function InlineComposePanel(
    {
      prodDept,
      defaultDocType = 'ng',
      activeDraft,
      draftsCount,
      existingTickets,
      assyHistory,
      cctHistory,
      wpHistory,
      prodPicHistory,
      defaultProdPic,
      submitting,
      onCancel,
      onOpenDraftsFolder,
      onSaveDraft,
      onDeleteDraft,
      onInspectDuplicate,
      onSubmitTicket,
      onShowToast,
    },
    ref
  ) {
    const [docType, setDocType] = useState<DocType>(
      activeDraft?.docType === 'fulfillment' ? 'fulfillment' : defaultDocType
    );
    const [assyNo, setAssyNo] = useState(activeDraft?.assyNo || '');
    const [cctNo, setCctNo] = useState(activeDraft?.cctNo || '');
    const [wpNo, setWpNo] = useState(activeDraft?.wpNo || '');
    const [priority, setPriority] = useState<TicketPriority>(activeDraft?.priority || 'normal');
    const [prodPic, setProdPic] = useState(activeDraft?.prodPic || defaultProdPic);
    const [rawText, setRawText] = useState(activeDraft?.rawText || '');
    const [manualTag, setManualTag] = useState<string>(activeDraft?.tags?.[0] || '');
    const getInitialDraftPhotos = (draft: DraftItem | null): string[] => {
      if (!draft) return [];
      if (Array.isArray(draft.prodPhotoDataUrls) && draft.prodPhotoDataUrls.length > 0) {
        return draft.prodPhotoDataUrls.filter(Boolean).slice(0, MAX_PHOTOS_PER_ENTRY);
      }
      return draft.prodPhotoDataUrl ? [draft.prodPhotoDataUrl] : [];
    };

    const [prodPhotos, setProdPhotos] = useState<string[]>(() =>
      getInitialDraftPhotos(activeDraft)
    );
    const prodPhotosCountRef = useRef(prodPhotos.length);
    prodPhotosCountRef.current = prodPhotos.length;

    const appendProdPhotos = useCallback(
      (incoming: string[]) => {
        if (incoming.length === 0) return;
        const currentCount = prodPhotosCountRef.current;
        const remaining = MAX_PHOTOS_PER_ENTRY - currentCount;
        if (remaining <= 0) {
          onShowToast(`Maksimal ${MAX_PHOTOS_PER_ENTRY} foto lampiran per pesan.`, 'warning');
          return;
        }
        const toAdd = incoming.slice(0, remaining);
        setProdPhotos((prev) => [...prev, ...toAdd].slice(0, MAX_PHOTOS_PER_ENTRY));
        onShowToast(
          toAdd.length > 1
            ? `${toAdd.length} foto bukti Customer ditambahkan.`
            : 'Foto bukti Customer dikompres & dilampirkan.',
          'success'
        );
      },
      [onShowToast]
    );

    // Unsaved-changes confirmation modal state
    const [draftConfirmOpen, setDraftConfirmOpen] = useState(false);
    const [duplicateConfirmed, setDuplicateConfirmed] = useState(false);
    const pendingAfterCloseRef = useRef<(() => void) | null>(null);

    const assyInputRef = useRef<HTMLInputElement>(null);
    const cctInputRef = useRef<HTMLInputElement>(null);
    const wpInputRef = useRef<HTMLInputElement>(null);
    const prodPicInputRef = useRef<HTMLInputElement>(null);
    const tagSelectRef = useRef<HTMLSelectElement>(null);
    const rawTextareaRef = useRef<HTMLTextAreaElement>(null);

    useEffect(() => {
      setDocType(activeDraft?.docType === 'fulfillment' ? 'fulfillment' : defaultDocType);
      setAssyNo(activeDraft?.assyNo || '');
      setCctNo(activeDraft?.cctNo || '');
      setWpNo(activeDraft?.wpNo || '');
      setPriority(activeDraft?.priority || 'normal');
      setProdPic(activeDraft?.prodPic || defaultProdPic);
      setRawText(activeDraft?.rawText || '');
      setManualTag(activeDraft?.tags?.[0] || '');
      setProdPhotos(getInitialDraftPhotos(activeDraft));
      setDraftConfirmOpen(false);
      pendingAfterCloseRef.current = null;

      const timer = window.setTimeout(() => {
        assyInputRef.current?.focus();
      }, 40);
      return () => window.clearTimeout(timer);
    }, [activeDraft, defaultDocType]);

    useEffect(() => {
      if (!activeDraft?.prodPic && defaultProdPic) {
        setProdPic((prev) => (prev.trim() ? prev : defaultProdPic));
      }
    }, [activeDraft?.prodPic, defaultProdPic]);

    useEffect(() => {
      const handlePaste = async (e: ClipboardEvent) => {
        const items = e.clipboardData?.items;
        if (!items) return;
        for (let i = 0; i < items.length; i++) {
          if (items[i].type.includes('image')) {
            const file = items[i].getAsFile();
            if (!file) continue;
            if (prodPhotosCountRef.current >= MAX_PHOTOS_PER_ENTRY) {
              onShowToast(`Maksimal ${MAX_PHOTOS_PER_ENTRY} foto lampiran per pesan.`, 'warning');
              break;
            }
            try {
              const compressed = await compressImageFile(file);
              appendProdPhotos([compressed]);
            } catch (err) {
              onShowToast(err instanceof Error ? err.message : 'Gagal memproses foto.', 'error');
            }
            break;
          }
        }
      };

      document.addEventListener('paste', handlePaste);
      return () => document.removeEventListener('paste', handlePaste);
    }, [appendProdPhotos, onShowToast]);

    const isFulfillment = docType === 'fulfillment';
    const deptMeta = PROD_DEPT_META[prodDept];
    const deptCategoryGroups = useMemo(
      () => getCategoryGroupsForDocType(prodDept, docType),
      [prodDept, docType]
    );
    const allowedTagValues = useMemo(
      () => new Set(deptCategoryGroups.flatMap((group) => group.items.map((item) => item.value))),
      [deptCategoryGroups]
    );

    useEffect(() => {
      if (manualTag && !allowedTagValues.has(manualTag) && !( !isFulfillment && manualTag === FALLBACK_TAG )) {
        setManualTag('');
      }
    }, [manualTag, allowedTagValues, isFulfillment]);

    const autoDetectedTags = useMemo(() => {
      if (!rawText.trim()) return [];
      const detected = extractTagsFromText(rawText, prodDept, docType);
      return isFulfillment ? detected.filter((t) => allowedTagValues.has(t)) : detected;
    }, [rawText, prodDept, docType, isFulfillment, allowedTagValues]);

    const computedTags = useMemo(() => {
      if (manualTag && (allowedTagValues.has(manualTag) || (!isFulfillment && manualTag === FALLBACK_TAG))) {
        const rest = autoDetectedTags.filter((t) => t !== manualTag && t !== FALLBACK_TAG);
        return [manualTag, ...rest].slice(0, 10);
      }
      if (autoDetectedTags.length > 0) {
        return autoDetectedTags;
      }
      return isFulfillment ? [] : [FALLBACK_TAG];
    }, [autoDetectedTags, manualTag, allowedTagValues, isFulfillment]);

    const duplicateMatches = useMemo(
      () => findDuplicateTickets(existingTickets, assyNo, cctNo),
      [existingTickets, assyNo, cctNo]
    );

    const { openMatches, solvedMatches } = useMemo(
      () => partitionDuplicateTickets(duplicateMatches),
      [duplicateMatches]
    );

    const openMatchesKey = useMemo(
      () => openMatches.map((m) => m.id).join('|'),
      [openMatches]
    );

    useEffect(() => {
      setDuplicateConfirmed(false);
    }, [assyNo, cctNo, openMatchesKey]);

    const parsedCctItems = useMemo(() => parseCctItems(cctNo), [cctNo]);

    // Detect if user has entered or modified even a small amount of data
    const hasUnsavedInput = useMemo(() => {
      if (activeDraft) {
        const draftPhotos = getInitialDraftPhotos(activeDraft);
        const photosChanged =
          prodPhotos.length !== draftPhotos.length ||
          prodPhotos.some((p, i) => p !== draftPhotos[i]);
        return (
          docType !== (activeDraft.docType === 'fulfillment' ? 'fulfillment' : 'ng') ||
          assyNo.trim() !== (activeDraft.assyNo || '').trim() ||
          cctNo.trim() !== (activeDraft.cctNo || '').trim() ||
          wpNo.trim() !== (activeDraft.wpNo || '').trim() ||
          rawText.trim() !== (activeDraft.rawText || '').trim() ||
          priority !== activeDraft.priority ||
          prodPic.trim() !== (activeDraft.prodPic || '').trim() ||
          manualTag !== (activeDraft.tags?.[0] || '') ||
          photosChanged
        );
      }
      const picChangedFromDefault =
        prodPic.trim() !== '' && prodPic.trim() !== defaultProdPic.trim();
      return Boolean(
        assyNo.trim() ||
          cctNo.trim() ||
          wpNo.trim() ||
          rawText.trim() ||
          prodPhotos.length > 0 ||
          manualTag ||
          priority !== 'normal' ||
          picChangedFromDefault
      );
    }, [
      activeDraft,
      docType,
      assyNo,
      cctNo,
      wpNo,
      rawText,
      priority,
      prodPic,
      defaultProdPic,
      manualTag,
      prodPhotos,
    ]);

    const buildDraftPayload = useCallback(
      () => ({
        id: activeDraft?.id,
        docType,
        assyNo: assyNo.trim().slice(0, 60),
        cctNo: cctNo.trim().slice(0, 500),
        wpNo: wpNo.trim().slice(0, 40),
        priority,
        prodPic: prodPic.trim().slice(0, 80),
        rawText: rawText.trim().slice(0, 2000),
        tags: computedTags,
        prodPhotoDataUrl: prodPhotos[0] || null,
        prodPhotoDataUrls: prodPhotos,
      }),
      [activeDraft?.id, docType, assyNo, cctNo, wpNo, priority, prodPic, rawText, computedTags, prodPhotos]
    );

    const requestClose = useCallback(
      (afterClose: () => void) => {
        if (submitting) return;
        if (!hasUnsavedInput) {
          afterClose();
          return;
        }
        pendingAfterCloseRef.current = afterClose;
        setDraftConfirmOpen(true);
      },
      [submitting, hasUnsavedInput]
    );

    useImperativeHandle(
      ref,
      () => ({
        requestClose,
        hasUnsavedInput: () => hasUnsavedInput,
      }),
      [requestClose, hasUnsavedInput]
    );

    const handleConfirmSaveToDraftAndClose = () => {
      onSaveDraft(buildDraftPayload(), { openDraftsFolder: false });
      setDraftConfirmOpen(false);
      const next = pendingAfterCloseRef.current;
      pendingAfterCloseRef.current = null;
      if (next) next();
      else onCancel();
    };

    const handleConfirmDiscardAndClose = () => {
      setDraftConfirmOpen(false);
      const next = pendingAfterCloseRef.current;
      pendingAfterCloseRef.current = null;
      if (next) next();
      else onCancel();
    };

    const handleCancelDraftConfirm = () => {
      setDraftConfirmOpen(false);
      pendingAfterCloseRef.current = null;
    };

    const handleClickSaveDraft = () => {
      if (
        !assyNo.trim() &&
        !cctNo.trim() &&
        !wpNo.trim() &&
        !rawText.trim() &&
        prodPhotos.length === 0
      ) {
        onShowToast('Isi minimal satu kolom sebelum menyimpan ke Draf.', 'warning');
        return;
      }
      onSaveDraft(buildDraftPayload(), { openDraftsFolder: true });
    };

    const handleSubmit = async (e: React.FormEvent) => {
      e.preventDefault();
      const cleanAssy = assyNo.trim();
      const cleanCct = cctNo.trim();
      const cleanWp = wpNo.trim();
      const cleanPic = prodPic.trim();
      const cleanText = rawText.trim();

      if (!cleanAssy) {
        onShowToast('No. Assy wajib diisi.', 'warning');
        return;
      }
      if (!isFulfillment && (!cleanCct || !cleanWp)) {
        onShowToast('No.CCT/No Ujung/Posisi dan WP wajib diisi untuk Document NG.', 'warning');
        return;
      }
      if (!cleanPic || !cleanText) {
        onShowToast(
          `PIC Pelapor dan ${isFulfillment ? 'Detail Permintaan Fullfillment' : 'Isi Pesan NG'} wajib diisi.`,
          'warning'
        );
        return;
      }
      if (isFulfillment && computedTags.length === 0) {
        onShowToast(
          'Pilih kategori Dokumen Fullfillment (Section PIC ENG Belum Tersedia) terlebih dahulu.',
          'warning'
        );
        tagSelectRef.current?.focus();
        return;
      }
      if (openMatches.length > 0 && !duplicateConfirmed) {
        onShowToast(
          'Centang konfirmasi duplikat terlebih dahulu atau buka thread aktif Assy & No.CCT/No Ujung/Posisi yang sama.',
          'warning'
        );
        return;
      }

      await onSubmitTicket(
        {
          docType,
          assyNo: cleanAssy.slice(0, 60),
          cctNo: cleanCct.slice(0, 500),
          wpNo: cleanWp.slice(0, 40),
          priority,
          prodPic: cleanPic.slice(0, 80),
          rawText: cleanText.slice(0, 2000),
          tags: computedTags,
          prodPhotoDataUrl: prodPhotos[0] || null,
          prodPhotoDataUrls: prodPhotos,
        },
        activeDraft?.id
      );
    };

    return (
      <div className="h-full flex flex-col bg-white relative">
        {/* Colored Customer Composer Header */}
        <div
          className={`px-4 sm:px-5 py-3.5 text-white border-b flex items-center justify-between gap-3 flex-wrap shrink-0 transition-colors ${
            isFulfillment
              ? 'bg-gradient-to-r from-[#0F766E] via-[#0D9488] to-[#14B8A6] border-[#0F766E]/30'
              : 'bg-gradient-to-r from-[#C2410C] via-[#EA580C] to-[#F97316] border-[#C2410C]/30'
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => requestClose(onCancel)}
              disabled={submitting}
              title="Kembali ke daftar pesan (Esc)"
              aria-label="Kembali ke daftar pesan (Esc)"
              className="h-9 px-2.5 sm:px-3 inline-flex items-center gap-1.5 text-xs font-semibold text-white bg-white/15 border border-white/25 rounded-lg hover:bg-white hover:text-[#0B162C] cursor-pointer shrink-0 transition-colors"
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
            <span className="font-display text-base sm:text-xl font-extrabold text-white">
              {activeDraft
                ? `Lanjutkan Draf · ${DOC_TYPE_META[docType].shortLabel}`
                : isFulfillment
                  ? 'Input Document Fullfillment'
                  : 'Input Document NG Baru'}
            </span>
            <span className="font-mono-tabular text-xs font-extrabold text-white bg-white/18 border border-white/25 px-2 py-0.5 rounded-md">
              Dept {deptMeta.code}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => requestClose(onOpenDraftsFolder)}
              className="px-3 py-1.5 text-xs font-bold text-white bg-white/15 border border-white/25 rounded-lg hover:bg-white hover:text-[#0B162C] cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
            >
              <FileEdit className="w-3.5 h-3.5" />
              <span>Draf ({draftsCount})</span>
            </button>
          </div>
        </div>

        {/* Document Type Switcher (Document NG vs Document Fullfillment) */}
        <div className="px-4 sm:px-5 py-2.5 bg-[#F8FAFD] border-b border-[#D8E2F0] flex items-center justify-between gap-2.5 flex-wrap shrink-0">
          <div
            className="grid grid-cols-2 sm:inline-flex w-full sm:w-auto items-center p-0.5 bg-white border border-[#D8E2F0] rounded-lg gap-0.5"
            role="tablist"
            aria-label="Pilih Jenis Dokumen Customer"
          >
            <button
              type="button"
              role="tab"
              aria-selected={!isFulfillment}
              onClick={() => setDocType('ng')}
              className={`min-h-[38px] sm:min-h-0 px-3 py-1.5 text-xs font-bold rounded-md cursor-pointer inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
                !isFulfillment
                  ? 'bg-[#EA580C] text-white shadow-xs'
                  : 'text-[#3B4B68] hover:bg-[#EEF3FA] hover:text-[#0B162C]'
              }`}
            >
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              <span>Document NG</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={isFulfillment}
              onClick={() => setDocType('fulfillment')}
              className={`min-h-[38px] sm:min-h-0 px-3 py-1.5 text-xs font-bold rounded-md cursor-pointer inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
                isFulfillment
                  ? 'bg-[#0D9488] text-white shadow-xs'
                  : 'text-[#3B4B68] hover:bg-[#EEF3FA] hover:text-[#0B162C]'
              }`}
            >
              <FileCheck2 className="w-3.5 h-3.5 shrink-0" />
              <span>Document Fullfillment</span>
            </button>
          </div>
          <span className="text-[11.5px] font-medium text-[#475569]">
            {isFulfillment
              ? 'No.CCT/No Ujung/Posisi dan WP bersifat opsional (tidak wajib diisi).'
              : 'No. Assy, No.CCT/No Ujung/Posisi, dan WP wajib diisi.'}
          </span>
        </div>

        {/* Scrollable Email Composer Body */}
        <form
          onSubmit={handleSubmit}
          autoComplete="off"
          className="flex-1 overflow-y-auto p-4 sm:p-5 pb-safe space-y-4 flex flex-col bg-white"
        >
          {/* Mandatory Subject Codes: ASSY, CCT, WP */}
          <div className="space-y-2">
            <div className="grid grid-cols-1 sm:grid-cols-[1fr_1.5fr_0.85fr] gap-3 items-end">
              <div className="min-w-0 flex flex-col justify-end">
                <div className="flex items-center justify-between gap-2 mb-1 min-h-[20px] whitespace-nowrap">
                  <label htmlFor="inlineAssyNo" className="text-xs font-bold text-slate-900 whitespace-nowrap truncate">
                    No. Assy <span className="text-red-600">*</span>
                  </label>
                  <span className="inline-flex items-center gap-1 text-[0.65rem] font-medium text-slate-400 shrink-0 whitespace-nowrap">
                    <kbd className="px-1 py-0.5 font-mono-tabular font-semibold text-slate-500 bg-slate-100 border border-slate-200 rounded leading-none whitespace-nowrap">
                      Enter ↵
                    </kbd>
                    <span className="hidden xl:inline">Lanjut</span>
                  </span>
                </div>
                <HistoryFilterInput
                  ref={assyInputRef}
                  id="inlineAssyNo"
                  value={assyNo}
                  onChange={setAssyNo}
                  options={assyHistory}
                  maxLength={60}
                  required
                  mono
                  placeholder="Contoh: 82111-BZ010"
                  onAfterSelect={() => cctInputRef.current?.focus()}
                />
              </div>

              <div className="min-w-0 flex flex-col justify-end">
                <div className="flex items-center justify-between gap-2 mb-1 min-h-[20px] whitespace-nowrap">
                  <label
                    htmlFor="inlineCctNo"
                    className="text-xs font-bold text-slate-900 whitespace-nowrap truncate"
                    title={
                      isFulfillment
                        ? 'No.CCT/No Ujung/Posisi (Opsional — pisahkan banyak CCT dengan koma ",")'
                        : 'No.CCT/No Ujung/Posisi (Wajib — pisahkan banyak CCT dengan koma ",")'
                    }
                  >
                    No.CCT/No Ujung/Posisi{' '}
                    {isFulfillment ? (
                      <span className="text-[11px] font-medium text-slate-400">(Opsional)</span>
                    ) : (
                      <span className="text-red-600">*</span>
                    )}
                  </label>
                  <span className="inline-flex items-center gap-1 text-[0.65rem] font-medium text-slate-400 shrink-0 whitespace-nowrap">
                    <kbd className="px-1 py-0.5 font-mono-tabular font-semibold text-slate-500 bg-slate-100 border border-slate-200 rounded leading-none whitespace-nowrap">
                      Enter ↵
                    </kbd>
                    <span className="hidden xl:inline">Lanjut</span>
                  </span>
                </div>
                <HistoryFilterInput
                  ref={cctInputRef}
                  id="inlineCctNo"
                  value={cctNo}
                  onChange={setCctNo}
                  options={cctHistory}
                  maxLength={500}
                  required={!isFulfillment}
                  mono
                  placeholder="Contoh: 101, 102, 103 (pisah koma jika banyak)"
                  onAfterSelect={() => wpInputRef.current?.focus()}
                />
              </div>

              <div className="min-w-0 flex flex-col justify-end">
                <div className="flex items-center justify-between gap-2 mb-1 min-h-[20px] whitespace-nowrap">
                  <label htmlFor="inlineWpNo" className="text-xs font-bold text-slate-900 whitespace-nowrap truncate">
                    WP{' '}
                    {isFulfillment ? (
                      <span className="text-[11px] font-medium text-slate-400">(Opsional)</span>
                    ) : (
                      <span className="text-red-600">*</span>
                    )}
                  </label>
                  <span className="inline-flex items-center gap-1 text-[0.65rem] font-medium text-slate-400 shrink-0 whitespace-nowrap">
                    <kbd className="px-1 py-0.5 font-mono-tabular font-semibold text-slate-500 bg-slate-100 border border-slate-200 rounded leading-none whitespace-nowrap">
                      Enter ↵
                    </kbd>
                    <span className="hidden xl:inline">Lanjut</span>
                  </span>
                </div>
                <HistoryFilterInput
                  ref={wpInputRef}
                  id="inlineWpNo"
                  value={wpNo}
                  onChange={setWpNo}
                  options={wpHistory}
                  maxLength={40}
                  required={!isFulfillment}
                  mono
                  placeholder="Contoh: WP-01"
                  onAfterSelect={() => prodPicInputRef.current?.focus()}
                />
              </div>
            </div>

            {/* Clear multi-CCT guidance & live parsed preview */}
            <div className="rounded-lg border border-[#D8E2F0] bg-[#F8FAFD] px-3 py-2 space-y-1.5">
              <div className="flex items-center justify-between gap-2 flex-wrap text-[11.5px] text-[#475569]">
                <span>
                  <strong className="text-[#0B162C]">Format No.CCT / No Ujung / Posisi:</strong> jika
                  problem berdampak ke banyak CCT sekaligus, pisahkan tiap item dengan tanda koma{' '}
                  <kbd className="px-1.5 py-0.5 mx-0.5 font-mono-tabular font-bold text-[#0B162C] bg-white border border-[#CBD5E1] rounded text-[11px]">
                    ,
                  </kbd>{' '}
                  <span className="text-[#64748B]">(contoh: 101, 102, 103 atau A1, A2, B4)</span>.
                </span>
                {parsedCctItems.length > 0 && (
                  <span className="font-mono-tabular text-[11px] font-extrabold text-[#1D6BFF] bg-[#EFF6FF] border border-[#BFDBFE] px-2 py-0.5 rounded shrink-0">
                    {parsedCctItems.length} Item Terdeteksi
                  </span>
                )}
              </div>

              {parsedCctItems.length > 1 && (
                <div className="flex flex-wrap gap-1.5 pt-0.5">
                  {parsedCctItems.map((item, idx) => (
                    <span
                      key={`${item}-${idx}`}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white border border-[#CBD8EC] text-[11.5px] font-mono-tabular font-bold text-[#0B162C]"
                    >
                      <span className="text-[10px] font-semibold text-[#64748B]">
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                      <span>{item}</span>
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Duplicate Warning */}
          {duplicateMatches.length > 0 && (
            <div
              className={`p-3 rounded-lg space-y-2.5 border ${
                openMatches.length > 0
                  ? 'bg-red-50/80 border-red-300'
                  : 'bg-amber-50 border-amber-300'
              }`}
            >
              {openMatches.length > 0 && (
                <div className="space-y-2">
                  <div className="flex items-start gap-2 text-xs font-bold text-red-900">
                    <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                    <div>
                      <div>
                        Peringatan Duplikat Aktif: {openMatches.length} tiket Open untuk Assy &amp;
                        CCT ini masih berjalan
                      </div>
                      <p className="text-[11px] font-normal text-red-800/90 mt-0.5">
                        Cek thread aktif di bawah terlebih dahulu agar tidak terjadi input ganda
                        pada Assy &amp; CCT yang sama.
                      </p>
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    {openMatches.slice(0, 3).map((dup) => {
                      const prog = getTicketSectionProgress(dup);
                      const age = formatAgingDuration(dup.reportedAtMs);
                      return (
                        <div
                          key={dup.id}
                          className="flex items-center justify-between gap-3 bg-white border border-red-200 rounded-lg px-3 py-2 text-xs"
                        >
                          <div className="min-w-0 space-y-0.5">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <TicketStatusMarker status={dup.status} compact />
                              <span className="font-mono-tabular font-bold text-slate-800">
                                {dup.prodDept}
                              </span>
                              <span className="text-slate-300">·</span>
                              <span className="text-slate-600">{dup.prodPic}</span>
                              <span className="text-slate-300">·</span>
                              <span className="font-mono-tabular text-slate-500">{age.label}</span>
                              {prog.total > 0 && (
                                <>
                                  <span className="text-slate-300">·</span>
                                  <span className="font-mono-tabular font-semibold text-blue-700">
                                    {prog.closed}/{prog.total} section close
                                  </span>
                                </>
                              )}
                            </div>
                            <p className="text-slate-700 truncate">{dup.rawText}</p>
                          </div>
                          <button
                            type="button"
                            onClick={() => requestClose(() => onInspectDuplicate(dup.id))}
                            className="shrink-0 text-blue-700 hover:text-blue-900 font-bold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                          >
                            Buka Thread Aktif
                            <ExternalLink className="w-3 h-3" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                  <label className="flex items-start gap-2 pt-1 text-[11.5px] font-semibold text-red-950 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={duplicateConfirmed}
                      onChange={(e) => setDuplicateConfirmed(e.target.checked)}
                      className="mt-0.5 h-3.5 w-3.5 rounded border-red-400 text-red-600 focus:ring-red-500"
                    />
                    <span>
                      Saya sudah memeriksa tiket aktif di atas dan mengonfirmasi masalah ini berbeda
                      sehingga tetap perlu membuat laporan NG baru.
                    </span>
                  </label>
                </div>
              )}

              {solvedMatches.length > 0 && (
                <div className="space-y-1.5">
                  <div className="text-[11px] font-bold text-amber-900">
                    Riwayat Solved Sebelumnya ({solvedMatches.length} tiket Assy &amp; CCT sama)
                  </div>
                  {solvedMatches.slice(0, 2).map((dup) => (
                    <div
                      key={dup.id}
                      className="flex items-center justify-between gap-3 bg-white border border-amber-200 rounded-lg px-3 py-1.5 text-xs"
                    >
                      <div className="min-w-0 flex items-center gap-2">
                        <TicketStatusMarker status={dup.status} compact />
                        <span className="font-mono-tabular text-[11px] text-slate-500 shrink-0">
                          {dup.prodDept}
                        </span>
                        <span className="text-slate-700 truncate">{dup.rawText}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => requestClose(() => onInspectDuplicate(dup.id))}
                        className="shrink-0 text-blue-700 hover:text-blue-900 font-semibold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                      >
                        Lihat Riwayat
                        <ExternalLink className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Meta Row: PIC Pelapor, Tag Judul, Prioritas */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div>
              <div className="flex items-center justify-between gap-2 mb-1">
                <label htmlFor="inlineProdPic" className="text-xs font-bold text-slate-900">
                  PIC Pelapor <span className="text-red-600">*</span>
                </label>
                <span className="inline-flex items-center gap-1 text-[0.65rem] font-medium text-slate-400">
                  <kbd className="px-1 py-0.5 font-mono-tabular font-semibold text-slate-500 bg-slate-100 border border-slate-200 rounded leading-none">
                    Enter ↵
                  </kbd>
                  <span>Lanjut</span>
                </span>
              </div>
              <HistoryFilterInput
                ref={prodPicInputRef}
                id="inlineProdPic"
                value={prodPic}
                onChange={setProdPic}
                options={defaultProdPic ? [defaultProdPic, ...prodPicHistory] : prodPicHistory}
                maxLength={80}
                required
                onAfterSelect={() => tagSelectRef.current?.focus()}
              />
            </div>

            <div>
              <div className="flex items-center justify-between gap-2 mb-1">
                <label htmlFor="inlineTagSelect" className="text-xs font-bold text-slate-900">
                  {isFulfillment ? (
                    <>
                      Kategori Fullfillment <span className="text-red-600">*</span>
                    </>
                  ) : (
                    <>Kategori NG ({deptMeta.code})</>
                  )}
                </label>
                <span className="inline-flex items-center gap-1 text-[0.65rem] font-medium text-slate-400">
                  <kbd className="px-1 py-0.5 font-mono-tabular font-semibold text-slate-500 bg-slate-100 border border-slate-200 rounded leading-none">
                    Enter ↵
                  </kbd>
                  <span>Lanjut</span>
                </span>
              </div>
              <select
                ref={tagSelectRef}
                id="inlineTagSelect"
                value={manualTag}
                onChange={(e) => setManualTag(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    rawTextareaRef.current?.focus();
                  }
                }}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white text-slate-900 focus:outline-none focus:border-orange-600"
              >
                {isFulfillment ? (
                  <>
                    <option value="">
                      {autoDetectedTags[0]
                        ? `Otomatis (${autoDetectedTags[0]})`
                        : 'Pilih Section Belum Tersedia...'}
                    </option>
                    {FULFILLMENT_SECTION_ITEMS.map((item) => (
                      <option key={item.value} value={item.value}>
                        {item.label}
                      </option>
                    ))}
                  </>
                ) : (
                  <>
                    <option value="">Otomatis ({computedTags[0] || FALLBACK_TAG})</option>
                    {deptCategoryGroups.map((group) => (
                      <optgroup key={group.group} label={`${deptMeta.code} — ${group.group}`}>
                        {group.items.map((item) => (
                          <option key={item.value} value={item.value}>
                            {item.label}
                          </option>
                        ))}
                      </optgroup>
                    ))}
                    <optgroup label="Lainnya">
                      <option value={FALLBACK_TAG}>{FALLBACK_TAG}</option>
                    </optgroup>
                  </>
                )}
              </select>
            </div>

            <div>
              <div className="text-xs font-bold text-slate-900 mb-1">Prioritas</div>
              <div
                className="grid grid-cols-3 gap-1 p-1 bg-slate-100 border border-slate-200 rounded-lg"
                role="radiogroup"
                aria-label="Prioritas"
              >
                {PRIORITIES.map((p) => {
                  const active = priority === p;
                  const activeStyle =
                    p === 'critical'
                      ? 'bg-red-600 text-white'
                      : p === 'high'
                        ? 'bg-amber-600 text-white'
                        : 'bg-slate-900 text-white';
                  return (
                    <button
                      key={p}
                      type="button"
                      onClick={() => setPriority(p)}
                      className={`px-2 py-1.5 text-xs font-bold rounded-md cursor-pointer transition-colors whitespace-nowrap ${
                        active ? activeStyle : 'text-slate-700 hover:bg-white'
                      }`}
                    >
                      {PRIORITY_META[p].shortLabel}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Email Body: Isi Pesan NG */}
          <div className="flex-1 flex flex-col min-h-[150px]">
            <div className="flex items-center justify-between gap-2 mb-1 flex-wrap">
              <label htmlFor="inlineRawText" className="text-xs font-bold text-slate-900">
                {isFulfillment ? 'Isi Pesan / Permintaan Fullfillment' : 'Isi Pesan / Keluhan NG'}{' '}
                <span className="text-red-600">*</span>
              </label>
              <div className="flex items-center gap-3">
                <span className="text-[0.72rem] font-semibold text-slate-500 truncate max-w-[260px]">
                  Tag: {computedTags.join(' · ')}
                </span>
                <span className="inline-flex items-center gap-1 text-[0.65rem] font-medium text-slate-400 shrink-0">
                  <kbd className="px-1 py-0.5 font-mono-tabular font-semibold text-slate-500 bg-slate-100 border border-slate-200 rounded leading-none">
                    Ctrl+Enter
                  </kbd>
                  <span>Kirim</span>
                </span>
              </div>
            </div>
            <textarea
              ref={rawTextareaRef}
              id="inlineRawText"
              rows={6}
              value={rawText}
              onChange={(e) => setRawText(e.target.value)}
              onKeyDown={(e) => {
                if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                  e.preventDefault();
                  e.currentTarget.form?.requestSubmit();
                }
              }}
              maxLength={2000}
              required
              className="w-full flex-1 px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg bg-white text-slate-900 leading-relaxed resize-y focus:outline-none focus:border-orange-600 focus:ring-2 focus:ring-orange-600/20"
            />
          </div>

          {/* Attachment Zone (Multi-Photo up to 6) */}
          <div>
            <div className="flex items-center justify-between gap-2 mb-1 flex-wrap">
              <span className="text-xs font-bold text-slate-900">
                Lampiran Bukti Foto{' '}
                <span className="font-mono-tabular font-semibold text-slate-500">
                  ({prodPhotos.length}/{MAX_PHOTOS_PER_ENTRY})
                </span>
              </span>
              {prodPhotos.length > 0 && (
                <div className="flex items-center gap-3">
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                    <Paperclip className="w-3.5 h-3.5" />
                    {prodPhotos.length} lampiran siap dikirim
                  </span>
                  {prodPhotos.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setProdPhotos([])}
                      className="text-xs font-semibold text-red-600 hover:underline cursor-pointer"
                    >
                      Hapus semua
                    </button>
                  )}
                </div>
              )}
            </div>
            <PhotoCaptureControls
              hasPhoto={prodPhotos.length > 0}
              disabled={submitting}
              accent={isFulfillment ? 'teal' : 'orange'}
              variant="zone"
              multiple
              currentCount={prodPhotos.length}
              maxCount={MAX_PHOTOS_PER_ENTRY}
              onPhotosCaptured={(urls) => appendProdPhotos(urls)}
              onError={(msg) => onShowToast(msg, 'error')}
            />

            {prodPhotos.length > 0 && (
              <div className="mt-2.5 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
                {prodPhotos.map((src, idx) => (
                  <div
                    key={`prod-upload-${idx}`}
                    className="relative group border border-slate-300 rounded-lg overflow-hidden bg-slate-950 aspect-[4/3] flex items-center justify-center"
                  >
                    <img
                      src={src}
                      alt={`Preview Lampiran Bukti #${idx + 1}`}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-contain"
                    />
                    <span className="absolute bottom-1.5 left-1.5 px-1.5 py-0.5 rounded bg-slate-900/85 text-white font-mono-tabular text-[10px] font-bold">
                      #{idx + 1}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setProdPhotos((prev) => prev.filter((_, photoIdx) => photoIdx !== idx))
                      }
                      title={`Hapus lampiran #${idx + 1}`}
                      className="absolute top-1.5 right-1.5 bg-slate-900/90 text-white border border-white/25 w-7 h-7 sm:w-6 sm:h-6 rounded-full text-sm cursor-pointer flex items-center justify-center hover:bg-red-600"
                    >
                      &times;
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Footer Action Bar */}
          <div className="pt-3 border-t border-[#D8E2F0] flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3">
            <div className="flex items-center gap-2 justify-between sm:justify-start">
              <button
                type="button"
                onClick={handleClickSaveDraft}
                disabled={submitting}
                className="min-h-[42px] sm:min-h-0 flex-1 sm:flex-none justify-center px-3.5 py-2 text-xs font-semibold text-[#0B162C] bg-[#F8FAFD] border border-[#D8E2F0] rounded-lg hover:bg-[#EEF3FA] cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
              >
                <FileEdit className="w-4 h-4 text-[#D97706]" />
                <span>{activeDraft ? 'Perbarui Draf' : 'Simpan ke Draf'}</span>
              </button>

              {activeDraft && onDeleteDraft && (
                <button
                  type="button"
                  onClick={() => onDeleteDraft(activeDraft.id)}
                  disabled={submitting}
                  className="min-h-[42px] sm:min-h-0 px-3 py-2 text-xs font-semibold text-[#DC2626] hover:underline cursor-pointer inline-flex items-center gap-1"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Hapus Draf
                </button>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => requestClose(onCancel)}
                disabled={submitting}
                className="min-h-[44px] sm:min-h-0 px-4 py-2 text-xs font-semibold text-[#3B4B68] bg-white border border-[#D8E2F0] rounded-lg hover:bg-[#EEF3FA] cursor-pointer transition-colors"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={submitting}
                className={`min-h-[44px] sm:min-h-0 flex-1 sm:flex-none justify-center px-4 py-2 text-xs font-bold text-white rounded-lg disabled:opacity-60 cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap transition-colors shadow-xs ${
                  isFulfillment
                    ? 'bg-[#0D9488] hover:bg-[#0F766E]'
                    : 'bg-[#EA580C] hover:bg-[#C2410C]'
                }`}
              >
                <Send className="w-4 h-4" />
                <span>
                  {submitting
                    ? 'Mengirim...'
                    : isFulfillment
                      ? 'Kirim Document Fullfillment'
                      : 'Kirim Document NG'}
                </span>
              </button>
            </div>
          </div>
        </form>

        {/* SAVE-TO-DRAFT CONFIRMATION MODAL WHEN CLOSING WITH UNSAVED INPUT */}
        {draftConfirmOpen && (
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-[1px] z-120 flex items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="saveDraftConfirmTitle"
            onClick={(e) => {
              if (e.target === e.currentTarget) handleCancelDraftConfirm();
            }}
          >
            <div className="bg-white border border-slate-200 rounded-xl max-w-md w-full shadow-2xl overflow-hidden animate-modal-enter">
              <div className="px-5 py-4 bg-gradient-to-r from-[#B45309] via-[#D97706] to-[#F59E0B] text-white border-b border-amber-700/30 flex items-start gap-3">
                <div className="w-9 h-9 rounded-lg bg-white/18 border border-white/25 text-white flex items-center justify-center shrink-0">
                  <Save className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h3
                    id="saveDraftConfirmTitle"
                    className="text-sm sm:text-base font-extrabold text-white"
                  >
                    Simpan Pesan ke Draf?
                  </h3>
                  <p className="text-xs text-amber-50/95 mt-0.5 leading-relaxed">
                    Anda sudah mengisi sebagian form Report NG Document namun belum mengirim atau menyimpannya.
                    Ingin menyimpan perubahan ini ke folder <strong>Draf</strong> terlebih dahulu?
                  </p>
                </div>
              </div>

              {(assyNo.trim() || cctNo.trim() || wpNo.trim() || rawText.trim()) && (
                <div className="px-5 py-3 bg-slate-50 border-b border-slate-100 text-xs space-y-1">
                  {(assyNo.trim() || cctNo.trim() || wpNo.trim()) && (
                    <div className="font-mono-tabular font-bold text-slate-800">
                      {DOC_TYPE_META[docType].shortLabel} · {assyNo.trim() || '(Assy kosong)'}
                      {cctNo.trim() ? ` · ${cctNo.trim()}` : ''}
                      {wpNo.trim() ? ` · WP ${wpNo.trim()}` : ''}
                    </div>
                  )}
                  {rawText.trim() && (
                    <p className="text-slate-600 line-clamp-2">{rawText.trim()}</p>
                  )}
                </div>
              )}

              <div className="px-5 py-3.5 bg-white flex items-center justify-between gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={handleConfirmDiscardAndClose}
                  className="px-3 py-2 text-xs font-bold text-red-700 bg-white border border-red-200 rounded-lg hover:bg-red-50 cursor-pointer whitespace-nowrap"
                >
                  Buang Perubahan
                </button>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleCancelDraftConfirm}
                    className="px-3 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-100 cursor-pointer whitespace-nowrap"
                  >
                    Lanjut Menulis
                  </button>
                  <button
                    type="button"
                    onClick={handleConfirmSaveToDraftAndClose}
                    className="px-3.5 py-2 text-xs font-bold text-white bg-amber-600 rounded-lg hover:bg-amber-700 cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap shadow-xs"
                  >
                    <FileEdit className="w-3.5 h-3.5" />
                    <span>Simpan ke Draf</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }
);
