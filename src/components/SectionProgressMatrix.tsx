import React from 'react';
import {
  AdminMonitoringStatus,
  ENG_SECTION_IDS,
  EngSectionId,
  SectionTaskStatus,
} from '../types/ngflow';
import { ENG_SECTION_META } from '../utils/ngflow';

export const SECTION_GRID_SHORT_LABEL: Record<EngSectionId, string> = {
  'Part List': 'Part List',
  WOS: 'WOS',
  JointDrawing: 'J-DWG',
  HousingDrawing: 'H-DWG',
  JigDrawing: 'JIG-DWG',
  DrawingVisual: 'DWG-V',
  JobStationACC: 'JSA',
  JobStationFin: 'JSF',
  JigBoard: 'JIG BOARD',
};

export interface SectionMatrixCellData {
  affected: boolean;
  status?: SectionTaskStatus;
  closedCount?: number;
  totalCount?: number;
  picNames?: string[];
  assignedPicNames?: string[];
}

interface SectionProgressMatrixProps {
  cellsBySection: Partial<Record<EngSectionId, SectionMatrixCellData>>;
  compact?: boolean;
  highlightSection?: 'ALL' | EngSectionId;
}

function ClosedIcon({ compact }: { compact?: boolean }) {
  const size = compact ? 'w-4 h-4' : 'w-6 h-6';
  const svgSize = compact ? 'w-2.5 h-2.5' : 'w-3.5 h-3.5';
  return (
    <span
      className={`mon-tile-badge ${size} rounded-full inline-flex items-center justify-center shrink-0`}
      aria-hidden="true"
    >
      <svg viewBox="0 0 24 24" fill="none" className={svgSize}>
        <path
          d="M5 12.5L9.8 17.3L19.2 7.5"
          stroke="currentColor"
          strokeWidth="3.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </span>
  );
}

function PendingIcon({ compact }: { compact?: boolean }) {
  const size = compact ? 'w-4 h-4' : 'w-6 h-6';
  return (
    <svg viewBox="0 0 28 26" className={`${size} shrink-0`} aria-hidden="true">
      <path
        d="M14 2.2L26.2 23.8H1.8L14 2.2Z"
        className="mon-tile-tri-fill"
        strokeWidth="2.2"
        strokeLinejoin="round"
      />
      <rect x="12.7" y="9.2" width="2.6" height="7.4" rx="1.1" className="mon-tile-tri-ink" />
      <circle cx="14" cy="19.8" r="1.5" className="mon-tile-tri-ink" />
    </svg>
  );
}

function OnProgressIcon({ compact }: { compact?: boolean }) {
  const size = compact ? 'w-4 h-4' : 'w-6 h-6';
  const svgSize = compact ? 'w-2.5 h-2.5' : 'w-4 h-4';
  return (
    <span
      className={`mon-tile-badge ${size} rounded-full inline-flex items-center justify-center shrink-0`}
      aria-hidden="true"
    >
      <svg viewBox="0 0 24 24" fill="none" className={svgSize}>
        <path
          d="M18.5 8.5A7.2 7.2 0 0 0 6.2 7.2"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinecap="round"
        />
        <path d="M19.4 4.8L19.1 9.4L14.6 8.9" fill="currentColor" />
        <path
          d="M5.5 15.5A7.2 7.2 0 0 0 17.8 16.8"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinecap="round"
        />
        <path d="M4.6 19.2L4.9 14.6L9.4 15.1" fill="currentColor" />
      </svg>
    </span>
  );
}

function OpenIcon({ compact }: { compact?: boolean }) {
  const size = compact ? 'w-4 h-4' : 'w-6 h-6';
  const svgSize = compact ? 'w-2.5 h-2.5' : 'w-3.5 h-3.5';
  return (
    <span
      className={`mon-tile-badge ${size} rounded-full inline-flex items-center justify-center shrink-0`}
      aria-hidden="true"
    >
      <svg viewBox="0 0 24 24" fill="none" className={svgSize}>
        <circle cx="12" cy="12" r="8" stroke="currentColor" strokeWidth="2.4" />
        <path
          d="M12 7.6V12.2L15.4 14.2"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </span>
  );
}

