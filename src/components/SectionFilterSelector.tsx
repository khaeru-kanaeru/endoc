import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Clock,
  Image as ImageIcon,
  Layers,
  PauseCircle,
  Save,
  User,
  UserCheck,
} from 'lucide-react';
import {
  ENG_SECTION_IDS,
  EngSectionId,
  PicEngUser,
  SectionPicAssignmentMap,
  Ticket,
} from '../types/ngflow';
import {
  computeAdminMonitoringStatus,
  ENG_SECTION_META,
  formatPhaseDateTime,
} from '../utils/ngflow';

interface SectionFilterSelectorProps {
  ticket: Ticket;
  defaultAdminPic: string;
  picUsers?: PicEngUser[];
  submitting: boolean;
  compact?: boolean;
  photoCache?: Record<string, string>;
  onEnsurePhoto?: (photoId: string) => void;
  onZoomImage?: (src: string, caption: string) => void;
  onSaveSections: (
    ticket: Ticket,
    selectedSections: EngSectionId[],
    adminPicName: string,
    sectionPicAssignments?: SectionPicAssignmentMap
  ) => Promise<void>;
}

function buildSavedAssignments(ticket: Ticket): SectionPicAssignmentMap {
  const map: SectionPicAssignmentMap = {};
  for (const secId of ticket.affectedSections || []) {
    const st = ticket.sectionStates?.[secId];
    if (st?.assignedPicName?.trim()) {
      map[secId] = {
        picUserId: st.assignedPicUserId || '',
        picName: st.assignedPicName.trim(),
      };
    }
  }
  return map;
}

function serializeAssignments(
  sections: EngSectionId[],
  assignments: SectionPicAssignmentMap
): string {
  return ENG_SECTION_IDS.filter((id) => sections.includes(id))
    .map((id) => {
      const a = assignments[id];
      return `${id}:${a?.picUserId || ''}:${a?.picName || ''}`;
    })
    .join('|');
}

