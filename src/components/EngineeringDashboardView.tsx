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
  Cell,
  Pie,
  PieChart,
  PolarAngleAxis,
  RadialBar,
  RadialBarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { DateRangeFilter, Ticket, TicketPriority, TicketStatus } from '../types/ngflow';
import {
  FALLBACK_TAG,
  formatAgingDuration,
  formatPhaseDateTime,
  formatPhaseDelta,
  matchesDateRange,
  matchesSmartQuery,
  PRIORITY_META,
  PRIORITY_ORDER,
} from '../utils/ngflow';
import { MessageDeliveryBadge } from './MessageDeliveryBadge';
import { TicketStatusMarker } from './TicketStatusMarker';

type DashboardStatusTab = 'all' | 'unsolved' | 'pending' | 'need_info' | 'solved';

interface EngineeringDashboardViewProps {
  workspaceName: string;
  tickets: Ticket[];
  nowMs: number;
  dateRangeFilter: DateRangeFilter;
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
  nowMs,
  dateRangeFilter,
  onDateRangeFilterChange,
  onOpenTicket,
  onOpenGlobalSearch,
  onBackToMail,
}: EngineeringDashboardViewProps) {
  const [statusTab, setStatusTab] = useState<DashboardStatusTab>('all');
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [selectedPriority, setSelectedPriority] = useState<'all' | TicketPriority>('all');
  const [tableQuery, setTableQuery] = useState('');

  // Filter tickets by selected dashboard date range
  const rangeTickets = useMemo(() => {
    return tickets.filter((t) => matchesDateRange(t.reportedAtMs, dateRangeFilter, nowMs));
  }, [tickets, dateRangeFilter, nowMs]);

  // Core KPIs & Multi-Chart Datasets computed strictly from real Firestore tickets
  const analytics = useMemo(() => {
    let solvedCount = 0;
    let pendingCount = 0;
    let needInfoCount = 0;
    let criticalCount = 0;
    let highCount = 0;
    let normalCount = 0;
    let criticalSolved = 0;
    let highSolved = 0;
    let normalSolved = 0;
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

    // Seed last 7 days when viewing 7d/today/all so the Area Trend Chart always has rich continuity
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

      if (t.priority === 'critical') {
        criticalCount += 1;
        if (isSolved) criticalSolved += 1;
      } else if (t.priority === 'high') {
        highCount += 1;
        if (isSolved) highSolved += 1;
      } else {
        normalCount += 1;
        if (isSolved) normalSolved += 1;
      }

      // Daily trend accumulation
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

    const topCategoriesChart = categories.slice(0, 7).map((c) => ({
      name: c.tag.length > 16 ? `${c.tag.slice(0, 15)}…` : c.tag,
      fullTag: c.tag,
      Solved: c.solved,
      'Belum Solved': c.open,
      total: c.total,
    }));

    const dailyTrend = Array.from(dailyMap.values())
      .sort((a, b) => a.dayKey.localeCompare(b.dayKey))
      .slice(-14);

    const statusPieData = [
      { key: 'solved' as const, name: 'Sudah Solved', value: solvedCount, color: '#10b981' },
      { key: 'pending' as const, name: 'Menunggu Validasi', value: pendingCount, color: '#f97316' },
      { key: 'need_info' as const, name: 'Perlu Info', value: needInfoCount, color: '#f59e0b' },
    ].filter((d) => d.value > 0);

    const priorityBarData = [
      {
        key: 'critical' as const,
        name: 'Kritis',
        Solved: criticalSolved,
        'Belum Solved': criticalCount - criticalSolved,
        total: criticalCount,
      },
      {
        key: 'high' as const,
        name: 'Tinggi',
        Solved: highSolved,
        'Belum Solved': highCount - highSolved,
        total: highCount,
      },
      {
        key: 'normal' as const,
        name: 'Normal',
        Solved: normalSolved,
        'Belum Solved': normalCount - normalSolved,
        total: normalCount,
      },
    ];

    const radialData = [
      {
        name: 'Tingkat Solve',
        value: solveRate,
        fill: solveRate >= 75 ? '#10b981' : solveRate >= 40 ? '#2563eb' : '#f97316',
      },
    ];

    const topAssyList = Array.from(assyMap.values())
      .sort((a, b) => b.open - a.open || b.total - a.total || b.latestAtMs - a.latestAtMs)
      .slice(0, 6);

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
      statusPieData,
      priorityBarData,
      radialData,
      topAssyList,
    };
  }, [rangeTickets, dateRangeFilter, nowMs]);

  const effectiveCategory =
    selectedCategory !== 'ALL' && analytics.categories.some((c) => c.tag === selectedCategory)
      ? selectedCategory
      : 'ALL';

  // Filtered rows for the Problem Inventory Table (Unsolved ALWAYS pinned on top)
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
    { value: 'all', label: 'Semua Waktu' },
    { value: 'today', label: 'Hari Ini' },
    { value: '7d', label: '7 Hari' },
    { value: '30d', label: '30 Hari' },
  ];

  const statusTabs: { value: DashboardStatusTab; label: string; count: number }[] = [
    { value: 'all', label: 'Semua', count: analytics.totalCount },
    { value: 'unsolved', label: 'Belum Solved', count: analytics.openCount },
    { value: 'pending', label: 'Menunggu Validasi', count: analytics.pendingCount },
    { value: 'need_info', label: 'Perlu Info', count: analytics.needInfoCount },
    { value: 'solved', label: 'Sudah Solved', count: analytics.solvedCount },
  ];

  return (
    <div className="space-y-5 pb-6">
      {/* HEADER & DATE RANGE CONTROLS */}
      <div className="flex items-start sm:items-center justify-between gap-4 flex-wrap">
        <div className="space-y-0.5">
          <h1 className="text-xl font-extrabold tracking-tight text-slate-900">
            Dashboard Problem NG
          </h1>
          <p className="text-xs sm:text-sm text-slate-500">
            {workspaceName} · Ringkasan statistik, grafik multi-dimensi, dan inventaris penyelesaian
            Engineering.
          </p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <div
            className="flex items-center gap-1 p-1 bg-white/65 border border-white/90 rounded-xl shadow-2xs"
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
                className={`px-3 py-1.5 text-xs font-bold rounded-lg cursor-pointer transition-all whitespace-nowrap ${
                  dateRangeFilter === item.value
                    ? 'bg-sky-50/95 text-blue-950 shadow-2xs ring-1 ring-blue-200/80'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => onOpenGlobalSearch('')}
            className="px-3.5 py-2 text-xs font-bold text-white bg-blue-600/95 rounded-xl hover:bg-blue-700 cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap transition-all shadow-xs shadow-blue-500/20"
          >
            <Search className="w-3.5 h-3.5" />
            <span>Cari Assy / Solusi</span>
          </button>
        </div>
      </div>

      {/* 4-COLUMN KPI SUMMARY STRIP */}
      <section
        aria-label="Ringkasan Metrik Utama"
        className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 glass-panel rounded-2xl divide-y sm:divide-y-0 sm:divide-x divide-white/80 overflow-hidden"
      >
        <div className="p-5 space-y-1.5">
          <div className="text-xs font-bold text-slate-500">Total Input Problem</div>
          <div className="flex items-baseline gap-2">
            <span className="font-mono-tabular text-3xl font-extrabold text-slate-900">
              {analytics.totalCount}
            </span>
            <span className="text-xs font-semibold text-slate-500">laporan</span>
          </div>
          <div className="text-xs text-slate-500 font-mono-tabular">
            <span className="text-red-700 font-semibold">{analytics.criticalCount} Kritis</span>
            {' · '}
            <span className="text-amber-700 font-semibold">{analytics.highCount} Tinggi</span>
            {' · '}
            <span>{analytics.normalCount} Normal</span>
          </div>
        </div>

        <div className="p-5 space-y-1.5 bg-emerald-50/30">
          <div className="text-xs font-bold text-emerald-900">Sudah Tersolved</div>
          <div className="flex items-baseline gap-2">
            <span className="font-mono-tabular text-3xl font-extrabold text-emerald-700">
              {analytics.solvedCount}
            </span>
            <span className="font-mono-tabular text-xs font-bold text-emerald-700">
              {analytics.solveRate}% selesai
            </span>
          </div>
          <div className="text-xs text-slate-500 font-mono-tabular">
            {analytics.totalSolveRounds} total validasi solusi terkirim
          </div>
        </div>

        <div className="p-5 space-y-1.5 bg-orange-50/45">
          <div className="text-xs font-bold text-orange-900">Belum Tersolved · Prioritas Atas</div>
          <div className="flex items-baseline gap-2">
            <span className="font-mono-tabular text-3xl font-extrabold text-orange-600">
              {analytics.openCount}
            </span>
            <span className="text-xs font-semibold text-orange-800/80">aktif</span>
          </div>
          <div className="text-xs text-slate-600 font-mono-tabular">
            <span className="text-orange-700 font-semibold">
              {analytics.pendingCount} Menunggu
            </span>
            {' · '}
            <span className="text-amber-700 font-semibold">
              {analytics.needInfoCount} Perlu Info
            </span>
          </div>
        </div>

        <div className="p-5 space-y-1.5 bg-sky-50/30">
          <div className="text-xs font-bold text-blue-900">Rata-Rata Waktu Tangani</div>
          <div className="flex items-baseline gap-2">
            <span className="font-mono-tabular text-3xl font-extrabold text-blue-700">
              {analytics.avgSolveLabel}
            </span>
            <span className="text-xs font-semibold text-slate-500">s/d solve</span>
          </div>
          <div className="text-xs text-slate-500 font-mono-tabular">
            Rata-rata dilihat Eng:{' '}
            <strong className="text-slate-700">{analytics.avgViewLabel}</strong>
          </div>
        </div>
      </section>

      {analytics.totalCount === 0 ? (
        <section className="glass-panel rounded-2xl p-12 text-center space-y-3 card-backdrop-blue">
          <div className="max-w-md mx-auto space-y-3">
            <p className="text-xs font-bold text-blue-700">Dashboard Analitik · 0 Data</p>
            <div className="space-y-1">
              <h2 className="text-base font-extrabold text-slate-900">
                Belum Ada Data Problem pada Periode Ini
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                {dateRangeFilter !== 'all'
                  ? 'Tidak ada laporan NG pada rentang waktu yang dipilih. Coba ubah rentang ke Semua Waktu.'
                  : 'Laporan NG yang masuk dari Produksi akan otomatis terangkum beserta grafiknya di Dashboard ini.'}
              </p>
            </div>
            <div className="pt-1 flex items-center justify-center gap-2">
              {dateRangeFilter !== 'all' && (
                <button
                  type="button"
                  onClick={() => onDateRangeFilterChange('all')}
                  className="px-4 py-2 text-xs font-bold text-white bg-blue-600/95 rounded-xl hover:bg-blue-700 cursor-pointer"
                >
                  Tampilkan Semua Waktu
                </button>
              )}
              <button
                type="button"
                onClick={onBackToMail}
                className="px-4 py-2 text-xs font-bold text-slate-700 bg-white/85 border border-white/95 rounded-xl hover:bg-white cursor-pointer"
              >
                Ke Kotak Masuk Pesan NG
              </button>
            </div>
          </div>
        </section>
      ) : (
        <>
          {/* CHART ROW 1: AREA TREND CHART (7 COLS) + DONUT STATUS CHART (5 COLS) */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
            {/* CHART 1: MULTI-SERIES AREA TREND CHART */}
            <section className="lg:col-span-7 glass-panel rounded-2xl p-5 flex flex-col">
              <div className="flex items-center justify-between gap-3 pb-3 border-b border-white/80">
                <div>
                  <h2 className="text-sm font-extrabold text-slate-900">
                    Tren Harian: Report NG Document vs Tersolved
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Perbandingan volume laporan masuk harian terhadap jumlah solusi selesai.
                  </p>
                </div>
                <div className="flex items-center gap-3 text-[0.7rem] font-semibold shrink-0">
                  <span className="inline-flex items-center gap-1.5 text-slate-700">
                    <span className="w-2.5 h-2.5 rounded-[2px] bg-orange-500" />
                    Report NG Document
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-slate-700">
                    <span className="w-2.5 h-2.5 rounded-[2px] bg-emerald-500" />
                    Solved
                  </span>
                </div>
              </div>

              <div className="h-[240px] w-full pt-4">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart
                    data={analytics.dailyTrend}
                    margin={{ top: 8, right: 12, left: -18, bottom: 0 }}
                  >
                    <defs>
                      <linearGradient id="gradInputNg" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#f97316" stopOpacity={0.32} />
                        <stop offset="95%" stopColor="#f97316" stopOpacity={0.03} />
                      </linearGradient>
                      <linearGradient id="gradSolvedNg" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#10b981" stopOpacity={0.32} />
                        <stop offset="95%" stopColor="#10b981" stopOpacity={0.03} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                    <XAxis
                      dataKey="label"
                      tick={{ fontSize: 11, fill: '#64748b' }}
                      axisLine={{ stroke: '#e2e8f0' }}
                      tickLine={false}
                    />
                    <YAxis
                      allowDecimals={false}
                      tick={{ fontSize: 11, fill: '#64748b' }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: 'rgba(15, 23, 42, 0.92)',
                        border: '1px solid #334155',
                        borderRadius: '12px',
                        color: '#f8fafc',
                        fontSize: '12px',
                      }}
                      itemStyle={{ fontWeight: 700 }}
                      labelStyle={{ color: '#94a3b8', marginBottom: '4px', fontWeight: 600 }}
                    />
                    <Area
                      type="monotone"
                      dataKey="masuk"
                      name="Report NG Document"
                      stroke="#ea580c"
                      strokeWidth={2.5}
                      fill="url(#gradInputNg)"
                      activeDot={{ r: 5 }}
                    />
                    <Area
                      type="monotone"
                      dataKey="solved"
                      name="Solved"
                      stroke="#059669"
                      strokeWidth={2.5}
                      fill="url(#gradSolvedNg)"
                      activeDot={{ r: 5 }}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </section>

            {/* CHART 2: DONUT / PIE STATUS PROPORTION + RADIAL SOLVE GAUGE */}
            <section className="lg:col-span-5 glass-panel rounded-2xl p-5 flex flex-col justify-between">
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-white/80">
                <div>
                  <h2 className="text-sm font-extrabold text-slate-900">
                    Komposisi Status Penyelesaian
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Klik status untuk menyaring tabel inventaris di bawah.
                  </p>
                </div>
                <span className="font-mono-tabular text-xs font-extrabold text-emerald-700">
                  {analytics.solveRate}% Solved
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center py-2 flex-1">
                {/* Donut Pie Chart */}
                <div className="relative h-[185px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={analytics.statusPieData}
                        dataKey="value"
                        nameKey="name"
                        cx="50%"
                        cy="50%"
                        innerRadius={48}
                        outerRadius={74}
                        paddingAngle={3}
                        strokeWidth={0}
                      >
                        {analytics.statusPieData.map((entry) => (
                          <Cell
                            key={entry.key}
                            fill={entry.color}
                            className="cursor-pointer outline-none"
                            onClick={() =>
                              setStatusTab(statusTab === entry.key ? 'all' : entry.key)
                            }
                          />
                        ))}
                      </Pie>
                      <Tooltip
                        contentStyle={{
                          backgroundColor: 'rgba(15, 23, 42, 0.92)',
                          border: '1px solid #334155',
                          borderRadius: '12px',
                          color: '#f8fafc',
                          fontSize: '12px',
                        }}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                  <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                    <span className="font-mono-tabular text-xl font-extrabold text-slate-900 leading-none">
                      {analytics.solveRate}%
                    </span>
                    <span className="text-[0.65rem] font-semibold text-slate-500 mt-0.5">
                      tersolved
                    </span>
                  </div>
                </div>

                {/* Clickable Legend Cards */}
                <div className="space-y-2">
                  {(
                    [
                      {
                        key: 'solved',
                        label: 'Sudah Solved',
                        count: analytics.solvedCount,
                        dot: 'bg-emerald-500',
                        active: 'border-emerald-300 bg-emerald-50/85',
                      },
                      {
                        key: 'pending',
                        label: 'Menunggu Validasi',
                        count: analytics.pendingCount,
                        dot: 'bg-orange-500',
                        active: 'border-orange-300 bg-orange-50/85',
                      },
                      {
                        key: 'need_info',
                        label: 'Perlu Info',
                        count: analytics.needInfoCount,
                        dot: 'bg-amber-500',
                        active: 'border-amber-300 bg-amber-50/85',
                      },
                    ] as const
                  ).map((item) => (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => setStatusTab(statusTab === item.key ? 'all' : item.key)}
                      className={`w-full px-3 py-2 rounded-xl border cursor-pointer flex items-center justify-between text-xs transition-all ${
                        statusTab === item.key
                          ? item.active
                          : 'bg-white/60 border-white/90 hover:bg-white'
                      }`}
                    >
                      <span className="inline-flex items-center gap-2 font-semibold text-slate-700">
                        <span className={`w-2 h-2 rounded-[2px] shrink-0 ${item.dot}`} />
                        {item.label}
                      </span>
                      <span className="font-mono-tabular font-extrabold text-slate-900">
                        {item.count}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            </section>
          </div>

          {/* CHART ROW 2: HORIZONTAL STACKED CATEGORY BAR (6 COLS) + VERTICAL PRIORITY COLUMN (3 COLS) + RADIAL GAUGE & TOP ASSY (3 COLS) */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
            {/* CHART 3: STACKED HORIZONTAL BAR CHART BY CATEGORY */}
            <section className="lg:col-span-6 glass-panel rounded-2xl p-5 flex flex-col">
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-white/80">
                <div>
                  <h2 className="text-sm font-extrabold text-slate-900">
                    Kategori Masalah Terbanyak ({analytics.categories.length})
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Grafik batang bertumpuk (hijau: solved, oranye: belum solved). Klik chip di
                    bawah untuk filter.
                  </p>
                </div>
                {effectiveCategory !== 'ALL' && (
                  <button
                    type="button"
                    onClick={() => setSelectedCategory('ALL')}
                    className="text-xs font-bold text-blue-700 hover:underline cursor-pointer shrink-0"
                  >
                    Reset
                  </button>
                )}
              </div>

              <div className="h-[225px] w-full pt-3">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={analytics.topCategoriesChart}
                    layout="vertical"
                    margin={{ top: 4, right: 16, left: 6, bottom: 4 }}
                    barSize={16}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" horizontal={false} />
                    <XAxis
                      type="number"
                      allowDecimals={false}
                      tick={{ fontSize: 11, fill: '#64748b' }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      type="category"
                      dataKey="name"
                      width={118}
                      tick={{ fontSize: 11, fill: '#334155', fontWeight: 600 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: 'rgba(15, 23, 42, 0.92)',
                        border: '1px solid #334155',
                        borderRadius: '12px',
                        color: '#f8fafc',
                        fontSize: '12px',
                      }}
                    />
                    <Bar dataKey="Belum Solved" stackId="cat" fill="#f97316" radius={[0, 0, 0, 0]} />
                    <Bar dataKey="Solved" stackId="cat" fill="#10b981" radius={[0, 4, 4, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>

              {/* Quick Category Filter Bar */}
              <div className="pt-3 mt-1 border-t border-white/80 flex items-center gap-1.5 flex-wrap">
                {analytics.categories.slice(0, 8).map((cat) => {
                  const isActive = effectiveCategory === cat.tag;
                  return (
                    <button
                      key={cat.tag}
                      type="button"
                      onClick={() => setSelectedCategory(isActive ? 'ALL' : cat.tag)}
                      className={`px-2.5 py-1 text-[0.7rem] font-bold rounded-lg border cursor-pointer transition-all ${
                        isActive
                          ? 'bg-blue-600 text-white border-blue-600 shadow-2xs'
                          : 'bg-white/75 text-slate-700 border-white/90 hover:bg-white'
                      }`}
                    >
                      {cat.tag}{' '}
                      <span className="font-mono-tabular opacity-80">({cat.total})</span>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* CHART 4: GROUPED VERTICAL COLUMN CHART BY PRIORITY */}
            <section className="lg:col-span-3 glass-panel rounded-2xl p-5 flex flex-col">
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-white/80">
                <div>
                  <h2 className="text-sm font-extrabold text-slate-900">Kolom Prioritas</h2>
                  <p className="text-xs text-slate-500 mt-0.5">Belum vs Solved per urgensi</p>
                </div>
                {selectedPriority !== 'all' && (
                  <button
                    type="button"
                    onClick={() => setSelectedPriority('all')}
                    className="text-[0.7rem] font-bold text-blue-700 hover:underline cursor-pointer"
                  >
                    Reset
                  </button>
                )}
              </div>

              <div className="h-[200px] w-full pt-4 flex-1">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={analytics.priorityBarData}
                    margin={{ top: 8, right: 6, left: -22, bottom: 0 }}
                    barGap={4}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                    <XAxis
                      dataKey="name"
                      tick={{ fontSize: 11, fill: '#334155', fontWeight: 700 }}
                      axisLine={{ stroke: '#e2e8f0' }}
                      tickLine={false}
                    />
                    <YAxis
                      allowDecimals={false}
                      tick={{ fontSize: 11, fill: '#64748b' }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: 'rgba(15, 23, 42, 0.92)',
                        border: '1px solid #334155',
                        borderRadius: '12px',
                        color: '#f8fafc',
                        fontSize: '12px',
                      }}
                    />
                    <Bar dataKey="Belum Solved" fill="#ef4444" radius={[4, 4, 0, 0]} maxBarSize={22} />
                    <Bar dataKey="Solved" fill="#10b981" radius={[4, 4, 0, 0]} maxBarSize={22} />
                  </BarChart>
                </ResponsiveContainer>
              </div>

              <div className="grid grid-cols-3 gap-1.5 pt-3 border-t border-white/80 text-[0.68rem] font-mono-tabular">
                {(
                  [
                    { key: 'critical', label: 'Kritis', count: analytics.criticalCount, tone: 'text-red-700' },
                    { key: 'high', label: 'Tinggi', count: analytics.highCount, tone: 'text-amber-700' },
                    { key: 'normal', label: 'Normal', count: analytics.normalCount, tone: 'text-slate-700' },
                  ] as const
                ).map((p) => (
                  <button
                    key={p.key}
                    type="button"
                    onClick={() =>
                      setSelectedPriority(selectedPriority === p.key ? 'all' : p.key)
                    }
                    className={`px-2 py-1.5 rounded-xl border cursor-pointer text-center transition-all ${
                      selectedPriority === p.key
                        ? 'border-blue-400 bg-sky-50/85'
                        : 'bg-white/60 border-white/90 hover:bg-white'
                    }`}
                  >
                    <div className={`font-sans font-bold ${p.tone}`}>{p.label}</div>
                    <div className="font-extrabold text-slate-900">{p.count}</div>
                  </button>
                ))}
              </div>
            </section>

            {/* CHART 5: RADIAL COMPLETION GAUGE + TOP RECURRING ASSY */}
            <section className="lg:col-span-3 glass-panel rounded-2xl p-5 flex flex-col justify-between gap-4">
              <div>
                <h2 className="text-sm font-extrabold text-slate-900">Indeks Penyelesaian</h2>
                <p className="text-xs text-slate-500 mt-0.5">Skor rasio solve &amp; Assy rawan NG</p>

                <div className="relative h-[116px] w-full mt-1">
                  <ResponsiveContainer width="100%" height="100%">
                    <RadialBarChart
                      cx="50%"
                      cy="82%"
                      innerRadius="68%"
                      outerRadius="105%"
                      startAngle={180}
                      endAngle={0}
                      barSize={14}
                      data={analytics.radialData}
                    >
                      <PolarAngleAxis type="number" domain={[0, 100]} tick={false} />
                      <RadialBar background={{ fill: '#e2e8f0' }} dataKey="value" cornerRadius={8} />
                    </RadialBarChart>
                  </ResponsiveContainer>
                  <div className="pointer-events-none absolute inset-x-0 bottom-1.5 text-center">
                    <div className="font-mono-tabular text-2xl font-extrabold text-slate-900 leading-none">
                      {analytics.solveRate}%
                    </div>
                    <div className="text-[0.65rem] font-semibold text-slate-500 mt-0.5">
                      {analytics.solvedCount}/{analytics.totalCount} selesai
                    </div>
                  </div>
                </div>
              </div>

              <div className="pt-3 border-t border-white/80 space-y-1.5">
                <h3 className="text-xs font-extrabold text-slate-800">
                  No. Assy Paling Sering NG
                </h3>
                <div className="divide-y divide-white/80">
                  {analytics.topAssyList.slice(0, 5).map((item) => (
                    <button
                      key={item.assyNo}
                      type="button"
                      onClick={() => setTableQuery(item.assyNo)}
                      className="w-full py-1.5 flex items-center justify-between gap-2 text-xs hover:bg-white/75 px-1.5 -mx-1.5 rounded-lg cursor-pointer transition-colors"
                    >
                      <span className="font-mono-tabular font-bold text-slate-900 truncate">
                        {item.assyNo}
                      </span>
                      <span className="font-mono-tabular text-[0.68rem] text-slate-500 shrink-0">
                        <strong className="text-slate-900">{item.total}x</strong>
                        {item.open > 0 && (
                          <>
                            {' · '}
                            <span className="text-orange-700 font-bold">{item.open} aktif</span>
                          </>
                        )}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            </section>
          </div>

          {/* FULL PROBLEM INVENTORY TABLE: UNSOLVED HIGHLIGHTED & PINNED ON TOP */}
          <section className="glass-panel rounded-2xl overflow-hidden">
            {/* Table Toolbar */}
            <div className="px-5 py-4 border-b border-white/85 flex items-center justify-between gap-3 flex-wrap">
              <div className="flex items-center gap-1 p-1 bg-white/65 border border-white/90 rounded-xl overflow-x-auto max-w-full">
                {statusTabs.map((tab) => (
                  <button
                    key={tab.value}
                    type="button"
                    onClick={() => setStatusTab(tab.value)}
                    className={`px-3 py-1.5 text-xs font-bold rounded-lg cursor-pointer transition-all whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 ${
                      statusTab === tab.value
                        ? 'bg-sky-50/95 text-blue-950 shadow-2xs ring-1 ring-blue-200/80'
                        : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
                    }`}
                  >
                    <span>{tab.label}</span>
                    <span className="font-mono-tabular text-[0.68rem] text-slate-400">
                      {tab.count}
                    </span>
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2 flex-1 sm:flex-initial justify-end min-w-[220px]">
                <div className="relative flex-1 sm:w-72">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={tableQuery}
                    onChange={(e) => setTableQuery(e.target.value)}
                    placeholder="Filter Assy, terminal, tag, atau solusi..."
                    className="w-full pl-8.5 pr-8 py-1.5 text-xs sm:text-sm border border-white/90 rounded-xl bg-white/75 text-slate-900 focus:outline-none focus:bg-white focus:border-blue-400 shadow-2xs transition-all"
                  />
                  {tableQuery && (
                    <button
                      type="button"
                      onClick={() => setTableQuery('')}
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-900 p-0.5 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                {hasTableFilters && (
                  <button
                    type="button"
                    onClick={resetTableFilters}
                    className="px-2.5 py-1.5 text-xs font-bold text-blue-700 bg-sky-50/90 border border-blue-200/80 rounded-xl hover:bg-sky-100/80 cursor-pointer whitespace-nowrap"
                  >
                    Reset
                  </button>
                )}
              </div>
            </div>

            {/* Active Filter Context Strip */}
            {(effectiveCategory !== 'ALL' || selectedPriority !== 'all') && (
              <div className="px-5 py-2 bg-blue-50/60 border-b border-blue-100 flex items-center gap-3 text-xs text-blue-900 flex-wrap">
                <span className="font-semibold">Filter aktif:</span>
                {effectiveCategory !== 'ALL' && (
                  <span className="inline-flex items-center gap-1 font-bold">
                    <Layers className="w-3 h-3" />
                    {effectiveCategory}
                  </span>
                )}
                {selectedPriority !== 'all' && (
                  <span className="inline-flex items-center gap-1 font-bold">
                    <AlertTriangle className="w-3 h-3" />
                    Prioritas {PRIORITY_META[selectedPriority].shortLabel}
                  </span>
                )}
                <span className="text-slate-500 font-mono-tabular">
                  ({filteredRows.length} hasil)
                </span>
              </div>
            )}

            {/* High-Density Data Table */}
            {filteredRows.length === 0 ? (
              <div className="p-10 text-center space-y-2 card-backdrop-neutral">
                <p className="text-sm font-bold text-slate-700">
                  Tidak ada laporan yang cocok dengan filter ini
                </p>
                <p className="text-xs text-slate-500">
                  Coba ubah kata kunci pencarian atau reset filter status/kategori.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50/90 border-b border-slate-200 text-[0.7rem] font-bold text-slate-500">
                      <th className="py-2.5 px-4 whitespace-nowrap">Assy · CCT · WP</th>
                      <th className="py-2.5 px-3 whitespace-nowrap">Kategori</th>
                      <th className="py-2.5 px-3 min-w-[280px]">Keluhan &amp; Solusi</th>
                      <th className="py-2.5 px-3 whitespace-nowrap">PIC</th>
                      <th className="py-2.5 px-3 whitespace-nowrap">Status &amp; Tanda</th>
                      <th className="py-2.5 px-3 whitespace-nowrap text-right">Waktu</th>
                      <th className="py-2.5 px-4 whitespace-nowrap text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs">
                    {filteredRows.map((ticket) => {
                      const pMeta = PRIORITY_META[ticket.priority];
                      const primaryTag = ticket.tags[0] || FALLBACK_TAG;
                      const isSolved = ticket.status === 'solved';
                      const isNeedInfo = ticket.status === 'need_info';
                      const isCritical = ticket.priority === 'critical';
                      const aging = formatAgingDuration(ticket.reportedAtMs, nowMs);

                      const rowBackdrop = isSolved
                        ? 'bg-white hover:bg-slate-50/90'
                        : isCritical
                          ? 'bg-rose-50/75 hover:bg-rose-100/70'
                          : isNeedInfo
                            ? 'bg-amber-50/75 hover:bg-amber-100/70'
                            : 'bg-orange-50/65 hover:bg-orange-100/60';

                      return (
                        <tr
                          key={ticket.id}
                          onClick={() => onOpenTicket(ticket.id)}
                          className={`cursor-pointer transition-colors align-top ${rowBackdrop}`}
                        >
                          <td className="py-3 px-4 whitespace-nowrap">
                            <div className="font-mono-tabular font-bold text-slate-900">
                              {ticket.assyNo}
                            </div>
                            <div className="font-mono-tabular text-[0.7rem] text-slate-500 mt-0.5">
                              {ticket.cctNo}
                              {ticket.wpNo ? ` · WP ${ticket.wpNo}` : ''}
                              {ticket.priority !== 'normal' && (
                                <span className={`ml-1.5 font-bold ${pMeta.textClass}`}>
                                  · {pMeta.shortLabel}
                                </span>
                              )}
                            </div>
                          </td>

                          <td className="py-3 px-3 max-w-[170px]">
                            <div className="font-semibold text-slate-800 truncate">
                              {primaryTag}
                            </div>
                            {ticket.tags.length > 1 && (
                              <div className="text-[0.68rem] text-slate-400 font-mono-tabular mt-0.5">
                                +{ticket.tags.length - 1} kategori lain
                              </div>
                            )}
                          </td>

                          <td className="py-3 px-3 max-w-[420px] space-y-1">
                            <p className="text-slate-800 line-clamp-1 font-medium">
                              {ticket.rawText}
                            </p>
                            {ticket.engSolution ? (
                              <p className="text-emerald-800 line-clamp-1 inline-flex items-center gap-1 max-w-full">
                                <CheckCircle2 className="w-3 h-3 text-emerald-600 shrink-0" />
                                <span className="truncate">{ticket.engSolution}</span>
                              </p>
                            ) : ticket.revisionNote ? (
                              <p className="text-amber-800 line-clamp-1 text-[0.72rem]">
                                Info diminta: {ticket.revisionNote}
                              </p>
                            ) : (
                              <p className="text-orange-700/80 text-[0.72rem] font-medium">
                                Belum ada solusi Engineering
                              </p>
                            )}
                          </td>

                          <td className="py-3 px-3 whitespace-nowrap text-slate-600">
                            <div className="font-semibold text-slate-800">{ticket.prodPic}</div>
                            {ticket.engPic && (
                              <div className="text-[0.68rem] text-blue-700 mt-0.5">
                                Eng: {ticket.engPic}
                              </div>
                            )}
                          </td>

                          <td className="py-3 px-3 whitespace-nowrap">
                            <div className="flex flex-col items-start gap-1">
                              <TicketStatusMarker status={ticket.status as TicketStatus} />
                              <MessageDeliveryBadge
                                ticket={ticket}
                                role="engineering"
                                variant="compact"
                              />
                            </div>
                          </td>

                          <td className="py-3 px-3 whitespace-nowrap text-right font-mono-tabular">
                            <div className="text-slate-700 font-semibold">
                              {formatPhaseDateTime(ticket.reportedAtMs)}
                            </div>
                            <div className="text-[0.68rem] text-slate-400 mt-0.5 inline-flex items-center justify-end gap-1">
                              {isSolved ? (
                                <span className="text-emerald-700">
                                  Solve {formatPhaseDelta(ticket.reportedAtMs, ticket.validatedAtMs) || ''}
                                </span>
                              ) : (
                                <>
                                  <Clock className="w-2.5 h-2.5" />
                                  <span
                                    className={
                                      aging.severity === 'overdue'
                                        ? 'text-red-700 font-bold'
                                        : aging.severity === 'warning'
                                          ? 'text-amber-700 font-semibold'
                                          : 'text-slate-600'
                                    }
                                  >
                                    {aging.label}
                                  </span>
                                </>
                              )}
                            </div>
                          </td>

                          <td className="py-3 px-4 whitespace-nowrap text-right">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onOpenTicket(ticket.id);
                              }}
                              className="px-2.5 py-1.5 text-xs font-bold text-blue-700 bg-white border border-slate-200 rounded-lg hover:bg-blue-50 hover:border-blue-300 cursor-pointer inline-flex items-center gap-1 transition-colors"
                            >
                              <span>Buka</span>
                              <ArrowUpRight className="w-3.5 h-3.5" />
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
    </div>
  );
}
