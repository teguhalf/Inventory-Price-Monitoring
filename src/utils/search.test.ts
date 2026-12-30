import { describe, expect, it } from 'vitest';
import { itemSearchFilter } from './search';

describe('itemSearchFilter', () => {
  it('membungkus koma dan kurung sebagai satu nilai', () => {
    expect(itemSearchFilter(' Kabel (2,5mm) ')).toBe(
      'item_name.ilike."%Kabel (2,5mm)%",item_code.ilike."%Kabel (2,5mm)%"'
    );
  });
  it('meng-escape tanda kutip', () => {
    expect(itemSearchFilter('14"')).toContain('"%14\\"%"');
  });
});