export function SectionFilterSelector({
  ticket,
  defaultAdminPic,
  picUsers = [],
  submitting,
  compact = false,
  photoCache,
  onEnsurePhoto,
  onZoomImage,
  onSaveSections,
}: SectionFilterSelectorProps) {
  const initialAdminPicValue =
    defaultAdminPic || ticket.affectedSectionsBy || ticket.engPic || 'Admin ENG';

  const [selected, setSelected] = useState<EngSectionId[]>(ticket.affectedSections || []);
  const [picAssignments, setPicAssignments] = useState<SectionPicAssignmentMap>(() =>
    buildSavedAssignments(ticket)
  );
  const [adminPic, setAdminPic] = useState<string>(initialAdminPicValue);

  const savedAssignments = useMemo(() => buildSavedAssignments(ticket), [ticket]);

  const savedSignature = useMemo(
    () => serializeAssignments(ticket.affectedSections || [], savedAssignments),
    [ticket.affectedSections, savedAssignments]
  );

  const prevTicketIdRef = useRef<string>(ticket.id);
  const prevSavedSigRef = useRef<string>(savedSignature);
  const initialAdminPicRef = useRef<string>(initialAdminPicValue);

  useEffect(() => {
    if (prevTicketIdRef.current !== ticket.id) {
      prevTicketIdRef.current = ticket.id;
      prevSavedSigRef.current = savedSignature;
      const nextPic = defaultAdminPic || ticket.affectedSectionsBy || ticket.engPic || 'Admin ENG';
      initialAdminPicRef.current = nextPic;
      setSelected(ticket.affectedSections || []);
      setPicAssignments(buildSavedAssignments(ticket));
      setAdminPic(nextPic);
      return;
    }

    if (prevSavedSigRef.current !== savedSignature) {
      prevSavedSigRef.current = savedSignature;
      setSelected(ticket.affectedSections || []);
      setPicAssignments(buildSavedAssignments(ticket));
    }

    if (
      defaultAdminPic &&
      adminPic.trim() === initialAdminPicRef.current.trim() &&
      defaultAdminPic.trim() !== initialAdminPicRef.current.trim()
    ) {
      initialAdminPicRef.current = defaultAdminPic;
      setAdminPic(defaultAdminPic);
    }
  }, [
    ticket,
    defaultAdminPic,
    savedSignature,
    adminPic,
  ]);

  useEffect(() => {
    if (!onEnsurePhoto) return;
    for (const secId of ticket.affectedSections || []) {
      const st = ticket.sectionStates?.[secId];
      if (st?.hasEvidence && st.evidencePhotoId) {
        onEnsurePhoto(st.evidencePhotoId);
      }
    }
  }, [ticket.affectedSections, ticket.sectionStates, onEnsurePhoto]);

  const activePicUsers = useMemo(
    () =>
      picUsers
        .filter((u) => u.active)
        .sort((a, b) => a.name.localeCompare(b.name, 'id')),
    [picUsers]
  );

  const picUsersBySection = useMemo(() => {
    const map: Record<EngSectionId, PicEngUser[]> = {
      'Part List': [],
      WOS: [],
      JointDrawing: [],
      HousingDrawing: [],
      JigDrawing: [],
      DrawingVisual: [],
      JobStationACC: [],
      JobStationFin: [],
      JigBoard: [],
    };
    for (const u of activePicUsers) {
      if (u.defaultSection && map[u.defaultSection]) {
        map[u.defaultSection].push(u);
      }
    }
    return map;
  }, [activePicUsers]);

  const generalPicUsers = useMemo(
    () => activePicUsers.filter((u) => !u.defaultSection),
    [activePicUsers]
  );

  const savedSet = useMemo(
    () => new Set<EngSectionId>(ticket.affectedSections || []),
    [ticket.affectedSections]
  );

  const isDirty = useMemo(() => {
    const currentSig = serializeAssignments(selected, picAssignments);
    if (currentSig !== savedSignature) return true;
    if (
      savedSet.size > 0 &&
      Boolean(adminPic.trim()) &&
      adminPic.trim() !== initialAdminPicRef.current.trim()
    ) {
      return true;
    }
    return false;
  }, [selected, picAssignments, savedSignature, savedSet.size, adminPic]);

  const monitoringStatus = computeAdminMonitoringStatus(ticket);

  const closedCount = useMemo(() => {
    return (ticket.affectedSections || []).filter(
      (sec) => ticket.sectionStates?.[sec]?.status === 'close'
    ).length;
  }, [ticket.affectedSections, ticket.sectionStates]);

  const toggleSection = (sectionId: EngSectionId) => {
    if (submitting) return;
    setSelected((prev) =>
      prev.includes(sectionId)
        ? prev.filter((item) => item !== sectionId)
        : [...prev, sectionId]
    );
  };

  const handleSelectSectionPic = (sectionId: EngSectionId, rawValue: string) => {
    if (submitting) return;
    if (!rawValue) {
      setPicAssignments((prev) => ({ ...prev, [sectionId]: null }));
      return;
    }

    const matchedUser = activePicUsers.find((u) => u.id === rawValue);
    if (matchedUser) {
      setPicAssignments((prev) => ({
        ...prev,
        [sectionId]: {
          picUserId: matchedUser.id,
          picName: matchedUser.name,
        },
      }));
      setSelected((prev) => (prev.includes(sectionId) ? prev : [...prev, sectionId]));
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting || !isDirty) return;
    const orderedSelection = ENG_SECTION_IDS.filter((id) => selected.includes(id));
    const cleanPic = adminPic.trim() || 'Admin ENG';
    const nextAssignments: SectionPicAssignmentMap = {};
    for (const secId of orderedSelection) {
      nextAssignments[secId] = picAssignments[secId] ?? null;
    }
    await onSaveSections(ticket, orderedSelection, cleanPic, nextAssignments);
    initialAdminPicRef.current = cleanPic;
  };

  const monitoringBadge =
    monitoringStatus === 'close'
      ? {
          label: `Semua Close (${closedCount}/${ticket.affectedSections.length})`,
          cls: 'text-[#059669]',
        }
      : monitoringStatus === 'pending'
        ? {
            label: `Pending (Admin)`,
            cls: 'text-[#D97706]',
          }
        : monitoringStatus === 'on_progress'
          ? {
              label: `On Progress (${closedCount}/${ticket.affectedSections.length} Close)`,
              cls: 'text-[#1D6BFF]',
            }
          : monitoringStatus === 'open'
            ? {
                label: `Open (0/${ticket.affectedSections.length} Close)`,
                cls: 'text-[#EA580C]',
              }
            : {
                label: 'Belum Difilter ke PIC Section',
                cls: 'text-[#64748B]',
              };

  return (
    <form
      onSubmit={handleSave}
      className={`bg-white rounded-xl border border-[#D8E2F0] overflow-hidden shrink-0 ${
        compact ? '' : 'shadow-xs'
      }`}
    >
      {/* Top Bar */}
      <div className="px-4 py-2.5 bg-[#F8FAFD] border-b border-[#D8E2F0] flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2 min-w-0">
          <Layers className="w-4 h-4 text-[#1D6BFF] shrink-0" />
          <span className="text-xs font-extrabold uppercase tracking-wider text-[#0B162C] truncate">
            Filter Section Terdampak &amp; Status Penyelesaian PIC ENG
          </span>
          <span className="font-mono-tabular text-[0.7rem] font-bold text-[#64748B] shrink-0">
            · {selected.length}/{ENG_SECTION_IDS.length} dipilih
          </span>
        </div>

        <span className={`text-xs font-bold shrink-0 ${monitoringBadge.cls}`}>
          {monitoringBadge.label}
        </span>
      </div>

      {/* Quick-Triage Preset Strip */}
      <div className="px-4 py-2 bg-white border-b border-[#E2E8F0] flex items-center justify-between gap-2 flex-wrap">
        <span className="text-[0.7rem] font-semibold text-[#64748B]">
          Pilih cepat (opsional tentukan PIC spesifik per section):
        </span>
        <div className="flex items-center gap-1.5 flex-wrap">
          <button
            type="button"
            disabled={submitting}
            onClick={() =>
              setSelected((prev) =>
                Array.from(
                  new Set<EngSectionId>([
                    ...prev,
                    'JointDrawing',
                    'HousingDrawing',
                    'JigDrawing',
                    'DrawingVisual',
                  ])
                )
              )
            }
            className="px-2 py-1 text-[0.7rem] font-semibold text-[#334155] bg-[#F8FAFD] hover:bg-[#EFF6FF] hover:text-[#1D6BFF] border border-[#D8E2F0] rounded-md cursor-pointer whitespace-nowrap transition-colors disabled:opacity-50"
          >
            + Semua Drawing
          </button>
          <button
            type="button"
            disabled={submitting}
            onClick={() =>
              setSelected((prev) =>
                Array.from(new Set<EngSectionId>([...prev, 'JobStationACC', 'JobStationFin']))
              )
            }
            className="px-2 py-1 text-[0.7rem] font-semibold text-[#334155] bg-[#F8FAFD] hover:bg-[#EFF6FF] hover:text-[#1D6BFF] border border-[#D8E2F0] rounded-md cursor-pointer whitespace-nowrap transition-colors disabled:opacity-50"
          >
            + Job Station
          </button>
          <button
            type="button"
            disabled={submitting}
            onClick={() => setSelected([...ENG_SECTION_IDS])}
            className="px-2 py-1 text-[0.7rem] font-semibold text-[#334155] bg-[#F8FAFD] hover:bg-[#EFF6FF] hover:text-[#1D6BFF] border border-[#D8E2F0] rounded-md cursor-pointer whitespace-nowrap transition-colors disabled:opacity-50"
          >
            Pilih Semua
          </button>
          {selected.length > 0 && (
            <button
              type="button"
              disabled={submitting}
              onClick={() => {
                setSelected([]);
                setPicAssignments({});
              }}
              className="px-2 py-1 text-[0.7rem] font-semibold text-[#DC2626] bg-white hover:bg-red-50 border border-red-200 rounded-md cursor-pointer whitespace-nowrap transition-colors disabled:opacity-50"
            >
              Kosongkan
            </button>
          )}
        </div>
      </div>

      {/* Full-Width Vertical Table List (ENDER Bab II Style) */}
      <div className="bg-white">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="bg-[#0B162C] text-white text-[0.68rem] font-extrabold uppercase tracking-wider">
                <th className="py-2.5 px-3 w-10 text-center border-r border-white/10">No</th>
                <th className="py-2.5 px-3.5 w-[170px] border-r border-white/10">Section ENG</th>
                <th className="py-2.5 px-3 w-[195px] border-r border-white/10">
                  Target PIC (Opsional)
                </th>
                <th className="py-2.5 px-3.5 border-r border-white/10">
                  Laporan Remarks &amp; Tindakan PIC ENG
                </th>
                <th className="py-2.5 px-3 w-[105px] text-center border-r border-white/10">
                  Status
                </th>
                <th className="py-2.5 px-3 w-[68px] text-center">Pilih</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              {ENG_SECTION_IDS.map((secId, index) => {
                const meta = ENG_SECTION_META[secId];
                const isChecked = selected.includes(secId);
                const wasSaved = savedSet.has(secId);
                const savedState = wasSaved ? ticket.sectionStates?.[secId] : undefined;
                const currentAssigned = picAssignments[secId] || null;
                const sectionPics = picUsersBySection[secId] || [];
                const hasAssignedUserInList = currentAssigned?.picUserId
                  ? sectionPics.some((u) => u.id === currentAssigned.picUserId) ||
                    generalPicUsers.some((u) => u.id === currentAssigned.picUserId)
                  : false;
                const selectValue = currentAssigned?.picUserId
                  ? currentAssigned.picUserId
                  : '';

                const evidenceSrc =
                  savedState?.hasEvidence && savedState.evidencePhotoId && photoCache
                    ? photoCache[savedState.evidencePhotoId]
                    : '';

                const statusBadge =
                  savedState?.status === 'close'
                    ? {
                        label: 'CLOSE',
                        cls: 'bg-emerald-50 text-emerald-700 border-emerald-200',
                        icon: <CheckCircle2 className="w-3 h-3 shrink-0" />,
                      }
                    : savedState?.status === 'pending'
                      ? {
                          label: 'PENDING',
                          cls: 'bg-amber-50 text-amber-700 border-amber-200',
                          icon: <PauseCircle className="w-3 h-3 shrink-0" />,
                        }
                      : savedState
                        ? {
                            label: 'OPEN',
                            cls: 'bg-orange-50 text-orange-700 border-orange-200',
                            icon: <Clock className="w-3 h-3 shrink-0" />,
                          }
                        : isChecked
                          ? {
                              label: 'BARU',
                              cls: 'bg-sky-50 text-[#1D6BFF] border-sky-200',
                              icon: <Clock className="w-3 h-3 shrink-0" />,
                            }
                          : null;

                return (
                  <tr
                    key={secId}
                    onClick={() => toggleSection(secId)}
                    className={`transition-colors cursor-pointer select-none ${
                      isChecked
                        ? savedState?.status === 'close'
                          ? 'bg-emerald-50/30 hover:bg-emerald-50/55'
                          : 'bg-[#EFF6FF] hover:bg-blue-100/60'
                        : 'bg-white hover:bg-[#F8FAFD]'
                    } ${submitting ? 'opacity-65 pointer-events-none' : ''}`}
                  >
                    {/* No */}
                    <td className="py-2.5 px-3 text-center font-mono-tabular text-xs font-bold text-[#64748B] align-top border-r border-[#D8E2F0]">
                      {index + 1}
                    </td>

                    {/* Section ENG */}
                    <td className="py-2.5 px-3.5 align-top border-r border-[#D8E2F0]">
                      <div className="flex items-start gap-2">
                        <span
                          className={`mt-1 w-2 h-2 rounded-full shrink-0 ${
                            isChecked
                              ? savedState?.status === 'close'
                                ? 'bg-emerald-500'
                                : savedState?.status === 'pending'
                                  ? 'bg-amber-500'
                                  : 'bg-[#1D6BFF]'
                              : 'bg-slate-300'
                          }`}
                        />
                        <div className="min-w-0">
                          <div
                            className={`text-xs font-extrabold leading-snug ${
                              isChecked ? 'text-[#0B162C]' : 'text-[#475569]'
                            }`}
                          >
                            {meta.label}
                          </div>
                          <div className="text-[0.68rem] text-[#64748B] leading-tight mt-0.5">
                            {meta.shortTag} · {sectionPics.length} PIC
                          </div>
                        </div>
                      </div>
                    </td>

                    {/* Optional Specific PIC Dropdown per Section */}
                    <td
                      className="py-2.5 px-3 align-top border-r border-[#D8E2F0]"
                      onClick={(ev) => ev.stopPropagation()}
                    >
                      <select
                        aria-label={`Pilih PIC spesifik untuk ${meta.label}`}
                        disabled={submitting}
                        value={selectValue}
                        onChange={(ev) => handleSelectSectionPic(secId, ev.target.value)}
                        className={`w-full px-2 py-1.5 text-[0.72rem] font-semibold rounded-lg border transition-colors focus:outline-none focus:border-[#1D6BFF] cursor-pointer ${
                          currentAssigned?.picName
                            ? 'bg-[#EFF6FF] border-blue-300 text-[#0B162C]'
                            : 'bg-white border-[#D8E2F0] text-[#3B4B68]'
                        }`}
                      >
                        <option value="">
                          {sectionPics.length > 0
                            ? `Semua PIC ${meta.shortTag}`
                            : generalPicUsers.length > 0
                              ? 'Semua PIC (Umum)'
                              : 'Belum ada PIC terdaftar'}
                        </option>

                        {currentAssigned?.picName && !hasAssignedUserInList && (
                          <option value={currentAssigned.picUserId || '__legacy__'}>
                            {currentAssigned.picName} (Tersimpan)
                          </option>
                        )}

                        {sectionPics.length > 0 && (
                          <optgroup label={`PIC Section ${meta.label}`}>
                            {sectionPics.map((u) => (
                              <option key={u.id} value={u.id}>
                                {u.name}
                                {u.userCode ? ` (${u.userCode})` : ''}
                              </option>
                            ))}
                          </optgroup>
                        )}

                        {generalPicUsers.length > 0 && (
                          <optgroup label="PIC Umum / Lintas Section">
                            {generalPicUsers.map((u) => (
                              <option key={u.id} value={u.id}>
                                {u.name}
                                {u.userCode ? ` (${u.userCode})` : ''}
                              </option>
                            ))}
                          </optgroup>
                        )}
                      </select>
                      {currentAssigned?.picName && (
                        <div className="mt-1 inline-flex items-center gap-1 text-[0.65rem] font-bold text-[#1D6BFF]">
                          <UserCheck className="w-3 h-3 shrink-0" />
                          <span className="truncate">Target: {currentAssigned.picName}</span>
                        </div>
                      )}
                    </td>

                    {/* Wide Middle Column: PIC ENG Remarks & Report Details */}
                    <td className="py-2.5 px-3.5 align-top border-r border-[#D8E2F0]">
                      {wasSaved && savedState ? (
                        <div className="space-y-1.5">
                          <div className="flex items-center gap-2 flex-wrap text-[0.7rem]">
                            <span className="inline-flex items-center gap-1 font-bold text-[#0B162C]">
                              <User className="w-3 h-3 text-[#1D6BFF] shrink-0" />
                              <span>{savedState.picName || 'Belum dikerjakan PIC'}</span>
                            </span>
                            {savedState.assignedPicName &&
                              savedState.assignedPicName !== savedState.picName && (
                                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border border-blue-200 bg-blue-50 text-[0.64rem] font-bold text-blue-700">
                                  <UserCheck className="w-2.5 h-2.5 shrink-0" />
                                  Ditugaskan: {savedState.assignedPicName}
                                </span>
                              )}
                            {(savedState.closedAtMs || savedState.updatedAtMs) && (
                              <span className="font-mono-tabular text-[0.68rem] text-[#64748B]">
                                ·{' '}
                                {savedState.status === 'close' && savedState.closedAtMs
                                  ? `Close ${formatPhaseDateTime(savedState.closedAtMs)}`
                                  : `Update ${formatPhaseDateTime(savedState.updatedAtMs)}`}
                              </span>
                            )}
                            {!isChecked && (
                              <span className="text-[0.68rem] font-bold text-rose-600">
                                · Akan dilepas saat disimpan
                              </span>
                            )}
                          </div>

                          {savedState.status === 'pending' && savedState.pendingReason && (
                            <div className="px-2.5 py-1 rounded-md bg-amber-50 border border-amber-200/90 text-[0.72rem] text-amber-900">
                              <span className="font-extrabold">Alasan Pending: </span>
                              <span className="whitespace-pre-wrap break-words">
                                {savedState.pendingReason}
                              </span>
                            </div>
                          )}

                          {savedState.note ? (
                            <p className="text-xs text-[#334155] whitespace-pre-wrap break-words leading-relaxed">
                              {savedState.note}
                            </p>
                          ) : (
                            <p className="text-[0.72rem] italic text-[#64748B]">
                              {savedState.status === 'close'
                                ? 'Section ditutup tanpa remarks tambahan.'
                                : 'Menunggu input laporan remarks dari PIC ENG.'}
                            </p>
                          )}

                          {savedState.hasEvidence && savedState.evidencePhotoId && (
                            <div className="pt-0.5">
                              {evidenceSrc && onZoomImage ? (
                                <button
                                  type="button"
                                  onClick={(ev) => {
                                    ev.stopPropagation();
                                    onZoomImage(
                                      evidenceSrc,
                                      `Evidence ${meta.label} · ${ticket.assyNo}${
                                        savedState.picName ? ` (${savedState.picName})` : ''
                                      }`
                                    );
                                  }}
                                  className="inline-flex items-center gap-1.5 px-2 py-1 text-[0.68rem] font-bold text-[#1D6BFF] bg-white border border-[#BFDBFE] rounded-md hover:bg-[#EFF6FF] cursor-pointer transition-colors"
                                >
                                  <ImageIcon className="w-3 h-3 shrink-0" />
                                  <span>Lihat Foto Evidence</span>
                                </button>
                              ) : (
                                <span className="inline-flex items-center gap-1 text-[0.68rem] font-semibold text-[#1D6BFF]">
                                  <ImageIcon className="w-3 h-3 shrink-0" />
                                  <span>Lampiran evidence tersedia</span>
                                </span>
                              )}
                            </div>
                          )}
                        </div>
                      ) : isChecked ? (
                        <p className="text-xs italic text-[#1D6BFF]">
                          Dipilih — akan masuk ke antrean PIC ENG {meta.label}
                          {currentAssigned?.picName ? ` (Target PIC: ${currentAssigned.picName})` : ''}{' '}
                          setelah disimpan.
                        </p>
                      ) : (
                        <span className="text-xs text-[#64748B]">—</span>
                      )}
                    </td>

                    {/* Status Column */}
                    <td className="py-2.5 px-3 text-center align-top border-r border-[#D8E2F0]">
                      {statusBadge ? (
                        <span
                          className={`inline-flex items-center justify-center gap-1 px-2 py-0.5 text-[0.66rem] font-extrabold uppercase tracking-wider rounded-md border ${statusBadge.cls}`}
                        >
                          {statusBadge.icon}
                          <span>{statusBadge.label}</span>
                        </span>
                      ) : (
                        <span className="text-xs font-medium text-[#64748B]">—</span>
                      )}
                    </td>

                    {/* Far-Right Checkbox Column */}
                    <td className="py-2.5 px-3 text-center align-top">
                      <button
                        type="button"
                        role="checkbox"
                        aria-checked={isChecked}
                        aria-label={`Pilih section ${meta.label}`}
                        disabled={submitting}
                        onClick={(ev) => {
                          ev.stopPropagation();
                          toggleSection(secId);
                        }}
                        className={`mx-auto w-5 h-5 rounded-md border-2 flex items-center justify-center transition-colors cursor-pointer disabled:opacity-50 ${
                          isChecked
                            ? 'bg-[#1D6BFF] border-[#1D6BFF] text-white shadow-2xs'
                            : 'bg-white border-[#94A3B8] hover:border-[#1D6BFF]'
                        }`}
                      >
                        {isChecked && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Footer Action Bar */}
        <div className="px-4 py-3 bg-[#F8FAFD] border-t border-[#D8E2F0] flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-2 text-xs text-[#64748B] flex-wrap">
            <label
              htmlFor={`sectionFilterAdminPic-${ticket.id}`}
              className="font-bold uppercase tracking-wider text-[0.68rem] text-[#0B162C]"
            >
              Admin ENG:
            </label>
            <input
              id={`sectionFilterAdminPic-${ticket.id}`}
              type="text"
              value={adminPic}
              onChange={(e) => setAdminPic(e.target.value)}
              maxLength={80}
              className="w-36 px-2.5 py-1 text-xs font-semibold border border-[#D8E2F0] rounded-lg bg-white text-[#0B162C] focus:outline-none focus:border-[#1D6BFF]"
            />
            {ticket.affectedSectionsUpdatedAtMs && (
              <span className="text-[0.68rem] text-[#64748B] font-mono-tabular">
                Update terakhir: {formatPhaseDateTime(ticket.affectedSectionsUpdatedAtMs)}
                {ticket.affectedSectionsBy ? ` (${ticket.affectedSectionsBy})` : ''}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 ml-auto">
            {isDirty && (
              <span className="text-xs font-semibold text-[#D97706]">
                Perubahan belum disimpan
              </span>
            )}
            <button
              type="submit"
              disabled={submitting || !isDirty}
              className="px-3.5 py-1.5 text-xs font-bold text-white bg-[#1D6BFF] hover:bg-[#1557D0] rounded-lg cursor-pointer inline-flex items-center gap-1.5 disabled:opacity-45 disabled:cursor-not-allowed transition-colors whitespace-nowrap shadow-xs"
            >
              <Save className="w-3.5 h-3.5 shrink-0" />
              <span>
                {submitting
                  ? 'Menyimpan...'
                  : savedSet.size === 0
                    ? 'Simpan Filter Section'
                    : 'Update Filter Section'}
              </span>
            </button>
          </div>
        </div>
      </div>
    </form>
  );
}
