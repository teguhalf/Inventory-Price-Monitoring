import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'motion/react';
import {
  Package,
  Activity,
  TrendingUp,
  TrendingDown,
  Percent,
  Calendar,
  AlertCircle,
  RefreshCw,
  BarChart2,
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Cell,
} from 'recharts';
import { supabase } from '../services/supabase';
import { fetchPriceHistoryInRange } from '../services/priceHistoryService';
import { useTheme } from '../context/ThemeContext';
import type { PriceHistory } from '../types/database';
import {
  calculatePriceChangePercent,
  formatPriceChangePercent,
  formatRupiah,
  formatShortDateID,
} from '../utils/formatters';
import { AnimatedTitle } from '../components/common/AnimatedTitle';

type PeriodPreset = '7d' | '30d' | '3m' | '6m' | '12m' | 'custom';

const PRESETS: { id: PeriodPreset; label: string }[] = [
  { id: '7d', label: '7 Hari' },
  { id: '30d', label: '30 Hari' },
  { id: '3m', label: '3 Bulan' },
  { id: '6m', label: '6 Bulan' },
  { id: '12m', label: '12 Bulan' },
  { id: 'custom', label: 'Custom' },
];

function getRangeForPreset(preset: PeriodPreset, customStart: string, customEnd: string) {
  const now = new Date();
  const end = new Date(now);
  end.setHours(23, 59, 59, 999);

  if (preset === 'custom' && customStart && customEnd) {
    const s = new Date(customStart);
    s.setHours(0, 0, 0, 0);
    const e = new Date(customEnd);
    e.setHours(23, 59, 59, 999);
    return { startIso: s.toISOString(), endIso: e.toISOString() };
  }

  const start = new Date(now);
  if (preset === '7d') start.setDate(start.getDate() - 7);
  else if (preset === '30d') start.setDate(start.getDate() - 30);
  else if (preset === '3m') start.setMonth(start.getMonth() - 3);
  else if (preset === '6m') start.setMonth(start.getMonth() - 6);
  else start.setMonth(start.getMonth() - 12);

  start.setHours(0, 0, 0, 0);
  return { startIso: start.toISOString(), endIso: end.toISOString() };
}

