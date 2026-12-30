import { RotateCcw, Loader2 } from 'lucide-react';
import type { InventoryItem } from '../../types/database';

interface ReactivateConfirmModalProps {
  item: InventoryItem | null;
  processing: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

export function ReactivateConfirmModal({
  item,
  processing,
  onCancel,
  onConfirm,
}: ReactivateConfirmModalProps) {
  if (!item) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-2xl">
        <div className="flex items-start gap-4">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400">
            <RotateCcw className="h-5 w-5" />
          </div>
          <div>
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Aktifkan Kembali Barang?
            </h3>
            <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
              Barang <strong className="text-slate-900 dark:text-slate-200">{item.item_name}</strong> ({item.item_code}) akan diaktifkan kembali dan muncul di daftar barang aktif.
            </p>
          </div>
        </div>

        <div className="mt-6 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onCancel}
            disabled={processing}
            className="rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
          >
            Batal
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={processing}
            className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60 cursor-pointer"
          >
            {processing && <Loader2 className="h-4 w-4 animate-spin" />}
            Ya, Aktifkan
          </button>
        </div>
      </div>
    </div>
  );
}
