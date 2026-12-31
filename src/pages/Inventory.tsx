import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Header } from '../components/layout/Header';
import {
  Plus,
  Pencil,
  Trash2,
  Eye,
  PackageX,
  AlertCircle,
  RefreshCw,
  RotateCcw,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useSearch } from '../context/SearchContext';
import { useToast } from '../context/ToastContext';
import { useDebounce } from '../hooks/useDebounce';
import {
  fetchItems,
  hardDeleteItem,
  reactivateItem,
  softDeleteItem,
} from '../services/inventoryService';
import type { InventoryItem } from '../types/database';
import { formatRupiah, formatShortDateID } from '../utils/formatters';
import { ItemThumbnail } from '../components/inventory/ItemThumbnail';
import { ItemFormModal } from '../components/inventory/ItemFormModal';
import { DeleteConfirmModal } from '../components/inventory/DeleteConfirmModal';
import { ReactivateConfirmModal } from '../components/inventory/ReactivateConfirmModal';
import { HardDeleteConfirmModal } from '../components/inventory/HardDeleteConfirmModal';

type StatusFilter = 'active' | 'inactive';

export function Inventory() {
  const { isAdmin } = useAuth();
  const { inventorySearch } = useSearch();
  const debouncedSearch = useDebounce(inventorySearch, 350);
  const toast = useToast();

  const [statusFilter, setStatusFilter] = useState<StatusFilter>('active');
  const [items, setItems] = useState<InventoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [formOpen, setFormOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<InventoryItem | null>(null);
  const [deletingItem, setDeletingItem] = useState<InventoryItem | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [reactivatingItem, setReactivatingItem] = useState<InventoryItem | null>(null);
  const [reactivating, setReactivating] = useState(false);
  const [hardDeletingItem, setHardDeletingItem] = useState<InventoryItem | null>(null);
  const [hardDeleting, setHardDeleting] = useState(false);

  const loadItems = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchItems(statusFilter, debouncedSearch);
      setItems(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat data barang.');
    } finally {
      setLoading(false);
    }
  }, [statusFilter, debouncedSearch]);

  useEffect(() => {
    loadItems();
  }, [loadItems]);

  const handleConfirmDelete = async () => {
    if (!deletingItem) return;
    setDeleting(true);
    try {
      await softDeleteItem(deletingItem.id);
      toast.success('Barang dinonaktifkan', `${deletingItem.item_name} telah dipindahkan ke daftar nonaktif.`);
      setDeletingItem(null);
      loadItems();
    } catch (err) {
      toast.error('Gagal menonaktifkan barang', err instanceof Error ? err.message : 'Terjadi kesalahan.');
    } finally {
      setDeleting(false);
    }
  };

  const handleConfirmReactivate = async () => {
    if (!reactivatingItem) return;
    setReactivating(true);
    try {
      await reactivateItem(reactivatingItem.id);
      toast.success('Barang diaktifkan kembali', `${reactivatingItem.item_name} kini aktif kembali.`);
      setReactivatingItem(null);
      loadItems();
    } catch (err) {
      toast.error('Gagal mengaktifkan barang', err instanceof Error ? err.message : 'Terjadi kesalahan.');
    } finally {
      setReactivating(false);
    }
  };

  const handleConfirmHardDelete = async () => {
    if (!hardDeletingItem) return;
    setHardDeleting(true);
    try {
      await hardDeleteItem(hardDeletingItem.id);
      toast.success(
        'Barang dihapus permanen',
        `${hardDeletingItem.item_name} dan seluruh histori perubahan harganya telah dihapus.`
      );
      setHardDeletingItem(null);
      loadItems();
    } catch (err) {
      toast.error('Gagal menghapus permanen', err instanceof Error ? err.message : 'Terjadi kesalahan.');
    } finally {
      setHardDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-center sm:gap-5">
          <div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-center sm:gap-5">
            <div className="min-w-0">
              <h1 className="text-3xl sm:text-4xl font-bold text-slate-900 dark:text-slate-100">
                Data Barang Inventaris
              </h1>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                {statusFilter === 'active'
                  ? 'Daftar barang aktif perusahaan beserta harga terkini yang tercatat.'
                  : 'Daftar barang nonaktif. Admin dapat mengaktifkan kembali atau menghapus permanen.'}
              </p>
            </div>
            <div className="w-full min-w-0 sm:w-64 lg:w-80">
              <Header />
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {/* Status Filter: Aktif / Nonaktif (Default: Aktif) */}
          <div className="inline-flex items-center rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-1 gap-1">
            <button
              type="button"
              onClick={() => setStatusFilter('active')}
              className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-all cursor-pointer ${
                statusFilter === 'active'
                  ? 'bg-indigo-600 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              Barang Aktif
            </button>
            <button
              type="button"
              onClick={() => setStatusFilter('inactive')}
              className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-all cursor-pointer ${
                statusFilter === 'inactive'
                  ? 'bg-slate-800 dark:bg-slate-700 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              Barang Nonaktif
            </button>
          </div>

          {isAdmin && (
            <button
              type="button"
              onClick={() => {
                setEditingItem(null);
                setFormOpen(true);
              }}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-indigo-700 transition-colors cursor-pointer shrink-0"
            >
              <Plus className="h-4 w-4" />
              Tambah Barang
            </button>
          )}
        </div>
      </div>

      {/* Loading Skeleton */}
      {loading && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
          {[1, 2, 3, 4, 5].map((i) => (
            <div key={i} className="flex items-center gap-4 animate-pulse">
              <div className="h-11 w-11 rounded-xl bg-slate-200 dark:bg-slate-800" />
              <div className="flex-1 space-y-2">
                <div className="h-4 w-1/3 rounded bg-slate-200 dark:bg-slate-800" />
                <div className="h-3 w-1/4 rounded bg-slate-100 dark:bg-slate-800/60" />
              </div>
              <div className="h-4 w-24 rounded bg-slate-200 dark:bg-slate-800" />
            </div>
          ))}
        </div>
      )}

      {/* Error State */}
      {!loading && error && (
        <div className="rounded-2xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/30 p-8 text-center">
          <AlertCircle className="mx-auto h-10 w-10 text-rose-500" />
          <h3 className="mt-3 text-base font-semibold text-slate-900 dark:text-slate-100">
            Gagal Memuat Data Barang
          </h3>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{error}</p>
          <button
            type="button"
            onClick={loadItems}
            className="mt-4 inline-flex items-center gap-2 rounded-xl bg-slate-900 dark:bg-slate-100 px-4 py-2 text-sm font-medium text-white dark:text-slate-900 cursor-pointer"
          >
            <RefreshCw className="h-4 w-4" />
            Coba Lagi
          </button>
        </div>
      )}

      {/* Empty State */}
      {!loading && !error && items.length === 0 && (
        <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-12 text-center">
          <PackageX className="mx-auto h-12 w-12 text-slate-400" />
          <h3 className="mt-3 text-base font-semibold text-slate-900 dark:text-slate-100">
            {debouncedSearch
              ? 'Barang tidak ditemukan'
              : statusFilter === 'active'
                ? 'Belum ada data barang aktif'
                : 'Tidak ada barang nonaktif'}
          </h3>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            {debouncedSearch
              ? `Tidak ada barang ${statusFilter === 'active' ? 'aktif' : 'nonaktif'} yang cocok dengan "${debouncedSearch}".`
              : statusFilter === 'active'
                ? isAdmin
                  ? 'Mulai dengan menambahkan barang inventaris pertama Anda.'
                  : 'Belum ada barang inventaris yang tercatat di sistem.'
                : 'Barang yang dinonaktifkan akan muncul di sini.'}
          </p>
        </div>
      )}

      {/* Desktop Table */}
      {!loading && !error && items.length > 0 && (
        <>
          <div className="hidden md:block rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/50 text-xs font-semibold text-slate-500 dark:text-slate-400">
                    <th className="py-3.5 px-4">Foto</th>
                    <th className="py-3.5 px-4">Kode Barang</th>
                    <th className="py-3.5 px-4">Nama Barang</th>
                    <th className="py-3.5 px-4">Kategori</th>
                    <th className="py-3.5 px-4">Spesifikasi</th>
                    <th className="py-3.5 px-4">Satuan</th>
                    <th className="py-3.5 px-4 text-right">Harga Terkini</th>
                    <th className="py-3.5 px-4">Diperbarui</th>
                    <th className="py-3.5 px-4 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                  {items.map((item) => (
                    <tr
                      key={item.id}
                      className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                    >
                      <td className="py-3 px-4">
                        <ItemThumbnail photoPath={item.photo_path} alt={item.item_name} size="sm" />
                      </td>
                      <td className="py-3 px-4 font-mono text-xs font-medium text-slate-700 dark:text-slate-300 whitespace-nowrap">
                        {item.item_code}
                      </td>
                      <td className="py-3 px-4 font-medium text-slate-900 dark:text-slate-100">
                        <Link
                          to={`/inventory/${item.id}`}
                          className="hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors"
                        >
                          {item.item_name}
                        </Link>
                      </td>
                      <td className="py-3 px-4 text-slate-600 dark:text-slate-400 whitespace-nowrap">
                        {item.category || '-'}
                      </td>
                      <td className="py-3 px-4 text-slate-500 dark:text-slate-400 max-w-[200px] truncate">
                        {item.specification || '-'}
                      </td>
                      <td className="py-3 px-4 text-slate-600 dark:text-slate-400 whitespace-nowrap">
                        {item.unit || '-'}
                      </td>
                      <td className="py-3 px-4 text-right font-semibold tabular-nums text-slate-900 dark:text-slate-100 whitespace-nowrap">
                        {formatRupiah(item.current_price)}
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
                        {formatShortDateID(item.updated_at)}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <Link
                            to={`/inventory/${item.id}`}
                            title="Lihat Detail & Histori"
                            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-indigo-600 dark:hover:bg-slate-800 dark:hover:text-indigo-400 transition-colors"
                          >
                            <Eye className="h-4 w-4" />
                          </Link>
                          {isAdmin && statusFilter === 'active' && (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingItem(item);
                                  setFormOpen(true);
                                }}
                                title="Edit Barang / Ubah Harga"
                                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-amber-600 dark:hover:bg-slate-800 dark:hover:text-amber-400 transition-colors cursor-pointer"
                              >
                                <Pencil className="h-4 w-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeletingItem(item)}
                                title="Nonaktifkan Barang"
                                className="rounded-lg p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/50 dark:hover:text-rose-400 transition-colors cursor-pointer"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </>
                          )}
                          {isAdmin && statusFilter === 'inactive' && (
                            <>
                              <button
                                type="button"
                                onClick={() => setReactivatingItem(item)}
                                title="Aktifkan Kembali"
                                className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 px-2.5 py-1 text-xs font-semibold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-950/80 transition-colors cursor-pointer"
                              >
                                <RotateCcw className="h-3.5 w-3.5" />
                                Aktifkan
                              </button>
                              <button
                                type="button"
                                onClick={() => setHardDeletingItem(item)}
                                title="Hapus Permanen"
                                className="inline-flex items-center gap-1 rounded-lg bg-rose-50 dark:bg-rose-950/50 px-2.5 py-1 text-xs font-semibold text-rose-700 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-950/80 transition-colors cursor-pointer"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                                Hapus Permanen
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Mobile Card Layout */}
          <div className="grid grid-cols-1 gap-3 md:hidden">
            {items.map((item) => (
              <div
                key={item.id}
                className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-xs space-y-3"
              >
                <div className="flex items-start gap-3">
                  <ItemThumbnail photoPath={item.photo_path} alt={item.item_name} size="md" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs text-slate-500 dark:text-slate-400">
                        {item.item_code}
                      </span>
                      <span className="rounded-full bg-slate-100 dark:bg-slate-800 px-2 py-0.5 text-[11px] font-medium text-slate-600 dark:text-slate-300">
                        {item.category || 'Umum'}
                      </span>
                    </div>
                    <Link
                      to={`/inventory/${item.id}`}
                      className="mt-0.5 block truncate text-sm font-semibold text-slate-900 dark:text-slate-100"
                    >
                      {item.item_name}
                    </Link>
                    <p className="mt-1 text-base font-bold tabular-nums text-indigo-600 dark:text-indigo-400">
                      {formatRupiah(item.current_price)}
                      <span className="text-xs font-normal text-slate-500 dark:text-slate-400">
                        {' '}
                        / {item.unit || 'Unit'}
                      </span>
                    </p>
                  </div>
                </div>

                {item.specification && (
                  <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2">
                    {item.specification}
                  </p>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 dark:border-slate-800 pt-3">
                  <span className="text-[11px] text-slate-400">
                    Update: {formatShortDateID(item.updated_at)}
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Link
                      to={`/inventory/${item.id}`}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-slate-300"
                    >
                      <Eye className="h-3.5 w-3.5" />
                      Detail
                    </Link>
                    {isAdmin && statusFilter === 'active' && (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingItem(item);
                            setFormOpen(true);
                          }}
                          className="rounded-lg border border-slate-200 dark:border-slate-700 p-1.5 text-amber-600 dark:text-amber-400 cursor-pointer"
                          aria-label="Edit barang"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeletingItem(item)}
                          className="rounded-lg border border-rose-200 dark:border-rose-900 p-1.5 text-rose-600 dark:text-rose-400 cursor-pointer"
                          aria-label="Nonaktifkan barang"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </>
                    )}
                    {isAdmin && statusFilter === 'inactive' && (
                      <>
                        <button
                          type="button"
                          onClick={() => setReactivatingItem(item)}
                          className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 dark:border-emerald-900 bg-emerald-50/70 dark:bg-emerald-950/40 px-2.5 py-1 text-xs font-semibold text-emerald-700 dark:text-emerald-300 cursor-pointer"
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                          Aktifkan
                        </button>
                        <button
                          type="button"
                          onClick={() => setHardDeletingItem(item)}
                          className="inline-flex items-center gap-1 rounded-lg border border-rose-200 dark:border-rose-900 bg-rose-50/70 dark:bg-rose-950/40 px-2.5 py-1 text-xs font-semibold text-rose-700 dark:text-rose-300 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Hapus
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      <ItemFormModal
        open={formOpen}
        editingItem={editingItem}
        onClose={() => setFormOpen(false)}
        onSaved={loadItems}
      />

      <DeleteConfirmModal
        item={deletingItem}
        deleting={deleting}
        onCancel={() => setDeletingItem(null)}
        onConfirm={handleConfirmDelete}
      />

      <ReactivateConfirmModal
        item={reactivatingItem}
        processing={reactivating}
        onCancel={() => setReactivatingItem(null)}
        onConfirm={handleConfirmReactivate}
      />

      <HardDeleteConfirmModal
        item={hardDeletingItem}
        deleting={hardDeleting}
        onCancel={() => setHardDeletingItem(null)}
        onConfirm={handleConfirmHardDelete}
      />
    </div>
  );
}
