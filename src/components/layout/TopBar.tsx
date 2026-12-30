import { useState } from 'react';
import { NavLink } from 'react-router-dom';
import { LogOut } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { ThemeToggle } from '../theme/ThemeToggle';
import { LogoutConfirmModal } from '../common/LogoutConfirmModal';

const NAV_ITEMS = [
  { to: '/dashboard', label: 'Dashboard' },
  { to: '/inventory', label: 'Data barang' },
  { to: '/profile', label: 'Profil' },
];

export function TopBar() {
  const { profile, signOut } = useAuth();
  const [confirmOpen, setConfirmOpen] = useState(false);

  return (
    <div className="bg-tag-ink text-white">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-8 px-4 sm:px-6 lg:px-8">
        <span className="py-3 font-display text-2xl font-bold">
          <span className="mr-2 rounded-sm bg-tag px-1.5 text-tag-ink">Rp</span>
          PriceMonitor
        </span>

        <nav className="order-last flex w-full gap-6 overflow-x-auto sm:order-none sm:w-auto sm:self-stretch">
          {NAV_ITEMS.map(({ to, label }) => (
            <NavLink
              key={to}
              to={to}
              className={({ isActive }) =>
                `flex items-center whitespace-nowrap border-b-4 py-2 text-sm font-medium ${
                  isActive ? 'border-tag text-white' : 'border-transparent text-white/70 hover:text-white'
                }`
              }
            >
              {label}
            </NavLink>
          ))}
        </nav>

        <div className="ml-auto flex items-center gap-3 py-2">
          <ThemeToggle compact />
          <span className="hidden text-sm md:block">{profile?.full_name || 'Pengguna'}</span>
          <button
            type="button"
            onClick={() => setConfirmOpen(true)}
            className="flex h-9 w-9 items-center justify-center rounded-md border border-white/30 hover:bg-white/10 cursor-pointer"
            aria-label="Keluar dari aplikasi"
            title="Keluar"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>

      <LogoutConfirmModal
        open={confirmOpen}
        onCancel={() => setConfirmOpen(false)}
        onConfirm={() => {
          setConfirmOpen(false);
          signOut();
        }}
      />
    </div>
  );
}
