/**
 * Recovery of the password with a code, in the memory store
 *
 * The code is for the password, not for the address: it only works for an account whose address is verified
 * and still the one the code was sent to. In one step it changes the password, ends every session and uses
 * the code up. The audit log says that the password was recovered, never with what.
 */

import { jest } from '@jest/globals';
import { createMemoryStore } from '../../src/db/store.js';

const ANNA = 'anna@example.com';
const player = { type: 'player', id: 'p1' };
const issue = { email: ANNA, codeHash: 'reset-hash', ttlSeconds: 600, cooldownSeconds: 60 };
const recover = (overrides = {}) => ({ codeHash: 'reset-hash', maxAttempts: 5, passwordHash: 'new-hash', actor: player, ...overrides });
const NOW = new Date('2026-12-01T10:00:00Z');

describe('recovery of the password in the memory store', () => {
  let store;

  beforeEach(async () => {
    jest.useFakeTimers({ now: NOW });
    store = createMemoryStore();
    await store.createAccount({ id: 'p1' }, { username: 'Anna', usernameKey: 'anna', passwordHash: 'old-hash', email: ANNA });
    await store.createAccount({ id: 'p2' }, { username: 'Carlo', usernameKey: 'carlo', passwordHash: 'h2', email: 'carlo@example.com' });
    await store.issueEmailCode('p1', 'verify_email', { ...issue, codeHash: 'verify-hash' });
    await store.verifyEmailCode('p1', 'verify_email', { codeHash: 'verify-hash', maxAttempts: 5, actor: player });
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  const advance = (seconds) => jest.setSystemTime(new Date(Date.now() + seconds * 1000));

  describe('findAccountByVerifiedEmail', () => {
    test('finds the account that has verified the address, with whether it is suspended', async () => {
      await expect(store.findAccountByVerifiedEmail(ANNA)).resolves.toEqual({ playerId: 'p1', suspended: false });

      await store.setAccountSuspended('p1', true, { actor: { type: 'system' }, reason: 'prova' });

      await expect(store.findAccountByVerifiedEmail(ANNA)).resolves.toEqual({ playerId: 'p1', suspended: true });
    });

    test('does not find an address that is not verified, or that nobody has', async () => {
      await expect(store.findAccountByVerifiedEmail('carlo@example.com')).resolves.toBeNull();
      await expect(store.findAccountByVerifiedEmail('nobody@example.com')).resolves.toBeNull();
    });
  });

  test('a code made to verify the address does not recover a password, even with the same hash', async () => {
    await store.issueEmailCode('p1', 'verify_email', { ...issue, codeHash: 'same-hash', cooldownSeconds: 0 });

    await expect(store.resetPasswordWithCode('p1', recover({ codeHash: 'same-hash' }))).resolves.toEqual({ status: 'invalid' });
    await expect(store.getPasswordHash('p1')).resolves.toBe('old-hash');
  });

  describe('resetPasswordWithCode', () => {
    beforeEach(async () => {
      await store.issueEmailCode('p1', 'password_reset', issue);
    });

    test('changes the password, ends the sessions, uses the code up and writes password_recovered', async () => {
      await store.resetAccountPassword('p1', 'temporary-hash', { actor: { type: 'system' }, reason: 'prova' });
      await store.createRefreshToken({ tokenHash: 'rt1', familyId: 'f1', playerId: 'p1', expiresAt: new Date(Date.now() + 86400000) });
      const before = (await store.findAccountById('p1')).sessionVersion;

      await expect(store.resetPasswordWithCode('p1', recover())).resolves.toEqual({ status: 'recovered' });

      await expect(store.getPasswordHash('p1')).resolves.toBe('new-hash');
      await expect(store.findAccountById('p1')).resolves.toMatchObject({ mustChangePassword: false, sessionVersion: before + 1 });
      await expect(store.rotateRefreshToken('rt1', { tokenHash: 'rt2', expiresAt: new Date(Date.now() + 86400000), graceSeconds: 10 })).resolves.toBeNull();
      await expect(store.resetPasswordWithCode('p1', recover())).resolves.toEqual({ status: 'invalid' });
      const [event] = await store.listAuditEvents({ targetId: 'p1', limit: 1 });
      expect(event).toMatchObject({ action: 'password_recovered', actorId: 'p1', details: {} });
    });

    test('a wrong code counts a try, and after the maximum even the right code is invalid', async () => {
      for (let i = 0; i < 3; i++) {
        await expect(store.resetPasswordWithCode('p1', recover({ codeHash: 'wrong', maxAttempts: 3 }))).resolves.toEqual({ status: 'invalid' });
      }

      await expect(store.resetPasswordWithCode('p1', recover({ maxAttempts: 3 }))).resolves.toEqual({ status: 'invalid' });
      await expect(store.getPasswordHash('p1')).resolves.toBe('old-hash');
    });

    test('an expired code is invalid, and so is one that was never asked for', async () => {
      advance(601);
      await expect(store.resetPasswordWithCode('p1', recover())).resolves.toEqual({ status: 'invalid' });
      await expect(store.resetPasswordWithCode('p2', recover({ codeHash: 'any' }))).resolves.toEqual({ status: 'invalid' });
    });

    test('a code sent to an address that is not the one of the account any more is invalid', async () => {
      await store.setAccountEmail('p1', 'new@example.com', { actor: player });

      await expect(store.resetPasswordWithCode('p1', recover())).resolves.toEqual({ status: 'invalid' });
      await expect(store.getPasswordHash('p1')).resolves.toBe('old-hash');
    });

    test('a suspended account does not recover', async () => {
      await store.setAccountSuspended('p1', true, { actor: { type: 'system' }, reason: 'prova' });

      await expect(store.resetPasswordWithCode('p1', recover())).resolves.toEqual({ status: 'invalid' });
    });

    test('an account that does not exist is invalid', async () => {
      await expect(store.resetPasswordWithCode('ghost', recover())).resolves.toEqual({ status: 'invalid' });
    });

    test('the audit log has neither the address, nor the code, nor the password', async () => {
      await store.resetPasswordWithCode('p1', recover());

      const text = JSON.stringify(await store.listAuditEvents({ targetId: 'p1' }));

      expect(text).not.toContain(ANNA);
      expect(text).not.toContain('reset-hash');
      expect(text).not.toContain('new-hash');
    });
  });
});
