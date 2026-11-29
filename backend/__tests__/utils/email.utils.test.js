/**
 * E-mail Utility Tests
 */

import { maskEmail } from '../../src/utils/email.utils.js';

describe('maskEmail', () => {
  test.each([
    ['anna.rossi@gmail.com', 'a***@gmail.com'],
    ['a@x.it', 'a***@x.it'],
    ['carlo@sub.example.co.uk', 'c***@sub.example.co.uk'],
  ])('%s becomes %s', (address, masked) => {
    expect(maskEmail(address)).toBe(masked);
  });

  test('nothing stays null', () => {
    expect(maskEmail(null)).toBeNull();
    expect(maskEmail(undefined)).toBeNull();
  });

  test('something that is not an address is hidden entirely', () => {
    expect(maskEmail('not an address')).toBe('***');
  });

  test('never contains the rest of the part before the @', () => {
    expect(maskEmail('secretname@example.com')).not.toContain('ecretname');
  });
});
