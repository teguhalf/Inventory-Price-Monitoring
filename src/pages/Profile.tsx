import { useCallback, useEffect, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  Mail,
  Shield,
  Calendar,
  CheckCircle2,
  XCircle,
  Send,
  ExternalLink,
  Loader2,
  RefreshCw,
  Unlink,
  UserPlus,
  Camera,
  LockKeyhole,
  Eye,
  EyeOff,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { supabase } from '../services/supabase';
import {
  createTelegramLinkToken,
  disconnectTelegram,
  getTelegramSubscription,
} from '../services/notificationService';
import type { TelegramSubscription } from '../types/database';
import { formatDateID } from '../utils/formatters';
import { UserAvatar } from '../components/common/UserAvatar';
import Cropper, { type Area } from 'react-easy-crop';

const profileSchema = z.object({
  full_name: z.string().trim().min(2, 'Nama lengkap minimal 2 karakter').max(100, 'Maksimal 100 karakter'),
});

const emailSchema = z.object({
  email: z.string().trim().email('Format email tidak valid'),
});

const passwordSchema = z.object({
  password: z.string().min(8, 'Password minimal 8 karakter'),
  confirm_password: z.string(),
}).refine((values) => values.password === values.confirm_password, {
  message: 'Konfirmasi password tidak cocok',
  path: ['confirm_password'],
});

const newUserSchema = z.object({
  full_name: z.string().trim().min(2, 'Nama lengkap minimal 2 karakter').max(100, 'Maksimal 100 karakter'),
  email: z.string().trim().email('Format email tidak valid'),
  password: z.string().min(6, 'Password minimal 6 karakter'),
  role: z.enum(['user', 'admin']),
});

type ProfileFormValues = z.infer<typeof profileSchema>;
type EmailFormValues = z.infer<typeof emailSchema>;
type NewUserFormValues = z.infer<typeof newUserSchema>;
type PasswordFormValues = z.infer<typeof passwordSchema>;

export function Profile() {
  const { user, profile, isAdmin, refreshProfile } = useAuth();
  const toast = useToast();

  const [savingName, setSavingName] = useState(false);
  const [savingEmail, setSavingEmail] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [creatingUser, setCreatingUser] = useState(false);
  const [tgSub, setTgSub] = useState<TelegramSubscription | null>(null);
  const [tgLoading, setTgLoading] = useState(true);
  const [linkingTg, setLinkingTg] = useState(false);
  const [deepLink, setDeepLink] = useState<string | null>(null);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [selectedAvatarFile, setSelectedAvatarFile] = useState<File | null>(null);
  const [avatarPreviewUrl, setAvatarPreviewUrl] = useState<string | null>(null);
  const [crop, setCrop] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [croppedAreaPixels, setCroppedAreaPixels] = useState<Area | null>(null);
  const avatarInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!selectedAvatarFile) {
      setAvatarPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(selectedAvatarFile);
    setAvatarPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [selectedAvatarFile]);

  const onCropComplete = useCallback((_area: Area, pixels: Area) => {
    setCroppedAreaPixels(pixels);
  }, []);

  const createCroppedAvatar = async (): Promise<Blob> => {
    if (!avatarPreviewUrl || !croppedAreaPixels) {
      throw new Error('Pilih area foto terlebih dahulu.');
    }
    const image = new Image();
    image.src = avatarPreviewUrl;
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve();
      image.onerror = () => reject(new Error('Foto tidak dapat dibaca.'));
    });
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 512;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Browser tidak mendukung pemrosesan foto.');
    context.imageSmoothingEnabled = true;
    context.imageSmoothingQuality = 'high';
    context.drawImage(
      image,
      croppedAreaPixels.x,
      croppedAreaPixels.y,
      croppedAreaPixels.width,
      croppedAreaPixels.height,
      0,
      0,
      512,
      512
    );
    return new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (blob) => blob ? resolve(blob) : reject(new Error('Gagal memproses foto menjadi WebP.')),
        'image/webp',
        0.82
      );
    });
  };
  const avatarUrl = profile?.avatar_path
    ? supabase.storage.from('profile-avatars').getPublicUrl(profile.avatar_path).data.publicUrl
    : null;

  const nameForm = useForm<ProfileFormValues>({
    resolver: zodResolver(profileSchema),
    defaultValues: { full_name: profile?.full_name || '' },
  });

  const emailForm = useForm<EmailFormValues>({
    resolver: zodResolver(emailSchema),
    defaultValues: { email: profile?.email || user?.email || '' },
  });

  const passwordForm = useForm<PasswordFormValues>({
    resolver: zodResolver(passwordSchema),
    defaultValues: { password: '', confirm_password: '' },
  });

  const newUserForm = useForm<NewUserFormValues>({
    resolver: zodResolver(newUserSchema),
    defaultValues: { full_name: '', email: '', password: '', role: 'user' },
  });

  useEffect(() => {
    if (profile) {
      nameForm.reset({ full_name: profile.full_name || '' });
      emailForm.reset({ email: profile.email || user?.email || '' });
    }
  }, [profile, user, nameForm, emailForm]);

  const loadTelegramStatus = useCallback(async () => {
    if (!user) return;
    setTgLoading(true);
    try {
      const sub = await getTelegramSubscription(user.id);
      setTgSub(sub);
    } catch (err) {
      console.error(err);
    } finally {
      setTgLoading(false);
    }
  }, [user]);

  useEffect(() => {
    loadTelegramStatus();
  }, [loadTelegramStatus]);

  const handleAvatarUpload = async () => {
    if (!user || !selectedAvatarFile) return;
    setUploadingAvatar(true);
    const previousPath = profile?.avatar_path;
    let uploadStage = 'memproses foto';

    try {
      const croppedBlob = await createCroppedAvatar();
      const file = new File([croppedBlob], `avatar-${Date.now()}.webp`, { type: 'image/webp' });
      const path = `${user.id}/avatar-${Date.now()}.webp`;
      uploadStage = 'mengunggah ke Supabase Storage';

      // A unique path is used for every upload, so upsert is unnecessary.
      // This avoids requiring UPDATE/SELECT permission just to create a new avatar.
      const { error: uploadError } = await supabase.storage
        .from('profile-avatars')
        .upload(path, file, { upsert: false, contentType: 'image/webp', cacheControl: '3600' });
      if (uploadError) throw uploadError;

      uploadStage = 'menyimpan alamat foto ke profil';
      const { error: updateError } = await supabase
        .from('profiles')
        .update({ avatar_path: path })
        .eq('id', user.id);
      if (updateError) {
        await supabase.storage.from('profile-avatars').remove([path]);
        throw updateError;
      }

      uploadStage = 'memuat ulang profil';
      await refreshProfile();
      if (previousPath && previousPath !== path) {
        const { error: removeError } = await supabase.storage.from('profile-avatars').remove([previousPath]);
        if (removeError) console.warn('Foto profil lama tidak dapat dihapus:', removeError.message);
      }
      setSelectedAvatarFile(null);
      setCroppedAreaPixels(null);
      setZoom(1);
      toast.success('Foto profil diperbarui', 'Foto berhasil dipotong dan disimpan dalam format WebP.');
    } catch (err) {
      const error = err as {
        message?: string;
        error?: string;
        details?: string;
        hint?: string;
        code?: string;
        statusCode?: string | number;
        name?: string;
      };
      const detail = [
        error?.message || error?.error || (err instanceof Error ? err.message : ''),
        error?.code ? `Kode: ${error.code}` : '',
        error?.statusCode ? `HTTP: ${error.statusCode}` : '',
        error?.details || '',
        error?.hint ? `Petunjuk: ${error.hint}` : '',
      ].filter(Boolean).join(' — ');
      console.error('Profile avatar upload failed:', { stage: uploadStage, error: err });
      toast.error(
        'Gagal mengunggah foto',
        `Tahap: ${uploadStage}. ${detail || 'Detail error tidak tersedia. Buka Developer Tools > Console untuk melihat informasi teknis.'}`
      );
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleAvatarFileSelected = (file?: File) => {
    if (!file) return;
    const allowedTypes = ['image/jpeg', 'image/png', 'image/webp'];
    if (!allowedTypes.includes(file.type)) {
      toast.error('Format tidak didukung', 'Gunakan JPG, PNG, atau WebP.');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      toast.error('Ukuran foto terlalu besar', 'Ukuran file sumber maksimal 10 MB.');
      return;
    }
    setCrop({ x: 0, y: 0 });
    setZoom(1);
    setCroppedAreaPixels(null);
    setSelectedAvatarFile(file);
  };

  const handleSaveName = async (values: ProfileFormValues) => {
    if (!user) return;
    setSavingName(true);
    try {
      const { error } = await supabase
        .from('profiles')
        .update({ full_name: values.full_name })
        .eq('id', user.id);

      if (error) throw error;
      await refreshProfile();
      toast.success('Profil diperbarui', 'Nama lengkap Anda berhasil disimpan.');
    } catch (err) {
      toast.error('Gagal memperbarui profil', err instanceof Error ? err.message : 'Terjadi kesalahan.');
    } finally {
      setSavingName(false);
    }
  };

  const handleUpdateEmail = async (values: EmailFormValues) => {
    if (!user) return;
    if (values.email === (profile?.email || user.email)) {
      toast.info('Email tidak berubah', 'Masukkan alamat email baru untuk mengubah email.');
      return;
    }
    setSavingEmail(true);
    try {
      const { error } = await supabase.auth.updateUser({ email: values.email });
      if (error) throw error;
      toast.info(
        'Konfirmasi Email Dikirim',
        'Silakan periksa kotak masuk email baru Anda untuk mengonfirmasi perubahan email.'
      );
    } catch (err) {
      toast.error('Gagal mengubah email', err instanceof Error ? err.message : 'Terjadi kesalahan.');
    } finally {
      setSavingEmail(false);
    }
  };

  const handleChangePassword = async (values: PasswordFormValues) => {
    setSavingPassword(true);
    try {
      const { error } = await supabase.auth.updateUser({ password: values.password });
      if (error) throw error;
      passwordForm.reset({ password: '', confirm_password: '' });
      setShowPassword(false);
      setShowConfirmPassword(false);
      toast.success('Password berhasil diubah', 'Gunakan password baru pada login berikutnya.');
    } catch (err) {
      toast.error('Gagal mengubah password', err instanceof Error ? err.message : 'Terjadi kesalahan.');
    } finally {
      setSavingPassword(false);
    }
  };

  const handleConnectTelegram = async () => {
    setLinkingTg(true);
    try {
      const { deep_link } = await createTelegramLinkToken();
      setDeepLink(deep_link);
      window.open(deep_link, '_blank', 'noopener,noreferrer');
      toast.info(
        'Tautan Telegram Dibuat',
        'Tekan tombol Start pada bot Telegram Anda, lalu klik Refresh Status.'
      );
    } catch (err) {
      toast.error('Gagal membuat tautan Telegram', err instanceof Error ? err.message : 'Pastikan Edge Function sudah di-deploy.');
    } finally {
      setLinkingTg(false);
    }
  };

  const handleDisconnectTelegram = async () => {
    if (!user) return;
    try {
      await disconnectTelegram(user.id);
      setTgSub(null);
      setDeepLink(null);
      toast.info('Koneksi Telegram diputus', 'Silakan hubungkan kembali agar tetap menerima notifikasi.');
    } catch (err) {
      toast.error('Gagal memutus koneksi', err instanceof Error ? err.message : 'Terjadi kesalahan.');
    }
  };

  const handleCreateUser = async (values: NewUserFormValues) => {
    setCreatingUser(true);
    try {
      const { data, error } = await supabase.functions.invoke('create-user', {
        body: {
          full_name: values.full_name,
          email: values.email,
          password: values.password,
          role: values.role,
        },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);

      toast.success(
        'Pengguna baru ditambahkan',
        `Akun ${values.email} (${values.role}) berhasil dibuat dan siap digunakan.`
      );
      newUserForm.reset({ full_name: '', email: '', password: '', role: 'user' });
    } catch (err) {
      const detail = err instanceof Error ? err.message : 'Kesalahan tidak diketahui.';
      console.error('create-user Edge Function failed:', err);
      toast.error(
        'Gagal menambahkan user',
        `${detail}. Pastikan function create-user sudah di-deploy dan periksa Supabase Edge Function Logs.`
      );
    } finally {
      setCreatingUser(false);
    }
  };

  return (
    <div className="w-full min-w-0 max-w-none space-y-5 overflow-x-clip sm:space-y-6">
      <div>
        <h1 className="text-[clamp(1.65rem,3vw,2.25rem)] font-bold leading-tight tracking-tight text-slate-900 dark:text-slate-100">
          Profil User & Notifikasi
        </h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Kelola informasi akun Anda dan hubungkan Telegram untuk menerima notifikasi perubahan harga.
        </p>
      </div>

      {/* Responsive profile overview */}
      <div className="grid min-w-0 grid-cols-1 items-start gap-4 xl:grid-cols-[minmax(0,1.45fr)_minmax(16rem,0.85fr)] sm:gap-6">
      <div className="min-w-0 self-start rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-xs sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center gap-5">
          <div className="flex shrink-0 flex-col items-center gap-2">
            <UserAvatar
              email={profile?.email || user?.email}
              name={profile?.full_name}
              avatarUrl={avatarUrl}
              size="lg"
            />
            <input
              ref={avatarInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="hidden"
              onChange={(event) => { handleAvatarFileSelected(event.target.files?.[0]); event.currentTarget.value = ''; }}
            />
            <button
              type="button"
              onClick={() => avatarInputRef.current?.click()}
              disabled={uploadingAvatar}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-60"
            >
              {uploadingAvatar ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Camera className="h-3.5 w-3.5" />}
              {uploadingAvatar ? 'Mengunggah...' : 'Ubah Foto'}
            </button>
          </div>

          <div className="flex-1 min-w-0 space-y-2">
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100 truncate">
                {profile?.full_name || 'Pengguna'}
              </h2>
              <span className="inline-flex items-center gap-1 rounded-full bg-indigo-100 dark:bg-indigo-950/70 px-2.5 py-0.5 text-xs font-semibold uppercase text-indigo-700 dark:text-indigo-300">
                <Shield className="h-3 w-3" />
                {profile?.role || 'user'}
              </span>
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium ${
                  profile?.is_active
                    ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                    : 'bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                }`}
              >
                {profile?.is_active ? 'Akun Aktif' : 'Nonaktif'}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-sm text-slate-500 dark:text-slate-400">
              <span className="inline-flex items-center gap-1.5">
                <Mail className="h-4 w-4" />
                {profile?.email || user?.email}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Calendar className="h-4 w-4" />
                Bergabung: {formatDateID(profile?.created_at)}
              </span>
            </div>
          </div>
        </div>
      </div>

      <aside className="flex min-w-0 flex-col gap-4">
        <section className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900 sm:p-5">
          <div className="flex items-center gap-2">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-300">
              <Shield className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Ringkasan Akun</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">Status dan informasi akun Anda</p>
            </div>
          </div>
          <div className="mt-4 divide-y divide-slate-100 dark:divide-slate-800">
            <div className="flex min-w-0 items-center justify-between gap-3 py-3">
              <span className="text-sm text-slate-500 dark:text-slate-400">Status akun</span>
              <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold ${profile?.is_active ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300' : 'bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'}`}>
                {profile?.is_active ? 'Aktif' : 'Nonaktif'}
              </span>
            </div>
            <div className="flex min-w-0 items-center justify-between gap-3 py-3">
              <span className="text-sm text-slate-500 dark:text-slate-400">Hak akses</span>
              <span className="max-w-[55%] truncate text-right text-sm font-medium capitalize text-slate-800 dark:text-slate-200">{profile?.role || 'user'}</span>
            </div>
            <div className="flex min-w-0 items-center justify-between gap-3 py-3">
              <span className="text-sm text-slate-500 dark:text-slate-400">Bergabung</span>
              <span className="text-right text-sm font-medium text-slate-800 dark:text-slate-200">{formatDateID(profile?.created_at)}</span>
            </div>
          </div>
        </section>

        <section className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900 sm:p-5">
          <div className="flex items-center gap-2">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-sky-600 dark:bg-sky-950/50 dark:text-sky-300">
              <Send className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Saluran Notifikasi</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">Ringkasan kontak notifikasi</p>
            </div>
          </div>
          <div className="mt-4 space-y-3">
            <div className="flex min-w-0 items-start gap-3 rounded-xl bg-slate-50 p-3 dark:bg-slate-800/60">
              <Mail className="mt-0.5 h-4 w-4 shrink-0 text-slate-500 dark:text-slate-400" />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-slate-800 dark:text-slate-200">Email</p>
                <p className="break-all text-xs text-slate-500 dark:text-slate-400">{profile?.email || user?.email || 'Belum tersedia'}</p>
              </div>
              <span className={`shrink-0 text-[11px] font-semibold ${(profile?.email || user?.email) ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'}`}>
                {(profile?.email || user?.email) ? 'Tersedia' : 'Belum ada'}
              </span>
            </div>
            <div className="flex min-w-0 items-start gap-3 rounded-xl bg-slate-50 p-3 dark:bg-slate-800/60">
              <Send className="mt-0.5 h-4 w-4 shrink-0 text-slate-500 dark:text-slate-400" />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-slate-800 dark:text-slate-200">Telegram</p>
                <p className="text-xs text-slate-500 dark:text-slate-400">{tgLoading ? 'Memeriksa koneksi…' : tgSub ? 'Akun Telegram terhubung' : 'Belum terhubung'}</p>
              </div>
              {tgLoading ? (
                <Loader2 className="h-4 w-4 shrink-0 animate-spin text-slate-400" />
              ) : tgSub ? (
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" />
              ) : (
                <XCircle className="h-4 w-4 shrink-0 text-amber-500" />
              )}
            </div>
          </div>
          <p className="mt-3 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
            Notifikasi dikirim saat terdapat perubahan harga barang. Kelola alamat email dan koneksi Telegram pada bagian pengaturan di bawah.
          </p>
        </section>
      </aside>
      </div>

      
      {selectedAvatarFile && avatarPreviewUrl && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-950/75 p-4">
          <div className="w-full max-w-lg overflow-hidden rounded-2xl bg-white shadow-2xl dark:bg-slate-900">
            <div className="border-b border-slate-200 px-5 py-4 dark:border-slate-800">
              <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100">Sesuaikan Foto Profil</h3>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Geser foto dan atur zoom. Area lingkaran menjadi foto profil.</p>
            </div>
            <div className="relative h-80 w-full bg-slate-950">
              <Cropper
                image={avatarPreviewUrl}
                crop={crop}
                zoom={zoom}
                aspect={1}
                cropShape="round"
                showGrid={false}
                onCropChange={setCrop}
                onZoomChange={setZoom}
                onCropComplete={onCropComplete}
                restrictPosition
              />
            </div>
            <div className="space-y-3 px-5 py-4">
              <div className="flex items-center justify-between text-sm text-slate-600 dark:text-slate-300">
                <label htmlFor="avatar-zoom">Perbesar / perkecil</label>
                <span>{zoom.toFixed(1)}×</span>
              </div>
              <input
                id="avatar-zoom"
                type="range"
                min={1}
                max={3}
                step={0.1}
                value={zoom}
                onChange={(event) => setZoom(Number(event.target.value))}
                className="w-full accent-indigo-600"
              />
              <p className="text-xs text-slate-500 dark:text-slate-400">Hasil otomatis dipotong menjadi 512 × 512 piksel dan dikonversi ke WebP.</p>
            </div>
            <div className="flex justify-end gap-2 border-t border-slate-200 px-5 py-4 dark:border-slate-800">
              <button
                type="button"
                disabled={uploadingAvatar}
                onClick={() => { setSelectedAvatarFile(null); setCroppedAreaPixels(null); }}
                className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={uploadingAvatar || !croppedAreaPixels}
                onClick={handleAvatarUpload}
                className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
              >
                {uploadingAvatar && <Loader2 className="h-4 w-4 animate-spin" />}
                {uploadingAvatar ? 'Menyimpan...' : 'Simpan Foto'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Forms Grid */}
      <div className="grid min-w-0 grid-cols-1 gap-4 md:grid-cols-2 sm:gap-6">
        {/* Update Full Name */}
        <form
          onSubmit={nameForm.handleSubmit(handleSaveName)}
          className="min-w-0 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-xs space-y-4 sm:p-6"
        >
          <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Informasi Profil
          </h3>
          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Nama Lengkap
            </label>
            <input
              type="text"
              {...nameForm.register('full_name')}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
            {nameForm.formState.errors.full_name && (
              <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">
                {nameForm.formState.errors.full_name.message}
              </p>
            )}
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Role akun (<strong>{profile?.role || 'user'}</strong>) dikelola oleh administrator sistem dan tidak dapat diubah sendiri.
          </p>
          <button
            type="submit"
            disabled={savingName}
            className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60 cursor-pointer"
          >
            {savingName && <Loader2 className="h-4 w-4 animate-spin" />}
            Simpan Nama
          </button>
        </form>

        {/* Update Email via Supabase Auth */}
        <form
          onSubmit={emailForm.handleSubmit(handleUpdateEmail)}
          className="min-w-0 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-xs space-y-4 sm:p-6"
        >
          <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Alamat Email (Notifikasi Email)
          </h3>
          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Email
            </label>
            <input
              type="email"
              {...emailForm.register('email')}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
            {emailForm.formState.errors.email && (
              <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">
                {emailForm.formState.errors.email.message}
              </p>
            )}
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Perubahan email memerlukan verifikasi melalui tautan konfirmasi yang dikirim oleh Supabase Auth.
          </p>
          <button
            type="submit"
            disabled={savingEmail}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-4 py-2 text-sm font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-60 cursor-pointer"
          >
            {savingEmail && <Loader2 className="h-4 w-4 animate-spin" />}
            Ubah Email
          </button>
        </form>
      </div>

      {/* Change Password */}
      <form
        onSubmit={passwordForm.handleSubmit(handleChangePassword)}
        className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900 sm:p-6"
      >
        <div className="mb-4 flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-300">
            <LockKeyhole className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">Keamanan Akun</h3>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">Perbarui password untuk menjaga keamanan akun Anda.</p>
          </div>
        </div>
        <div className="grid min-w-0 grid-cols-1 gap-4 md:grid-cols-2">
          <div className="min-w-0">
            <label className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">Password Baru</label>
            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                {...passwordForm.register('password')}
                placeholder="Minimal 8 karakter"
                className="w-full min-w-0 rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 pr-11 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
              <button type="button" onClick={() => setShowPassword((value) => !value)} aria-label={showPassword ? 'Sembunyikan password' : 'Tampilkan password'} className="absolute inset-y-0 right-0 inline-flex items-center px-3 text-slate-500 hover:text-slate-800 dark:hover:text-slate-200">
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            {passwordForm.formState.errors.password && <p className="mt-1 text-xs text-rose-600">{passwordForm.formState.errors.password.message}</p>}
          </div>
          <div className="min-w-0">
            <label className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">Konfirmasi Password Baru</label>
            <div className="relative">
              <input
                type={showConfirmPassword ? 'text' : 'password'}
                autoComplete="new-password"
                {...passwordForm.register('confirm_password')}
                placeholder="Ulangi password baru"
                className="w-full min-w-0 rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 pr-11 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
              <button type="button" onClick={() => setShowConfirmPassword((value) => !value)} aria-label={showConfirmPassword ? 'Sembunyikan konfirmasi password' : 'Tampilkan konfirmasi password'} className="absolute inset-y-0 right-0 inline-flex items-center px-3 text-slate-500 hover:text-slate-800 dark:hover:text-slate-200">
                {showConfirmPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            {passwordForm.formState.errors.confirm_password && <p className="mt-1 text-xs text-rose-600">{passwordForm.formState.errors.confirm_password.message}</p>}
          </div>
        </div>
        <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs text-slate-500 dark:text-slate-400">Password minimal 8 karakter. Anda tidak perlu memasukkan password lama.</p>
          <button type="submit" disabled={savingPassword} className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60">
            {savingPassword && <Loader2 className="h-4 w-4 animate-spin" />}
            Simpan Password Baru
          </button>
        </div>
      </form>

      {/* Telegram Connection Section */}
      <div className="min-w-0 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-xs space-y-4 sm:p-6">
        <div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Koneksi Telegram (Wajib untuk Notifikasi Real-time)
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Seluruh user aktif wajib menghubungkan akun Telegram untuk menerima pemberitahuan perubahan harga.
            </p>
          </div>

          {!tgLoading && (
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold shrink-0 ${
                tgSub
                  ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                  : 'bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300'
              }`}
            >
              {tgSub ? (
                <>
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Connected
                </>
              ) : (
                <>
                  <XCircle className="h-3.5 w-3.5" />
                  Not Connected
                </>
              )}
            </span>
          )}
        </div>

        {tgLoading ? (
          <div className="h-16 animate-pulse rounded-xl bg-slate-100 dark:bg-slate-800" />
        ) : tgSub ? (
          <div className="rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/60 dark:bg-emerald-950/20 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1 text-sm">
              <p className="font-medium text-emerald-900 dark:text-emerald-200">
                Akun Telegram Terhubung
              </p>
              <p className="text-xs text-emerald-700 dark:text-emerald-300">
                Identitas:{' '}
                <strong>
                  {tgSub.telegram_first_name || 'User'}
                  {tgSub.telegram_username ? ` (@${tgSub.telegram_username})` : ''}
                </strong>{' '}
                • Terverifikasi pada {formatDateID(tgSub.verified_at, true)}
              </p>
            </div>
            <button
              type="button"
              onClick={handleDisconnectTelegram}
              className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 dark:border-rose-900 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer shrink-0"
            >
              <Unlink className="h-3.5 w-3.5" />
              Putuskan Koneksi
            </button>
          </div>
        ) : (
          <div className="rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50/60 dark:bg-amber-950/20 p-4 space-y-3">
            <div className="text-xs text-amber-900 dark:text-amber-200 space-y-1">
              <p className="font-semibold">Cara Menghubungkan Akun Telegram:</p>
              <ol className="list-decimal list-inside space-y-0.5 text-amber-800 dark:text-amber-300">
                <li>Klik tombol <strong>Hubungkan Telegram</strong> di bawah ini.</li>
                <li>Aplikasi Telegram akan terbuka menuju bot resmi perusahaan dengan token sekali pakai.</li>
                <li>Tekan tombol <strong>Start</strong> di ruang obrolan bot Telegram.</li>
                <li>Kembali ke halaman ini dan klik <strong>Refresh Status</strong>.</li>
              </ol>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={handleConnectTelegram}
                disabled={linkingTg}
                className="inline-flex items-center gap-2 rounded-xl bg-sky-600 px-4 py-2 text-sm font-semibold text-white hover:bg-sky-700 disabled:opacity-60 cursor-pointer"
              >
                {linkingTg ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Send className="h-4 w-4" />
                )}
                Hubungkan Telegram
              </button>

              <button
                type="button"
                onClick={loadTelegramStatus}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                <RefreshCw className="h-4 w-4" />
                Refresh Status
              </button>

              {deepLink && (
                <a
                  href={deepLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-xs font-medium text-sky-600 dark:text-sky-400 hover:underline"
                >
                  Buka ulang tautan bot
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Add New User (Admin Only) */}
      {isAdmin && (
        <form
          onSubmit={newUserForm.handleSubmit(handleCreateUser)}
          className="min-w-0 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-xs space-y-4 sm:p-6"
        >
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400">
              <UserPlus className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Tambah Pengguna Baru
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Daftarkan akun pengguna baru (Admin / User) agar dapat masuk ke sistem RegoBarang.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Nama Lengkap <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                placeholder="Budi Santoso"
                {...newUserForm.register('full_name')}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
              {newUserForm.formState.errors.full_name && (
                <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">
                  {newUserForm.formState.errors.full_name.message}
                </p>
              )}
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Email <span className="text-rose-500">*</span>
              </label>
              <input
                type="email"
                placeholder="budi@perusahaan.com"
                {...newUserForm.register('email')}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
              {newUserForm.formState.errors.email && (
                <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">
                  {newUserForm.formState.errors.email.message}
                </p>
              )}
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Password <span className="text-rose-500">*</span>
              </label>
              <input
                type="password"
                placeholder="Minimal 6 karakter"
                {...newUserForm.register('password')}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
              {newUserForm.formState.errors.password && (
                <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">
                  {newUserForm.formState.errors.password.message}
                </p>
              )}
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Role Akun <span className="text-rose-500">*</span>
              </label>
              <select
                {...newUserForm.register('role')}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              >
                <option value="user">User (Lihat & Notifikasi)</option>
                <option value="admin">Admin (Kelola Barang & User)</option>
              </select>
            </div>
          </div>

          <div className="flex justify-end pt-2">
            <button
              type="submit"
              disabled={creatingUser}
              className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60 cursor-pointer"
            >
              {creatingUser ? <Loader2 className="h-4 w-4 animate-spin" /> : <UserPlus className="h-4 w-4" />}
              Tambah User
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
