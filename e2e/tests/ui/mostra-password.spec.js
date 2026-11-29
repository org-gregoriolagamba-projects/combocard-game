/**
 * The eye of the password
 *
 * The password field of the login shows what is written when the eye is pressed, and hides it again when the
 * form is sent; the cursor stays in the field.
 * @tags @mobile @password
 */

import { test, expect } from '@playwright/test';

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

test.describe('The eye of the password @password', () => {
  test('shows what is written, and hides it again when the form is sent', async ({ page }) => {
    await page.goto('/');
    const field = page.getByLabel(/^password/i);
    await field.fill('segreta-123');
    await expect(field).toHaveAttribute('type', 'password');

    const eye = page.getByRole('button', { name: 'Mostra la password' });
    await eye.tap();

    await expect(field).toHaveAttribute('type', 'text');
    await expect(field).toHaveValue('segreta-123');
    await expect(eye).toHaveAttribute('aria-pressed', 'true');
    // 44 px to tap
    const box = await eye.boundingBox();
    expect(box.width).toBeGreaterThanOrEqual(44);
    expect(box.height).toBeGreaterThanOrEqual(44);

    await page.getByLabel(/nome utente/i).fill('Qualcuno');
    await page.getByRole('button', { name: /accedi/i }).click();

    await expect(field).toHaveAttribute('type', 'password');
  });

  test('the password dialogs have it too', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: /password dimenticata/i }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel(/e-mail/i).fill('qualcuno@example.com');
    await dialog.getByRole('button', { name: 'Invia il codice' }).click();

    // One eye for each of the two passwords of the dialog (the login behind it has its own)
    await expect(dialog.getByRole('button', { name: 'Mostra la password' })).toHaveCount(2);
  });
});
