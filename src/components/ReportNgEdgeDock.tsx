import React, { useRef, useState } from 'react';
import { ChevronLeft, Pencil } from 'lucide-react';

interface ReportNgEdgeDockProps {
  onOpen: () => void;
}

const DRAG_OPEN_THRESHOLD_PX = -44;
const CLICK_MAX_MOVEMENT_PX = 8;

export function ReportNgEdgeDock({ onOpen }: ReportNgEdgeDockProps) {
  const [dragOffsetX, setDragOffsetX] = useState(0);
  const [isDragging, setIsDragging] = useState(false);

  const dragStateRef = useRef<{
    active: boolean;
    pointerId: number | null;
    startX: number;
    maxAbsDelta: number;
  }>({
    active: false,
    pointerId: null,
    startX: 0,
    maxAbsDelta: 0,
  });

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    dragStateRef.current = {
      active: true,
      pointerId: e.pointerId,
      startX: e.clientX,
      maxAbsDelta: 0,
    };
    setIsDragging(true);
    setDragOffsetX(0);
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore if capture unavailable
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const state = dragStateRef.current;
    if (!state.active || state.pointerId !== e.pointerId) return;
    const rawDelta = e.clientX - state.startX;
    state.maxAbsDelta = Math.max(state.maxAbsDelta, Math.abs(rawDelta));
    const clamped = Math.max(-155, Math.min(8, rawDelta));
    setDragOffsetX(clamped);
  };

  const finishDrag = (e: React.PointerEvent<HTMLDivElement>, cancelled = false) => {
    const state = dragStateRef.current;
    if (!state.active || state.pointerId !== e.pointerId) return;
    const finalDelta = e.clientX - state.startX;
    const wasClick = !cancelled && state.maxAbsDelta < CLICK_MAX_MOVEMENT_PX;
    const pulledEnough = !cancelled && finalDelta <= DRAG_OPEN_THRESHOLD_PX;

    dragStateRef.current.active = false;
    dragStateRef.current.pointerId = null;
    setIsDragging(false);
    setDragOffsetX(0);

    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // ignore
    }

    if (wasClick || pulledEnough) {
      onOpen();
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onOpen();
    }
  };

  return (
    <div
      className="fixed right-0 top-[130px] h-[calc(100vh-152px)] min-h-[340px] max-h-[880px] z-40 pointer-events-none select-none flex items-stretch"
      aria-label="Dock Report NG Document Baru"
    >
      {/* Outer periodic peek wrapper stays pointer-events-none so offscreen width never blocks page controls */}
      <div
        className={`dock-peek-wrap pointer-events-none h-full animate-dock-peek ${
          isDragging ? 'is-dragging' : ''
        }`}
        style={
          isDragging
            ? { transform: `translate3d(${dragOffsetX}px, 0, 0)` }
            : undefined
        }
      >
        {/* Sliding Card: only the translated card itself has pointer-events-auto so hover/clicks require touching the visible strip */}
        <div
          role="button"
          tabIndex={0}
          aria-label="Buat Report NG Document Baru (klik atau tarik ke kiri, Alt+Q)"
          title="Klik atau tarik ke kiri untuk Buat Report NG Document Baru (Alt+Q)"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={(e) => finishDrag(e, false)}
          onPointerCancel={(e) => finishDrag(e, true)}
          onKeyDown={handleKeyDown}
          className={`group pointer-events-auto h-full w-[224px] translate-x-[170px] sm:translate-x-[162px] ${
            isDragging
              ? 'transition-none cursor-grabbing'
              : 'transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:translate-x-[144px] sm:hover:translate-x-[136px] cursor-grab'
          } touch-pan-y rounded-l-2xl bg-gradient-to-b from-orange-500 via-orange-600 to-amber-600 border-y border-l border-orange-300/70 shadow-[-10px_12px_32px_-8px_rgba(234,88,12,0.42)] hover:shadow-[-14px_14px_38px_-6px_rgba(234,88,12,0.52)] focus:outline-none focus-visible:ring-4 focus-visible:ring-orange-400/50 flex items-stretch overflow-hidden`}
        >
          {/* Visible Peeking Left Strip (~54px mobile / ~62px desktop) */}
          <div className="w-[54px] sm:w-[62px] shrink-0 h-full flex flex-col items-center justify-between py-4 px-1.5 relative border-r border-white/15 bg-gradient-to-r from-white/15 to-transparent">
            {/* Top Drag / Pull Left Cue */}
            <div className="flex flex-col items-center gap-1 text-orange-50/90 shrink-0">
              <ChevronLeft className="w-4 h-4 transition-transform duration-300 group-hover:-translate-x-1" />
              <span className="w-1 h-5 rounded-full bg-white/45" aria-hidden="true" />
            </div>

            {/* Center 90-degree Left-Rotated Title + Pencil Icon */}
            <div className="flex-1 flex items-center justify-center overflow-visible">
              <div className="-rotate-90 whitespace-nowrap inline-flex items-center gap-2.5 text-white drop-shadow-xs">
                <Pencil className="w-4 h-4 shrink-0 text-orange-50" />
                <span className="text-xs sm:text-[0.82rem] font-extrabold tracking-wide">
                  Buat Report NG Document Baru
                </span>
              </div>
            </div>

            {/* Bottom Shortcut Indicator */}
            <kbd className="px-1.5 py-0.5 text-[0.6rem] font-mono-tabular font-bold text-orange-50 bg-white/20 border border-white/30 rounded-md leading-none shrink-0">
              Alt+Q
            </kbd>
          </div>

          {/* Hidden Off-Screen Right Body (partially revealed when peeking/hovering/dragging) */}
          <div className="flex-1 p-4 flex flex-col justify-between text-white/90 bg-gradient-to-br from-orange-600/30 to-amber-700/40">
            <div className="space-y-1.5">
              <p className="text-xs font-extrabold uppercase tracking-wider text-orange-100">
                Lepas untuk buka
              </p>
              <p className="text-[0.72rem] text-orange-50/85 leading-relaxed">
                Tarik ke kiri atau klik untuk membuka form Report NG Document baru.
              </p>
            </div>
            <div className="text-[0.68rem] font-semibold text-orange-100/80">
              ENDOC · Produksi
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
