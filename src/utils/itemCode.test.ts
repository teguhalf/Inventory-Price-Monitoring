import { describe, it, expect } from 'vitest';
import { generateRandomItemCode } from './itemCode';

describe('generateRandomItemCode', () => {
  it('generates 3 uppercase letters followed by 5 digits', () => {
    for (let i = 0; i < 20; i += 1) {
      const code = generateRandomItemCode();
      expect(code).toMatch(/^[A-Z]{3}\d{5}$/);
    }
  });
});
