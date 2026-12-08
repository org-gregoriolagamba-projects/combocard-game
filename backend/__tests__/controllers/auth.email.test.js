/**
 * E-mail of the account: the controllers
 *
 * The real controllers on the memory store, with the mail in memory. The address is asked at the
 * registration and verified with a code; an answer about a code never says why it was refused, and nothing
 * that is logged or answered carries the address of somebody else or a code.
 */

import { jest } from '@jest/globals';
import { register, login, refresh, setEmail, requestEmailCode, verifyEmail } from '../../src/controllers/auth.controller.js';
import { createMemoryStore } from '../../src/db/store.js';
import mailConfig from '../../src/config/mail.js';
import { clearOutbox, getOutbox } from '../../src/services/mail.service.js';
import { hashPassword } from '../../src/services/auth.service.js';
import { recipientLimiter } from '../../src/services/emailCode.service.js';

const PASSWORD = 'correct horse';
const ANNA = 'anna@example.com';

function createContext() {
  const io = { to: () => ({ emit: () => {} }), in: () => ({ disconnectSockets: () => {} }) };
  const context = { gameState: { games: {}, players: {} }, store: createMemoryStore(), cookie: null, io };

  context.call = (handler, { body = {}, cookie = context.cookie, auth } = {}) =>
    new Promise((resolve, reject) => {
      const result = { status: 200 };
      const res = {
        cookie: (_name, value) => {
          context.cookie = value;
        },
        clearCookie: () => {
          context.cookie = null;
        },
        set(name, value) {
          (result.headers ??= {})[name] = value;
          return res;
        },
        status(code) {
          result.status = code;
          return res;
        },
        json(payload) {
          resolve({ ...payload, ...result });
          return res;
        },
      };
      handler(
        { body, cookies: cookie ? { combocard_refresh: cookie } : {}, gameState: context.gameState, store: context.store, io: context.io, auth },
        res,
        reject,
      );
    });

  return context;
}

const signUp = (ctx, { username = 'Anna', email = ANNA } = {}) =>
  ctx.call(register, { body: { username, password: PASSWORD, email, acceptTerms: true, termsVersion: '2026-3' } });
const asPlayer = (res) => ({ playerId: res.data.player.id, role: 'player' });
const lastCode = (address) => getOutbox(address).at(-1)?.text.match(/\b(\d{6})\b/)?.[1];

