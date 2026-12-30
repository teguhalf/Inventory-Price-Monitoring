import { Navigate, Outlet } from 'react-router-dom';
import { ShieldAlert, LogOut } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export function ProtectedRoute() {
  const { user, profile, loading, profileError, refreshProfile, signOut } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950">
        <div className="flex flex-col items-center gap-3">
          <div className="h-9 w-9 animate-spin rounded-full border-4 border-indigo-600 border-t-transparent" />
          <p className="text-sm font-medium text-slate-500 dark:text-slate-400">
            Memuat sesi pengguna...
          </p>
        </div>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (profileError) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6">
        <div role="alert" className="max-w-lg w-full rounded-lg border border-rose-300 dark:border-rose-800 bg-white dark:bg-slate-900 p-6">
          <h2 className="text-lg font-semibold">Data akun tidak bisa dibaca</h2>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
            Login berhasil, tetapi database menolak atau tidak mengembalikan profil Anda.
            Pastikan ketiga file di <code className="font-mono">supabase/migrations</code> sudah dijalankan.
          </p>
          <p className="mt-3 rounded bg-slate-100 dark:bg-slate-800 p-3 font-mono text-xs break-words">{profileError}</p>
          <div className="mt-4 flex gap-2">
            <button type="button" onClick={refreshProfile} className="rounded-md bg-indigo-600 px-4 py-2 text-sm font-semibold text-white cursor-pointer">Coba lagi</button>
            <button type="button" onClick={signOut} className="rounded-md border border-slate-300 dark:border-slate-700 px-4 py-2 text-sm font-medium cursor-pointer">Keluar</button>
          </div>
        </div>
      </div>
    );
  }

  if (profile && !profile.is_active) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 p-6">
        <div className="max-w-md w-full rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 text-center shadow-sm">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-amber-100 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400">
            <ShieldAlert className="h-6 w-6" />
          </div>
          <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
            Akun Dinonaktifkan
          </h2>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
            Akun Anda saat ini berstatus nonaktif. Silakan hubungi Administrator perusahaan untuk mengaktifkan kembali akses Anda.
          </p>
          <button
            type="button"
            onClick={signOut}
            className="mt-5 inline-flex items-center gap-2 rounded-xl bg-slate-900 dark:bg-slate-100 px-4 py-2.5 text-sm font-medium text-white dark:text-slate-900 hover:opacity-90 transition-opacity"
          >
            <LogOut className="h-4 w-4" />
            Keluar
          </button>
        </div>
      </div>
    );
  }

  return <Outlet />;
}
