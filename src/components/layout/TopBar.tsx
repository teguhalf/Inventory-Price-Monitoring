import { useEffect, useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import {
  Menu,
  X,
  LogOut,
  LayoutDashboard,
  Package,
  User,
  Sun,
  Moon,
  Monitor,
  Shield,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useTheme, type ThemeMode } from '../../context/ThemeContext';
import { LogoutConfirmModal } from '../common/LogoutConfirmModal';
import { UserAvatar } from '../common/UserAvatar';
import { supabase } from '../../services/supabase';

const NAV_ITEMS = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/inventory', label: 'Data Barang', icon: Package },
  { to: '/profile', label: 'Profil', icon: User },
];

const THEME_OPTIONS: { value: ThemeMode; label: string; icon: typeof Sun }[] = [
  { value: 'light', label: 'Terang', icon: Sun },
  { value: 'dark', label: 'Gelap', icon: Moon },
  { value: 'system', label: 'Sistem', icon: Monitor },
];

export function TopBar() {
  const { user, profile, signOut } = useAuth();
  const { theme, setTheme } = useTheme();
  const location = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [clockNow, setClockNow] = useState(() => new Date());
  const [quoteIndex, setQuoteIndex] = useState(0);

  useEffect(() => {
    const timer = window.setInterval(() => setClockNow(new Date()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    const carousel = window.setInterval(() => setQuoteIndex((index) => index + 1), 5500);
    return () => window.clearInterval(carousel);
  }, []);

  const wibTime = new Intl.DateTimeFormat('id-ID', {
    timeZone: 'Asia/Jakarta',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).format(clockNow);
  const wibDate = new Intl.DateTimeFormat('id-ID', {
    timeZone: 'Asia/Jakarta',
    weekday: 'long',
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  }).format(clockNow);
  const wibHour = Number(new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Jakarta',
    hour: '2-digit',
    hourCycle: 'h23',
  }).format(clockNow));

  const motivationalQuotes =
    wibHour >= 5 && wibHour < 11
      ? [
          'Awali hari dengan langkah kecil yang konsisten.',
          'Fokus pada prioritas, lalu tuntaskan satu per satu.',
          'Hari yang produktif dimulai dari keputusan untuk bergerak.',
          'Kesempatan baru selalu hadir bersama pagi yang baru.',
        ]
      : wibHour >= 11 && wibHour < 15
        ? [
            'Tetap fokus, tetapi jangan lupa beri jeda untuk diri sendiri.',
            'Satu langkah baik di tengah hari tetap membawa kemajuan.',
            'Atur napas, segarkan pikiran, lalu lanjutkan pekerjaan.',
            'Konsistensi lebih penting daripada terburu-buru.',
          ]
        : wibHour >= 15 && wibHour < 18
          ? [
              'Sedikit lagi, tuntaskan target hari ini dengan baik.',
              'Rapikan prioritas dan selesaikan yang paling berarti.',
              'Usaha yang konsisten hari ini menjadi hasil esok hari.',
              'Jaga semangat sampai pekerjaan penting terselesaikan.',
            ]
          : [
              'Terima kasih sudah berusaha hari ini. Kamu sudah melakukan yang terbaik.',
              'Luangkan waktu untuk refleksi, lalu istirahat dengan tenang.',
              'Tidak semua hal harus selesai hari ini. Pulihkan energi untuk esok.',
              'Apresiasi setiap kemajuan kecil yang berhasil kamu capai.',
            ];
  const currentQuote = motivationalQuotes[quoteIndex % motivationalQuotes.length];

  // Close drawer on route change
  useEffect(() => {
    setMenuOpen(false);
  }, [location.pathname]);

  // Close drawer on Escape key
  useEffect(() => {
    if (!menuOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [menuOpen]);

  const displayEmail = profile?.email || user?.email;
  const displayName = profile?.full_name || 'Pengguna';
  const avatarUrl = profile?.avatar_path
    ? supabase.storage.from('profile-avatars').getPublicUrl(profile.avatar_path).data.publicUrl
    : null;

  return (
    <>
      <div className="sticky top-0 z-30 bg-tag-ink text-white shadow-sm">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-2.5 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMenuOpen((prev) => !prev)}
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/20 bg-white/5 hover:bg-white/15 transition-colors cursor-pointer"
              aria-label={menuOpen ? 'Tutup menu navigasi' : 'Buka menu navigasi'}
              aria-expanded={menuOpen}
            >
              {menuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>

            <NavLink to="/dashboard" className="flex items-center gap-2 font-display text-xl sm:text-2xl font-bold tracking-tight">
              <img src="/owl.ico" alt="" className="h-8 w-8 object-contain sm:h-9 sm:w-9" />
              <span>RegoBarang</span>
            </NavLink>
          </div>

          <NavLink
            to="/profile"
            className="flex items-center gap-2.5 rounded-full py-1 pl-1 pr-2.5 hover:bg-white/10 transition-colors"
            title="Lihat Profil"
          >
            <UserAvatar email={displayEmail} name={displayName} avatarUrl={avatarUrl} size="sm" />
            <span className="hidden text-sm font-medium sm:block max-w-[160px] truncate">
              {displayName}
            </span>
          </NavLink>
        </div>

        <div className="mx-auto flex max-w-7xl flex-col gap-2 border-t border-white/10 px-4 py-2.5 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
          <div className="min-w-0">
            <p className="font-mono text-lg font-semibold tracking-wider tabular-nums sm:text-xl">
              {wibTime} <span className="font-sans text-xs font-semibold tracking-normal text-white/70">WIB</span>
            </p>
            <p className="text-[11px] capitalize text-white/65 sm:text-xs">{wibDate}</p>
          </div>
          <div className="flex h-10 min-w-0 items-center overflow-hidden sm:max-w-[62%] sm:justify-end">
            <p
              key={currentQuote}
              className="quote-fade-slide line-clamp-2 w-full text-xs leading-relaxed text-white/80 sm:text-right sm:text-sm"
              aria-live="polite"
            >
              {currentQuote}
            </p>
          </div>
        </div>
      </div>

      {/* Hamburger Slide-over Drawer */}
      {menuOpen && (
        <div className="fixed inset-0 z-40 flex">
          {/* Backdrop */}
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs transition-opacity"
            onClick={() => setMenuOpen(false)}
            aria-hidden="true"
          />

          {/* Drawer Panel */}
          <aside
            className="relative z-50 flex w-72 max-w-[85vw] flex-col bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-2xl border-r border-slate-200 dark:border-slate-800"
            aria-label="Menu Navigasi"
          >
            {/* Drawer Header */}
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 px-5 py-4 bg-tag-ink text-white">
              <span className="flex items-center gap-2 font-display text-xl font-bold">
                <img src="/owl.ico" alt="" className="h-7 w-7 object-contain" />
                RegoBarang
              </span>
              <button
                type="button"
                onClick={() => setMenuOpen(false)}
                className="rounded-lg p-1.5 text-white/80 hover:bg-white/10 hover:text-white cursor-pointer"
                aria-label="Tutup menu"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* User Profile Info */}
            <div className="border-b border-slate-200 dark:border-slate-800 px-5 py-4">
              <div className="flex items-center gap-3">
                <UserAvatar email={displayEmail} name={displayName} avatarUrl={avatarUrl} size="md" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {displayName}
                  </p>
                  <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                    {displayEmail}
                  </p>
                  <span className="mt-1 inline-flex items-center gap-1 rounded-full bg-indigo-100 dark:bg-indigo-950/70 px-2 py-0.5 text-[10px] font-semibold uppercase text-indigo-700 dark:text-indigo-300">
                    <Shield className="h-2.5 w-2.5" />
                    {profile?.role || 'user'}
                  </span>
                </div>
              </div>
            </div>

            {/* Navigation Links */}
            <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
              <p className="px-3 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                Menu Halaman
              </p>
              {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
                <NavLink
                  key={to}
                  to={to}
                  className={({ isActive }) =>
                    `flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors ${
                      isActive
                        ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300 font-semibold'
                        : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70'
                    }`
                  }
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{label}</span>
                </NavLink>
              ))}
            </nav>

            {/* Theme Switcher & Logout */}
            <div className="border-t border-slate-200 dark:border-slate-800 p-4 space-y-4">
              <div>
                <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                  Tema Tampilan
                </p>
                <div className="grid grid-cols-3 gap-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-1">
                  {THEME_OPTIONS.map(({ value, label, icon: Icon }) => (
                    <button
                      key={value}
                      type="button"
                      onClick={() => setTheme(value)}
                      className={`flex items-center justify-center gap-1 rounded-lg py-1.5 text-xs font-medium transition-all cursor-pointer ${
                        theme === value
                          ? 'bg-white dark:bg-slate-800 text-indigo-600 dark:text-indigo-400 shadow-xs'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                      <span>{label}</span>
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  setConfirmOpen(true);
                }}
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50/70 dark:bg-rose-950/30 px-4 py-2.5 text-sm font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-100 dark:hover:bg-rose-950/50 transition-colors cursor-pointer"
              >
                <LogOut className="h-4 w-4" />
                Keluar
              </button>
            </div>
          </aside>
        </div>
      )}

      <LogoutConfirmModal
        open={confirmOpen}
        onCancel={() => setConfirmOpen(false)}
        onConfirm={() => {
          setConfirmOpen(false);
          signOut();
        }}
      />
    </>
  );
}
