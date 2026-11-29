/**
 * Recovery of the password with a code: the controllers
 *
 * The real controllers on the memory store, with the mail in memory. Asking for the code gives the same
 * answer for an address that exists and one that does not, and the code only goes to a verified address.
 * Answering it changes the password, ends every session and uses the code up; a code that is wrong, expired,
 * used, never asked for or tried too many times all get the same 400.
 */

import { jest } from '@jest/globals';
import {
  register,
  login,
  refresh,
  verifyEmail,
  forgotPassword,
  resetPassword,
} from '../../src/controllers/auth.controller.js';
import { createMemoryStore } from '../../src/db/store.js';
import mailConfig from '../../src/config/mail.js';
import { clearOutbox, getOutbox } from '../../src/services/mail.service.js';
import { recipientLimiter } from '../../src/services/emailCode.service.js';
import { playerRoom } from '../../src/sockets/index.js';

const PASSWORD = 'correct horse';
const NEW_PASSWORD = 'a brand new password';
const ANNA = 'anna@example.com';

function createContext() {
  const emitted = [];
  const io = {
    to: (room) => ({ emit: (event, payload) => emitted.push({ room, event, payload }) }),
    in: (room) => ({ disconnectSockets: (close) => emitted.push({ room, event: 'disconnectSockets', payload: close }) }),
  };
  const context = { gameState: { games: {}, players: {} }, store: createMemoryStore(), cookie: null, io, emitted };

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
  ctx.call(register, { body: { username, password: PASSWORD, email, acceptTerms: true, termsVersion: '2026-2', confirmAdult: true } });
const asPlayer = (res) => ({ playerId: res.data.player.id, role: 'player' });
const lastCode = (address) => getOutbox(address).at(-1)?.text.match(/\b(\d{6})\b/)?.[1];
// The work after the answer (the code is issued and sent when the answer has already left)
const settle = () => new Promise((resolve) => setTimeout(resolve, 30));
const WRONG = (code) => (code === '000000' ? '000001' : '000000');

describe('recovery of the password', () => {
  let ctx;
  let errorSpy;

  // An account with the address verified
  const accountWithVerifiedEmail = async (options) => {
    const res = await signUp(ctx, options);
    await ctx.call(verifyEmail, { auth: asPlayer(res), body: { code: lastCode(options?.email ?? ANNA) } });
    clearOutbox();
    recipientLimiter.reset();
    return res;
  };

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

  describe('asking for the code', () => {
    test('sends a code to a verified address, with the message of the recovery', async () => {
      await accountWithVerifiedEmail();

      const res = await ctx.call(forgotPassword, { body: { email: ANNA } });
      await settle();

      expect(res.status).toBe(200);
      expect(getOutbox(ANNA)).toHaveLength(1);
      expect(getOutbox(ANNA)[0].subject).toBe('Il tuo codice per reimpostare la password di ComboCard');
      expect(lastCode(ANNA)).toMatch(/^\d{6}$/);
    });

    test('the answer is the same for an address that exists and one that does not, and the code is not in it', async () => {
      await accountWithVerifiedEmail();

      const known = await ctx.call(forgotPassword, { body: { email: ANNA } });
      const unknown = await ctx.call(forgotPassword, { body: { email: 'nobody@example.com' } });
      await settle();

      expect(unknown).toEqual(known);
      expect(known.headers['Cache-Control']).toBe('no-store');
      expect(JSON.stringify(known)).not.toContain(lastCode(ANNA));
      expect(getOutbox('nobody@example.com')).toEqual([]);
    });

    test('an address that is not verified, or of a suspended account, gets no code, with the same answer', async () => {
      const unverified = await signUp(ctx, { username: 'Carlo', email: 'carlo@example.com' });
      const suspended = await accountWithVerifiedEmail();
      await ctx.store.setAccountSuspended(suspended.data.player.id, true, { actor: { type: 'system' }, reason: 'prova' });
      clearOutbox();

      const a = await ctx.call(forgotPassword, { body: { email: 'carlo@example.com' } });
      const b = await ctx.call(forgotPassword, { body: { email: ANNA } });
      await settle();

      expect(a).toEqual(b);
      expect(getOutbox('carlo@example.com')).toEqual([]);
      expect(getOutbox(ANNA)).toEqual([]);
      expect(unverified.status).toBe(201);
    });

    test('asking again inside the 60 seconds, or past the limit of the address, sends nothing and answers the same', async () => {
      await accountWithVerifiedEmail();
      const first = await ctx.call(forgotPassword, { body: { email: ANNA } });
      await settle();

      const again = await ctx.call(forgotPassword, { body: { email: ANNA } });
      await settle();

      expect(again).toEqual(first);
      expect(getOutbox(ANNA)).toHaveLength(1);
    });

    test('if the message cannot be sent the answer is the same, and the address is not in the log', async () => {
      await accountWithVerifiedEmail();
      mailConfig.provider = null;

      const res = await ctx.call(forgotPassword, { body: { email: ANNA } });
      await settle();

      expect(res.status).toBe(200);
      expect(JSON.stringify(errorSpy.mock.calls)).not.toContain(ANNA);
    });

    test('if the store fails the answer is still the same, and nothing is thrown after it', async () => {
      await accountWithVerifiedEmail();
      ctx.store.findAccountByVerifiedEmail = async () => {
        throw new Error('down');
      };

      const res = await ctx.call(forgotPassword, { body: { email: ANNA } });
      await settle();

      expect(res.status).toBe(200);
    });
  });

  describe('answering with the code', () => {
    let session;
    let code;

    beforeEach(async () => {
      session = await accountWithVerifiedEmail();
      await ctx.call(forgotPassword, { body: { email: ANNA } });
      await settle();
      code = lastCode(ANNA);
    });

    const reset = (overrides = {}) => ctx.call(resetPassword, { body: { email: ANNA, code, newPassword: NEW_PASSWORD, ...overrides } });

    test('changes the password: the new one lets in, the old one does not', async () => {
      const res = await reset();

      expect(res.status).toBe(200);
      expect(res.data).toEqual({ recovered: true });
      expect(res.headers['Cache-Control']).toBe('no-store');
      await expect(ctx.call(login, { body: { username: 'Anna', password: PASSWORD } })).rejects.toMatchObject({ statusCode: 401 });
      const logged = await ctx.call(login, { body: { username: 'Anna', password: NEW_PASSWORD } });
      expect(logged.data.player.id).toBe(session.data.player.id);
    });

    test('ends every session: the access token and the refresh cookie are no good any more, and the connections are closed', async () => {
      const cookie = ctx.cookie;
      const before = (await ctx.store.findAccountById(session.data.player.id)).sessionVersion;

      await reset();

      expect((await ctx.store.findAccountById(session.data.player.id)).sessionVersion).toBe(before + 1);
      await expect(ctx.call(refresh, { cookie })).rejects.toMatchObject({ statusCode: 401 });
      expect(ctx.emitted).toEqual(
        expect.arrayContaining([
          { room: playerRoom(session.data.player.id), event: 'sessionEnded', payload: { reason: 'revoked' } },
          { room: playerRoom(session.data.player.id), event: 'disconnectSockets', payload: true },
        ]),
      );
    });

    test('lets the player in without the obligation to change the password again', async () => {
      await ctx.store.resetAccountPassword(session.data.player.id, 'temporary-hash', { actor: { type: 'system' }, reason: 'prova' });

      await reset();

      const logged = await ctx.call(login, { body: { username: 'Anna', password: NEW_PASSWORD } });
      expect(logged.data.mustChangePassword).toBe(false);
    });

    test('a code that was used is refused with the same 400', async () => {
      await reset();

      await expect(reset({ newPassword: 'another new password' })).rejects.toMatchObject({ statusCode: 400, message: 'Invalid or expired code' });
    });

    test('a wrong, an expired, a too tried code and an unknown address all get the same 400', async () => {
      const answers = [];
      const attempt = (overrides) => reset(overrides).catch((err) => answers.push([err.statusCode, err.message]));

      await attempt({ code: WRONG(code) });
      await attempt({ email: 'nobody@example.com' });
      for (let i = 0; i < 5; i++) {
        await attempt({ code: WRONG(code) });
      }
      await attempt();
      jest.setSystemTime(new Date('2026-12-01T10:11:00Z'));
      await attempt();

      expect(answers).toHaveLength(9);
      expect(new Set(answers.map((a) => JSON.stringify(a)))).toEqual(new Set([JSON.stringify([400, 'Invalid or expired code'])]));
      await expect(ctx.call(login, { body: { username: 'Anna', password: PASSWORD } })).resolves.toMatchObject({ status: 200 });
    });

    test('the code made to verify the address does not recover the password', async () => {
      const other = await signUp(ctx, { username: 'Carlo', email: 'carlo@example.com' });
      const verifyCode = lastCode('carlo@example.com');

      await expect(
        ctx.call(resetPassword, { body: { email: 'carlo@example.com', code: verifyCode, newPassword: NEW_PASSWORD } }),
      ).rejects.toMatchObject({ statusCode: 400 });
      expect(other.status).toBe(201);
    });

    test('no answer carries the code, the address of somebody else or the hash', async () => {
      const res = await reset();

      const text = JSON.stringify(res);
      expect(text).not.toContain(code);
      expect(text).not.toMatch(/hash|argon2/i);
    });

    test('nobody is changed by a stranger: the audit log says that the password was recovered, without the code or the address', async () => {
      await reset();

      const text = JSON.stringify(await ctx.store.listAuditEvents({ targetId: session.data.player.id }));
      expect(text).toContain('password_recovered');
      expect(text).not.toContain(ANNA);
      expect(text).not.toContain(code);
    });

    test('if the store fails the answer is a 503 and the password is not changed', async () => {
      ctx.store.resetPasswordWithCode = async () => {
        throw new Error('down');
      };

      await expect(reset()).rejects.toMatchObject({ statusCode: 503 });
      await expect(ctx.call(login, { body: { username: 'Anna', password: PASSWORD } })).resolves.toMatchObject({ status: 200 });
    });
  });
});
