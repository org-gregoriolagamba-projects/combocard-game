/**
 * The rules, to read again
 *
 * After the rules every new player reads before the first game, the hall has the button "Le regole":
 * the same text in a dialog that only reads (nothing to accept), closes with its button and with Esc.
 * @tags @mobile @regole
 */

import { test, expect } from '@playwright/test';
import { PASSWORD, acceptTermsOnForm, uniqueUsername } from '../helpers/auth.js';

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

async function signUpAndAcceptRules(page) {
  await page.goto('/');
  await page.getByRole('button', { name: /crea un account/i }).click();
  await page.getByLabel(/nome utente/i).fill(uniqueUsername('Regole'));
  await page.getByLabel(/password/i).fill(PASSWORD);
  await acceptTermsOnForm(page);
  await page.getByRole('button', { name: /registrati/i }).click();
  await expect(page.getByRole('heading', { name: 'Prima di giocare: le regole' })).toBeVisible({ timeout: 10000 });
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await page.getByLabel(/Ho letto e compreso le regole/).check();
  await page.getByRole('button', { name: 'Confermo e continuo' }).click();
  await expect(page.getByRole('heading', { name: /hall/i })).toBeVisible({ timeout: 10000 });
}

test.describe('The rules can be read again @regole', () => {
  test('from the hall, in a dialog that closes with its button and with Esc', async ({ page }) => {
    await signUpAndAcceptRules(page);

    const open = page.getByRole('button', { name: 'Le regole' });
    await open.click();
    const dialog = page.getByRole('dialog', { name: 'Le regole del gioco' });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole('heading', { name: 'Come funziona una partita' })).toBeVisible();
    await expect(dialog.getByRole('checkbox')).toHaveCount(0);

    await dialog.getByRole('button', { name: 'Chiudi le regole' }).click();
    await expect(dialog).toBeHidden();

    await open.click();
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(open).toBeFocused();
  });
});
