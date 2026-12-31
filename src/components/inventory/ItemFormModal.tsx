import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { X, Upload, Image as ImageIcon, Loader2, Trash2, Camera, RefreshCw } from 'lucide-react';
import type { InventoryItem } from '../../types/database';
import {
  createItem,
  deleteItemImage,
  generateUniqueItemCode,
  getSignedItemImageUrl,
  updateItemWithPriceChange,
  uploadItemImage,
  validateImageFile,
} from '../../services/inventoryService';
import { triggerProcessNotifications } from '../../services/notificationService';
import { useToast } from '../../context/ToastContext';
import { formatRupiah } from '../../utils/formatters';
import { ImageCropModal } from './ImageCropModal';
import { CameraCaptureModal } from './CameraCaptureModal';

const itemSchema = z.object({
  item_code: z.string().trim().min(1, 'Kode barang wajib diisi').max(50, 'Maksimal 50 karakter'),
  item_name: z.string().trim().min(1, 'Nama barang wajib diisi').max(150, 'Maksimal 150 karakter'),
  category: z.string().trim().min(1, 'Kategori wajib diisi').max(80, 'Maksimal 80 karakter'),
  specification: z.string().trim().max(500, 'Maksimal 500 karakter'),
  unit: z.string().trim().min(1, 'Satuan wajib diisi').max(30, 'Maksimal 30 karakter'),
  current_price: z
    .number({ message: 'Harga harus berupa angka' })
    .min(0, 'Harga tidak boleh negatif'),
  change_note: z.string().trim().max(500, 'Maksimal 500 karakter'),
});

type ItemFormValues = z.infer<typeof itemSchema>;

interface ItemFormModalProps {
  open: boolean;
  editingItem: InventoryItem | null;
  onClose: () => void;
  onSaved: () => void;
}