function NotAffectedIcon({ compact }: { compact?: boolean }) {
  const size = compact ? 'w-4 h-4' : 'w-6 h-6';
  const svgSize = compact ? 'w-2.5 h-2.5' : 'w-3.5 h-3.5';
  return (
    <span
      className={`mon-tile-badge ${size} rounded-full inline-flex items-center justify-center shrink-0`}
      aria-hidden="true"
    >
      <svg viewBox="0 0 24 24" fill="none" className={svgSize}>
        <rect x="4.5" y="10.2" width="15" height="3.6" rx="1.4" fill="currentColor" />
      </svg>
    </span>
  );
}

export function SectionProgressMatrix({
  cellsBySection,
  compact = false,
  highlightSection = 'ALL',
}: SectionProgressMatrixProps) {
  return (
    <div
      className={`mon-grid-strip grid grid-cols-9 gap-[2px] p-[2px] rounded-md overflow-hidden w-full ${
        compact ? 'min-w-0' : 'min-w-[468px]'
      }`}
      role="group"
      aria-label="Matriks Status 9 Section ENG"
    >
      {ENG_SECTION_IDS.map((secId) => {
        const cell = cellsBySection[secId];
        const affected = Boolean(cell?.affected);
        const status: SectionTaskStatus | 'na' = affected ? cell?.status || 'open' : 'na';

        const tileClass =
          status === 'close'
            ? 'mon-tile-closed'
            : status === 'pending'
              ? 'mon-tile-pending'
              : status === 'open'
                ? 'mon-tile-progress'
                : 'mon-tile-na';

        const statusLabel =
          status === 'close'
            ? 'Closed'
            : status === 'pending'
              ? 'Pending'
              : status === 'open'
                ? 'On Progress'
                : 'Tidak Terdampak';

        const tooltipParts = [`${ENG_SECTION_META[secId].label}: ${statusLabel}`];
        if (affected && cell?.totalCount && cell.totalCount > 1) {
          tooltipParts.push(`(${cell.closedCount || 0}/${cell.totalCount} close)`);
        }
        if (cell?.picNames && cell.picNames.length > 0) {
          tooltipParts.push(`PIC: ${cell.picNames.join(', ')}`);
        } else if (cell?.assignedPicNames && cell.assignedPicNames.length > 0) {
          tooltipParts.push(`Target PIC: ${cell.assignedPicNames.join(', ')}`);
        }

        const isHighlighted = highlightSection !== 'ALL' && highlightSection === secId;
        const isDimmed = highlightSection !== 'ALL' && highlightSection !== secId;

        return (
          <div
            key={secId}
            title={tooltipParts.join(' · ')}
            className={`mon-tile ${tileClass} ${
              compact ? 'py-1 px-0.5 gap-0.5 rounded-[3px]' : 'py-1.5 px-1 gap-1.5 rounded-[3px] min-h-[54px]'
            } ${isHighlighted ? 'ring-2 ring-[#0B162C] dark:ring-white z-10' : ''} ${
              isDimmed ? 'opacity-55' : ''
            }`}
          >
            <span
              className={`mon-tile-label ${
                compact ? 'text-[0.52rem]' : 'text-[0.64rem]'
              }`}
            >
              {SECTION_GRID_SHORT_LABEL[secId]}
            </span>

            {status === 'close' ? (
              <ClosedIcon compact={compact} />
            ) : status === 'pending' ? (
              <PendingIcon compact={compact} />
            ) : status === 'open' ? (
              <OnProgressIcon compact={compact} />
            ) : (
              <NotAffectedIcon compact={compact} />
            )}
          </div>
        );
      })}
    </div>
  );
}

interface MonitoringStatusTileProps {
  status: AdminMonitoringStatus;
  unassigned?: boolean;
  ticketSolved?: boolean;
  compact?: boolean;
}

