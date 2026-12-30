import { useState } from 'react';
import { Navigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Lock, Mail, AlertTriangle, Loader2, ArrowRight } from 'lucide-react';
import { supabase, isSupabaseConfigured } from '../services/supabase';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { ThemeToggle } from '../components/theme/ThemeToggle';
import loginBg from '../../background.jpg';

const loginSchema = z.object({
  email: z.string().email('Format email tidak valid'),
  password: z.string().min(6, 'Password minimal 6 karakter'),
});

type LoginFormValues = z.infer<typeof loginSchema>;

export function Login() {
  const { user, loading } = useAuth();
  const toast = useToast();
  const [submitting, setSubmitting] = useState(false);

  const loginForm = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  });

  if (!loading && user) {
    return <Navigate to="/dashboard" replace />;
  }

  const handleLogin = async (values: LoginFormValues) => {
    if (!isSupabaseConfigured) {
      toast.error(
        'Supabase belum dikonfigurasi',
        'Isi VITE_SUPABASE_URL dan VITE_SUPABASE_ANON_KEY di .env.'
      );
      return;
    }
    setSubmitting(true);
    try {
      const { error } = await supabase.auth.signInWithPassword({
        email: values.email.trim(),
        password: values.password,
      });
      if (error) throw error;
      toast.success('Berhasil masuk', 'Selamat datang kembali di RegoBarang.');
    } catch (err) {
      toast.error(
        'Gagal masuk',
        err instanceof Error ? err.message : 'Periksa email dan password Anda.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="relative min-h-screen w-full flex items-center justify-center p-4 sm:p-6 lg:p-10 bg-slate-100 dark:bg-slate-950 overflow-hidden">
      {/* Split ambient backdrop matching screenshot */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 left-0 w-full lg:w-[56%] overflow-hidden"
      >
        <img
          src={loginBg}
          alt=""
          className="h-full w-full object-cover opacity-90 dark:opacity-50"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-black/15 via-transparent to-slate-100/95 dark:to-slate-950/95 hidden lg:block" />
        <div className="absolute inset-0 bg-slate-100/75 dark:bg-slate-950/80 lg:hidden" />
      </div>

      {/* Main Floating Split Card */}
      <div className="relative z-10 w-full max-w-5xl rounded-[28px] bg-white dark:bg-slate-900 p-3 sm:p-4 shadow-[0_24px_70px_-15px_rgba(0,0,0,0.22)] border border-slate-200/70 dark:border-slate-800 grid grid-cols-1 lg:grid-cols-[1.08fr_1fr] gap-2">
        {/* Left Image Panel — title only at top-left */}
        <div className="relative overflow-hidden rounded-[20px] min-h-[200px] sm:min-h-[240px] lg:min-h-[540px]">
          <img
            src={loginBg}
            alt="RegoBarang"
            className="absolute inset-0 h-full w-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-black/40 via-transparent to-black/10" />
          <div className="relative z-10 p-6 sm:p-8">
            <span className="inline-block text-base sm:text-lg font-extrabold tracking-widest uppercase text-white drop-shadow-sm">
              RegoBarang
            </span>
          </div>
        </div>

        {/* Right Form Panel */}
        <div className="relative flex flex-col justify-center px-4 py-8 sm:px-10 lg:px-12">
          <div className="absolute top-2 right-2 sm:top-3 sm:right-3">
            <ThemeToggle compact />
          </div>

          <div className="mx-auto w-full max-w-sm">
            {!isSupabaseConfigured && (
              <div className="mb-5 flex items-start gap-3 rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 p-4 text-amber-800 dark:text-amber-300">
                <AlertTriangle className="h-5 w-5 shrink-0 mt-0.5" />
                <div className="text-xs leading-relaxed">
                  <p className="font-semibold">Konfigurasi Supabase Belum Diatur</p>
                  <p className="mt-0.5">
                    Salin <code className="font-mono">.env.example</code> ke{' '}
                    <code className="font-mono">.env</code> dan isi{' '}
                    <code className="font-mono">VITE_SUPABASE_URL</code> serta{' '}
                    <code className="font-mono">VITE_SUPABASE_ANON_KEY</code>.
                  </p>
                </div>
              </div>
            )}

            <div className="text-center mb-8">
              <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-slate-900 dark:text-slate-100">
                Selamat Datang
              </h1>
              <p className="mt-2 text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                Masuk ke sistem monitoring <span className="font-semibold text-slate-700 dark:text-slate-200">RegoBarang</span>
              </p>
            </div>

            <form onSubmit={loginForm.handleSubmit(handleLogin)} className="space-y-4">
              <div>
                <label className="sr-only" htmlFor="login-email">
                  Email Perusahaan
                </label>
                <div className="relative">
                  <input
                    id="login-email"
                    type="email"
                    autoComplete="email"
                    placeholder="Email perusahaan"
                    {...loginForm.register('email')}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 pl-4 pr-11 py-3 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-[#EA4C1D] focus:outline-none focus:ring-2 focus:ring-[#EA4C1D]/20 transition-all"
                  />
                  <Mail className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                </div>
                {loginForm.formState.errors.email && (
                  <p className="mt-1.5 text-xs text-rose-600 dark:text-rose-400">
                    {loginForm.formState.errors.email.message}
                  </p>
                )}
              </div>

              <div>
                <label className="sr-only" htmlFor="login-password">
                  Password
                </label>
                <div className="relative">
                  <input
                    id="login-password"
                    type="password"
                    autoComplete="current-password"
                    placeholder="Password"
                    {...loginForm.register('password')}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 pl-4 pr-11 py-3 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-[#EA4C1D] focus:outline-none focus:ring-2 focus:ring-[#EA4C1D]/20 transition-all"
                  />
                  <Lock className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                </div>
                {loginForm.formState.errors.password && (
                  <p className="mt-1.5 text-xs text-rose-600 dark:text-rose-400">
                    {loginForm.formState.errors.password.message}
                  </p>
                )}
              </div>

              <div className="pt-2">
                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full flex items-center justify-center gap-2 rounded-full bg-[#EA4C1D] hover:bg-[#D13D12] active:bg-[#B8320B] px-6 py-3 text-sm font-semibold text-white shadow-lg shadow-[#EA4C1D]/25 disabled:opacity-60 transition-all cursor-pointer"
                >
                  {submitting ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <>
                      <span>Masuk</span>
                      <ArrowRight className="h-4 w-4" />
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
