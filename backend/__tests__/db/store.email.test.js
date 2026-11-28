/**
 * E-mail on the account, in the memory store
 *
 * An address is kept with the account, not verified until the code that was sent to it comes back. A code
 * lasts a little, has a few tries, replaces the one before and is only a hash. The audit log says that an
 * address was verified or changed, never which one.
 */

import { jest } from '@jest/globals';
import { createMemoryStore } from '../../src/db/store.js';

const ANNA = 'anna@example.com';
const player = { type: 'player', id: 'p1' };
const issue = { email: ANNA, codeHash: 'hash-1', ttlSeconds: 600, cooldownSeconds: 60 };
const verify = (codeHash = 'hash-1') => ({ codeHash, maxAttempts: 5, actor: player });
const NOW = new Date('2026-12-01T10:00:00Z');

describe('e-mail of the memory store', () => {
  let store;

  beforeEach(async () => {
    jest.useFakeTimers({ now: NOW });
    store = createMemoryStore();
    await store.createAccount({ id: 'p1' }, { username: 'Anna', usernameKey: 'anna', passwordHash: 'h1', email: ANNA });
    await store.createAccount({ id: 'p2' }, { username: 'Carlo', usernameKey: 'carlo', passwordHash: 'h2', email: 'carlo@example.com' });
    await store.createAccount({ id: 'p3' }, { username: 'Dora', usernameKey: 'dora', passwordHash: 'h3' });
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  const advance = (seconds) => jest.setSystemTime(new Date(Date.now() + seconds * 1000));

  test('stores the address given, not verified', async () => {
    await expect(store.findAccountById('p1')).resolves.toMatchObject({ email: ANNA, emailVerified: false });
    await expect(store.findAccountById('p3')).resolves.toMatchObject({ email: null, emailVerified: false });
  });

  test('findAccountById and findAccountByUsernameKey return the e-mail and whether it is verified', async () => {
    await store.issueEmailCode('p1', 'verify_email', issue);
    await store.verifyEmailCode('p1', 'verify_email', verify());

    await expect(store.findAccountById('p1')).resolves.toMatchObject({ email: ANNA, emailVerified: true });
    await expect(store.findAccountByUsernameKey('anna')).resolves.toMatchObject({ email: ANNA, emailVerified: true });
    await expect(store.getAccount('p1')).resolves.toMatchObject({ email: ANNA, emailVerified: true });
    const { items } = await store.listAccounts();
    expect(items.find((a) => a.playerId === 'p1')).toMatchObject({ email: ANNA, emailVerified: true });
  });

  describe('setAccountEmail', () => {
    test('makes the address not verified, drops the pending code and writes email_changed without the address', async () => {
      await store.issueEmailCode('p1', 'verify_email', issue);
      await store.verifyEmailCode('p1', 'verify_email', verify());
      await store.issueEmailCode('p1', 'verify_email', { ...issue, cooldownSeconds: 0 });

      await expect(store.setAccountEmail('p1', 'new@example.com', { actor: player })).resolves.toEqual({ email: 'new@example.com', changed: true });

      await expect(store.findAccountById('p1')).resolves.toMatchObject({ email: 'new@example.com', emailVerified: false });
      await expect(store.verifyEmailCode('p1', 'verify_email', verify())).resolves.toEqual({ status: 'invalid' });
      const [event] = await store.listAuditEvents({ targetId: 'p1', limit: 1 });
      expect(event).toMatchObject({ action: 'email_changed', actorId: 'p1', details: { hadEmail: true, wasVerified: true } });
      expect(JSON.stringify(event)).not.toContain('new@example.com');
    });

    test('on the same address changes nothing', async () => {
      await expect(store.setAccountEmail('p1', ANNA, { actor: player })).resolves.toEqual({ email: ANNA, changed: false });

      expect((await store.listAuditEvents({ targetId: 'p1' })).filter((e) => e.action === 'email_changed')).toEqual([]);
    });

    test('adds the first address to an account that had none', async () => {
      await store.setAccountEmail('p3', 'dora@example.com', { actor: { type: 'player', id: 'p3' } });

      await expect(store.findAccountById('p3')).resolves.toMatchObject({ email: 'dora@example.com', emailVerified: false });
      const [event] = await store.listAuditEvents({ targetId: 'p3', limit: 1 });
      expect(event.details).toEqual({ hadEmail: false, wasVerified: false });
    });

    test('an account that does not exist gives null', async () => {
      await expect(store.setAccountEmail('ghost', 'x@example.com', { actor: player })).resolves.toBeNull();
    });
  });

  describe('issueEmailCode', () => {
    test('replaces the code, and inside the cooldown it refuses with retryAfter', async () => {
      await expect(store.issueEmailCode('p1', 'verify_email', issue)).resolves.toEqual({ issued: true, expiresAt: new Date(NOW.getTime() + 600000) });

      advance(30);
      await expect(store.issueEmailCode('p1', 'verify_email', { ...issue, codeHash: 'hash-2' })).resolves.toEqual({ issued: false, retryAfter: 30 });

      advance(31);
      await expect(store.issueEmailCode('p1', 'verify_email', { ...issue, codeHash: 'hash-2' })).resolves.toMatchObject({ issued: true });
      await expect(store.verifyEmailCode('p1', 'verify_email', verify('hash-1'))).resolves.toEqual({ status: 'invalid' });
      await expect(store.verifyEmailCode('p1', 'verify_email', verify('hash-2'))).resolves.toEqual({ status: 'verified' });
    });

    test('an account that does not exist gives null', async () => {
      await expect(store.issueEmailCode('ghost', 'verify_email', issue)).resolves.toBeNull();
    });
  });

  describe('verifyEmailCode', () => {
    test('the right code verifies, deletes the code and writes email_verified', async () => {
      await store.issueEmailCode('p1', 'verify_email', issue);

      await expect(store.verifyEmailCode('p1', 'verify_email', verify())).resolves.toEqual({ status: 'verified' });

      await expect(store.findAccountById('p1')).resolves.toMatchObject({ emailVerified: true });
      await expect(store.verifyEmailCode('p1', 'verify_email', verify())).resolves.toEqual({ status: 'invalid' });
      const [event] = await store.listAuditEvents({ targetId: 'p1', limit: 1 });
      expect(event).toMatchObject({ action: 'email_verified', actorId: 'p1', details: {} });
    });

    test('a wrong code counts a try, and after the maximum even the right code is invalid', async () => {
      await store.issueEmailCode('p1', 'verify_email', issue);

      for (let i = 0; i < 3; i++) {
        await expect(store.verifyEmailCode('p1', 'verify_email', { ...verify('wrong'), maxAttempts: 3 })).resolves.toEqual({ status: 'invalid' });
      }

      await expect(store.verifyEmailCode('p1', 'verify_email', { ...verify(), maxAttempts: 3 })).resolves.toEqual({ status: 'invalid' });
      await expect(store.findAccountById('p1')).resolves.toMatchObject({ emailVerified: false });
    });

    test('an expired code is invalid', async () => {
      await store.issueEmailCode('p1', 'verify_email', issue);

      advance(601);

      await expect(store.verifyEmailCode('p1', 'verify_email', verify())).resolves.toEqual({ status: 'invalid' });
    });

    test('without a code it is invalid, with the same answer', async () => {
      await expect(store.verifyEmailCode('p1', 'verify_email', verify())).resolves.toEqual({ status: 'invalid' });
    });

    test('the same address verified by another account gives taken and stays not verified', async () => {
      await store.setAccountEmail('p2', ANNA, { actor: player });
      await store.issueEmailCode('p1', 'verify_email', issue);
      await store.issueEmailCode('p2', 'verify_email', issue);
      await expect(store.verifyEmailCode('p1', 'verify_email', verify())).resolves.toEqual({ status: 'verified' });

      await expect(store.verifyEmailCode('p2', 'verify_email', verify())).resolves.toEqual({ status: 'taken' });

      await expect(store.findAccountById('p2')).resolves.toMatchObject({ email: ANNA, emailVerified: false });
    });

    test('a purpose other than verify_email is not handled here', async () => {
      await expect(store.verifyEmailCode('p1', 'password_reset', verify())).rejects.toThrow(TypeError);
    });
  });

  test('emailTaken is true only for an address verified by another account', async () => {
    await expect(store.emailTaken(ANNA)).resolves.toBe(false);

    await store.issueEmailCode('p1', 'verify_email', issue);
    await store.verifyEmailCode('p1', 'verify_email', verify());

    await expect(store.emailTaken(ANNA)).resolves.toBe(true);
    await expect(store.emailTaken(ANNA, { exceptPlayerId: 'p1' })).resolves.toBe(false);
    await expect(store.emailTaken('carlo@example.com')).resolves.toBe(false);
  });

  test('deleteAccount removes the address with the account and the codes', async () => {
    await store.issueEmailCode('p1', 'verify_email', issue);
    await store.verifyEmailCode('p1', 'verify_email', verify());
    await store.issueEmailCode('p1', 'verify_email', { ...issue, cooldownSeconds: 0 });

    await store.deleteAccount('p1', { actor: { type: 'system' } });

    await expect(store.findAccountById('p1')).resolves.toBeNull();
    await expect(store.emailTaken(ANNA)).resolves.toBe(false);
    await expect(store.verifyEmailCode('p1', 'verify_email', verify())).resolves.toEqual({ status: 'invalid' });
  });

  test('deleteExpiredEmailCodes removes only the codes expired for more than a day', async () => {
    await store.issueEmailCode('p1', 'verify_email', issue);
    advance(2 * 24 * 3600);
    await expect(store.deleteExpiredEmailCodes()).resolves.toBe(1);

    await store.issueEmailCode('p2', 'verify_email', { ...issue, email: 'carlo@example.com' });
    advance(3600);

    // expired for an hour, not for a day: it stays
    await expect(store.deleteExpiredEmailCodes()).resolves.toBe(0);
  });

  test('issuing a code cleans the codes of any account that expired more than a day ago', async () => {
    await store.issueEmailCode('p1', 'verify_email', issue);
    advance(2 * 24 * 3600);

    await store.issueEmailCode('p2', 'verify_email', { ...issue, email: 'carlo@example.com' });

    await expect(store.deleteExpiredEmailCodes()).resolves.toBe(0);
  });

  test('no audit event of these operations has the address or the code', async () => {
    await store.setAccountEmail('p1', 'secret.address@example.com', { actor: player });
    await store.issueEmailCode('p1', 'verify_email', { ...issue, email: 'secret.address@example.com', codeHash: 'secret-hash' });
    await store.verifyEmailCode('p1', 'verify_email', verify('secret-hash'));

    const text = JSON.stringify(await store.listAuditEvents({ targetId: 'p1' }));

    expect(text).not.toContain('secret.address');
    expect(text).not.toContain('secret-hash');
  });
});
