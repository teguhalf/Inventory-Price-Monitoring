import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Pencil,
  TrendingUp,
  TrendingDown,
  Minus,
  Clock,
  User as UserIcon,
  FileText,
  AlertCircle,
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { fetchItemById } from '../services/inventoryService';
import { fetchPriceHistoryByItem } from '../services/priceHistoryService';
import type { InventoryItem, PriceHistory } from '../types/database';
import {
  calculatePriceChangePercent,
  formatDateID,
  formatPriceChangePercent,
  formatRupiah,
  formatShortDateID,
} from '../utils/formatters';
import { ItemThumbnail } from '../components/inventory/ItemThumbnail';
import { ItemFormModal } from '../components/inventory/ItemFormModal';

export function ItemDetail() {
  const { id } = useParams<{ id: string }>();
  const { isAdmin } = useAuth();
  const { resolvedTheme } = useTheme();

  const [item, setItem] = useState<InventoryItem | null>(null);
  const [history, setHistory] = useState<PriceHistory[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [editOpen, setEditOpen] = useState(false);

  const loadDetail = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setError(null);
    try {
      const [itemData, historyData] = await Promise.all([
        fetchItemById(id),
        fetchPriceHistoryByItem(id),
      ]);
      setItem(itemData);
      setHistory(historyData);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat detail barang.');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadDetail();
  }, [loadDetail]);

  if (loading) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="h-6 w-36 rounded bg-slate-200 dark:bg-slate-800" />
        <div className="h-56 rounded-2xl bg-slate-200 dark:bg-slate-800" />
        <div className="h-64 rounded-2xl bg-slate-200 dark:bg-slate-800" />
      </div>
    );
  }

  if (error || !item) {
    return (
      <div className="rounded-2xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/30 p-8 text-center">
        <AlertCircle className="mx-auto h-10 w-10 text-rose-500" />
        <h3 className="mt-3 text-base font-semibold text-slate-900 dark:text-slate-100">
          {error ? 'Terjadi Kesalahan' : 'Barang Tidak Ditemukan'}
        </h3>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          {error || 'Barang mungkin telah dinonaktifkan atau tidak tersedia.'}
        </p>
        <Link
          to="/inventory"
          className="mt-4 inline-flex items-center gap-2 rounded-xl bg-slate-900 dark:bg-slate-100 px-4 py-2 text-sm font-medium text-white dark:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" />
          Kembali ke Data Barang
        </Link>
      </div>
    );
  }

  const chartData = [...history]
    .reverse()
    .map((h) => ({
      date: formatShortDateID(h.changed_at),
      price: Number(h.new_price),
    }));

  const isDark = resolvedTheme === 'dark';

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/inventory"
          className="inline-flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3.5 py-2 text-sm font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
        >
          <ArrowLeft className="h-4 w-4" />
          Kembali ke Data Barang
        </Link>

        {isAdmin && item.is_active && (
          <button
            type="button"
            onClick={() => setEditOpen(true)}
            className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 transition-colors cursor-pointer"
          >
            <Pencil className="h-4 w-4" />
            Edit / Ubah Harga
          </button>
        )}
      </div>

      {/* Item Overview Card */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-xs">
        <div className="flex flex-col md:flex-row gap-6">
          <ItemThumbnail photoPath={item.photo_path} alt={item.item_name} size="lg" />

          <div className="flex-1 min-w-0 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <span className="rounded-lg bg-slate-100 dark:bg-slate-800 px-2.5 py-1 font-mono text-xs font-semibold text-slate-700 dark:text-slate-300">
                    {item.item_code}
                  </span>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                      item.is_active
                        ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                        : 'bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                    }`}
                  >
                    {item.is_active ? 'Aktif' : 'Nonaktif'}
                  </span>
                </div>
                <h1 className="mt-2 text-2xl font-bold text-slate-900 dark:text-slate-100">
                  {item.item_name}
                </h1>
              </div>

              <div className="text-left md:text-right">
                <p className="text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Harga Terkini
                </p>
                <p className="mt-0.5 text-2xl sm:text-3xl font-bold tabular-nums text-indigo-600 dark:text-indigo-400">
                  {formatRupiah(item.current_price)}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 border-t border-slate-100 dark:border-slate-800 pt-4 text-sm">
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">Kategori</p>
                <p className="mt-0.5 font-medium text-slate-900 dark:text-slate-100">
                  {item.category || '-'}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">Satuan</p>
                <p className="mt-0.5 font-medium text-slate-900 dark:text-slate-100">
                  {item.unit || '-'}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">Terakhir Diperbarui</p>
                <p className="mt-0.5 font-medium text-slate-900 dark:text-slate-100">
                  {formatDateID(item.updated_at, true)}
                </p>
              </div>
            </div>

            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">Spesifikasi</p>
              <p className="mt-1 text-sm text-slate-700 dark:text-slate-300 whitespace-pre-line">
                {item.specification || 'Tidak ada spesifikasi tambahan.'}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Price Chart for this Item */}
      {chartData.length >= 2 && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-xs">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 mb-4">
            Grafik Pergerakan Harga Barang
          </h2>
          <div className="h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartData} margin={{ top: 8, right: 12, left: 12, bottom: 0 }}>
                <defs>
                  <linearGradient id="itemPriceGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#4f46e5" stopOpacity={0.28} />
                    <stop offset="95%" stopColor="#4f46e5" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke={isDark ? '#1e293b' : '#e2e8f0'} />
                <XAxis
                  dataKey="date"
                  tick={{ fontSize: 12, fill: isDark ? '#94a3b8' : '#64748b' }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fontSize: 11, fill: isDark ? '#94a3b8' : '#64748b' }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v) => `Rp${(Number(v) / 1000).toLocaleString('id-ID')}rb`}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: isDark ? '#0f172a' : '#ffffff',
                    borderColor: isDark ? '#1e293b' : '#e2e8f0',
                    borderRadius: '12px',
                    fontSize: '12px',
                  }}
                  formatter={(value) => [formatRupiah(Number(value)), 'Harga']}
                />
                <Area
                  type="monotone"
                  dataKey="price"
                  stroke="#4f46e5"
                  strokeWidth={2.5}
                  fillOpacity={1}
                  fill="url(#itemPriceGrad)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* Immutable Price History Timeline */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-xs">
        <div className="flex items-center justify-between mb-5">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Histori Perubahan Harga
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Catatan audit bersifat permanen dan tidak dapat diubah atau dihapus.
            </p>
          </div>
          <span className="rounded-full bg-slate-100 dark:bg-slate-800 px-3 py-1 text-xs font-medium text-slate-600 dark:text-slate-300">
            {history.length} Entri
          </span>
        </div>

        {history.length === 0 ? (
          <p className="text-sm text-slate-500 dark:text-slate-400 py-6 text-center">
            Belum ada histori harga tercatat.
          </p>
        ) : (
          <div className="space-y-4">
            {history.map((entry) => {
              const pct =
                entry.change_type === 'update'
                  ? calculatePriceChangePercent(entry.old_price, entry.new_price)
                  : null;
              const isIncrease = pct !== null && pct > 0;
              const isDecrease = pct !== null && pct < 0;

              return (
                <div
                  key={entry.id}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                          entry.change_type === 'initial'
                            ? 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                            : isIncrease
                              ? 'bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                              : isDecrease
                                ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                                : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                        }`}
                      >
                        {entry.change_type === 'initial' ? (
                          'Harga Awal'
                        ) : (
                          <>
                            {isIncrease && <TrendingUp className="h-3.5 w-3.5" />}
                            {isDecrease && <TrendingDown className="h-3.5 w-3.5" />}
                            {!isIncrease && !isDecrease && <Minus className="h-3.5 w-3.5" />}
                            {formatPriceChangePercent(entry.old_price, entry.new_price)}
                          </>
                        )}
                      </span>

                      <span className="inline-flex items-center gap-1 text-xs text-slate-500 dark:text-slate-400">
                        <Clock className="h-3.5 w-3.5" />
                        {formatDateID(entry.changed_at, true)}
                      </span>

                      <span className="inline-flex items-center gap-1 text-xs text-slate-500 dark:text-slate-400">
                        <UserIcon className="h-3.5 w-3.5" />
                        {entry.profiles?.full_name || entry.profiles?.email || 'Admin'}
                      </span>
                    </div>

                    {entry.change_note && (
                      <p className="flex items-start gap-1.5 text-sm text-slate-700 dark:text-slate-300">
                        <FileText className="h-4 w-4 text-slate-400 shrink-0 mt-0.5" />
                        <span>{entry.change_note}</span>
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-3 shrink-0 tabular-nums">
                    {entry.old_price !== null && (
                      <>
                        <div className="text-right">
                          <p className="text-[11px] text-slate-400">Harga Lama</p>
                          <p className="text-sm font-medium text-slate-500 dark:text-slate-400 line-through">
                            {formatRupiah(entry.old_price)}
                          </p>
                        </div>
                        <span className="text-slate-400">→</span>
                      </>
                    )}
                    <div className="text-right">
                      <p className="text-[11px] text-slate-400">Harga Baru</p>
                      <p className="text-base font-bold text-slate-900 dark:text-slate-100">
                        {formatRupiah(entry.new_price)}
                      </p>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <ItemFormModal
        open={editOpen}
        editingItem={item}
        onClose={() => setEditOpen(false)}
        onSaved={loadDetail}
      />
    </div>
  );
}
