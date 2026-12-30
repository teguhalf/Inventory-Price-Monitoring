const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const DIGITS = '0123456789';

/**
 * Generates a random item code: 3 random uppercase letters followed by 5 random digits (e.g. ABC12345).
 */
export function generateRandomItemCode(): string {
  let letters = '';
  for (let i = 0; i < 3; i += 1) {
    letters += LETTERS[Math.floor(Math.random() * LETTERS.length)];
  }
  let digits = '';
  for (let i = 0; i < 5; i += 1) {
    digits += DIGITS[Math.floor(Math.random() * DIGITS.length)];
  }
  return `${letters}${digits}`;
}
