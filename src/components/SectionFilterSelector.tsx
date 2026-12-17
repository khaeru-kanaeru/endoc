import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Clock,
  Layers,
  PauseCircle,
  Save,
} from 'lucide-react';
import {
  ENG_SECTION_IDS,
  EngSectionId,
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
  submitting: boolean;
  compact?: boolean;
  onSaveSections: (
    ticket: Ticket,
    selectedSections: EngSectionId[],
    adminPicName: string
  ) => Promise<void>;
}

export function SectionFilterSelector({
  ticket,
  defaultAdminPic,
  submitting,
  compact = false,
  onSaveSections,
}: SectionFilterSelectorProps) {
  const initialAdminPicValue =
    defaultAdminPic || ticket.affectedSectionsBy || ticket.engPic || 'Admin ENG';

  const [selected, setSelected] = useState<EngSectionId[]>(ticket.affectedSections || []);
  const [adminPic, setAdminPic] = useState<string>(initialAdminPicValue);

  const savedSectionsKey = useMemo(
    () => ENG_SECTION_IDS.filter((id) => (ticket.affectedSections || []).includes(id)).join('|'),
    [ticket.affectedSections]
  );

  const prevTicketIdRef = useRef<string>(ticket.id);
  const prevSavedKeyRef = useRef<string>(savedSectionsKey);
  const initialAdminPicRef = useRef<string>(initialAdminPicValue);

  useEffect(() => {
    if (prevTicketIdRef.current !== ticket.id) {
      prevTicketIdRef.current = ticket.id;
      prevSavedKeyRef.current = savedSectionsKey;
      const nextPic = defaultAdminPic || ticket.affectedSectionsBy || ticket.engPic || 'Admin ENG';
      initialAdminPicRef.current = nextPic;
      setSelected(ticket.affectedSections || []);
      setAdminPic(nextPic);
      return;
    }

    if (prevSavedKeyRef.current !== savedSectionsKey) {
      prevSavedKeyRef.current = savedSectionsKey;
      setSelected(ticket.affectedSections || []);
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
    ticket.id,
    ticket.affectedSections,
    ticket.affectedSectionsBy,
    ticket.engPic,
    defaultAdminPic,
    savedSectionsKey,
    adminPic,
  ]);

  const savedSet = useMemo(
    () => new Set<EngSectionId>(ticket.affectedSections || []),
    [ticket.affectedSections]
  );

  const isDirty = useMemo(() => {
    const sectionsChanged =
      selected.length !== savedSet.size || selected.some((s) => !savedSet.has(s));
    if (sectionsChanged) return true;
    if (
      savedSet.size > 0 &&
      Boolean(adminPic.trim()) &&
      adminPic.trim() !== initialAdminPicRef.current.trim()
    ) {
      return true;
    }
    return false;
  }, [selected, savedSet, adminPic]);

  const monitoringStatus = computeAdminMonitoringStatus(ticket);

  const closedCount = useMemo(() => {
    return (ticket.affectedSections || []).filter(
      (sec) => ticket.sectionStates?.[sec]?.status === 'close'
    ).length;
  }, [ticket.affectedSections, ticket.sectionStates]);

  const toggleSection = (sectionId: EngSectionId) => {
    setSelected((prev) =>
      prev.includes(sectionId)
        ? prev.filter((item) => item !== sectionId)
        : [...prev, sectionId]
    );
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting || !isDirty) return;
    const orderedSelection = ENG_SECTION_IDS.filter((id) => selected.includes(id));
    const cleanPic = adminPic.trim() || 'Admin ENG';
    await onSaveSections(ticket, orderedSelection, cleanPic);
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
            Filter Section Terdampak untuk PIC ENG
          </span>
          <span className="font-mono-tabular text-[0.7rem] font-bold text-[#64748B] shrink-0">
            · {selected.length}/{ENG_SECTION_IDS.length} dipilih
          </span>
        </div>

        <span className={`text-xs font-bold shrink-0 ${monitoringBadge.cls}`}>
          {monitoringBadge.label}
        </span>
      </div>

      {/* Checkbox Matrix */}
      <div className="p-3.5 sm:p-4 space-y-3 bg-white">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          {ENG_SECTION_IDS.map((secId) => {
            const meta = ENG_SECTION_META[secId];
            const isChecked = selected.includes(secId);
            const savedState = savedSet.has(secId) ? ticket.sectionStates?.[secId] : undefined;

            const statusChip =
              savedState?.status === 'close'
                ? {
                    text: 'Close',
                    cls: isChecked ? 'text-emerald-300' : 'text-[#059669]',
                    icon: <CheckCircle2 className="w-3 h-3 shrink-0" />,
                  }
                : savedState?.status === 'pending'
                  ? {
                      text: 'Pending',
                      cls: isChecked ? 'text-amber-300' : 'text-[#D97706]',
                      icon: <PauseCircle className="w-3 h-3 shrink-0" />,
                    }
                  : savedState
                    ? {
                        text: 'Open',
                        cls: isChecked ? 'text-orange-300' : 'text-[#EA580C]',
                        icon: <Clock className="w-3 h-3 shrink-0" />,
                      }
                    : null;

            return (
              <button
                key={secId}
                type="button"
                onClick={() => toggleSection(secId)}
                disabled={submitting}
                aria-pressed={isChecked}
                className={`text-left px-3 py-2 rounded-lg border transition-colors cursor-pointer flex items-center justify-between gap-2 disabled:opacity-60 ${
                  isChecked
                    ? 'bg-[#0B162C] border-[#0B162C] text-white'
                    : 'bg-[#F8FAFD] border-[#D8E2F0] text-[#0B162C] hover:border-[#1D6BFF]/50 hover:bg-white'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 transition-colors ${
                      isChecked
                        ? 'bg-[#1D6BFF] border-[#1D6BFF] text-white'
                        : 'bg-white border-[#CBD5E1]'
                    }`}
                  >
                    {isChecked && <Check className="w-3 h-3 stroke-[3]" />}
                  </span>
                  <div className="min-w-0">
                    <div className="text-xs font-extrabold leading-tight truncate">
                      {meta.label}
                    </div>
                    <div
                      className={`text-[0.65rem] leading-tight truncate ${
                        isChecked ? 'text-[#7DD3FC]/90' : 'text-[#64748B]'
                      }`}
                    >
                      {meta.shortTag}
                    </div>
                  </div>
                </div>

                {statusChip && (
                  <span
                    title={
                      savedState?.picName
                        ? `${statusChip.text} oleh ${savedState.picName}`
                        : statusChip.text
                    }
                    className={`inline-flex items-center gap-1 text-[0.65rem] font-extrabold uppercase tracking-wider shrink-0 ${statusChip.cls}`}
                  >
                    {statusChip.icon}
                    <span>{statusChip.text}</span>
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Footer Action Bar */}
        <div className="pt-3 border-t border-[#E6EDF7] flex items-center justify-between gap-3 flex-wrap">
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
              placeholder="Nama Admin ENG"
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
