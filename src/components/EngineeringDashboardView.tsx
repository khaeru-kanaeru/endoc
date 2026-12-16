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

  const rangeTickets = useMemo(() => {
    return tickets.filter((t) => matchesDateRange(t.reportedAtMs, dateRangeFilter, nowMs));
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
    <div className="space-y-5 pb-6">
      {/* HEADER & DATE RANGE CONTROLS */}
      <div className="flex items-start sm:items-center justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-lg font-bold tracking-tight text-slate-900">Dashboard Problem NG</h1>
          <p className="text-xs text-slate-500 mt-0.5">{workspaceName}</p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <div
            className="inline-flex items-center p-0.5 bg-slate-100 border border-slate-200 rounded-lg"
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
                className={`px-2.5 py-1 text-xs font-semibold rounded-md cursor-pointer transition-colors whitespace-nowrap ${
                  dateRangeFilter === item.value
                    ? 'bg-white text-slate-900 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => onOpenGlobalSearch('')}
            className="px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
          >
            <Search className="w-3.5 h-3.5 text-slate-500" />
            <span>Cari Solusi</span>
          </button>
        </div>
      </div>

      {/* CLEAN 4-COLUMN KPI SUMMARY STRIP */}
      <section
        aria-label="Ringkasan Metrik Utama"
        className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 bg-white border border-slate-200 rounded-xl divide-y sm:divide-y-0 sm:divide-x divide-slate-200 overflow-hidden"
      >
        <div className="p-4 sm:p-5 space-y-1">
          <div className="text-xs font-medium text-slate-500">Total Laporan</div>
          <div className="flex items-baseline gap-2">
            <span className="font-mono-tabular text-2xl sm:text-3xl font-bold text-slate-900">
              {analytics.totalCount}
            </span>
            <span className="text-xs text-slate-400">dokumen</span>
          </div>
          <div className="text-xs text-slate-500 font-mono-tabular pt-0.5">
            <span className="text-red-600 font-semibold">{analytics.criticalCount} Kritis</span>
            {' · '}
            <span className="text-amber-700 font-medium">{analytics.highCount} Tinggi</span>
            {' · '}
            <span>{analytics.normalCount} Normal</span>
          </div>
        </div>

        <div className="p-4 sm:p-5 space-y-1">
          <div className="text-xs font-medium text-slate-500">Sudah Tersolved</div>
          <div className="flex items-baseline gap-2">
            <span className="font-mono-tabular text-2xl sm:text-3xl font-bold text-emerald-700">
              {analytics.solvedCount}
            </span>
            <span className="font-mono-tabular text-xs font-semibold text-emerald-700">
              {analytics.solveRate}%
            </span>
          </div>
          <div className="text-xs text-slate-500 font-mono-tabular pt-0.5">
            {analytics.totalSolveRounds} validasi selesai
          </div>
        </div>

        <div className="p-4 sm:p-5 space-y-1">
          <div className="text-xs font-medium text-slate-500">Belum Tersolved</div>
          <div className="flex items-baseline gap-2">
            <span className="font-mono-tabular text-2xl sm:text-3xl font-bold text-orange-600">
              {analytics.openCount}
            </span>
            <span className="text-xs text-slate-400">aktif</span>
          </div>
          <div className="text-xs text-slate-500 font-mono-tabular pt-0.5">
            <span className="text-orange-700 font-medium">{analytics.pendingCount} Menunggu</span>
            {' · '}
            <span className="text-amber-700 font-medium">{analytics.needInfoCount} Perlu Info</span>
          </div>
        </div>

        <div className="p-4 sm:p-5 space-y-1">
          <div className="text-xs font-medium text-slate-500">Rata-Rata Tangani</div>
          <div className="flex items-baseline gap-2">
            <span className="font-mono-tabular text-2xl sm:text-3xl font-bold text-slate-900">
              {analytics.avgSolveLabel}
            </span>
            <span className="text-xs text-slate-400">s/d solve</span>
          </div>
          <div className="text-xs text-slate-500 font-mono-tabular pt-0.5">
            Respon awal Eng: <span className="text-slate-700 font-medium">{analytics.avgViewLabel}</span>
          </div>
        </div>
      </section>

      {analytics.totalCount === 0 ? (
        <section className="bg-white border border-slate-200 rounded-xl p-12 text-center space-y-3">
          <div className="max-w-md mx-auto space-y-2">
            <h2 className="text-sm font-bold text-slate-900">
              Belum ada data pada periode ini
            </h2>
            <p className="text-xs text-slate-500 leading-relaxed">
              {dateRangeFilter !== 'all'
                ? 'Tidak ada laporan NG pada rentang waktu yang dipilih. Coba ubah ke Semua.'
                : 'Laporan NG yang masuk dari Produksi akan otomatis terangkum di sini.'}
            </p>
            <div className="pt-2 flex items-center justify-center gap-2">
              {dateRangeFilter !== 'all' && (
                <button
                  type="button"
                  onClick={() => onDateRangeFilterChange('all')}
                  className="px-3.5 py-1.5 text-xs font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700 cursor-pointer"
                >
                  Tampilkan Semua
                </button>
              )}
              <button
                type="button"
                onClick={onBackToMail}
                className="px-3.5 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
              >
                Ke Kotak Masuk
              </button>
            </div>
          </div>
        </section>
      ) : (
        <>
          {/* SINGLE FOCUSED CHART ROW: TREND (7 COLS) + TOP CATEGORIES (5 COLS) */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
            {/* CHART 1: DAILY TREND */}
            <section className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-4 sm:p-5 flex flex-col">
              <div className="flex items-center justify-between gap-3 pb-3 border-b border-slate-100">
                <div>
                  <h2 className="text-sm font-bold text-slate-900">Tren Harian NG vs Solved</h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Perbandingan laporan masuk harian dan solusi selesai.
                  </p>
                </div>
                <div className="flex items-center gap-3 text-[0.7rem] font-medium shrink-0">
                  <span className="inline-flex items-center gap-1.5 text-slate-600">
                    <span className="w-2 h-2 rounded-xs bg-orange-500" />
                    Masuk
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-slate-600">
                    <span className="w-2 h-2 rounded-xs bg-emerald-500" />
                    Solved
                  </span>
                </div>
              </div>

              <div className="h-[220px] w-full pt-4">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart
                    data={analytics.dailyTrend}
                    margin={{ top: 6, right: 10, left: -20, bottom: 0 }}
                  >
                    <defs>
                      <linearGradient id="gradInputNg" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#f97316" stopOpacity={0.22} />
                        <stop offset="95%" stopColor="#f97316" stopOpacity={0.02} />
                      </linearGradient>
                      <linearGradient id="gradSolvedNg" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#10b981" stopOpacity={0.22} />
                        <stop offset="95%" stopColor="#10b981" stopOpacity={0.02} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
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
                        backgroundColor: '#0f172a',
                        border: 'none',
                        borderRadius: '8px',
                        color: '#f8fafc',
                        fontSize: '12px',
                      }}
                      itemStyle={{ fontWeight: 600 }}
                      labelStyle={{ color: '#94a3b8', marginBottom: '4px', fontWeight: 500 }}
                    />
                    <Area
                      type="monotone"
                      dataKey="masuk"
                      name="Masuk"
                      stroke="#ea580c"
                      strokeWidth={2}
                      fill="url(#gradInputNg)"
                      activeDot={{ r: 4 }}
                    />
                    <Area
                      type="monotone"
                      dataKey="solved"
                      name="Solved"
                      stroke="#059669"
                      strokeWidth={2}
                      fill="url(#gradSolvedNg)"
                      activeDot={{ r: 4 }}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </section>

            {/* CHART 2: TOP CATEGORIES */}
            <section className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-4 sm:p-5 flex flex-col">
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
                <div>
                  <h2 className="text-sm font-bold text-slate-900">Kategori Terbanyak</h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Klik kategori di bawah untuk menyaring tabel.
                  </p>
                </div>
                {effectiveCategory !== 'ALL' && (
                  <button
                    type="button"
                    onClick={() => setSelectedCategory('ALL')}
                    className="text-xs font-semibold text-blue-600 hover:underline cursor-pointer shrink-0"
                  >
                    Reset
                  </button>
                )}
              </div>

              <div className="h-[190px] w-full pt-3">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={analytics.topCategoriesChart}
                    layout="vertical"
                    margin={{ top: 2, right: 12, left: 4, bottom: 2 }}
                    barSize={14}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" horizontal={false} />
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
                      width={110}
                      tick={{ fontSize: 11, fill: '#334155', fontWeight: 500 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#0f172a',
                        border: 'none',
                        borderRadius: '8px',
                        color: '#f8fafc',
                        fontSize: '12px',
                      }}
                    />
                    <Bar dataKey="Belum Solved" stackId="cat" fill="#f97316" radius={[0, 0, 0, 0]} />
                    <Bar dataKey="Solved" stackId="cat" fill="#10b981" radius={[0, 4, 4, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>

              <div className="pt-2.5 mt-1 border-t border-slate-100 flex items-center gap-1.5 flex-wrap">
                {analytics.categories.slice(0, 6).map((cat) => {
                  const isActive = effectiveCategory === cat.tag;
                  return (
                    <button
                      key={cat.tag}
                      type="button"
                      onClick={() => setSelectedCategory(isActive ? 'ALL' : cat.tag)}
                      className={`px-2 py-1 text-[0.7rem] font-medium rounded-md border cursor-pointer transition-colors ${
                        isActive
                          ? 'bg-blue-600 text-white border-blue-600'
                          : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {cat.tag}{' '}
                      <span className="font-mono-tabular opacity-75">({cat.total})</span>
                    </button>
                  );
                })}
              </div>
            </section>
          </div>

          {/* COMPACT RECURRING ASSY QUICK-FILTER STRIP */}
          {analytics.topAssyList.length > 0 && (
            <div className="bg-white border border-slate-200 rounded-xl px-4 py-2.5 flex items-center gap-3 flex-wrap text-xs">
              <span className="font-semibold text-slate-600 shrink-0">Assy Sering NG:</span>
              <div className="flex items-center gap-2 flex-wrap">
                {analytics.topAssyList.map((item) => {
                  const isSelectedAssy = tableQuery.trim().toLowerCase() === item.assyNo.toLowerCase();
                  return (
                    <button
                      key={item.assyNo}
                      type="button"
                      onClick={() => setTableQuery(isSelectedAssy ? '' : item.assyNo)}
                      className={`px-2.5 py-1 rounded-md border font-mono-tabular cursor-pointer transition-colors inline-flex items-center gap-1.5 ${
                        isSelectedAssy
                          ? 'bg-blue-50 border-blue-300 text-blue-800 font-semibold'
                          : 'bg-slate-50/70 border-slate-200 text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      <span className="font-semibold">{item.assyNo}</span>
                      <span className="text-slate-400">{item.total}x</span>
                      {item.open > 0 && (
                        <span className="text-orange-600 font-semibold">· {item.open} aktif</span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* PROBLEM INVENTORY TABLE */}
          <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            {/* Table Toolbar */}
            <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between gap-3 flex-wrap">
              <div className="flex items-center gap-1 p-0.5 bg-slate-100 border border-slate-200 rounded-lg overflow-x-auto max-w-full">
                {statusTabs.map((tab) => (
                  <button
                    key={tab.value}
                    type="button"
                    onClick={() => setStatusTab(tab.value)}
                    className={`px-2.5 py-1 text-xs font-semibold rounded-md cursor-pointer transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 ${
                      statusTab === tab.value
                        ? 'bg-white text-slate-900 shadow-2xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <span>{tab.label}</span>
                    <span className="font-mono-tabular text-[0.68rem] text-slate-400">
                      {tab.count}
                    </span>
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2 flex-1 sm:flex-initial justify-end flex-wrap">
                <select
                  aria-label="Filter prioritas"
                  value={selectedPriority}
                  onChange={(e) => setSelectedPriority(e.target.value as 'all' | TicketPriority)}
                  className="px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-400 cursor-pointer"
                >
                  <option value="all">Semua Prioritas</option>
                  <option value="critical">Kritis ({analytics.criticalCount})</option>
                  <option value="high">Tinggi ({analytics.highCount})</option>
                  <option value="normal">Normal ({analytics.normalCount})</option>
                </select>

                <div className="relative flex-1 sm:w-64 min-w-[180px]">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={tableQuery}
                    onChange={(e) => setTableQuery(e.target.value)}
                    placeholder="Cari Assy, kategori, atau solusi..."
                    className="w-full pl-8 pr-7 py-1.5 text-xs border border-slate-200 rounded-lg bg-white text-slate-900 focus:outline-none focus:border-blue-400"
                  />
                  {tableQuery && (
                    <button
                      type="button"
                      onClick={() => setTableQuery('')}
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-800 p-0.5 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                {hasTableFilters && (
                  <button
                    type="button"
                    onClick={resetTableFilters}
                    className="px-2.5 py-1.5 text-xs font-semibold text-blue-700 bg-blue-50 border border-blue-200 rounded-lg hover:bg-blue-100 cursor-pointer whitespace-nowrap"
                  >
                    Reset
                  </button>
                )}
              </div>
            </div>

            {/* Active Filter Context Strip */}
            {(effectiveCategory !== 'ALL' || selectedPriority !== 'all') && (
              <div className="px-4 py-2 bg-slate-50 border-b border-slate-200 flex items-center gap-3 text-xs text-slate-700 flex-wrap">
                <span className="font-medium text-slate-500">Filter aktif:</span>
                {effectiveCategory !== 'ALL' && (
                  <span className="inline-flex items-center gap-1 font-semibold text-slate-800">
                    <Layers className="w-3 h-3 text-blue-600" />
                    {effectiveCategory}
                  </span>
                )}
                {selectedPriority !== 'all' && (
                  <span className="inline-flex items-center gap-1 font-semibold text-slate-800">
                    <AlertTriangle className="w-3 h-3 text-amber-600" />
                    Prioritas {PRIORITY_META[selectedPriority].shortLabel}
                  </span>
                )}
                <span className="text-slate-400 font-mono-tabular">({filteredRows.length} hasil)</span>
              </div>
            )}

            {/* Data Table */}
            {filteredRows.length === 0 ? (
              <div className="p-10 text-center space-y-1.5">
                <p className="text-sm font-semibold text-slate-700">
                  Tidak ada laporan yang cocok
                </p>
                <p className="text-xs text-slate-500">
                  Coba ubah kata kunci pencarian atau reset filter.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-[0.7rem] font-semibold text-slate-500">
                      <th className="py-2.5 px-4 whitespace-nowrap">Assy · CCT · WP</th>
                      <th className="py-2.5 px-3 whitespace-nowrap">Kategori</th>
                      <th className="py-2.5 px-3 min-w-[260px]">Keluhan &amp; Solusi</th>
                      <th className="py-2.5 px-3 whitespace-nowrap">PIC</th>
                      <th className="py-2.5 px-3 whitespace-nowrap">Status</th>
                      <th className="py-2.5 px-3 whitespace-nowrap text-right">Waktu</th>
                      <th className="py-2.5 px-4 whitespace-nowrap text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs">
                    {filteredRows.map((ticket) => {
                      const pMeta = PRIORITY_META[ticket.priority];
                      const primaryTag = ticket.tags[0] || FALLBACK_TAG;
                      const isSolved = ticket.status === 'solved';
                      const aging = formatAgingDuration(ticket.reportedAtMs, nowMs);

                      return (
                        <tr
                          key={ticket.id}
                          onClick={() => onOpenTicket(ticket.id)}
                          className="cursor-pointer transition-colors align-top bg-white hover:bg-slate-50"
                        >
                          <td className="py-3 px-4 whitespace-nowrap">
                            <div className="font-mono-tabular font-semibold text-slate-900">
                              {ticket.assyNo}
                            </div>
                            <div className="font-mono-tabular text-[0.7rem] text-slate-500 mt-0.5">
                              {ticket.cctNo}
                              {ticket.wpNo ? ` · WP ${ticket.wpNo}` : ''}
                              {ticket.priority !== 'normal' && (
                                <span className={`ml-1.5 font-semibold ${pMeta.textClass}`}>
                                  · {pMeta.shortLabel}
                                </span>
                              )}
                            </div>
                          </td>

                          <td className="py-3 px-3 max-w-[160px]">
                            <div className="font-medium text-slate-800 truncate">{primaryTag}</div>
                            {ticket.tags.length > 1 && (
                              <div className="text-[0.68rem] text-slate-400 font-mono-tabular mt-0.5">
                                +{ticket.tags.length - 1} lain
                              </div>
                            )}
                          </td>

                          <td className="py-3 px-3 max-w-[400px] space-y-1">
                            <p className="text-slate-800 line-clamp-1 font-medium">
                              {ticket.rawText}
                            </p>
                            {ticket.engSolution ? (
                              <p className="text-emerald-700 line-clamp-1 inline-flex items-center gap-1 max-w-full">
                                <CheckCircle2 className="w-3 h-3 text-emerald-600 shrink-0" />
                                <span className="truncate">{ticket.engSolution}</span>
                              </p>
                            ) : ticket.revisionNote ? (
                              <p className="text-amber-700 line-clamp-1 text-[0.72rem]">
                                Info diminta: {ticket.revisionNote}
                              </p>
                            ) : (
                              <p className="text-slate-400 text-[0.72rem]">
                                Menunggu solusi Engineering
                              </p>
                            )}
                          </td>

                          <td className="py-3 px-3 whitespace-nowrap text-slate-600">
                            <div className="font-medium text-slate-800">{ticket.prodPic}</div>
                            {ticket.engPic && (
                              <div className="text-[0.68rem] text-slate-500 mt-0.5">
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
                            <div className="text-slate-700 font-medium">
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
                                        ? 'text-red-600 font-semibold'
                                        : aging.severity === 'warning'
                                          ? 'text-amber-700 font-medium'
                                          : 'text-slate-500'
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
                              className="px-2.5 py-1 text-xs font-semibold text-blue-700 bg-white border border-slate-200 rounded-md hover:bg-blue-50 hover:border-blue-300 cursor-pointer inline-flex items-center gap-1 transition-colors"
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
    </div>
  );
}
