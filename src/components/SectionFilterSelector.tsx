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
  }, [ticket.id, ticket.affectedSections, ticket.affectedSectionsBy, ticket.engPic, defaultAdminPic, savedSectionsKey]);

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
          cls: 'bg-emerald-50 text-emerald-800 border-emerald-200',
        }
      : monitoringStatus === 'pending'
        ? {
            label: `Pending (Admin)`,
            cls: 'bg-amber-50 text-amber-900 border-amber-300',
          }
        : monitoringStatus === 'on_progress'
          ? {
              label: `On Progress (${closedCount}/${ticket.affectedSections.length} Close)`,
              cls: 'bg-sky-50 text-blue-900 border-blue-200',
            }
          : monitoringStatus === 'open'
            ? {
                label: `Open (0/${ticket.affectedSections.length} Close)`,
                cls: 'bg-orange-50 text-orange-900 border-orange-200',
              }
            : {
                label: 'Belum Difilter ke PIC Section',
                cls: 'bg-slate-100 text-slate-600 border-slate-200',
              };

  return (
    <form
      onSubmit={handleSave}
      className={`glass-card rounded-2xl border border-blue-200/80 overflow-hidden shrink-0 ${
        compact ? '' : 'shadow-2xs'
      }`}
    >
      {/* Top Bar */}
      <div className="px-4 py-2.5 bg-sky-50/75 border-b border-blue-200/70 flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2 min-w-0">
          <Layers className="w-4 h-4 text-blue-700 shrink-0" />
          <span className="text-xs font-extrabold text-blue-950 truncate">
            Filter Section Terdampak (PIC ENG)
          </span>
          <span className="font-mono-tabular text-[0.7rem] font-bold px-2 py-0.5 rounded-md bg-white/90 border border-blue-200/80 text-blue-800 shrink-0">
            {selected.length}/9 dipilih
          </span>
        </div>

        <span
          className={`text-[0.7rem] font-extrabold px-2.5 py-0.5 rounded-lg border shrink-0 ${monitoringBadge.cls}`}
        >
          {monitoringBadge.label}
        </span>
      </div>

      {/* Checkbox Matrix */}
      <div className="p-3.5 sm:p-4 space-y-3 bg-white/60">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          {ENG_SECTION_IDS.map((secId) => {
            const meta = ENG_SECTION_META[secId];
            const isChecked = selected.includes(secId);
            const savedState = savedSet.has(secId) ? ticket.sectionStates?.[secId] : undefined;

            const statusChip =
              savedState?.status === 'close'
                ? {
                    text: 'Close',
                    cls: 'bg-emerald-100 text-emerald-800',
                    icon: <CheckCircle2 className="w-3 h-3 shrink-0" />,
                  }
                : savedState?.status === 'pending'
                  ? {
                      text: 'Pending',
                      cls: 'bg-amber-100 text-amber-900',
                      icon: <PauseCircle className="w-3 h-3 shrink-0" />,
                    }
                  : savedState
                    ? {
                        text: 'Open',
                        cls: 'bg-orange-100 text-orange-900',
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
                className={`text-left px-3 py-2 rounded-xl border transition-all cursor-pointer flex items-center justify-between gap-2 disabled:opacity-60 ${
                  isChecked
                    ? 'bg-sky-50/95 border-blue-400 text-blue-950 shadow-2xs ring-1 ring-blue-300/60'
                    : 'bg-white/90 border-slate-200/90 text-slate-700 hover:bg-white hover:border-slate-300'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className={`w-4 h-4 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                      isChecked
                        ? 'bg-blue-600 border-blue-600 text-white'
                        : 'bg-white border-slate-300'
                    }`}
                  >
                    {isChecked && <Check className="w-3 h-3 stroke-[3]" />}
                  </span>
                  <div className="min-w-0">
                    <div className="text-xs font-extrabold leading-tight truncate">
                      {meta.label}
                    </div>
                    <div className="text-[0.65rem] text-slate-500 leading-tight truncate">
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
                    className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[0.65rem] font-extrabold shrink-0 ${statusChip.cls}`}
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
        <div className="pt-2 border-t border-slate-200/75 flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-2 text-xs text-slate-600 flex-wrap">
            <label htmlFor={`sectionFilterAdminPic-${ticket.id}`} className="font-bold text-slate-700">
              Admin ENG:
            </label>
            <input
              id={`sectionFilterAdminPic-${ticket.id}`}
              type="text"
              value={adminPic}
              onChange={(e) => setAdminPic(e.target.value)}
              maxLength={80}
              placeholder="Nama Admin ENG"
              className="w-36 px-2.5 py-1 text-xs font-semibold border border-slate-200/90 rounded-lg bg-white text-slate-900 focus:outline-none focus:border-blue-500"
            />
            {ticket.affectedSectionsUpdatedAtMs && (
              <span className="text-[0.68rem] text-slate-500 font-mono-tabular">
                Update terakhir: {formatPhaseDateTime(ticket.affectedSectionsUpdatedAtMs)}
                {ticket.affectedSectionsBy ? ` (${ticket.affectedSectionsBy})` : ''}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 ml-auto">
            {isDirty && (
              <span className="text-[0.68rem] font-bold text-amber-700">
                Perubahan belum disimpan
              </span>
            )}
            <button
              type="submit"
              disabled={submitting || !isDirty}
              className="px-3.5 py-1.5 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-xl shadow-xs shadow-blue-500/20 cursor-pointer inline-flex items-center gap-1.5 disabled:opacity-45 disabled:cursor-not-allowed transition-all whitespace-nowrap"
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
