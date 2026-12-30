/**
 * Format number as Indonesian Rupiah (e.g. Rp12.000.000)
 */
export function formatRupiah(value: number | string | null | undefined): string {
  if (value === null || value === undefined || value === '') return 'Rp0';
  const num = typeof value === 'string' ? Number(value) : value;
  if (Number.isNaN(num)) return 'Rp0';

  const formatted = new Intl.NumberFormat('id-ID', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(Math.abs(num));

  return num < 0 ? `-Rp${formatted}` : `Rp${formatted}`;
}

/**
 * Calculate percentage change between oldPrice and newPrice.
 * Returns null if oldPrice is null, undefined, or 0 (to avoid division by zero).
 */
export function calculatePriceChangePercent(
  oldPrice: number | null | undefined,
  newPrice: number
): number | null {
  if (oldPrice === null || oldPrice === undefined || oldPrice === 0) {
    return null;
  }
  return ((newPrice - oldPrice) / oldPrice) * 100;
}

/**
 * Format percentage change with explicit + or - sign and Indonesian decimal comma.
 * Returns 'N/A' when oldPrice is 0 or null.
 */
export function formatPriceChangePercent(
  oldPrice: number | null | undefined,
  newPrice: number
): string {
  const pct = calculatePriceChangePercent(oldPrice, newPrice);
  if (pct === null) return 'N/A';

  const absFormatted = new Intl.NumberFormat('id-ID', {
    minimumFractionDigits: 1,
    maximumFractionDigits: 2,
  }).format(Math.abs(pct));

  if (pct > 0) return `+${absFormatted}%`;
  if (pct < 0) return `-${absFormatted}%`;
  return '0,0%';
}

/**
 * Format ISO date string in Indonesian locale (e.g. 30 Desember 2026)
 */
export function formatDateID(dateStr: string | Date | null | undefined, withTime = false): string {
  if (!dateStr) return '-';
  const date = typeof dateStr === 'string' ? new Date(dateStr) : dateStr;
  if (Number.isNaN(date.getTime())) return '-';

  const options: Intl.DateTimeFormatOptions = {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    ...(withTime ? { hour: '2-digit', minute: '2-digit' } : {}),
  };

  return new Intl.DateTimeFormat('id-ID', options).format(date);
}

/**
 * Format short date for charts and compact tables (e.g. 30 Des 2026)
 */
export function formatShortDateID(dateStr: string | Date | null | undefined): string {
  if (!dateStr) return '-';
  const date = typeof dateStr === 'string' ? new Date(dateStr) : dateStr;
  if (Number.isNaN(date.getTime())) return '-';

  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(date);
}

/**
 * Extract initials from a full name or email
 */
export function getInitials(name?: string | null, email?: string | null): string {
  const source = (name && name.trim()) || (email && email.split('@')[0]) || 'U';
  const parts = source.trim().split(/\s+/);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}
