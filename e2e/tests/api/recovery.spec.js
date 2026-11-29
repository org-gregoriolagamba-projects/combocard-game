/**
 * Recovery of a forgotten password, over HTTP
 *
 * A player who has forgotten the password asks for a code with the e-mail of the account and answers with the
 * code and a new password. The answer to asking is the same for any address, the code only goes to a verified
 * address, a code that is not valid always gets the same 400, and a recovery ends every session.
 * @tags @critical @email @recovery
 */

import { test, expect } from '@playwright/test';
import { PASSWORD, latestCode, messagesTo, nextCode, registerPlayer, uniqueEmail } from '../helpers/auth.js';
import { registerAdmin } from '../helpers/admin.js';

const API_URL = process.env.E2E_API_URL || 'http://localhost:3001';
const NEW_PASSWORD = 'a-brand-new-password';

// A player whose address is verified: the only one who can recover
async function verifiedPlayer(request, base) {
  const player = await registerPlayer(request, API_URL, base);
  const verified = await request.post(`${API_URL}/api/auth/email/verify`, {
    headers: player.headers,
    data: { code: await latestCode(request, API_URL, player.email) },
  });
  expect(verified.status()).toBe(200);
  return player;
}

const forgot = (request, email) => request.post(`${API_URL}/api/auth/password/forgot`, { data: { email } });
const reset = (request, email, code, newPassword = NEW_PASSWORD) =>
  request.post(`${API_URL}/api/auth/password/reset`, { data: { email, code, newPassword } });
const login = (request, username, password) => request.post(`${API_URL}/api/auth/login`, { data: { username, password } });

test.describe('Recovery of the password @email @recovery', () => {
  test('a forgotten password is recovered with the code: the new one lets in, the old one does not', async ({ request }) => {
    const player = await verifiedPlayer(request, 'Forgot');
    const known = (await messagesTo(request, API_URL, player.email)).length;

    expect((await forgot(request, player.email)).status()).toBe(200);
    const code = await nextCode(request, API_URL, player.email, known);
    const recovered = await reset(request, player.email, code);

    expect(recovered.status()).toBe(200);
    expect(recovered.headers()['cache-control']).toBe('no-store');
    expect((await recovered.json()).data).toEqual({ recovered: true });
    expect((await login(request, player.name, PASSWORD)).status()).toBe(401);
    expect((await login(request, player.name, NEW_PASSWORD)).status()).toBe(200);
  });

  test('the sessions that were open end: the old access token is no good any more', async ({ request }) => {
    const player = await verifiedPlayer(request, 'Sessions');
    const known = (await messagesTo(request, API_URL, player.email)).length;
    await forgot(request, player.email);

    await reset(request, player.email, await nextCode(request, API_URL, player.email, known));

    const stale = await request.get(`${API_URL}/api/players/${player.id}`, { headers: player.headers });
    expect(stale.status()).toBe(401);
  });

  test('asking for the code gets the same answer for an address that exists and one that does not', async ({ request }) => {
    const player = await verifiedPlayer(request, 'Same');

    const known = await forgot(request, player.email);
    const unknown = await forgot(request, uniqueEmail('nobody'));

    expect(unknown.status()).toBe(known.status());
    expect(await unknown.json()).toEqual(await known.json());
    expect(unknown.headers()['cache-control']).toBe('no-store');
  });

  test('an address that is not verified gets no code', async ({ request }) => {
    const player = await registerPlayer(request, API_URL, 'Unverified');
    const before = (await messagesTo(request, API_URL, player.email)).length;

    expect((await forgot(request, player.email)).status()).toBe(200);
    await new Promise((resolve) => setTimeout(resolve, 1000));

    expect(await messagesTo(request, API_URL, player.email)).toHaveLength(before);
  });

  test('a wrong code and an address nobody has get the same 400', async ({ request }) => {
    const player = await verifiedPlayer(request, 'Wrong');
    const known = (await messagesTo(request, API_URL, player.email)).length;
    await forgot(request, player.email);
    const code = await nextCode(request, API_URL, player.email, known);

    const wrong = await reset(request, player.email, code === '000000' ? '000001' : '000000');
    const nobody = await reset(request, uniqueEmail('nobody'), '123456');

    expect(wrong.status()).toBe(400);
    expect(nobody.status()).toBe(400);
    expect((await wrong.json()).message).toBe((await nobody.json()).message);
  });

  test('after five wrong tries even the right code is refused, and the password stays', async ({ request }) => {
    const player = await verifiedPlayer(request, 'Tries');
    const known = (await messagesTo(request, API_URL, player.email)).length;
    await forgot(request, player.email);
    const code = await nextCode(request, API_URL, player.email, known);
    const wrong = code === '000000' ? '000001' : '000000';

    for (let i = 0; i < 5; i++) {
      expect((await reset(request, player.email, wrong)).status()).toBe(400);
    }

    expect((await reset(request, player.email, code)).status()).toBe(400);
    expect((await login(request, player.name, PASSWORD)).status()).toBe(200);
  });

  test('a code that was used cannot be used again', async ({ request }) => {
    const player = await verifiedPlayer(request, 'Used');
    const known = (await messagesTo(request, API_URL, player.email)).length;
    await forgot(request, player.email);
    const code = await nextCode(request, API_URL, player.email, known);
    await reset(request, player.email, code);

    expect((await reset(request, player.email, code, 'another-new-password')).status()).toBe(400);
  });

  test('the code that verifies the address does not recover the password', async ({ request }) => {
    const player = await registerPlayer(request, API_URL, 'Verify');
    const verifyCode = await latestCode(request, API_URL, player.email);

    expect((await reset(request, player.email, verifyCode)).status()).toBe(400);
  });

  test('a password that is too short, or a code that is not of 6 digits, is a 400 from the validation', async ({ request }) => {
    const player = await verifiedPlayer(request, 'Short');

    expect((await reset(request, player.email, '123456', 'short')).status()).toBe(400);
    expect((await reset(request, player.email, '12345')).status()).toBe(400);
    expect((await forgot(request, 'not an address')).status()).toBe(400);
  });

  test('a suspended account gets no new code, and a code it already had does not recover', async ({ request }) => {
    const admin = await registerAdmin(request, API_URL, 'Boss');
    const player = await verifiedPlayer(request, 'Suspended');
    const known = (await messagesTo(request, API_URL, player.email)).length;
    await forgot(request, player.email);
    const code = await nextCode(request, API_URL, player.email, known);
    const suspended = await request.post(`${API_URL}/api/admin/users/${player.id}/suspend`, { headers: admin.headers, data: { reason: 'prova' } });
    expect(suspended.status()).toBe(200);

    expect((await reset(request, player.email, code)).status()).toBe(400);
    const before = (await messagesTo(request, API_URL, player.email)).length;
    await forgot(request, player.email);
    await new Promise((resolve) => setTimeout(resolve, 1000));
    expect(await messagesTo(request, API_URL, player.email)).toHaveLength(before);
  });
});
