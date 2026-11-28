/**
 * E-mail Code Tests
 *
 * The code is 6 digits; the server keeps only its hash. The message that carries it says nothing else.
 */

import { generateCode, hashCode, codesEqual, buildVerificationMessage } from '../../src/services/emailCode.service.js';

describe('generateCode', () => {
  test('keeps the leading zeros', () => {
    expect(generateCode(() => 42)).toBe('000042');
  });

  test('is always made of 6 digits', () => {
    for (let i = 0; i < 1000; i++) {
      expect(generateCode()).toMatch(/^\d{6}$/);
    }
  });
});

describe('hashCode', () => {
  const hash = (overrides = {}) => {
    const { playerId = 'p1', purpose = 'verify_email', code = '123456', secret = 'secret' } = overrides;
    return hashCode(playerId, purpose, code, secret);
  };

  test('is the same for the same data, in hexadecimal', () => {
    expect(hash()).toBe(hash());
    expect(hash()).toMatch(/^[0-9a-f]{64}$/);
  });

  test('changes with the player, the purpose, the code and the secret', () => {
    const base = hash();
    expect(hash({ playerId: 'p2' })).not.toBe(base);
    expect(hash({ purpose: 'password_reset' })).not.toBe(base);
    expect(hash({ code: '123457' })).not.toBe(base);
    expect(hash({ secret: 'other' })).not.toBe(base);
  });

  test('does not contain the code', () => {
    expect(hash()).not.toContain('123456');
  });
});

describe('codesEqual', () => {
  test('is true for the same hash and false for another one', () => {
    const a = hashCode('p1', 'verify_email', '123456', 's');
    expect(codesEqual(a, hashCode('p1', 'verify_email', '123456', 's'))).toBe(true);
    expect(codesEqual(a, hashCode('p1', 'verify_email', '654321', 's'))).toBe(false);
  });

  test('is false, and does not throw, for strings of different length', () => {
    expect(codesEqual('abc', 'abcd')).toBe(false);
    expect(codesEqual('', 'abc')).toBe(false);
  });
});

describe('buildVerificationMessage', () => {
  const { subject, text } = buildVerificationMessage({ code: '123456', ttlMinutes: 10 });

  test('has the code and how long it lasts', () => {
    expect(text).toContain('123456');
    expect(text).toContain('10 minuti');
    expect(subject).not.toContain('123456');
  });

  test('says to ignore the message to who did not ask for it', () => {
    expect(text).toMatch(/se non sei stato tu, ignora questo messaggio/i);
  });

  test('has no link, no money and nothing else of the account', () => {
    expect(text).not.toMatch(/http|www\.|euro|€/i);
    expect(text.split('\n').filter(Boolean).length).toBeLessThanOrEqual(4);
  });
});
