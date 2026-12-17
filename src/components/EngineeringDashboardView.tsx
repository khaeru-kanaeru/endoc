import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  Clock,
  Layers,
  Search,
  X,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  DateRangeFilter,
  PicEngUser,
  PROD_DEPTS,
  ProdDept,
  Ticket,
  TicketPriority,
  TicketStatus,
} from '../types/ngflow';
import {
  FALLBACK_TAG,
  formatAgingDuration,
  formatPhaseDateTime,
  formatPhaseDelta,
  getTicketSectionState,
  matchesDateRange,
  matchesSmartQuery,
  normalizeMpNameKey,
  PRIORITY_META,
  PRIORITY_ORDER,
} from '../utils/ngflow';
import { GeneralSearchBar } from './GeneralSearchBar';
import { MessageDeliveryBadge } from './MessageDeliveryBadge';
import { PicEngPerformanceSection } from './PicEngPerformanceSection';
import { StatusFilterBar, StatusFilterTone } from './StatusFilterBar';
import { TicketStatusMarker } from './TicketStatusMarker';

type DashboardMode = 'problem_ng' | 'pic_performance';
type DashboardStatusTab = 'all' | 'unsolved' | 'pending' | 'need_info' | 'solved';

interface EngineeringDashboardViewProps {
  workspaceName: string;
  tickets: Ticket[];
  picUsers?: PicEngUser[];
  nowMs: number;
  dateRangeFilter: DateRangeFilter;
  prodDeptFilter?: 'all' | ProdDept;
  deptCounts?: Record<ProdDept, number>;
  onProdDeptFilterChange?: (dept: 'all' | ProdDept) => void;
  onDateRangeFilterChange: (range: DateRangeFilter) => void;
  onOpenTicket: (ticketId: string) => void;
  onOpenGlobalSearch: (initialQuery?: string) => void;
  onBackToMail: () => void;
}

function formatAverageMs(totalMs: number, count: number): string {
  if (count <= 0) return '-';
  const avgMs = Math.round(totalMs / count);
  const label = formatPhaseDelta(0, avgMs);
  return label ? label.replace(/^\+/, '') : '<1m';
}

