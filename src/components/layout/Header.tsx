import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Menu, Search, X, ArrowUpRight } from 'lucide-react';
import { useSearch } from '../../context/SearchContext';
import { useDebounce } from '../../hooks/useDebounce';
import { supabase, isSupabaseConfigured } from '../../services/supabase';
import { formatRupiah } from '../../utils/formatters';
import type { InventoryItem } from '../../types/database';

interface HeaderProps {
  onOpenMobileMenu: () => void;
}

export function Header({ onOpenMobileMenu }: HeaderProps) {
  const location = useLocation();
  const navigate = useNavigate();
  const { inventorySearch, setInventorySearch } = useSearch();

  const isDashboard = location.pathname === '/dashboard';
  const isInventory = location.pathname === '/inventory';
  const showSearch = isDashboard || isInventory;

  // Dashboard quick-search state
  const [dashQuery, setDashQuery] = useState('');
  const debouncedDashQuery = useDebounce(dashQuery, 300);
  const [dashResults, setDashResults] = useState<
    Pick<InventoryItem, 'id' | 'item_code' | 'item_name' | 'current_price' | 'category'>[]
  >([]);
  const [dashOpen, setDashOpen] = useState(false);
  const [dashLoading, setDashLoading] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setDashOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    if (!isDashboard || !isSupabaseConfigured) return;
    const q = debouncedDashQuery.trim();
    if (!q) {
      setDashResults([]);
      return;
    }

    let active = true;
    setDashLoading(true);
    supabase
      .from('items')
      .select('id, item_code, item_name, current_price, category')
      .eq('is_active', true)
      .or(`item_name.ilike.%${q}%,item_code.ilike.%${q}%`)
      .order('item_name', { ascending: true })
      .limit(8)
      .then(({ data, error }) => {
        if (!active) return;
        if (!error && data) {
          setDashResults(data);
        }
        setDashLoading(false);
      });

    return () => {
      active = false;
    };
  }, [debouncedDashQuery, isDashboard]);

  const getPageTitle = () => {
    if (isDashboard) return 'Dashboard';
    if (isInventory) return 'Data Barang';
    if (location.pathname.startsWith('/inventory/')) return 'Detail Barang';
    if (location.pathname === '/profile') return 'Profil User';
    return 'Inventory Price Monitoring';
  };

  return (
    <header className="sticky top-0 z-30 flex h-16 shrink-0 items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 bg-white/85 dark:bg-slate-900/85 backdrop-blur-md px-4 sm:px-6">
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          className="rounded-xl p-2 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 lg:hidden cursor-pointer"
          aria-label="Buka menu navigasi"
        >
          <Menu className="h-5 w-5" />
        </button>
        <h2 className="truncate text-base sm:text-lg font-semibold text-slate-900 dark:text-slate-100">
          {getPageTitle()}
        </h2>
      </div>

      {/* Conditional Search: ONLY on Dashboard and Data Barang */}
      {showSearch && (
        <div ref={dropdownRef} className="relative w-full max-w-xs sm:max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={isDashboard ? dashQuery : inventorySearch}
            onChange={(e) => {
              if (isDashboard) {
                setDashQuery(e.target.value);
                setDashOpen(true);
              } else {
                setInventorySearch(e.target.value);
              }
            }}
            onFocus={() => {
              if (isDashboard && dashQuery.trim()) setDashOpen(true);
            }}
            placeholder={
              isDashboard
                ? 'Cari barang (nama / kode)...'
                : 'Filter nama atau kode barang...'
            }
            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-9 pr-8 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white dark:focus:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 transition-all"
          />
          {(isDashboard ? dashQuery : inventorySearch) && (
            <button
              type="button"
              onClick={() => {
                if (isDashboard) {
                  setDashQuery('');
                  setDashResults([]);
                  setDashOpen(false);
                } else {
                  setInventorySearch('');
                }
              }}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-0.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
              aria-label="Hapus pencarian"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}

          {/* Dashboard Search Dropdown */}
          {isDashboard && dashOpen && dashQuery.trim() && (
            <div className="absolute right-0 mt-2 w-full min-w-[280px] rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xl overflow-hidden z-50">
              {dashLoading ? (
                <div className="p-4 text-center text-xs text-slate-500 dark:text-slate-400">
                  Mencari barang...
                </div>
              ) : dashResults.length === 0 ? (
                <div className="p-4 text-center text-xs text-slate-500 dark:text-slate-400">
                  Tidak ada barang yang cocok dengan &ldquo;{dashQuery}&rdquo;
                </div>
              ) : (
                <ul className="divide-y divide-slate-100 dark:divide-slate-800 max-h-72 overflow-y-auto">
                  {dashResults.map((item) => (
                    <li key={item.id}>
                      <button
                        type="button"
                        onClick={() => {
                          setDashOpen(false);
                          setDashQuery('');
                          navigate(`/inventory/${item.id}`);
                        }}
                        className="flex w-full items-center justify-between gap-3 px-4 py-2.5 text-left hover:bg-slate-50 dark:hover:bg-slate-800/70 transition-colors cursor-pointer"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-slate-900 dark:text-slate-100">
                            {item.item_name}
                          </p>
                          <p className="truncate text-xs text-slate-500 dark:text-slate-400 font-mono">
                            {item.item_code} {item.category ? `• ${item.category}` : ''}
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <span className="text-xs font-semibold tabular-nums text-indigo-600 dark:text-indigo-400">
                            {formatRupiah(item.current_price)}
                          </span>
                          <ArrowUpRight className="h-3.5 w-3.5 text-slate-400" />
                        </div>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>
      )}
    </header>
  );
}
