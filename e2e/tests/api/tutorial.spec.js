/**
 * The tutorial seen
 *
 * The server remembers, for each player, that the tutorial was seen (finished or skipped): the first time only. A player who
 * registered before the feature has not seen it either (the column starts empty), so they get it at the next access.
 * @tags @api @tutorial
 */

import { test, expect } from '@playwright/test';
import { registerPlayer, PASSWORD } from '../helpers/auth.js';

const API_URL = process.env.E2E_API_URL || 'http://localhost:3001';

const me = async (request, player) => (await (await request.get(`${API_URL}/api/players/${player.id}`, { headers: player.headers })).json()).data;

test.describe('Tutorial seen @tutorial', () => {
  test('a new player has not seen it; telling the server saves the date once, and it is the same at the next login', async ({ request }) => {
    const player = await registerPlayer(request, API_URL, 'Tutor', { tutorialSeen: false });
    expect((await me(request, player)).tutorialVistoIl).toBeNull();

    const first = await request.post(`${API_URL}/api/players/${player.id}/tutorial-seen`, { headers: player.headers });
    expect(first.status()).toBe(200);
    const { tutorialVistoIl } = (await first.json()).data;
    expect(tutorialVistoIl).toMatch(/^\d{4}-\d{2}-\d{2}T/);

    // Seeing it again changes nothing: only the first time counts
    const second = await request.post(`${API_URL}/api/players/${player.id}/tutorial-seen`, { headers: player.headers });
    expect((await second.json()).data.tutorialVistoIl).toBe(tutorialVistoIl);
    expect((await me(request, player)).tutorialVistoIl).toBe(tutorialVistoIl);

    // The server remembers it for the account, not for the device: a new session reads the same date
    const login = await request.post(`${API_URL}/api/auth/login`, { data: { username: player.name, password: PASSWORD } });
    expect((await login.json()).data.player.tutorialVistoIl).toBe(tutorialVistoIl);
  });

  test('only for oneself, and only when logged in', async ({ request }) => {
    const anna = await registerPlayer(request, API_URL, 'Anna', { tutorialSeen: false });
    const bruno = await registerPlayer(request, API_URL, 'Bruno', { tutorialSeen: false });

    const other = await request.post(`${API_URL}/api/players/${bruno.id}/tutorial-seen`, { headers: anna.headers });
    const anonymous = await request.post(`${API_URL}/api/players/${bruno.id}/tutorial-seen`);

    expect(other.status()).toBe(403);
    expect(anonymous.status()).toBe(401);
    expect((await me(request, bruno)).tutorialVistoIl).toBeNull();
  });
});