export function MonitoringStatusTile({
  status,
  unassigned = false,
  ticketSolved = false,
  compact = false,
}: MonitoringStatusTileProps) {
  let tileClass = 'mon-tile-progress';
  let label = 'ON PROG';
  let fullTitle = 'Status: On Progress';
  let icon: React.ReactNode = <OnProgressIcon compact={compact} />;

  if (unassigned) {
    if (ticketSolved) {
      tileClass = 'mon-tile-closed';
      label = 'SOLVED';
      fullTitle = 'Status: Solved oleh Engineering';
      icon = <ClosedIcon compact={compact} />;
    } else {
      tileClass = 'mon-tile-na';
      label = 'ANTRI';
      fullTitle = 'Status: Menunggu Admin ENG menentukan section terdampak';
      icon = <NotAffectedIcon compact={compact} />;
    }
  } else if (status === 'close') {
    tileClass = 'mon-tile-closed';
    label = 'CLOSED';
    fullTitle = 'Status: Semua Section Closed';
    icon = <ClosedIcon compact={compact} />;
  } else if (status === 'pending') {
    tileClass = 'mon-tile-pending';
    label = 'PENDING';
    fullTitle = 'Status: Pending';
    icon = <PendingIcon compact={compact} />;
  } else if (status === 'on_progress') {
    tileClass = 'mon-tile-progress';
    label = 'ON PROG';
    fullTitle = 'Status: On Progress (sebagian section sudah close)';
    icon = <OnProgressIcon compact={compact} />;
  } else {
    tileClass = 'mon-tile-open';
    label = 'OPEN';
    fullTitle = 'Status: Open (section terdampak aktif, belum ada yang close)';
    icon = <OpenIcon compact={compact} />;
  }

  return (
    <div
      title={fullTitle}
      className={`mon-grid-strip p-[2px] rounded-md inline-flex ${
        compact ? 'w-[74px]' : 'w-full min-w-[78px] max-w-[96px]'
      }`}
    >
      <div
        className={`mon-tile ${tileClass} w-full rounded-[3px] ${
          compact ? 'py-1 px-1 gap-0.5' : 'py-1.5 px-1.5 gap-1.5 min-h-[54px]'
        }`}
      >
        <span className={`mon-tile-label ${compact ? 'text-[0.55rem]' : 'text-[0.64rem]'}`}>
          {label}
        </span>
        {icon}
      </div>
    </div>
  );
}

export function SectionMatrixLegend() {
  return (
    <div
      className="inline-flex items-center gap-2.5 flex-wrap text-[0.68rem] font-semibold text-[#3B4B68]"
      aria-label="Keterangan warna status section"
    >
      <span className="inline-flex items-center gap-1.5">
        <span className="mon-tile mon-tile-closed w-4 h-4 rounded-[3px] inline-flex items-center justify-center shrink-0">
          <span className="mon-tile-badge w-2.5 h-2.5 rounded-full inline-block" />
        </span>
        <span>Closed</span>
      </span>
      <span className="inline-flex items-center gap-1.5">
        <span className="mon-tile mon-tile-progress w-4 h-4 rounded-[3px] inline-flex items-center justify-center shrink-0">
          <span className="mon-tile-badge w-2.5 h-2.5 rounded-full inline-block" />
        </span>
        <span>On Progress</span>
      </span>
      <span className="inline-flex items-center gap-1.5">
        <span className="mon-tile mon-tile-pending w-4 h-4 rounded-[3px] inline-flex items-center justify-center shrink-0">
          <span className="w-1.5 h-1.5 rounded-xs bg-[#111827] inline-block" />
        </span>
        <span>Pending</span>
      </span>
      <span className="inline-flex items-center gap-1.5">
        <span className="mon-tile mon-tile-na w-4 h-4 rounded-[3px] inline-flex items-center justify-center shrink-0">
          <span className="mon-tile-badge w-2.5 h-2.5 rounded-full inline-block" />
        </span>
        <span>Tidak Terdampak</span>
      </span>
    </div>
  );
}