function toDayKey(ms: number): string {
  const d = new Date(ms);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function formatShortDayLabel(dayKey: string): string {
  const [y, m, d] = dayKey.split('-').map(Number);
  const date = new Date(y, (m || 1) - 1, d || 1);
  return date.toLocaleDateString('id-ID', { day: '2-digit', month: 'short' });
}

export function EngineeringDashboardView({
  workspaceName,
  tickets,
  picUsers = [],
  nowMs,
  dateRangeFilter,
  prodDeptFilter = 'all',
  deptCounts,
  onProdDeptFilterChange,
  onDateRangeFilterChange,
  onOpenTicket,
  onOpenGlobalSearch,
  onBackToMail,
}: EngineeringDashboardViewProps) {
  const [dashboardMode, setDashboardMode] = useState<DashboardMode>('problem_ng');
  const [statusTab, setStatusTab] = useState<DashboardStatusTab>('all');
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [selectedPriority, setSelectedPriority] = useState<'all' | TicketPriority>('all');
  const [tableQuery, setTableQuery] = useState('');

  const rangeTickets = useMemo(() => {
    return tickets.filter((t) => matchesDateRange(t.reportedAtMs, dateRangeFilter, nowMs));
  }, [tickets, dateRangeFilter, nowMs]);

  const uniqueActiveMpCount = useMemo(() => {
    const keys = new Set<string>();
    for (const ticket of tickets) {
      const affected = ticket.affectedSections || [];
      for (const secId of affected) {
        const state = getTicketSectionState(ticket, secId);
        const activityMs =
          state.closedAtMs ||
          state.updatedAtMs ||
          ticket.affectedSectionsUpdatedAtMs ||
          ticket.reportedAtMs;
        if (!matchesDateRange(activityMs, dateRangeFilter, nowMs)) continue;
        const mpKey = normalizeMpNameKey(state.picName);
        if (mpKey) keys.add(mpKey);
      }
    }
    return keys.size;
  }, [tickets, dateRangeFilter, nowMs]);

  const analytics = useMemo(() => {
    let solvedCount = 0;
    let pendingCount = 0;
    let needInfoCount = 0;
    let criticalCount = 0;
    let highCount = 0;
    let normalCount = 0;
    let totalSolveRounds = 0;

    let viewDurationSum = 0;
    let viewDurationCount = 0;
    let solveDurationSum = 0;
    let solveDurationCount = 0;

    const categoryMap = new Map<
      string,
      { tag: string; total: number; solved: number; pending: number; needInfo: number; open: number }
    >();

    const assyMap = new Map<
      string,
      { assyNo: string; total: number; solved: number; open: number; latestAtMs: number }
    >();

    const dailyMap = new Map<string, { dayKey: string; label: string; masuk: number; solved: number }>();

    const ensureDay = (dayKey: string) => {
      let item = dailyMap.get(dayKey);
      if (!item) {
        item = { dayKey, label: formatShortDayLabel(dayKey), masuk: 0, solved: 0 };
        dailyMap.set(dayKey, item);
      }
      return item;
    };

    const seedDays = dateRangeFilter === '30d' ? 14 : 7;
    for (let i = seedDays - 1; i >= 0; i--) {
      const d = new Date(nowMs - i * 86400000);
      ensureDay(toDayKey(d.getTime()));
    }

    for (const t of rangeTickets) {
      const isSolved = t.status === 'solved';
      if (isSolved) {
        solvedCount += 1;
        totalSolveRounds += Math.max(1, t.solveCount || 1);
      } else if (t.status === 'need_info') {
        needInfoCount += 1;
      } else {
        pendingCount += 1;
      }

      if (t.priority === 'critical') criticalCount += 1;
      else if (t.priority === 'high') highCount += 1;
      else normalCount += 1;

      ensureDay(toDayKey(t.reportedAtMs)).masuk += 1;
      if (isSolved && t.validatedAtMs) {
        ensureDay(toDayKey(t.validatedAtMs)).solved += 1;
      }

      if (t.engViewedAtMs && t.engViewedAtMs >= t.reportedAtMs) {
        viewDurationSum += t.engViewedAtMs - t.reportedAtMs;
        viewDurationCount += 1;
      }
      if (isSolved && t.validatedAtMs && t.validatedAtMs >= t.reportedAtMs) {
        solveDurationSum += t.validatedAtMs - t.reportedAtMs;
        solveDurationCount += 1;
      }

      const tags = t.tags && t.tags.length > 0 ? t.tags : [FALLBACK_TAG];
      for (const tag of tags) {
        const entry = categoryMap.get(tag) || {
          tag,
          total: 0,
          solved: 0,
          pending: 0,
          needInfo: 0,
          open: 0,
        };
        entry.total += 1;
        if (isSolved) entry.solved += 1;
        else if (t.status === 'need_info') {
          entry.needInfo += 1;
          entry.open += 1;
        } else {
          entry.pending += 1;
          entry.open += 1;
        }
        categoryMap.set(tag, entry);
      }

      const assyKey = t.assyNo.trim().toUpperCase();
      if (assyKey) {
        const assyEntry = assyMap.get(assyKey) || {
          assyNo: t.assyNo,
          total: 0,
          solved: 0,
          open: 0,
          latestAtMs: 0,
        };
        assyEntry.total += 1;
        if (isSolved) assyEntry.solved += 1;
        else assyEntry.open += 1;
        if (t.lastMessageAtMs > assyEntry.latestAtMs) {
          assyEntry.latestAtMs = t.lastMessageAtMs;
        }
        assyMap.set(assyKey, assyEntry);
      }
    }

    const totalCount = rangeTickets.length;
    const openCount = pendingCount + needInfoCount;
    const solveRate = totalCount > 0 ? Math.round((solvedCount / totalCount) * 100) : 0;

    const categories = Array.from(categoryMap.values()).sort(
      (a, b) => b.total - a.total || a.tag.localeCompare(b.tag)
    );

    const topCategoriesChart = categories.slice(0, 6).map((c) => ({
      name: c.tag.length > 16 ? `${c.tag.slice(0, 15)}…` : c.tag,
      fullTag: c.tag,
      Solved: c.solved,
      'Belum Solved': c.open,
      total: c.total,
    }));

    const dailyTrend = Array.from(dailyMap.values())
      .sort((a, b) => a.dayKey.localeCompare(b.dayKey))
      .slice(-14);

    const topAssyList = Array.from(assyMap.values())
      .sort((a, b) => b.open - a.open || b.total - a.total || b.latestAtMs - a.latestAtMs)
      .slice(0, 5);

    return {
      totalCount,
      solvedCount,
      openCount,
      pendingCount,
      needInfoCount,
      criticalCount,
      highCount,
      normalCount,
      totalSolveRounds,
      solveRate,
      avgViewLabel: formatAverageMs(viewDurationSum, viewDurationCount),
      avgSolveLabel: formatAverageMs(solveDurationSum, solveDurationCount),
      categories,
      topCategoriesChart,
      dailyTrend,
      topAssyList,
    };
  }, [rangeTickets, dateRangeFilter, nowMs]);

  const effectiveCategory =
    selectedCategory !== 'ALL' && analytics.categories.some((c) => c.tag === selectedCategory)
      ? selectedCategory
      : 'ALL';

  const filteredRows = useMemo(() => {
    return rangeTickets
      .filter((t) => {
        if (statusTab === 'unsolved' && t.status === 'solved') return false;
        if (statusTab === 'pending' && t.status !== 'pending') return false;
        if (statusTab === 'need_info' && t.status !== 'need_info') return false;
        if (statusTab === 'solved' && t.status !== 'solved') return false;

        if (effectiveCategory !== 'ALL') {
          const tags = t.tags && t.tags.length > 0 ? t.tags : [FALLBACK_TAG];
          if (!tags.includes(effectiveCategory)) return false;
        }

        if (selectedPriority !== 'all' && t.priority !== selectedPriority) return false;

        return matchesSmartQuery(t, tableQuery);
      })
      .sort((a, b) => {
        const aSolved = a.status === 'solved' ? 1 : 0;
        const bSolved = b.status === 'solved' ? 1 : 0;
        if (aSolved !== bSolved) return aSolved - bSolved;
        if (aSolved === 0 && bSolved === 0) {
          const pDiff = PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority];
          if (pDiff !== 0) return pDiff;
        }
        return (b.lastMessageAtMs || b.reportedAtMs) - (a.lastMessageAtMs || a.reportedAtMs);
      });
  }, [rangeTickets, statusTab, effectiveCategory, selectedPriority, tableQuery]);

  const hasTableFilters = Boolean(
    statusTab !== 'all' ||
      effectiveCategory !== 'ALL' ||
      selectedPriority !== 'all' ||
      tableQuery.trim()
  );

  const resetTableFilters = () => {
    setStatusTab('all');
    setSelectedCategory('ALL');
    setSelectedPriority('all');
    setTableQuery('');
  };

  const dateRanges: { value: DateRangeFilter; label: string }[] = [
    { value: 'all', label: 'Semua' },
    { value: 'today', label: 'Hari Ini' },
    { value: '7d', label: '7 Hari' },
    { value: '30d', label: '30 Hari' },
  ];

  const statusTabs: { value: DashboardStatusTab; label: string; count: number }[] = [
    { value: 'all', label: 'Semua', count: analytics.totalCount },
    { value: 'unsolved', label: 'Aktif', count: analytics.openCount },
    { value: 'pending', label: 'Menunggu', count: analytics.pendingCount },
    { value: 'need_info', label: 'Perlu Info', count: analytics.needInfoCount },
    { value: 'solved', label: 'Solved', count: analytics.solvedCount },
  ];

  return (
    <div className="space-y-6 pb-8">
      {/* ENDOC ANALYTICS HEADER */}
      <div className="flex items-end justify-between gap-4 flex-wrap pb-4 border-b border-[#D8E2F0]">
        <div>
          <p className="font-mono-tabular text-[0.7rem] font-semibold tracking-widest text-[#1D6BFF]">
            {dashboardMode === 'pic_performance'
              ? `PERFORMA PIC ENG PER MP · ${workspaceName.toUpperCase()}`
              : `RINGKASAN ANALITIK · ${workspaceName.toUpperCase()}`}
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#0B162C] leading-tight mt-0.5">
            {dashboardMode === 'pic_performance' ? (
              <>
                Performa <span className="endoc-gradient-text">PIC ENG</span>
              </>
            ) : (
              <>
                Dashboard <span className="endoc-gradient-text">Problem NG</span>
              </>
            )}
          </h1>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <div
            className="inline-flex items-center p-0.5 rounded-lg border border-[#D8E2F0] bg-[#EEF3FA]/80 gap-0.5"
            role="tablist"
            aria-label="Mode Dashboard Admin ENG"
          >
            <button
              type="button"
              role="tab"
              aria-selected={dashboardMode === 'problem_ng'}
              onClick={() => setDashboardMode('problem_ng')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer transition-colors whitespace-nowrap ${
                dashboardMode === 'problem_ng'
                  ? 'bg-[#0B162C] text-white shadow-xs'
                  : 'text-[#3B4B68] hover:text-[#0B162C]'
              }`}
            >
              Problem NG
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={dashboardMode === 'pic_performance'}
              onClick={() => setDashboardMode('pic_performance')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer transition-colors whitespace-nowrap inline-flex items-center gap-1.5 ${
                dashboardMode === 'pic_performance'
                  ? 'bg-[#0B162C] text-white shadow-xs'
                  : 'text-[#3B4B68] hover:text-[#0B162C]'
              }`}
            >
              <span>Performa PIC ENG</span>
              <span className="font-mono-tabular text-[0.68rem] opacity-80">
                {uniqueActiveMpCount} MP
              </span>
            </button>
          </div>

          {onProdDeptFilterChange && (
            <div
              className="inline-flex items-center p-0.5 rounded-lg border border-[#D8E2F0] bg-[#EEF3FA]/80 gap-0.5"
              role="tablist"
              aria-label="Filter Departemen Customer Dashboard"
            >
              <button
                type="button"
                role="tab"
                aria-selected={prodDeptFilter === 'all'}
                onClick={() => onProdDeptFilterChange('all')}
                className={`px-2.5 py-1.5 text-xs font-semibold rounded-md cursor-pointer transition-colors whitespace-nowrap ${
                  prodDeptFilter === 'all'
                    ? 'bg-[#1D6BFF] text-white shadow-xs'
                    : 'text-[#3B4B68] hover:text-[#0B162C]'
                }`}
              >
                Semua Dept
              </button>
              {PROD_DEPTS.map((dept) => (
                <button
                  key={dept}
                  type="button"
                  role="tab"
                  aria-selected={prodDeptFilter === dept}
                  onClick={() => onProdDeptFilterChange(dept)}
                  className={`px-2.5 py-1.5 text-xs font-semibold rounded-md cursor-pointer inline-flex items-center gap-1 transition-colors whitespace-nowrap ${
                    prodDeptFilter === dept
                      ? 'bg-[#1D6BFF] text-white shadow-xs'
                      : 'text-[#3B4B68] hover:text-[#0B162C]'
                  }`}
                >
                  <span>{dept}</span>
                  {deptCounts && (
                    <span className="font-mono-tabular text-[0.68rem] opacity-80">
                      {deptCounts[dept] || 0}
                    </span>
                  )}
                </button>
              ))}
            </div>
          )}

          <div
            className="inline-flex items-center p-0.5 rounded-lg border border-[#D8E2F0] bg-[#EEF3FA]/80 gap-0.5"
            role="tablist"
            aria-label="Rentang waktu dashboard"
          >
            {dateRanges.map((item) => (
              <button
                key={item.value}
                type="button"
                role="tab"
                aria-selected={dateRangeFilter === item.value}
                onClick={() => onDateRangeFilterChange(item.value)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer transition-colors whitespace-nowrap ${
                  dateRangeFilter === item.value
                    ? 'bg-[#0B162C] text-white shadow-xs'
                    : 'text-[#3B4B68] hover:text-[#0B162C]'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => onOpenGlobalSearch('')}
            className="px-3.5 py-1.5 text-xs font-semibold text-[#0B162C] bg-white border border-[#D8E2F0] rounded-lg hover:bg-[#EEF3FA] cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
          >
            <Search className="w-3.5 h-3.5 text-[#1D6BFF]" />
            <span>Cari Solusi</span>
          </button>
        </div>
      </div>

      {dashboardMode === 'pic_performance' ? (
        <PicEngPerformanceSection
          tickets={tickets}
          picUsers={picUsers}
          nowMs={nowMs}
          dateRangeFilter={dateRangeFilter}
          onDateRangeFilterChange={onDateRangeFilterChange}
          onOpenTicket={onOpenTicket}
        />
      ) : (
        <>
          {/* 4-COLUMN KPI STRIP */}
          <section
            aria-label="Ringkasan Metrik Utama"
            className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 glass-panel rounded-xl divide-y sm:divide-y-0 sm:divide-x divide-[#E6EDF7] overflow-hidden"
          >
        <div className="p-5 space-y-2">
          <div className="font-mono-tabular text-[0.68rem] font-semibold tracking-wider text-[#64748B]">
            01 · TOTAL LAPORAN
          </div>
          <div className="flex items-baseline gap-2">
            <span className="font-display text-4xl sm:text-[2.6rem] font-bold text-[#0B162C] leading-none tabular-nums">
              {analytics.totalCount}
            </span>
            <span className="text-xs font-medium text-[#64748B]">dokumen</span>
          </div>
          <div className="text-xs text-[#64748B] font-mono-tabular pt-1">
            <span className="text-[#DC2626] font-bold">{analytics.criticalCount} Kritis</span>
            {' · '}
            <span className="text-[#D97706] font-semibold">{analytics.highCount} Tinggi</span>
            {' · '}
            <span>{analytics.normalCount} Normal</span>
          </div>
        </div>

        <div className="p-5 space-y-2">
          <div className="font-mono-tabular text-[0.68rem] font-semibold tracking-wider text-[#64748B]">
            02 · SUDAH TERSOLVED
          </div>
          <div className="flex items-baseline gap-2.5">
            <span className="font-display text-4xl sm:text-[2.6rem] font-bold text-[#059669] leading-none tabular-nums">
              {analytics.solvedCount}
            </span>
            <span className="font-mono-tabular text-base font-bold text-[#059669]">
              {analytics.solveRate}%
            </span>
          </div>
          <div className="text-xs text-[#64748B] font-mono-tabular pt-1">
            {analytics.totalSolveRounds} validasi selesai
          </div>
        </div>

        <div className="p-5 space-y-2">
          <div className="font-mono-tabular text-[0.68rem] font-semibold tracking-wider text-[#64748B]">
            03 · BELUM TERSOLVED
          </div>
          <div className="flex items-baseline gap-2">
            <span className="font-display text-4xl sm:text-[2.6rem] font-bold text-[#EA580C] leading-none tabular-nums">
              {analytics.openCount}
            </span>
            <span className="text-xs font-medium text-[#64748B]">aktif</span>
          </div>
          <div className="text-xs text-[#64748B] font-mono-tabular pt-1">
            <span className="text-[#EA580C] font-semibold">{analytics.pendingCount} Menunggu</span>
            {' · '}
            <span className="text-[#D97706] font-semibold">{analytics.needInfoCount} Perlu Info</span>
          </div>
        </div>

        <div className="p-5 space-y-2">
          <div className="font-mono-tabular text-[0.68rem] font-semibold tracking-wider text-[#64748B]">
            04 · RATA-RATA TANGANI
          </div>
          <div className="flex items-baseline gap-2">
            <span className="font-display text-4xl sm:text-[2.6rem] font-bold text-[#1D6BFF] leading-none tabular-nums">
              {analytics.avgSolveLabel}
            </span>
            <span className="text-xs font-medium text-[#64748B]">s/d solve</span>
          </div>
          <div className="text-xs text-[#64748B] font-mono-tabular pt-1">
            Respon awal Eng: <span className="text-[#0B162C] font-bold">{analytics.avgViewLabel}</span>
          </div>
        </div>
      </section>

      {analytics.totalCount === 0 ? (
        <section className="glass-panel rounded-xl p-12 text-center space-y-3 bg-white">
          <div className="max-w-md mx-auto space-y-2">
            <h2 className="font-display text-xl font-bold text-[#0B162C]">
              Belum ada data pada periode ini
            </h2>
            <p className="text-xs text-[#64748B] leading-relaxed">
              {dateRangeFilter !== 'all'
                ? 'Tidak ada laporan NG pada rentang waktu yang dipilih. Coba ubah ke Semua.'
                : 'Laporan NG yang masuk dari Customer akan otomatis terangkum di sini.'}
            </p>
            <div className="pt-2 flex items-center justify-center gap-2">
              {dateRangeFilter !== 'all' && (
                <button
                  type="button"
                  onClick={() => onDateRangeFilterChange('all')}
                  className="px-4 py-2 text-xs font-bold text-white endoc-gradient hover:brightness-105 rounded-lg cursor-pointer transition-all"
                >
                  Tampilkan Semua
                </button>
              )}
              <button
                type="button"
                onClick={onBackToMail}
                className="px-4 py-2 text-xs font-semibold text-[#0B162C] bg-white border border-[#D8E2F0] rounded-lg hover:bg-[#EEF3FA] cursor-pointer transition-colors"
              >
                Ke Kotak Masuk
              </button>
            </div>
          </div>
        </section>
      ) : (
        <>
          {/* TWO FOCUSED ANALYTICS CHARTS */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
            {/* CHART 1: DAILY TREND */}
            <section className="lg:col-span-7 glass-panel rounded-xl flex flex-col overflow-hidden">
              <div className="px-5 py-3.5 bg-[#F8FAFD] border-b border-[#D8E2F0] flex items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-base font-bold text-[#0B162C]">
                    Tren Harian NG vs Solved
                  </h2>
                  <p className="text-xs text-[#64748B]">
                    Volume laporan masuk harian dibanding penyelesaian.
                  </p>
                </div>
                <div className="flex items-center gap-3 text-[0.7rem] font-semibold shrink-0">
                  <span className="inline-flex items-center gap-1.5 text-[#0B162C]">
                    <span className="w-2.5 h-2.5 rounded-xs bg-[#1D6BFF]" />
                    Masuk
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-[#0B162C]">
                    <span className="w-2.5 h-2.5 rounded-xs bg-[#059669]" />
                    Solved
                  </span>
                </div>
              </div>

              <div className="h-[230px] w-full p-4 bg-white">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart
                    data={analytics.dailyTrend}
                    margin={{ top: 6, right: 10, left: -20, bottom: 0 }}
                  >
                    <defs>
                      <linearGradient id="gradInputNg" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#1D6BFF" stopOpacity={0.22} />
                        <stop offset="95%" stopColor="#00C6FF" stopOpacity={0.02} />
                      </linearGradient>
                      <linearGradient id="gradSolvedNg" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#059669" stopOpacity={0.22} />
                        <stop offset="95%" stopColor="#059669" stopOpacity={0.02} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E6EDF7" vertical={false} />
                    <XAxis
                      dataKey="label"
                      tick={{ fontSize: 11, fill: '#64748B' }}
                      axisLine={{ stroke: '#D8E2F0' }}
                      tickLine={false}
                    />
                    <YAxis
                      allowDecimals={false}
                      tick={{ fontSize: 11, fill: '#64748B' }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#0B162C',
                        border: '1px solid #1E335A',
                        borderRadius: '8px',
                        color: '#FFFFFF',
                        fontSize: '12px',
                      }}
                      itemStyle={{ fontWeight: 700 }}
                      labelStyle={{ color: '#94A3B8', marginBottom: '4px', fontWeight: 500 }}
                    />
                    <Area
                      type="monotone"
                      dataKey="masuk"
                      name="Masuk"
                      stroke="#1D6BFF"
                      strokeWidth={2.25}
                      fill="url(#gradInputNg)"
                      activeDot={{ r: 4 }}
                    />
                    <Area
                      type="monotone"
                      dataKey="solved"
                      name="Solved"
                      stroke="#059669"
                      strokeWidth={2.25}
                      fill="url(#gradSolvedNg)"
                      activeDot={{ r: 4 }}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </section>

            {/* CHART 2: TOP CATEGORIES */}
            <section className="lg:col-span-5 glass-panel rounded-xl flex flex-col overflow-hidden">
              <div className="px-5 py-3.5 bg-[#F8FAFD] border-b border-[#D8E2F0] flex items-center justify-between gap-2">
                <div>
                  <h2 className="font-display text-base font-bold text-[#0B162C]">
                    Kategori Terbanyak
                  </h2>
                  <p className="text-xs text-[#64748B]">
                    Pilih kategori di bawah untuk menyaring tabel.
                  </p>
                </div>
                {effectiveCategory !== 'ALL' && (
                  <button
                    type="button"
                    onClick={() => setSelectedCategory('ALL')}
                    className="text-xs font-semibold text-[#1D6BFF] hover:underline cursor-pointer shrink-0"
                  >
                    Reset
                  </button>
                )}
              </div>

              <div className="p-4 bg-white flex-1 flex flex-col justify-between">
                <div className="h-[185px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={analytics.topCategoriesChart}
                      layout="vertical"
                      margin={{ top: 2, right: 12, left: 4, bottom: 2 }}
                      barSize={14}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#E6EDF7" horizontal={false} />
                      <XAxis
                        type="number"
                        allowDecimals={false}
                        tick={{ fontSize: 11, fill: '#64748B' }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <YAxis
                        type="category"
                        dataKey="name"
                        width={112}
                        tick={{ fontSize: 11, fill: '#0B162C', fontWeight: 600 }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#0B162C',
                          border: '1px solid #1E335A',
                          borderRadius: '8px',
                          color: '#FFFFFF',
                          fontSize: '12px',
                        }}
                      />
                      <Bar dataKey="Belum Solved" stackId="cat" fill="#EA580C" radius={[0, 0, 0, 0]} />
                      <Bar dataKey="Solved" stackId="cat" fill="#1D6BFF" radius={[0, 4, 4, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>

                <div className="pt-3 mt-2 border-t border-[#E6EDF7] flex items-center gap-1.5 flex-wrap">
                  {analytics.categories.slice(0, 6).map((cat) => {
                    const isActive = effectiveCategory === cat.tag;
                    return (
                      <button
                        key={cat.tag}
                        type="button"
                        onClick={() => setSelectedCategory(isActive ? 'ALL' : cat.tag)}
                        className={`px-2.5 py-1 text-[0.7rem] font-semibold rounded-md border cursor-pointer transition-colors ${
                          isActive
                            ? 'bg-[#0B162C] text-white border-[#0B162C]'
                            : 'bg-[#F8FAFD] text-[#0B162C] border-[#D8E2F0] hover:border-[#1D6BFF]'
                        }`}
                      >
                        {cat.tag}{' '}
                        <span className="font-mono-tabular opacity-75">({cat.total})</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </section>
          </div>

          {/* COMPACT RECURRING ASSY STRIP */}
          {analytics.topAssyList.length > 0 && (
            <div className="glass-panel rounded-xl px-4 py-3 flex items-center gap-3 flex-wrap text-xs">
              <span className="font-display font-bold text-sm text-[#0B162C] shrink-0">
                Assy Sering NG:
              </span>
              <div className="flex items-center gap-2 flex-wrap">
                {analytics.topAssyList.map((item) => {
                  const isSelectedAssy =
                    tableQuery.trim().toLowerCase() === item.assyNo.toLowerCase();
                  return (
                    <button
                      key={item.assyNo}
                      type="button"
                      onClick={() => setTableQuery(isSelectedAssy ? '' : item.assyNo)}
                      className={`px-2.5 py-1 rounded-md border font-mono-tabular cursor-pointer transition-colors inline-flex items-center gap-1.5 ${
                        isSelectedAssy
                          ? 'bg-[#0B162C] border-[#0B162C] text-white font-bold'
                          : 'bg-[#F8FAFD] border-[#D8E2F0] text-[#0B162C] hover:border-[#1D6BFF]'
                      }`}
                    >
                      <span className="font-bold">{item.assyNo}</span>
                      <span className="opacity-65">{item.total}x</span>
                      {item.open > 0 && (
                        <span
                          className={
                            isSelectedAssy
                              ? 'text-[#FDBA74] font-bold'
                              : 'text-[#EA580C] font-bold'
                          }
                        >
                          · {item.open} aktif
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* FULL-WIDTH GOOGLE-STYLE GENERAL SEARCH BAR ABOVE TABLE */}
          <GeneralSearchBar
            value={tableQuery}
            onChange={setTableQuery}
            placeholder="Cari umum tabel laporan NG: No Assy, CCT, WP, kategori NG, PIC, atau solusi..."
            ariaLabel="Pencarian umum Dashboard Problem NG"
            accent="blue"
            resultHint={tableQuery.trim() ? `${filteredRows.length} laporan` : undefined}
          />

          {/* INVENTORY TABLE */}
          <section className="glass-panel rounded-xl overflow-hidden">
            {/* Table Toolbar */}
            <div className="px-4 py-3 bg-[#F8FAFD] border-b border-[#D8E2F0] flex items-center justify-between gap-3 flex-wrap">
              <StatusFilterBar
                ariaLabel="Filter Status Laporan NG"
                value={statusTab}
                onChange={setStatusTab}
                options={statusTabs.map((tab) => ({
                  value: tab.value,
                  label: tab.label,
                  count: tab.count,
                  tone: (tab.value === 'all'
                    ? 'all'
                    : tab.value === 'unsolved'
                      ? 'open'
                      : tab.value === 'pending'
                        ? 'pending'
                        : tab.value === 'need_info'
                          ? 'info'
                          : 'close') as StatusFilterTone,
                }))}
              />

              <div className="flex items-center gap-2 justify-end flex-wrap">
                <select
                  aria-label="Filter prioritas"
                  value={selectedPriority}
                  onChange={(e) => setSelectedPriority(e.target.value as 'all' | TicketPriority)}
                  className="px-2.5 py-1.5 text-xs font-semibold text-[#0B162C] bg-white border border-[#D8E2F0] rounded-lg focus:outline-none focus:border-[#1D6BFF] cursor-pointer"
                >
                  <option value="all">Semua Prioritas</option>
                  <option value="critical">Kritis ({analytics.criticalCount})</option>
                  <option value="high">Tinggi ({analytics.highCount})</option>
                  <option value="normal">Normal ({analytics.normalCount})</option>
                </select>

                {hasTableFilters && (
                  <button
                    type="button"
                    onClick={resetTableFilters}
                    className="px-3 py-1.5 text-xs font-semibold text-white bg-[#1D6BFF] rounded-lg hover:bg-[#1557D0] cursor-pointer whitespace-nowrap transition-colors"
                  >
                    Reset
                  </button>
                )}
              </div>
            </div>

            {/* Active Filter Context Strip */}
            {(effectiveCategory !== 'ALL' || selectedPriority !== 'all') && (
              <div className="px-4 py-2 bg-[#EFF6FF] border-b border-[#D8E2F0] flex items-center gap-3 text-xs text-[#0B162C] flex-wrap">
                <span className="font-semibold text-[#3B4B68]">Filter aktif:</span>
                {effectiveCategory !== 'ALL' && (
                  <span className="inline-flex items-center gap-1 font-bold">
                    <Layers className="w-3 h-3 text-[#1D6BFF]" />
                    {effectiveCategory}
                  </span>
                )}
                {selectedPriority !== 'all' && (
                  <span className="inline-flex items-center gap-1 font-bold">
                    <AlertTriangle className="w-3 h-3 text-[#EA580C]" />
                    Prioritas {PRIORITY_META[selectedPriority].shortLabel}
                  </span>
                )}
                <span className="text-[#64748B] font-mono-tabular">({filteredRows.length} hasil)</span>
              </div>
            )}

            {/* Data Table */}
            {filteredRows.length === 0 ? (
              <div className="p-10 text-center space-y-1.5 bg-white">
                <p className="font-display text-lg font-bold text-[#0B162C]">
                  Tidak ada laporan yang cocok
                </p>
                <p className="text-xs text-[#64748B]">
                  Coba ubah kata kunci pencarian atau reset filter.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto bg-white">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-[#0B162C] text-white text-[0.68rem] font-semibold tracking-wider">
                      <th className="py-3 px-4 whitespace-nowrap">ASSY · CCT · WP</th>
                      <th className="py-3 px-3 whitespace-nowrap">KATEGORI</th>
                      <th className="py-3 px-3 min-w-[260px]">KELUHAN &amp; SOLUSI</th>
                      <th className="py-3 px-3 whitespace-nowrap">PIC</th>
                      <th className="py-3 px-3 whitespace-nowrap">STATUS</th>
                      <th className="py-3 px-3 whitespace-nowrap text-right">WAKTU</th>
                      <th className="py-3 px-4 whitespace-nowrap text-right">AKSI</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E6EDF7] text-xs">
                    {filteredRows.map((ticket) => {
                      const pMeta = PRIORITY_META[ticket.priority];
                      const primaryTag = ticket.tags[0] || FALLBACK_TAG;
                      const isSolved = ticket.status === 'solved';
                      const aging = formatAgingDuration(ticket.reportedAtMs, nowMs);

                      return (
                        <tr
                          key={ticket.id}
                          onClick={() => onOpenTicket(ticket.id)}
                          className="cursor-pointer transition-colors align-top bg-white hover:bg-[#F4F8FF]"
                        >
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <div className="flex items-center gap-1.5">
                              <span className="font-mono-tabular text-[0.62rem] font-extrabold text-[#1D6BFF] bg-[#EFF6FF] border border-[#BFDBFE] px-1.5 py-0.5 rounded leading-none">
                                {ticket.prodDept}
                              </span>
                              <span className="font-mono-tabular font-bold text-[#0B162C]">
                                {ticket.assyNo}
                              </span>
                            </div>
                            <div className="font-mono-tabular text-[0.7rem] text-[#64748B] mt-0.5">
                              {ticket.cctNo}
                              {ticket.wpNo ? ` · WP ${ticket.wpNo}` : ''}
                              {ticket.priority !== 'normal' && (
                                <span className={`ml-1.5 font-bold ${pMeta.textClass}`}>
                                  · {pMeta.shortLabel}
                                </span>
                              )}
                            </div>
                          </td>

                          <td className="py-3.5 px-3 max-w-[160px]">
                            <div className="font-semibold text-[#0B162C] truncate">{primaryTag}</div>
                            {ticket.tags.length > 1 && (
                              <div className="text-[0.68rem] text-[#64748B] font-mono-tabular mt-0.5">
                                +{ticket.tags.length - 1} lain
                              </div>
                            )}
                          </td>

                          <td className="py-3.5 px-3 max-w-[400px] space-y-1">
                            <p className="text-[#0B162C] line-clamp-1 font-semibold">
                              {ticket.rawText}
                            </p>
                            {ticket.engSolution ? (
                              <p className="text-[#059669] line-clamp-1 inline-flex items-center gap-1 max-w-full font-medium">
                                <CheckCircle2 className="w-3 h-3 text-[#059669] shrink-0" />
                                <span className="truncate">{ticket.engSolution}</span>
                              </p>
                            ) : ticket.revisionNote ? (
                              <p className="text-[#D97706] line-clamp-1 text-[0.72rem] font-medium">
                                Info diminta: {ticket.revisionNote}
                              </p>
                            ) : (
                              <p className="text-[#64748B] text-[0.72rem]">
                                Menunggu solusi Engineering
                              </p>
                            )}
                          </td>

                          <td className="py-3.5 px-3 whitespace-nowrap text-[#64748B]">
                            <div className="font-semibold text-[#0B162C]">{ticket.prodPic}</div>
                            {ticket.engPic && (
                              <div className="text-[0.68rem] text-[#64748B] mt-0.5">
                                Eng: {ticket.engPic}
                              </div>
                            )}
                          </td>

                          <td className="py-3.5 px-3 whitespace-nowrap">
                            <div className="flex flex-col items-start gap-1">
                              <TicketStatusMarker status={ticket.status as TicketStatus} />
                              <MessageDeliveryBadge
                                ticket={ticket}
                                role="engineering"
                                variant="compact"
                              />
                            </div>
                          </td>

                          <td className="py-3.5 px-3 whitespace-nowrap text-right font-mono-tabular">
                            <div className="text-[#0B162C] font-semibold">
                              {formatPhaseDateTime(ticket.reportedAtMs)}
                            </div>
                            <div className="text-[0.68rem] text-[#64748B] mt-0.5 inline-flex items-center justify-end gap-1">
                              {isSolved ? (
                                <span className="text-[#059669] font-semibold">
                                  Solve {formatPhaseDelta(ticket.reportedAtMs, ticket.validatedAtMs) || ''}
                                </span>
                              ) : (
                                <>
                                  <Clock className="w-2.5 h-2.5" />
                                  <span
                                    className={
                                      aging.severity === 'overdue'
                                        ? 'text-[#DC2626] font-bold'
                                        : aging.severity === 'warning'
                                          ? 'text-[#D97706] font-semibold'
                                          : 'text-[#64748B]'
                                    }
                                  >
                                    {aging.label}
                                  </span>
                                </>
                              )}
                            </div>
                          </td>

                          <td className="py-3.5 px-4 whitespace-nowrap text-right">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onOpenTicket(ticket.id);
                              }}
                              className="px-2.5 py-1 text-xs font-semibold text-[#1D6BFF] bg-[#EFF6FF] border border-[#BFDBFE] rounded-md hover:bg-[#1D6BFF] hover:text-white cursor-pointer inline-flex items-center gap-1 transition-colors"
                            >
                              <span>Buka</span>
                              <ArrowUpRight className="w-3 h-3" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}
        </>
      )}
    </div>
  );
}