describe('e-mail of the account', () => {
  let ctx;
  let errorSpy;

  beforeEach(() => {
    jest.useFakeTimers({
      now: new Date('2026-12-01T10:00:00Z'),
      doNotFake: ['nextTick', 'setImmediate', 'clearImmediate', 'setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'queueMicrotask'],
    });
    mailConfig.provider = 'memory';
    recipientLimiter.reset();
    clearOutbox();
    ctx = createContext();
    errorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
    mailConfig.provider = 'console';
  });

  describe('register', () => {
    test('creates the account with the address not verified and sends the code to it', async () => {
      const res = await signUp(ctx);

      expect(res.status).toBe(201);
      expect(res.data.email).toEqual({ address: ANNA, verified: false, codeSent: true });
      await expect(ctx.store.findAccountByUsernameKey('anna')).resolves.toMatchObject({ email: ANNA, emailVerified: false });
      expect(getOutbox(ANNA)).toHaveLength(1);
      expect(lastCode(ANNA)).toMatch(/^\d{6}$/);
    });

    test('the account is created even if the code cannot be sent', async () => {
      mailConfig.provider = null;

      const res = await signUp(ctx);

      expect(res.status).toBe(201);
      expect(res.data.email).toEqual({ address: ANNA, verified: false, codeSent: false });
      expect(Object.keys(ctx.gameState.players)).toHaveLength(1);
      await expect(ctx.store.findAccountByUsernameKey('anna')).resolves.not.toBeNull();
    });

    test('an address that another account has verified is refused with 409, and nothing is left', async () => {
      const first = await signUp(ctx);
      await ctx.call(verifyEmail, { auth: asPlayer(first), body: { code: lastCode(ANNA) } });

      await expect(signUp(ctx, { username: 'Carlo' })).rejects.toMatchObject({ statusCode: 409, message: 'Email already in use' });

      expect(Object.keys(ctx.gameState.players)).toHaveLength(1);
      await expect(ctx.store.findAccountByUsernameKey('carlo')).resolves.toBeNull();
    });

    test('an address that another account holds without having verified it is accepted', async () => {
      await signUp(ctx);

      const res = await signUp(ctx, { username: 'Carlo' });

      expect(res.status).toBe(201);
      expect(res.data.email.address).toBe(ANNA);
    });

    test('the answer is not cached, because it carries the address', async () => {
      const res = await signUp(ctx);

      expect(res.headers['Cache-Control']).toBe('no-store');
    });

    test('a failure to send does not write the address in the log', async () => {
      mailConfig.provider = null;

      await signUp(ctx);

      expect(JSON.stringify(errorSpy.mock.calls)).not.toContain(ANNA);
    });
  });

  describe('an address cannot be flooded with codes', () => {
    test('after the third code in an hour to the same address nothing is sent, and the account is still created', async () => {
      for (const username of ['Uno', 'Due', 'Tre']) {
        await signUp(ctx, { username });
      }

      const fourth = await signUp(ctx, { username: 'Quattro' });

      expect(fourth.status).toBe(201);
      expect(fourth.data.email).toEqual({ address: ANNA, verified: false, codeSent: false });
      expect(getOutbox(ANNA)).toHaveLength(3);
    });

    test('asking for another code once the address is at its limit is a 429 with retryAfter', async () => {
      const first = await signUp(ctx, { username: 'Uno' });
      await signUp(ctx, { username: 'Due' });
      await signUp(ctx, { username: 'Tre' });
      jest.setSystemTime(new Date('2026-12-01T10:02:00Z'));

      const failure = await ctx.call(requestEmailCode, { auth: asPlayer(first) }).catch((err) => err);

      // Nothing was sent: the answer says it is the limit of the address, not a code sent a moment ago
      expect(failure).toMatchObject({ statusCode: 429, reason: 'recipient' });
      expect(failure.retryAfter).toBeGreaterThan(0);
      expect(getOutbox(ANNA)).toHaveLength(3);
    });

    test('changing to an address at its limit saves it and says that no code was sent', async () => {
      const session = asPlayer(await signUp(ctx, { username: 'Uno', email: 'uno@example.com' }));
      for (const username of ['Due', 'Tre', 'Quattro']) {
        await signUp(ctx, { username, email: 'busy@example.com' });
      }

      const res = await ctx.call(setEmail, { auth: session, body: { email: 'busy@example.com', password: PASSWORD } });

      expect(res.data.email).toEqual({ address: 'busy@example.com', verified: false, codeSent: false });
    });

    test('someone who registered with an address that its owner has verified since cannot keep sending codes to it', async () => {
      const squatter = asPlayer(await signUp(ctx, { username: 'Squatter' }));
      const owner = asPlayer(await signUp(ctx, { username: 'Owner' }));
      await ctx.call(verifyEmail, { auth: owner, body: { code: lastCode(ANNA) } });
      jest.setSystemTime(new Date('2026-12-01T10:02:00Z'));

      await expect(ctx.call(requestEmailCode, { auth: squatter })).rejects.toMatchObject({ statusCode: 409, message: 'Email already in use' });
    });
  });

  describe('login and refresh', () => {
    test('carry the e-mail of the account, verified or not', async () => {
      const created = await signUp(ctx);

      const logged = await ctx.call(login, { body: { username: 'Anna', password: PASSWORD } });
      expect(logged.data.email).toEqual({ address: ANNA, verified: false });
      expect(logged.headers['Cache-Control']).toBe('no-store');

      await ctx.call(verifyEmail, { auth: asPlayer(created), body: { code: lastCode(ANNA) } });
      const renewed = await ctx.call(refresh, { cookie: ctx.cookie });
      expect(renewed.data.email).toEqual({ address: ANNA, verified: true });
      expect(renewed.headers['Cache-Control']).toBe('no-store');
    });

    test('an account without an address has email null', async () => {
      await ctx.store.createAccount({ id: 'old' }, { username: 'Vecchio', usernameKey: 'vecchio', passwordHash: await hashPassword(PASSWORD) });
      ctx.gameState.players.old = { id: 'old', name: 'Vecchio', credits: 0 };

      const logged = await ctx.call(login, { body: { username: 'Vecchio', password: PASSWORD } });

      expect(logged.data.email).toBeNull();
    });
  });

  describe('setEmail', () => {
    let session;
    let oldCode;

    beforeEach(async () => {
      session = asPlayer(await signUp(ctx));
      oldCode = lastCode(ANNA);
      clearOutbox();
    });

    test('a wrong password is a 400, not a 401', async () => {
      await expect(ctx.call(setEmail, { auth: session, body: { email: 'new@example.com', password: 'wrong' } }))
        .rejects.toMatchObject({ statusCode: 400 });
    });

    test('the same address is a 400', async () => {
      await expect(ctx.call(setEmail, { auth: session, body: { email: ANNA, password: PASSWORD } }))
        .rejects.toMatchObject({ statusCode: 400 });
    });

    test('an address that another account has verified is a 409', async () => {
      const other = await signUp(ctx, { username: 'Carlo', email: 'carlo@example.com' });
      await ctx.call(verifyEmail, { auth: asPlayer(other), body: { code: lastCode('carlo@example.com') } });

      await expect(ctx.call(setEmail, { auth: session, body: { email: 'carlo@example.com', password: PASSWORD } }))
        .rejects.toMatchObject({ statusCode: 409 });
    });

    test('sets the address not verified and sends the code to the new one', async () => {
      const res = await ctx.call(setEmail, { auth: session, body: { email: 'new@example.com', password: PASSWORD } });

      expect(res.data.email).toEqual({ address: 'new@example.com', verified: false, codeSent: true });
      expect(res.headers['Cache-Control']).toBe('no-store');
      expect(getOutbox('new@example.com')).toHaveLength(1);
      expect(getOutbox(ANNA)).toHaveLength(0);
      await expect(ctx.store.findAccountById(session.playerId)).resolves.toMatchObject({ email: 'new@example.com', emailVerified: false });
    });

    test('the change is made even if the code cannot be sent', async () => {
      mailConfig.provider = null;

      const res = await ctx.call(setEmail, { auth: session, body: { email: 'new@example.com', password: PASSWORD } });

      expect(res.data.email).toEqual({ address: 'new@example.com', verified: false, codeSent: false });
    });

    test('the code of the old address does not work any more', async () => {
      await ctx.call(setEmail, { auth: session, body: { email: 'new@example.com', password: PASSWORD } });

      await expect(ctx.call(verifyEmail, { auth: session, body: { code: oldCode } })).rejects.toMatchObject({ statusCode: 400 });
    });
  });

  describe('requestEmailCode', () => {
    let session;

    beforeEach(async () => {
      session = asPlayer(await signUp(ctx));
    });

    test('inside the 60 seconds it is a 429 with retryAfter', async () => {
      jest.setSystemTime(new Date('2026-12-01T10:00:20Z'));

      const failure = await ctx.call(requestEmailCode, { auth: session }).catch((err) => err);

      expect(failure).toMatchObject({ statusCode: 429, retryAfter: 40, reason: 'cooldown' });
    });

    test('after the wait it sends a new code, which replaces the old one', async () => {
      const first = lastCode(ANNA);
      jest.setSystemTime(new Date('2026-12-01T10:01:01Z'));

      const res = await ctx.call(requestEmailCode, { auth: session });

      expect(res.data.email).toEqual({ address: ANNA, verified: false, codeSent: true });
      expect(getOutbox(ANNA)).toHaveLength(2);
      if (lastCode(ANNA) !== first) {
        await expect(ctx.call(verifyEmail, { auth: session, body: { code: first } })).rejects.toMatchObject({ statusCode: 400 });
      }
      await expect(ctx.call(verifyEmail, { auth: session, body: { code: lastCode(ANNA) } })).resolves.toMatchObject({ status: 200 });
    });

    test('an account without an address, or with it verified, is a 409', async () => {
      await ctx.store.createAccount({ id: 'old' }, { username: 'Vecchio', usernameKey: 'vecchio', passwordHash: 'x' });
      await expect(ctx.call(requestEmailCode, { auth: { playerId: 'old', role: 'player' } })).rejects.toMatchObject({ statusCode: 409 });

      await ctx.call(verifyEmail, { auth: session, body: { code: lastCode(ANNA) } });
      await expect(ctx.call(requestEmailCode, { auth: session })).rejects.toMatchObject({ statusCode: 409 });
    });

    test('if the message cannot be sent it is a 503', async () => {
      jest.setSystemTime(new Date('2026-12-01T10:02:00Z'));
      mailConfig.provider = null;

      await expect(ctx.call(requestEmailCode, { auth: session })).rejects.toMatchObject({ statusCode: 503 });
      expect(JSON.stringify(errorSpy.mock.calls)).not.toContain(ANNA);
    });
  });

  describe('verifyEmail', () => {
    let session;

    beforeEach(async () => {
      session = asPlayer(await signUp(ctx));
    });

    test('the right code verifies the address', async () => {
      const res = await ctx.call(verifyEmail, { auth: session, body: { code: lastCode(ANNA) } });

      expect(res.data.email).toEqual({ address: ANNA, verified: true });
      expect(res.headers['Cache-Control']).toBe('no-store');
      await expect(ctx.store.findAccountById(session.playerId)).resolves.toMatchObject({ emailVerified: true });
      const [event] = await ctx.store.listAuditEvents({ targetId: session.playerId, limit: 1 });
      expect(event).toMatchObject({ action: 'email_verified' });
    });

    test('a code that was already used gets the same 400', async () => {
      const code = lastCode(ANNA);
      await ctx.call(verifyEmail, { auth: session, body: { code } });

      await expect(ctx.call(verifyEmail, { auth: session, body: { code } })).rejects.toMatchObject({ statusCode: 400, message: 'Invalid or expired code' });
    });

    test('a wrong, an expired and a too tried code get the same 400', async () => {
      const right = lastCode(ANNA);
      const wrong = right === '000000' ? '000001' : '000000';
      const answers = [];
      const attempt = (code) => ctx.call(verifyEmail, { auth: session, body: { code } }).catch((err) => answers.push([err.statusCode, err.message]));

      await attempt(wrong);
      jest.setSystemTime(new Date('2026-12-01T10:11:00Z'));
      await attempt(right);
      await ctx.call(requestEmailCode, { auth: session });
      const fresh = lastCode(ANNA);
      for (let i = 0; i < 5; i++) {
        await attempt(wrong);
      }
      await attempt(fresh);

      expect(new Set(answers.map((a) => JSON.stringify(a)))).toEqual(new Set([JSON.stringify([400, 'Invalid or expired code'])]));
      expect(answers).toHaveLength(8);
    });

    test('without any code asked it is the same 400', async () => {
      await ctx.store.createAccount({ id: 'old' }, { username: 'Vecchio', usernameKey: 'vecchio', passwordHash: 'x', email: 'old@example.com' });

      await expect(ctx.call(verifyEmail, { auth: { playerId: 'old', role: 'player' }, body: { code: '123456' } }))
        .rejects.toMatchObject({ statusCode: 400, message: 'Invalid or expired code' });
    });

    test('an address that another account verified first is a 409', async () => {
      const other = await signUp(ctx, { username: 'Carlo' });
      await ctx.call(verifyEmail, { auth: asPlayer(other), body: { code: lastCode(ANNA) } });

      await expect(ctx.call(verifyEmail, { auth: session, body: { code: getOutbox(ANNA)[0].text.match(/\b(\d{6})\b/)[1] } }))
        .rejects.toMatchObject({ statusCode: 409 });
    });

    test('no answer carries the code', async () => {
      const code = lastCode(ANNA);

      const res = await ctx.call(verifyEmail, { auth: session, body: { code } });

      expect(JSON.stringify(res)).not.toContain(code);
    });
  });
});
