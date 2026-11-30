/**
 * The connection of the game, as the player lives it
 *
 * When the real-time connection is lost the screen says so (after a moment, not for a lapse), keeps trying by
 * itself with no end, and when it is back says it and goes on. The connection is cut and restored in the
 * browser, on the WebSocket and on the polling that the client uses to connect again.
 * @tags @mobile @connessione
 */

import { test, expect } from '@playwright/test';
import { PASSWORD, registerPlayer } from '../helpers/auth.js';

const API_URL = process.env.E2E_API_URL || 'http://localhost:3001';

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

// A switch for the real-time connection: while it is off, the sockets that exist are closed and new ones refused
async function withSwitch(page) {
  const state = { off: false, open: [], refused: 0 };
  await page.routeWebSocket(/socket\.io/, (ws) => {
    if (state.off) {
      ws.close();
      return;
    }
    ws.connectToServer();
    state.open.push(ws);
  });
  await page.route(/socket\.io/, (route) => {
    if (state.off) {
      state.refused += 1;
      return route.abort();
    }
    return route.continue();
  });
  return {
    // The connection of the game is made a moment after the screen, first by polling and then upgraded to a
    // WebSocket: wait until the WebSocket exists and has had the time to take over, before cutting it
    connected: async () => {
      await expect.poll(() => state.open.length).toBeGreaterThan(0);
      await page.waitForTimeout(1500);
    },
    cut: async () => {
      state.off = true;
      for (const ws of state.open.splice(0)) {
        await ws.close();
      }
    },
    restore: () => {
      state.off = false;
    },
    // How many attempts of connection were refused while it was cut
    refused: () => state.refused,
  };
}

test.describe('The connection of the game @connessione', () => {
  test('a lost connection is said after a moment, and its return is said too', async ({ page, request }) => {
    const player = await registerPlayer(request, API_URL, 'Rete');
    const connection = await withSwitch(page);
    await page.goto('/');
    await page.getByLabel(/nome utente/i).fill(player.name);
    await page.getByLabel(/password/i).fill(PASSWORD);
    await page.getByRole('button', { name: /accedi/i }).click();
    await expect(page.getByRole('heading', { name: 'Hall' })).toBeVisible({ timeout: 10000 });
    await expect(page.getByText('Connessione persa, riprovo…')).toHaveCount(0);

    await connection.connected();
    await connection.cut();

    await expect(page.getByRole('status').filter({ hasText: 'Connessione persa, riprovo…' })).toBeVisible({ timeout: 12000 });

    connection.restore();

    await expect(page.getByRole('status').filter({ hasText: 'Connessione persa' })).toHaveCount(0, { timeout: 20000 });
    await expect(page.getByText('Sei di nuovo connesso')).toBeVisible();
  });

  test('when the app comes back in front the socket connects again at once, not at the next attempt of the wait', async ({ page, request }) => {
    const player = await registerPlayer(request, API_URL, 'Ritorno');
    const connection = await withSwitch(page);
    await page.goto('/');
    await page.getByLabel(/nome utente/i).fill(player.name);
    await page.getByLabel(/password/i).fill(PASSWORD);
    await page.getByRole('button', { name: /accedi/i }).click();
    await expect(page.getByRole('heading', { name: 'Hall' })).toBeVisible({ timeout: 10000 });
    await connection.connected();
    await connection.cut();
    await expect(page.getByRole('status').filter({ hasText: 'Connessione persa, riprovo…' })).toBeVisible({ timeout: 12000 });

    // Three attempts fail: the wait between them grows (1, 2, 4 seconds), so the next one is at least four seconds away
    await expect.poll(() => connection.refused(), { timeout: 25000 }).toBeGreaterThanOrEqual(3);
    connection.restore();
    // The phone is unlocked: the network is back
    await page.evaluate(() => window.dispatchEvent(new Event('online')));

    // At once: much sooner than that next attempt of the wait
    await expect(page.getByText('Sei di nuovo connesso')).toBeVisible({ timeout: 2000 });
    await expect(page.getByRole('status').filter({ hasText: 'Connessione persa' })).toHaveCount(0);
  });
});
