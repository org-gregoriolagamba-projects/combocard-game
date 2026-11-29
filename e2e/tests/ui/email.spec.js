/**
 * E-mail of the account, in the browser
 *
 * A new player registers with an address, plays at once, sees the notice that asks to verify it, types the
 * code that came (read from the outbox of the server) and the notice goes away.
 * @tags @mobile @email
 */

import { test, expect } from '@playwright/test';
import { PASSWORD, acceptTermsOnForm, latestCode, uniqueUsername } from '../helpers/auth.js';

const API_URL = process.env.E2E_API_URL || 'http://localhost:3001';

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

async function signUp(page) {
  await page.goto('/');
  await page.getByRole('button', { name: /crea un account/i }).click();
  await page.getByLabel(/nome utente/i).fill(uniqueUsername('Mail'));
  await page.getByLabel(/password/i).fill(PASSWORD);
  const email = await acceptTermsOnForm(page);
  await page.getByRole('button', { name: /registrati/i }).click();
  // The rules every new player reads: scroll to the end, declare, continue
  await expect(page.getByRole('heading', { name: 'Prima di giocare: le regole' })).toBeVisible({ timeout: 10000 });
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await page.getByLabel(/Ho letto e compreso le regole/).check();
  await page.getByRole('button', { name: 'Confermo e continuo' }).click();
  await expect(page.getByRole('heading', { name: /hall/i })).toBeVisible({ timeout: 10000 });
  return email;
}

test.describe('E-mail of the account @email', () => {
  test('after the registration the player plays at once and is asked to verify the e-mail', async ({ page }) => {
    await signUp(page);

    await expect(page.getByRole('status').filter({ hasText: 'Verifica la tua e-mail' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Prendi crediti' })).toBeVisible();
  });

  test('the code from the e-mail verifies the address and the notice goes away', async ({ page, request }) => {
    const email = await signUp(page);
    const code = await latestCode(request, API_URL, email);

    await page.getByRole('button', { name: 'Verifica e-mail' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toContainText(email);
    await dialog.getByLabel('Il codice che ti abbiamo mandato').fill(code);
    await dialog.getByRole('button', { name: 'Verifica', exact: true }).click();

    await expect(dialog).toBeHidden();
    await expect(page.getByRole('status').filter({ hasText: 'Verifica la tua e-mail' })).toHaveCount(0);
  });

  test('a wrong code says only that it is not valid', async ({ page }) => {
    await signUp(page);

    await page.getByRole('button', { name: 'Verifica e-mail' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Il codice che ti abbiamo mandato').fill('000000');
    await dialog.getByRole('button', { name: 'Verifica', exact: true }).click();

    await expect(dialog.getByRole('alert')).toHaveText('Codice non valido o scaduto');
  });

  test('on a phone the buttons of the notice are easy to tap', async ({ page }) => {
    await signUp(page);

    const box = await page.getByRole('button', { name: 'Verifica e-mail' }).boundingBox();

    expect(box.height).toBeGreaterThanOrEqual(44);
  });
});
