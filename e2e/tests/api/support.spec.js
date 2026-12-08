/**
 * The report of a problem, over HTTP
 *
 * A player who presses "Segnala" sends the data of the device; the server writes an e-mail to the support (SUPPORT_EMAIL, here
 * support@example.test: the tests read it from the outbox of the server, which keeps the mail in memory).
 * @tags @critical @support
 */

import { test, expect } from '@playwright/test';
import { messagesTo, registerPlayer } from '../helpers/auth.js';

const API_URL = process.env.E2E_API_URL || 'http://localhost:3001';
const SUPPORT = 'support@example.test';

const report = (request, player, data) =>
  request.post(`${API_URL}/api/support/report`, { headers: player.headers, data });

test.describe('Report of a problem @support', () => {
  test('the public status says that the reports are on, and not where they go', async ({ request }) => {
    const response = await request.get(`${API_URL}/api/status`);

    const { data } = await response.json();
    expect(data.segnalazioni).toBe(true);
    expect(JSON.stringify(data)).not.toContain('example.test');
  });

  test('a player reports: the e-mail reaches the support with the player and the data of the device', async ({ request }) => {
    const player = await registerPlayer(request, API_URL, 'Segnala');
    const prima = (await messagesTo(request, API_URL, SUPPORT)).length;

    const response = await report(request, player, { diagnostica: `Diagnostica ComboCard\nVersione: prova ${player.name}` });

    expect(response.status()).toBe(200);
    const messaggi = await messagesTo(request, API_URL, SUPPORT);
    expect(messaggi).toHaveLength(prima + 1);
    expect(messaggi.at(-1).subject).toBe('ComboCard: segnalazione di un problema di collegamento');
    expect(messaggi.at(-1).text).toContain(`Giocatore: ${player.name}`);
    expect(messaggi.at(-1).text).toContain('Diagnostica ComboCard');
  });

  test('an empty text, a text that is too long or one that is not text is refused', async ({ request }) => {
    const player = await registerPlayer(request, API_URL, 'SegnalaNo');

    for (const diagnostica of ['', '   ', 'a'.repeat(4001), 5]) {
      expect((await report(request, player, { diagnostica })).status()).toBe(400);
    }
    expect((await report(request, player, {})).status()).toBe(400);
  });

  test('the player is the one of the token: a name in the body changes nothing', async ({ request }) => {
    const player = await registerPlayer(request, API_URL, 'SegnalaToken');

    await report(request, player, { diagnostica: 'x', player: 'altro', playerId: 'altro', name: 'altro' });

    const messaggi = await messagesTo(request, API_URL, SUPPORT);
    expect(messaggi.at(-1).text).toContain(`Giocatore: ${player.name}`);
  });
});
