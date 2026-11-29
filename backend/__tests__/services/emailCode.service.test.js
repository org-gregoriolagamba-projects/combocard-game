/**
 * E-mail Code Tests
 *
 * The code is 6 digits; the server keeps only its hash. The message that carries it says nothing else.
 */

import { jest } from '@jest/globals';
import { generateCode, hashCode, codesEqual, buildVerificationMessage, buildPasswordResetMessage, createRecipientLimiter } from '../../src/services/emailCode.service.js';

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

describe('createRecipientLimiter', () => {
  const HOUR = 3600 * 1000;

  test('lets an address have its codes up to the maximum in an hour, then says how long to wait', () => {
    const limiter = createRecipientLimiter({ max: 3, windowMs: HOUR });

    expect(limiter.take('a@example.com', 0)).toEqual({ allowed: true });
    expect(limiter.take('a@example.com', 1000)).toEqual({ allowed: true });
    expect(limiter.take('a@example.com', 2000)).toEqual({ allowed: true });
    expect(limiter.take('a@example.com', 3000)).toEqual({ allowed: false, retryAfter: 3597 });
  });

  test('the refused tries do not count, and the window slides', () => {
    const limiter = createRecipientLimiter({ max: 2, windowMs: HOUR });
    limiter.take('a@example.com', 0);
    limiter.take('a@example.com', 10 * 60 * 1000);

    expect(limiter.take('a@example.com', 20 * 60 * 1000).allowed).toBe(false);
    expect(limiter.take('a@example.com', 20 * 60 * 1000).allowed).toBe(false);
    // the first one is out of the hour: one place is free again, only one
    expect(limiter.take('a@example.com', HOUR + 1000).allowed).toBe(true);
    expect(limiter.take('a@example.com', HOUR + 2000).allowed).toBe(false);
  });

  test('every address has its own count, whatever the case', () => {
    const limiter = createRecipientLimiter({ max: 1, windowMs: HOUR });

    expect(limiter.take('a@example.com', 0).allowed).toBe(true);
    expect(limiter.take('A@Example.com', 1).allowed).toBe(false);
    expect(limiter.take('b@example.com', 2).allowed).toBe(true);
  });

  test('forgets the addresses that have no code in the window, so that it does not grow without end', () => {
    const limiter = createRecipientLimiter({ max: 1, windowMs: HOUR });
    for (let i = 0; i < 50; i++) {
      limiter.take(`user${i}@example.com`, 0);
    }

    limiter.take('late@example.com', 2 * HOUR);

    expect(limiter.size()).toBe(1);
  });

  test('reset empties it', () => {
    const limiter = createRecipientLimiter({ max: 1, windowMs: HOUR });
    limiter.take('a@example.com', 0);

    limiter.reset();

    expect(limiter.take('a@example.com', 1).allowed).toBe(true);
  });
});

describe('the message of the recovery of the password', () => {
  test('has the code, how long it lasts and what to do if it was not asked for, and nothing else', () => {
    const { subject, text } = buildPasswordResetMessage({ code: '654321', ttlMinutes: 10 });

    expect(subject).toBe('Il tuo codice per reimpostare la password di ComboCard');
    expect(text).toContain('654321');
    expect(text).toContain('10 minuti');
    expect(text).toMatch(/se non sei stato tu, ignora questo messaggio/i);
    expect(text).not.toMatch(/http|www\.|euro|€/i);
    expect(subject).not.toContain('654321');
  });

  test('is not the message of the verification of the address', () => {
    expect(buildPasswordResetMessage({ code: '111111', ttlMinutes: 10 }).text).toMatch(/reimpostare la password/);
    expect(buildVerificationMessage({ code: '111111', ttlMinutes: 10 }).text).not.toMatch(/reimpostare/);
  });
});
