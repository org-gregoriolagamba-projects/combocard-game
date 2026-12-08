/**
 * The invitation to download the app
 *
 * The hall has "Invita gli amici a scaricare l'app": the phone gets a short text (download ComboCard, open the link, add it to the Home
 * screen) and the address of the site, with nothing of the player. Where the phone cannot share, the text and the link are copied.
 * @tags @mobile @invita
 */

import { test, expect } from '@playwright/test';
import { registerPlayer, PASSWORD } from '../helpers/auth.js';

const API_URL = process.env.E2E_API_URL || 'http://localhost:3001';

test.use({ viewport: { width: 360, height: 640 }, hasTouch: true });

async function signIn(page, player) {
  await page.goto('/');
  await page.getByLabel(/nome utente/i).fill(player.name);
  await page.getByLabel(/password/i).fill(PASSWORD);
  await page.getByRole('button', { name: /accedi/i }).click();
  await expect(page.getByRole('heading', { name: 'Hall' })).toBeVisible({ timeout: 15000 });
}

test.describe('Invitation to the app @invita', () => {
  test('the link of the invitation opens "Info e contatti" before any login, and the address goes back clean', async ({ page }) => {
    await page.goto('/?installa=1');

    await expect(page.getByRole('dialog', { name: 'Info e contatti' })).toBeVisible({ timeout: 15000 });
    expect(new URL(page.url()).search).toBe('');
    await page.getByRole('button', { name: /chiudi/i }).first().click();
    await expect(page.getByRole('dialog', { name: 'Info e contatti' })).toBeHidden();
  });

  test('hands the phone the text and the address of the site, with nothing of the player', async ({ page, request }) => {
    await page.addInitScript(() => {
      window.__condiviso = null;
      navigator.share = async (dato) => {
        window.__condiviso = dato;
      };
    });
    const player = await registerPlayer(request, API_URL, 'Amico');
    await signIn(page, player);

    const pulsante = page.getByRole('button', { name: "Invita gli amici a scaricare l'app" });
    await expect(pulsante).toBeVisible();
    expect((await pulsante.boundingBox()).height).toBeGreaterThanOrEqual(43.5);
    await pulsante.click();

    const dato = await page.evaluate(() => window.__condiviso);
    expect(dato.title).toBe('ComboCard');
    expect(dato.text).toMatch(/^Scarica ComboCard/);
    expect(dato.text).toMatch(/schermata Home/);
    expect(dato.url).toBe(`${new URL(page.url()).origin}/?installa=1`);
    expect(JSON.stringify(dato)).not.toContain(player.name);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  });

  test('the icon sits in the header beside the exit and keeps the hall as it was, even on the smallest phone', async ({ page, request }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    const player = await registerPlayer(request, API_URL, 'Amico');
    await signIn(page, player);

    const invita = await page.getByRole('button', { name: "Invita gli amici a scaricare l'app" }).boundingBox();
    const esci = await page.getByRole('button', { name: "Esci dall'account" }).boundingBox();
    expect(invita.width).toBeGreaterThanOrEqual(43.5);
    expect(invita.height).toBeGreaterThanOrEqual(43.5);
    expect(invita.y).toBe(esci.y);
    expect(invita.x + invita.width).toBeLessThanOrEqual(esci.x);
    expect(esci.x + esci.width).toBeLessThanOrEqual(320);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  });

  test('where the phone cannot share it copies the text and the link and says so', async ({ page, request }) => {
    await page.addInitScript(() => {
      delete navigator.share;
      Object.defineProperty(navigator, 'share', { value: undefined, configurable: true });
      window.__copiato = null;
      Object.defineProperty(navigator, 'clipboard', {
        value: { writeText: async (testo) => { window.__copiato = testo; } },
        configurable: true,
      });
    });
    const player = await registerPlayer(request, API_URL, 'Amico');
    await signIn(page, player);

    await page.getByRole('button', { name: "Invita gli amici a scaricare l'app" }).click();

    await expect(page.getByText(/Invito copiato/)).toBeVisible();
    const copiato = await page.evaluate(() => window.__copiato);
    expect(copiato).toContain('Scarica ComboCard');
    expect(copiato).toContain(`${new URL(page.url()).origin}/?installa=1`);
  });
});
