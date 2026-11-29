/**
 * The mistakes of the registration, under the right field
 *
 * An address that the browser form accepts and the server refuses is said under the e-mail field, and the other
 * fields are not marked; an empty registration says everything at once and the cursor goes to the first field.
 * @tags @mobile @registrazione
 */

import { test, expect } from '@playwright/test';
import { PASSWORD, uniqueUsername } from '../helpers/auth.js';

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

async function openRegistration(page) {
  await page.goto('/');
  await page.getByRole('button', { name: /crea un account/i }).click();
}

test.describe('The mistakes of the registration @registrazione', () => {
  test('an empty registration says everything at once and the cursor goes to the first field', async ({ page }) => {
    await openRegistration(page);

    await page.getByRole('button', { name: /registrati/i }).click();

    await expect(page.getByLabel(/nome utente/i)).toBeFocused();
    await expect(page.getByLabel(/nome utente/i)).toHaveAccessibleDescription('Inserisci un nome utente');
    await expect(page.getByLabel(/^password/i)).toHaveAccessibleDescription('Inserisci la password');
    await expect(page.getByLabel(/e-mail/i)).toHaveAccessibleDescription('Inserisci il tuo indirizzo e-mail');
    await expect(page.getByRole('alert')).toHaveCount(5);
  });

  test('an address that the server refuses is said under the e-mail field, and nothing else is marked', async ({ page }) => {
    await openRegistration(page);
    await page.getByLabel(/nome utente/i).fill(uniqueUsername('Errori'));
    await page.getByLabel(/^password/i).fill(PASSWORD);
    // The form accepts it (a dot and two letters after the @), the server does not: .test is not a real domain
    await page.getByLabel(/e-mail/i).fill('prova@example.test');
    await page.getByLabel(/informativa sulla privacy/i).check();
    await page.getByLabel(/almeno 18 anni/i).check();

    await page.getByRole('button', { name: /registrati/i }).click();

    const email = page.getByLabel(/e-mail/i);
    await expect(email).toHaveAccessibleDescription("Controlla l'indirizzo e-mail: non sembra valido");
    await expect(email).toHaveAttribute('aria-invalid', 'true');
    await expect(email).toBeFocused();
    await expect(page.getByLabel(/nome utente/i)).not.toHaveAttribute('aria-invalid', 'true');
    await expect(page.getByText('I dati inseriti non sono validi')).toHaveCount(0);

    await email.fill('prova@example.com');
    await expect(page.getByRole('alert')).toHaveCount(0);
  });
});
