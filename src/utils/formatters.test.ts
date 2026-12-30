import { describe, expect, it } from 'vitest';
import {
  calculatePriceChangePercent,
  formatPriceChangePercent,
  formatRupiah,
  getInitials,
} from './formatters';

describe('formatRupiah', () => {
  it('formats positive integers with Indonesian thousand separators', () => {
    expect(formatRupiah(12000000)).toBe('Rp12.000.000');
    expect(formatRupiah(0)).toBe('Rp0');
    expect(formatRupiah('150000')).toBe('Rp150.000');
  });

  it('handles null, undefined, and negative numbers safely', () => {
    expect(formatRupiah(null)).toBe('Rp0');
    expect(formatRupiah(undefined)).toBe('Rp0');
    expect(formatRupiah(-5000)).toBe('-Rp5.000');
  });
});

describe('formatPriceChangePercent', () => {
  it('formats price increases with a plus sign and comma decimal', () => {
    expect(formatPriceChangePercent(12000000, 13500000)).toBe('+12,5%');
  });

  it('formats price decreases with a minus sign', () => {
    expect(formatPriceChangePercent(100000, 80000)).toBe('-20,0%');
  });

  it('returns N/A when oldPrice is 0 or null to avoid division by zero', () => {
    expect(calculatePriceChangePercent(0, 50000)).toBeNull();
    expect(formatPriceChangePercent(0, 50000)).toBe('N/A');
    expect(formatPriceChangePercent(null, 50000)).toBe('N/A');
  });
});

describe('getInitials', () => {
  it('extracts up to 2 uppercase initials from name or email', () => {
    expect(getInitials('Budi Santoso', 'budi@example.com')).toBe('BS');
    expect(getInitials(null, 'admin@company.com')).toBe('AD');
  });
});
