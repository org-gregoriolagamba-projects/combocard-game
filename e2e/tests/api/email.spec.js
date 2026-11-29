/**
 * E-mail of the account, over HTTP
 *
 * The address is asked at the registration and verified with a code that the server "sends" (the tests read it
 * from the outbox of the server, which keeps the mail in memory). A code that is wrong, too tried or never asked
 * for gets always the same answer.
 * @tags @critical @email
 */

import { test, expect } from '@playwright/test';
import { PASSWORD, TERMS, latestCode, registerPlayer, uniqueEmail, uniqueUsername } from '../helpers/auth.js';

const API_URL = process.env.E2E_API_URL || 'http://localhost:3001';

const verify = (request, player, code) =>
  request.post(`${API_URL}/api/auth/email/verify`, { headers: player.headers, data: { code } });
const wrongCodeFor = (code) => (code === '000000' ? '000001' : '000000');

test.describe('E-mail of the account @email', () => {
  test('a registration with an e-mail receives a code, and the right code verifies the address', async ({ request }) => {
    const player = await registerPlayer(request, API_URL, 'Mail');
    const code = await latestCode(request, API_URL, player.email);
    expect(code).toMatch(/^\d{6}$/);

    const response = await verify(request, player, code);

    expect(response.status()).toBe(200);
    expect(response.headers()['cache-control']).toBe('no-store');
    expect((await response.json()).data.email).toEqual({ address: player.email, verified: true });
  });

  test('the registration answers with the address, not verified, and that the code was sent', async ({ request }) => {
    const email = uniqueEmail('Reg');

    const response = await request.post(`${API_URL}/api/auth/register`, {
      data: { username: uniqueUsername('Reg'), password: PASSWORD, email, ...TERMS },
    });

    expect(response.status()).toBe(201);
    expect((await response.json()).data.email).toEqual({ address: email, verified: false, codeSent: true });
  });

  test('a registration without an e-mail, or with a wrong one, is refused', async ({ request }) => {
    for (const email of [undefined, 'not an address', 'anna@example']) {
      const response = await request.post(`${API_URL}/api/auth/register`, {
        data: { username: uniqueUsername('NoMail'), password: PASSWORD, ...(email ? { email } : {}), ...TERMS },
      });
      expect(response.status()).toBe(400);
    }
  });

  test('a wrong code and a code never asked for get the same answer', async ({ request }) => {
    const player = await registerPlayer(request, API_URL, 'Wrong');
    const code = await latestCode(request, API_URL, player.email);

    const wrong = await verify(request, player, wrongCodeFor(code));
    const stranger = await registerPlayer(request, API_URL, 'Stranger');
    await request.post(`${API_URL}/api/auth/email/verify`, { headers: stranger.headers, data: { code: await latestCode(request, API_URL, stranger.email) } });
    const used = await verify(request, stranger, '123456');

    expect(wrong.status()).toBe(400);
    expect(used.status()).toBe(400);
    expect((await wrong.json()).message).toBe((await used.json()).message);
  });

  test('after five wrong tries even the right code is refused', async ({ request }) => {
    const player = await registerPlayer(request, API_URL, 'Tries');
    const code = await latestCode(request, API_URL, player.email);

    for (let i = 0; i < 5; i++) {
      expect((await verify(request, player, wrongCodeFor(code))).status()).toBe(400);
    }

    expect((await verify(request, player, code)).status()).toBe(400);
  });

  test('a code that is not of 6 digits is a 400 from the validation', async ({ request }) => {
    const player = await registerPlayer(request, API_URL, 'Digits');

    for (const code of ['12345', '1234567', 'abcdef']) {
      expect((await verify(request, player, code)).status()).toBe(400);
    }
  });

  test('another code before the 60 seconds is a 429 that says how long to wait', async ({ request }) => {
    const player = await registerPlayer(request, API_URL, 'Wait');

    const response = await request.post(`${API_URL}/api/auth/email/code`, { headers: player.headers });

    expect(response.status()).toBe(429);
    const body = await response.json();
    expect(body.retryAfter).toBeGreaterThan(0);
    expect(body.retryAfter).toBeLessThanOrEqual(60);
    expect(response.headers()['retry-after']).toBe(String(body.retryAfter));
  });

  test('changing the address makes it not verified, and the old code does not work for the new one', async ({ request }) => {
    const player = await registerPlayer(request, API_URL, 'Change');
    const oldCode = await latestCode(request, API_URL, player.email);
    const newEmail = uniqueEmail('Changed');

    const changed = await request.put(`${API_URL}/api/auth/email`, { headers: player.headers, data: { email: newEmail, password: PASSWORD } });

    expect(changed.status()).toBe(200);
    expect((await changed.json()).data.email).toEqual({ address: newEmail, verified: false, codeSent: true });
    expect((await verify(request, player, oldCode)).status()).toBe(400);
    const newCode = await latestCode(request, API_URL, newEmail);
    expect((await verify(request, player, newCode)).status()).toBe(200);
  });

  test('changing the address needs the right password', async ({ request }) => {
    const player = await registerPlayer(request, API_URL, 'Pass');

    const response = await request.put(`${API_URL}/api/auth/email`, { headers: player.headers, data: { email: uniqueEmail('x'), password: 'not-the-password' } });

    expect(response.status()).toBe(400);
  });

  test('an address that another account verified is refused, at the registration and at the change', async ({ request }) => {
    const first = await registerPlayer(request, API_URL, 'First');
    await verify(request, first, await latestCode(request, API_URL, first.email));

    const registration = await request.post(`${API_URL}/api/auth/register`, {
      data: { username: uniqueUsername('Second'), password: PASSWORD, email: first.email, ...TERMS },
    });
    const other = await registerPlayer(request, API_URL, 'Other');
    const change = await request.put(`${API_URL}/api/auth/email`, { headers: other.headers, data: { email: first.email, password: PASSWORD } });

    expect(registration.status()).toBe(409);
    expect(change.status()).toBe(409);
  });

  test('the e-mail of a player is not in what the other players receive about a game', async ({ request }) => {
    const anna = await registerPlayer(request, API_URL, 'Anna');
    const carlo = await registerPlayer(request, API_URL, 'Carlo');
    for (const p of [anna, carlo]) {
      await request.post(`${API_URL}/api/players/${p.id}/take-credits`, { headers: p.headers, data: { amount: 500 } });
    }
    const created = await request.post(`${API_URL}/api/games`, { headers: anna.headers, data: { requiredCredits: 100, maxPlayers: 4 } });
    const gameId = (await created.json()).data.gameId;
    await request.post(`${API_URL}/api/games/${gameId}/join`, { headers: anna.headers });
    await request.post(`${API_URL}/api/games/${gameId}/join`, { headers: carlo.headers });

    const game = await request.get(`${API_URL}/api/games/${gameId}`, { headers: carlo.headers });
    const lobby = await request.get(`${API_URL}/api/games/lobby`, { headers: carlo.headers });

    for (const response of [game, lobby]) {
      const text = await response.text();
      expect(text).not.toContain(anna.email);
      expect(text).not.toContain(carlo.email);
    }
  });

  test('deleting the account frees the address: a new account verifies it', async ({ request }) => {
    const player = await registerPlayer(request, API_URL, 'Gone');
    await verify(request, player, await latestCode(request, API_URL, player.email));

    const deleted = await request.delete(`${API_URL}/api/auth/account`, { headers: player.headers, data: { password: PASSWORD } });
    expect(deleted.status()).toBe(200);

    const registration = await request.post(`${API_URL}/api/auth/register`, {
      data: { username: uniqueUsername('Again'), password: PASSWORD, email: player.email, ...TERMS },
    });
    expect(registration.status()).toBe(201);
    const again = { headers: { Authorization: `Bearer ${(await registration.json()).data.accessToken}` } };
    expect((await verify(request, again, await latestCode(request, API_URL, player.email))).status()).toBe(200);
  });
});