export function Dashboard() {
  const { resolvedTheme } = useTheme();
  const isDark = resolvedTheme === 'dark';

  const [preset, setPreset] = useState<PeriodPreset>('30d');
  const [customStart, setCustomStart] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() - 30);
    return d.toISOString().slice(0, 10);
  });
  const [customEnd, setCustomEnd] = useState(() => new Date().toISOString().slice(0, 10));

  const [activeItemsCount, setActiveItemsCount] = useState(0);
  const [monthlyChangesCount, setMonthlyChangesCount] = useState(0);
  const [history, setHistory] = useState<PriceHistory[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const { startIso, endIso } = getRangeForPreset(preset, customStart, customEnd);
      const monthStart = new Date();
      monthStart.setDate(1);
      monthStart.setHours(0, 0, 0, 0);

      const [itemsRes, monthRes, rangeHistory] = await Promise.all([
        supabase.from('items').select('*', { count: 'exact', head: true }).eq('is_active', true),
        supabase
          .from('price_history')
          .select('*', { count: 'exact', head: true })
          .eq('change_type', 'update')
          .gte('changed_at', monthStart.toISOString()),
        fetchPriceHistoryInRange(startIso, endIso),
      ]);

      if (itemsRes.error) throw new Error(itemsRes.error.message);
      if (monthRes.error) throw new Error(monthRes.error.message);

      setActiveItemsCount(itemsRes.count ?? 0);
      setMonthlyChangesCount(monthRes.count ?? 0);
      setHistory(rangeHistory);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat data dashboard.');
    } finally {
      setLoading(false);
    }
  }, [preset, customStart, customEnd]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const metrics = useMemo(() => {
    let increases = 0;
    let decreases = 0;
    const validPercentages: number[] = [];

    const trendMap = new Map<string, number>();
    const categoryMap = new Map<string, number>();

    for (const row of history) {
      const oldP = row.old_price ?? 0;
      const newP = Number(row.new_price);
      if (newP > oldP) increases += 1;
      else if (newP < oldP) decreases += 1;

      const pct = calculatePriceChangePercent(row.old_price, newP);
      if (pct !== null) validPercentages.push(pct);

      const dateKey = formatShortDateID(row.changed_at);
      trendMap.set(dateKey, (trendMap.get(dateKey) ?? 0) + 1);

      const cat = row.items?.category || 'Tanpa Kategori';
      categoryMap.set(cat, (categoryMap.get(cat) ?? 0) + 1);
    }

    const avgPct =
      validPercentages.length > 0
        ? validPercentages.reduce((acc, v) => acc + v, 0) / validPercentages.length
        : null;

    const trendData = Array.from(trendMap.entries())
      .map(([date, count]) => ({ date, count }))
      .reverse();

    const comparisonData = [
      { name: 'Kenaikan', total: increases, color: '#e11d48' },
      { name: 'Penurunan', total: decreases, color: '#10b981' },
    ];

    const categoryData = Array.from(categoryMap.entries())
      .map(([category, count]) => ({ category, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 7);

    return {
      increases,
      decreases,
      avgPct,
      trendData,
      comparisonData,
      categoryData,
    };
  }, [history]);

  const avgPctFormatted = useMemo(() => {
    if (metrics.avgPct === null) return 'N/A';
    const abs = new Intl.NumberFormat('id-ID', {
      minimumFractionDigits: 1,
      maximumFractionDigits: 2,
    }).format(Math.abs(metrics.avgPct));
    if (metrics.avgPct > 0) return `+${abs}%`;
    if (metrics.avgPct < 0) return `-${abs}%`;
    return '0,0%';
  }, [metrics.avgPct]);

  return (
    <div className="space-y-6">
      {/* Header + Period Filter */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <AnimatedTitle
            text="Dashboard Monitoring Harga"
            className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100"
          />
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Ringkasan pergerakan harga barang inventaris berdasarkan data aktual database.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex flex-wrap items-center rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-1 gap-0.5">
            {PRESETS.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setPreset(p.id)}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-all cursor-pointer ${
                  preset === p.id
                    ? 'bg-indigo-600 text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          {preset === 'custom' && (
            <div className="flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-1.5">
              <Calendar className="h-4 w-4 text-slate-400 shrink-0" />
              <input
                type="date"
                value={customStart}
                onChange={(e) => setCustomStart(e.target.value)}
                className="bg-transparent text-xs text-slate-700 dark:text-slate-200 focus:outline-none"
                aria-label="Tanggal mulai"
              />
              <span className="text-xs text-slate-400">–</span>
              <input
                type="date"
                value={customEnd}
                onChange={(e) => setCustomEnd(e.target.value)}
                className="bg-transparent text-xs text-slate-700 dark:text-slate-200 focus:outline-none"
                aria-label="Tanggal akhir"
              />
            </div>
          )}
        </div>
      </div>

      {/* Loading State */}
      {loading && (
        <div className="space-y-6 animate-pulse">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            {[1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="h-28 rounded-2xl bg-slate-200 dark:bg-slate-800" />
            ))}
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="h-72 rounded-2xl bg-slate-200 dark:bg-slate-800" />
            <div className="h-72 rounded-2xl bg-slate-200 dark:bg-slate-800" />
          </div>
        </div>
      )}

      {/* Error State */}
      {!loading && error && (
        <div className="rounded-2xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/30 p-8 text-center">
          <AlertCircle className="mx-auto h-10 w-10 text-rose-500" />
          <h3 className="mt-3 text-base font-semibold text-slate-900 dark:text-slate-100">
            Gagal Memuat Dashboard
          </h3>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{error}</p>
          <button
            type="button"
            onClick={loadDashboard}
            className="mt-4 inline-flex items-center gap-2 rounded-xl bg-slate-900 dark:bg-slate-100 px-4 py-2 text-sm font-medium text-white dark:text-slate-900 cursor-pointer"
          >
            <RefreshCw className="h-4 w-4" />
            Muat Ulang
          </button>
        </div>
      )}

      {/* Actual Dashboard Content */}
      {!loading && !error && (
        <>
          {/* 5 KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            <motion.div
              whileHover={{ y: -2 }}
              className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Total Barang Aktif
                </span>
                <div className="rounded-lg bg-indigo-50 dark:bg-indigo-950/60 p-2 text-indigo-600 dark:text-indigo-400">
                  <Package className="h-4 w-4" />
                </div>
              </div>
              <p className="mt-3 text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-100">
                {activeItemsCount}
              </p>
            </motion.div>

            <motion.div
              whileHover={{ y: -2 }}
              className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Perubahan Bulan Ini
                </span>
                <div className="rounded-lg bg-blue-50 dark:bg-blue-950/60 p-2 text-blue-600 dark:text-blue-400">
                  <Activity className="h-4 w-4" />
                </div>
              </div>
              <p className="mt-3 text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-100">
                {monthlyChangesCount}
              </p>
            </motion.div>

            <motion.div
              whileHover={{ y: -2 }}
              className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Total Kenaikan Harga
                </span>
                <div className="rounded-lg bg-rose-50 dark:bg-rose-950/60 p-2 text-rose-600 dark:text-rose-400">
                  <TrendingUp className="h-4 w-4" />
                </div>
              </div>
              <p className="mt-3 text-2xl font-bold tabular-nums text-rose-600 dark:text-rose-400">
                {metrics.increases}
              </p>
            </motion.div>

            <motion.div
              whileHover={{ y: -2 }}
              className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Total Penurunan Harga
                </span>
                <div className="rounded-lg bg-emerald-50 dark:bg-emerald-950/60 p-2 text-emerald-600 dark:text-emerald-400">
                  <TrendingDown className="h-4 w-4" />
                </div>
              </div>
              <p className="mt-3 text-2xl font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                {metrics.decreases}
              </p>
            </motion.div>

            <motion.div
              whileHover={{ y: -2 }}
              className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Rata-rata Perubahan
                </span>
                <div className="rounded-lg bg-amber-50 dark:bg-amber-950/60 p-2 text-amber-600 dark:text-amber-400">
                  <Percent className="h-4 w-4" />
                </div>
              </div>
              <p className="mt-3 text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-100">
                {avgPctFormatted}
              </p>
            </motion.div>
          </div>

          {/* Empty state for selected period */}
          {history.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-12 text-center">
              <BarChart2 className="mx-auto h-12 w-12 text-slate-400" />
              <h3 className="mt-3 text-base font-semibold text-slate-900 dark:text-slate-100">
                Belum Ada Perubahan Harga pada Periode Ini
              </h3>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                Grafik dan daftar perubahan harga terbaru akan muncul otomatis setelah Admin memperbarui harga barang.
              </p>
            </div>
          ) : (
            <>
              {/* Charts Grid */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* 1. Price Change Trend */}
                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-xs">
                  <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100 mb-4">
                    Price Change Trend
                  </h3>
                  <div className="h-64 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={metrics.trendData} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                        <defs>
                          <linearGradient id="trendGrad" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#4f46e5" stopOpacity={0.3} />
                            <stop offset="95%" stopColor="#4f46e5" stopOpacity={0} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" stroke={isDark ? '#1e293b' : '#e2e8f0'} />
                        <XAxis
                          dataKey="date"
                          tick={{ fontSize: 11, fill: isDark ? '#94a3b8' : '#64748b' }}
                          axisLine={false}
                          tickLine={false}
                        />
                        <YAxis
                          allowDecimals={false}
                          tick={{ fontSize: 11, fill: isDark ? '#94a3b8' : '#64748b' }}
                          axisLine={false}
                          tickLine={false}
                        />
                        <Tooltip
                          contentStyle={{
                            backgroundColor: isDark ? '#0f172a' : '#ffffff',
                            borderColor: isDark ? '#1e293b' : '#e2e8f0',
                            borderRadius: '12px',
                            fontSize: '12px',
                          }}
                          formatter={(v) => [v, 'Jumlah Perubahan']}
                        />
                        <Area
                          type="monotone"
                          dataKey="count"
                          stroke="#4f46e5"
                          strokeWidth={2.5}
                          fill="url(#trendGrad)"
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                {/* 2. Price Increase vs Decrease */}
                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-xs">
                  <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100 mb-4">
                    Price Increase vs Decrease
                  </h3>
                  <div className="h-64 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={metrics.comparisonData} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke={isDark ? '#1e293b' : '#e2e8f0'} />
                        <XAxis
                          dataKey="name"
                          tick={{ fontSize: 12, fill: isDark ? '#94a3b8' : '#64748b' }}
                          axisLine={false}
                          tickLine={false}
                        />
                        <YAxis
                          allowDecimals={false}
                          tick={{ fontSize: 11, fill: isDark ? '#94a3b8' : '#64748b' }}
                          axisLine={false}
                          tickLine={false}
                        />
                        <Tooltip
                          contentStyle={{
                            backgroundColor: isDark ? '#0f172a' : '#ffffff',
                            borderColor: isDark ? '#1e293b' : '#e2e8f0',
                            borderRadius: '12px',
                            fontSize: '12px',
                          }}
                          formatter={(v) => [v, 'Kejadian']}
                        />
                        <Bar dataKey="total" radius={[10, 10, 0, 0]} maxBarSize={72}>
                          {metrics.comparisonData.map((entry) => (
                            <Cell key={entry.name} fill={entry.color} />
                          ))}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </div>

              {/* 3. Price Change by Category */}
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-xs">
                <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100 mb-4">
                  Price Change by Category
                </h3>
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={metrics.categoryData} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke={isDark ? '#1e293b' : '#e2e8f0'} />
                      <XAxis
                        dataKey="category"
                        tick={{ fontSize: 12, fill: isDark ? '#94a3b8' : '#64748b' }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <YAxis
                        allowDecimals={false}
                        tick={{ fontSize: 11, fill: isDark ? '#94a3b8' : '#64748b' }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: isDark ? '#0f172a' : '#ffffff',
                          borderColor: isDark ? '#1e293b' : '#e2e8f0',
                          borderRadius: '12px',
                          fontSize: '12px',
                        }}
                        formatter={(v) => [v, 'Perubahan Harga']}
                      />
                      <Bar dataKey="count" fill="#6366f1" radius={[8, 8, 0, 0]} maxBarSize={56} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* 4. Recent Price Changes Table */}
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs overflow-hidden">
                <div className="border-b border-slate-200 dark:border-slate-800 px-6 py-4">
                  <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                    Recent Price Changes
                  </h3>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/50 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        <th className="py-3 px-4">Nama Barang</th>
                        <th className="py-3 px-4 text-right">Harga Lama</th>
                        <th className="py-3 px-4 text-right">Harga Baru</th>
                        <th className="py-3 px-4 text-right">Perubahan</th>
                        <th className="py-3 px-4">Tanggal</th>
                        <th className="py-3 px-4">Admin</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                      {history.slice(0, 15).map((row) => {
                        const pct = calculatePriceChangePercent(row.old_price, row.new_price);
                        const isUp = pct !== null && pct > 0;
                        const isDown = pct !== null && pct < 0;

                        return (
                          <tr
                            key={row.id}
                            className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                          >
                            <td className="py-3 px-4 font-medium text-slate-900 dark:text-slate-100">
                              <Link
                                to={`/inventory/${row.item_id}`}
                                className="hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors"
                              >
                                {row.items?.item_name || 'Barang'}
                              </Link>
                            </td>
                            <td className="py-3 px-4 text-right tabular-nums text-slate-500 dark:text-slate-400">
                              {formatRupiah(row.old_price)}
                            </td>
                            <td className="py-3 px-4 text-right tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                              {formatRupiah(row.new_price)}
                            </td>
                            <td className="py-3 px-4 text-right tabular-nums">
                              <span
                                className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                                  isUp
                                    ? 'bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                                    : isDown
                                      ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                                      : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                                }`}
                              >
                                {formatPriceChangePercent(row.old_price, row.new_price)}
                              </span>
                            </td>
                            <td className="py-3 px-4 text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
                              {formatShortDateID(row.changed_at)}
                            </td>
                            <td className="py-3 px-4 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                              {row.profiles?.full_name || row.profiles?.email || 'Admin'}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
}