export function ItemFormModal({ open, editingItem, onClose, onSaved }: ItemFormModalProps) {
  const toast = useToast();
  const isEdit = Boolean(editingItem);

  const [submitting, setSubmitting] = useState(false);
  const [generatingCode, setGeneratingCode] = useState(false);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [rawImageSrc, setRawImageSrc] = useState<string | null>(null);
  const [croppedBlob, setCroppedBlob] = useState<Blob | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [removeExistingPhoto, setRemoveExistingPhoto] = useState(false);

  const {
    register,
    handleSubmit,
    watch,
    reset,
    setValue,
    setError,
    formState: { errors },
  } = useForm<ItemFormValues>({
    resolver: zodResolver(itemSchema),
    defaultValues: {
      item_code: '',
      item_name: '',
      category: '',
      specification: '',
      unit: '',
      current_price: 0,
      change_note: '',
    },
  });

  const watchedPrice = watch('current_price');
  const priceChanged = isEdit && editingItem ? Number(watchedPrice) !== Number(editingItem.current_price) : false;

  const handleGenerateCode = async () => {
    setGeneratingCode(true);
    try {
      const code = await generateUniqueItemCode();
      setValue('item_code', code, { shouldValidate: true });
    } finally {
      setGeneratingCode(false);
    }
  };

  useEffect(() => {
    if (!open) return;

    setCroppedBlob(null);
    setRawImageSrc(null);
    setCameraOpen(false);
    setRemoveExistingPhoto(false);

    if (editingItem) {
      reset({
        item_code: editingItem.item_code,
        item_name: editingItem.item_name,
        category: editingItem.category || '',
        specification: editingItem.specification || '',
        unit: editingItem.unit || 'Unit',
        current_price: Number(editingItem.current_price),
        change_note: '',
      });

      if (editingItem.photo_path) {
        getSignedItemImageUrl(editingItem.photo_path).then((url) => {
          setPreviewUrl(url);
        });
      } else {
        setPreviewUrl(null);
      }
    } else {
      reset({
        item_code: '',
        item_name: '',
        category: '',
        specification: '',
        unit: '',
        current_price: 0,
        change_note: '',
      });
      setPreviewUrl(null);
      setGeneratingCode(true);
      generateUniqueItemCode()
        .then((code) => {
          setValue('item_code', code, { shouldValidate: true });
        })
        .finally(() => setGeneratingCode(false));
    }
  }, [open, editingItem, reset, setValue]);

  if (!open) return null;

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const validationError = validateImageFile(file);
    if (validationError) {
      toast.error('File tidak valid', validationError);
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setRawImageSrc(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const onSubmit = async (values: ItemFormValues) => {
    setSubmitting(true);
    let newlyUploadedPath: string | null = null;

    try {
      let finalPhotoPath: string | null = editingItem?.photo_path ?? null;

      if (removeExistingPhoto && !croppedBlob) {
        finalPhotoPath = null;
      }

      // 1. Upload new photo FIRST if selected
      if (croppedBlob) {
        newlyUploadedPath = await uploadItemImage(croppedBlob);
        finalPhotoPath = newlyUploadedPath;
      }

      if (isEdit && editingItem) {
        const oldPhotoPath = editingItem.photo_path;

        // 2. Update database atomically via RPC
        const result = await updateItemWithPriceChange({
          item_id: editingItem.id,
          item_code: values.item_code,
          item_name: values.item_name,
          category: values.category,
          specification: values.specification ?? '',
          unit: values.unit,
          new_price: values.current_price,
          change_note: values.change_note ?? '',
          photo_path: finalPhotoPath,
        });

        // 3. Delete old photo ONLY after DB update succeeded
        if (oldPhotoPath && (newlyUploadedPath || removeExistingPhoto)) {
          await deleteItemImage(oldPhotoPath);
        }

        if (result.price_changed) {
          toast.success(
            'Harga barang diperbarui',
            'Histori harga dicatat dan antrean notifikasi Telegram & Email telah dibuat.'
          );
          // Trigger immediate processing (non-blocking for UX)
          triggerProcessNotifications().then((res) => {
            if (!res || res.failed) {
              toast.error(
                'Notifikasi belum terkirim',
                'Harga tersimpan. Periksa log Edge Function process-notifications.'
              );
            }
          });
        } else {
          toast.success('Data barang diperbarui', 'Informasi barang berhasil disimpan.');
        }
      } else {
        await createItem({
          item_code: values.item_code,
          item_name: values.item_name,
          category: values.category,
          specification: values.specification ?? '',
          unit: values.unit,
          current_price: values.current_price,
          photo_path: finalPhotoPath,
        });

        toast.success('Barang ditambahkan', 'Barang baru berhasil disimpan ke inventaris.');
      }

      onSaved();
      onClose();
    } catch (err) {
      // Rollback newly uploaded photo if DB write failed
      if (newlyUploadedPath) {
        await deleteItemImage(newlyUploadedPath);
      }
      const message = err instanceof Error ? err.message : 'Gagal menyimpan data barang.';
      if (message.toLowerCase().includes('unique') || message.toLowerCase().includes('duplicate')) {
        setError('item_code', { type: 'manual', message: 'Kode barang sudah digunakan.' });
      } else {
        toast.error('Gagal menyimpan', message);
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4 overflow-y-auto">
        <div className="w-full max-w-2xl rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl my-auto overflow-hidden">
          <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 px-6 py-4">
            <div>
              <h3 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                {isEdit ? 'Edit Data & Harga Barang' : 'Tambah Barang Baru'}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {isEdit
                  ? 'Perubahan harga akan otomatis tercatat di histori dan mengirim notifikasi.'
                  : 'Penambahan barang baru akan mencatat harga awal tanpa mengirim notifikasi.'}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              aria-label="Tutup modal"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <form onSubmit={handleSubmit(onSubmit)} className="p-6 space-y-5 max-h-[80vh] overflow-y-auto">
            {/* Photo Upload & Preview */}
            <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/50 p-4">
              <div className="h-24 w-24 shrink-0 overflow-hidden rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 flex items-center justify-center">
                {previewUrl ? (
                  <img
                    src={previewUrl}
                    alt="Preview foto barang"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <ImageIcon className="h-8 w-8 text-slate-300 dark:text-slate-600" />
                )}
              </div>

              <div className="flex-1 space-y-2">
                <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                  Foto Barang (Rasio 1:1, Maks 5 MB)
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Format JPEG, JPG, PNG, atau WebP. Akan dipotong 1:1 dan distandarisasi ke 1024×1024 px.
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <label className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer transition-colors">
                    <Upload className="h-3.5 w-3.5" />
                    {previewUrl ? 'Ganti Foto' : 'Pilih Foto'}
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={handleFileChange}
                      className="hidden"
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() => setCameraOpen(true)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 dark:border-indigo-800 bg-indigo-50/70 dark:bg-indigo-950/40 px-3 py-1.5 text-xs font-medium text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-950/70 cursor-pointer transition-colors"
                  >
                    <Camera className="h-3.5 w-3.5" />
                    Ambil Foto
                  </button>
                  {previewUrl && (
                    <button
                      type="button"
                      onClick={() => {
                        setCroppedBlob(null);
                        setPreviewUrl(null);
                        setRemoveExistingPhoto(true);
                      }}
                      className="inline-flex items-center gap-1 rounded-xl border border-rose-200 dark:border-rose-900 px-3 py-1.5 text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Hapus Foto
                    </button>
                  )}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Kode Barang <span className="text-rose-500">*</span>
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    placeholder="ABC12345"
                    {...register('item_code')}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2 text-sm font-mono uppercase text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                  />
                  {!isEdit && (
                    <button
                      type="button"
                      onClick={handleGenerateCode}
                      disabled={generatingCode}
                      title="Acak ulang kode barang"
                      className="shrink-0 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 p-2 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
                      aria-label="Acak ulang kode barang"
                    >
                      <RefreshCw className={`h-4 w-4 ${generatingCode ? 'animate-spin' : ''}`} />
                    </button>
                  )}
                </div>
                {errors.item_code && (
                  <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">
                    {errors.item_code.message}
                  </p>
                )}
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Nama Barang <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  placeholder="Plastik"
                  {...register('item_name')}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
                {errors.item_name && (
                  <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">
                    {errors.item_name.message}
                  </p>
                )}
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Kategori <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  placeholder="A/B/C"
                  {...register('category')}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
                {errors.category && (
                  <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">
                    {errors.category.message}
                  </p>
                )}
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Satuan <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  placeholder="Kg / Ons / Kuintal"
                  {...register('unit')}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
                {errors.unit && (
                  <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">
                    {errors.unit.message}
                  </p>
                )}
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
                Catatan
              </label>
              <textarea
                rows={2}
                placeholder="Tambahkan catatan tambahan terkait barang ini (opsional)"
                {...register('specification')}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
              {errors.specification && (
                <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">
                  {errors.specification.message}
                </p>
              )}
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                  Harga (IDR) <span className="text-rose-500">*</span>
                </label>
                {isEdit && editingItem && (
                  <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    Harga saat ini: {formatRupiah(editingItem.current_price)}
                  </span>
                )}
              </div>
              <input
                type="number"
                step="any"
                min={0}
                {...register('current_price', { valueAsNumber: true })}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2 text-sm font-mono tabular-nums text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
              {errors.current_price && (
                <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">
                  {errors.current_price.message}
                </p>
              )}
            </div>

            {priceChanged && (
              <div className="rounded-xl border border-indigo-200 dark:border-indigo-900 bg-indigo-50/70 dark:bg-indigo-950/30 p-4">
                <label className="block text-sm font-medium text-indigo-900 dark:text-indigo-200 mb-1">
                  Catatan Perubahan Harga <span className="text-xs font-normal text-slate-500">(Opsional)</span>
                </label>
                <input
                  type="text"
                  placeholder={editingItem && Number(watchedPrice) > Number(editingItem.current_price) ? "Kosongkan untuk catatan otomatis: harga naik dibandingkan harga sebelumnya." : editingItem && Number(watchedPrice) < Number(editingItem.current_price) ? "Kosongkan untuk catatan otomatis: harga turun dibandingkan harga sebelumnya." : "Contoh: Penyesuaian harga vendor Q1 2027"}
                  {...register('change_note')}
                  className="w-full rounded-xl border border-indigo-300 dark:border-indigo-800 bg-white dark:bg-slate-950 px-3.5 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
                {errors.change_note && (
                  <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">
                    {errors.change_note.message}
                  </p>
                )}
              </div>
            )}

            <div className="flex items-center justify-end gap-3 border-t border-slate-200 dark:border-slate-800 pt-4">
              <button
                type="button"
                onClick={onClose}
                disabled={submitting}
                className="rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2.5 text-sm font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60 cursor-pointer"
              >
                {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                {isEdit ? 'Simpan Perubahan' : 'Tambah Barang'}
              </button>
            </div>
          </form>
        </div>
      </div>

      {cameraOpen && (
        <CameraCaptureModal
          onCancel={() => setCameraOpen(false)}
          onCapture={(dataUrl) => {
            setCameraOpen(false);
            setRawImageSrc(dataUrl);
          }}
        />
      )}

      {rawImageSrc && (
        <ImageCropModal
          imageSrc={rawImageSrc}
          onCancel={() => setRawImageSrc(null)}
          onConfirm={({ blob, previewUrl: croppedUrl }) => {
            setCroppedBlob(blob);
            setPreviewUrl(croppedUrl);
            setRemoveExistingPhoto(false);
            setRawImageSrc(null);
          }}
        />
      )}
    </>
  );
}
