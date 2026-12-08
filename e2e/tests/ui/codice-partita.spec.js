/**
 * The short code of a game
 *
 * A friend gets into a private game with the code (AB-123-CD), typed in any way, and with the link of the
 * invitation, which opens the dialog already filled after the login. A wrong code is said in the field.
 * @tags @mobile @codice
 */

import { test, expect } from '@playwright/test';
import { PASSWORD, registerPlayer } from '../helpers/auth.js';

const API_URL = process.env.E2E_API_URL || 'http://localhost:3001';
const FORMAT = /^[A-Z]{2}-\d{3}-[A-Z]{2}$/;

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

async function privateGameOf(request, creator) {
  await request.post(`${API_URL}/api/players/${creator.id}/take-credits`, { headers: creator.headers, data: { amount: 500 } });
  const created = await request.post(`${API_URL}/api/games`, {
    headers: creator.headers,
    data: { requiredCredits: 100, maxPlayers: 4, isPrivate: true },
  });
  const { gameId, game } = (await created.json()).data;
  await request.post(`${API_URL}/api/games/${gameId}/join`, { headers: creator.headers });
  return { gameId, code: game.code };
}

async function signIn(page, player, heading = 'Hall') {
  await page.getByLabel(/nome utente/i).fill(player.name);
  await page.getByLabel(/password/i).fill(PASSWORD);
  await page.getByRole('button', { name: /accedi/i }).click();
  await expect(page.getByRole('heading', { name: heading })).toBeVisible({ timeout: 10000 });
}

async function withCredits(request, player) {
  await request.post(`${API_URL}/api/players/${player.id}/take-credits`, { headers: player.headers, data: { amount: 500 } });
}

test.describe('The short code of a game @codice', () => {
  test('a game is born with a code, the lobby shows it big and the way to share it', async ({ page, request }) => {
    const creator = await registerPlayer(request, API_URL, 'Codice');
    const { code } = await privateGameOf(request, creator);
    expect(code).toMatch(FORMAT);

    await page.goto('/');
    // The creator is in the game: the app takes the player back to its lobby
    await signIn(page, creator, 'Lobby');
    await expect(page.getByText(code, { exact: true })).toBeVisible({ timeout: 10000 });
    await expect(page.getByRole('button', { name: 'Condividi' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Copia il codice della partita' })).toBeVisible();
  });

  test('a friend gets in with the code typed in lower case and without hyphens', async ({ page, request }) => {
    const creator = await registerPlayer(request, API_URL, 'Padrone');
    const friend = await registerPlayer(request, API_URL, 'Amico');
    await withCredits(request, friend);
    const { code } = await privateGameOf(request, creator);

    await page.goto('/');
    await signIn(page, friend);
    await page.getByRole('button', { name: /Unisciti a Partita Privata/ }).click();
    const field = page.getByLabel('Codice Partita');
    const scritto = code.replaceAll('-', '').toLowerCase();
    await field.fill(scritto);
    // While it is typed the field is left alone (a phone keyboard that is composing loses characters if it is rewritten); the capitals are a style
    await expect(field).toHaveValue(scritto);
    // Leaving the field gives the code its format
    await field.blur();
    await expect(field).toHaveValue(code);
    // In the dialog: the hall lists the waiting games of the other tests, each with its own "Unisciti"
    await page.getByRole('dialog').getByRole('button', { name: 'Unisciti', exact: true }).click();

    await expect(page.getByText(code, { exact: true })).toBeVisible({ timeout: 10000 });
    await expect(page.getByText(creator.name)).toBeVisible();
  });

  test('a wrong code is said in the field, which keeps what was typed', async ({ page, request }) => {
    const friend = await registerPlayer(request, API_URL, 'Sbaglia');
    await withCredits(request, friend);

    await page.goto('/');
    await signIn(page, friend);
    await page.getByRole('button', { name: /Unisciti a Partita Privata/ }).click();
    await page.getByLabel('Codice Partita').fill('qq000zz');
    // In the dialog: the hall lists the waiting games of the other tests, each with its own "Unisciti"
    await page.getByRole('dialog').getByRole('button', { name: 'Unisciti', exact: true }).click();

    await expect(page.getByLabel('Codice Partita')).toHaveAccessibleDescription('Partita non trovata: controlla il codice');
    await expect(page.getByLabel('Codice Partita')).toHaveValue('QQ-000-ZZ');
  });

  test('the link of the invitation opens the dialog already filled after the login, and the address is clean', async ({ page, request }) => {
    const creator = await registerPlayer(request, API_URL, 'Invita');
    const friend = await registerPlayer(request, API_URL, 'Invitato');
    await withCredits(request, friend);
    const { code } = await privateGameOf(request, creator);

    await page.goto(`/?codice=${code}`);
    await expect(page).toHaveURL(/\/$/);
    await signIn(page, friend);

    await expect(page.getByLabel('Codice Partita')).toHaveValue(code);
    // In the dialog: the hall lists the waiting games of the other tests, each with its own "Unisciti"
    await page.getByRole('dialog').getByRole('button', { name: 'Unisciti', exact: true }).click();
    await expect(page.getByText(code, { exact: true })).toBeVisible({ timeout: 10000 });
  });
});
