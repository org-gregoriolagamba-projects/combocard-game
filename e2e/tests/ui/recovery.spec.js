/**
 * Recovery of a forgotten password, in the browser
 *
 * From the login a player opens the dialog, asks for the code with the e-mail, types the code (read from the
 * outbox of the server) and a new password, and then logs in with it.
 * @tags @mobile @email @recovery
 */

import { test, expect } from '@playwright/test';
import { latestCode, messagesTo, nextCode, registerPlayer } from '../helpers/auth.js';

const API_URL = process.env.E2E_API_URL || 'http://localhost:3001';
const NEW_PASSWORD = 'a-brand-new-password';

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

async function verifiedPlayer(request) {
  const player = await registerPlayer(request, API_URL, 'Forgot');
  await request.post(`${API_URL}/api/auth/email/verify`, {
    headers: player.headers,
    data: { code: await latestCode(request, API_URL, player.email) },
  });
  return player;
}

test.describe('Recovery of the password @email @recovery', () => {
  test('the player recovers the password and logs in with the new one', async ({ page, request }) => {
    const player = await verifiedPlayer(request);
    const known = (await messagesTo(request, API_URL, player.email)).length;
    await page.goto('/');

    await page.getByRole('button', { name: 'Password dimenticata?' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('La tua e-mail').fill(player.email);
    await dialog.getByRole('button', { name: 'Invia il codice' }).click();
    await expect(dialog).toContainText('Se l’indirizzo è registrato e verificato');
    const code = await nextCode(request, API_URL, player.email, known);
    await dialog.getByLabel('Il codice che ti abbiamo mandato').fill(code);
    await dialog.getByLabel('Nuova password', { exact: true }).fill(NEW_PASSWORD);
    await dialog.getByLabel('Ripeti la nuova password').fill(NEW_PASSWORD);
    await dialog.getByRole('button', { name: 'Cambia password' }).click();

    await expect(dialog).toBeHidden();
    await expect(page.getByRole('region', { name: 'Notifiche' })).toContainText('Password cambiata: accedi con quella nuova');
    await page.getByLabel(/nome utente/i).fill(player.name);
    await page.getByLabel(/password/i).fill(NEW_PASSWORD);
    await page.getByRole('button', { name: /accedi/i }).click();
    await expect(page.getByRole('heading', { name: /hall/i })).toBeVisible({ timeout: 10000 });
  });

  test('a wrong code says only that it is not valid', async ({ page, request }) => {
    const player = await verifiedPlayer(request);
    await page.goto('/');
    await page.getByRole('button', { name: 'Password dimenticata?' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('La tua e-mail').fill(player.email);
    await dialog.getByRole('button', { name: 'Invia il codice' }).click();

    await dialog.getByLabel('Il codice che ti abbiamo mandato').fill('000000');
    await dialog.getByLabel('Nuova password', { exact: true }).fill(NEW_PASSWORD);
    await dialog.getByLabel('Ripeti la nuova password').fill(NEW_PASSWORD);
    await dialog.getByRole('button', { name: 'Cambia password' }).click();

    await expect(dialog.getByRole('alert')).toHaveText('Codice non valido o scaduto');
  });

  test('the dialog fits a phone and its buttons are easy to tap', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: 'Password dimenticata?' }).click();

    const box = await page.getByRole('button', { name: 'Invia il codice' }).boundingBox();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);

    expect(box.height).toBeGreaterThanOrEqual(44);
    expect(overflow).toBe(false);
  });
});
