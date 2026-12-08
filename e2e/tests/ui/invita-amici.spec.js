/**
 * The invitation to download the app
 *
 * The hall has "Invita gli amici a scaricare l'app": the phone gets a short text (download ComboCard, open the link, add it to the Home
 * screen) and the address of the site, with nothing of the player. Where the phone cannot share, the text and the link are copied.
 * The link of the invitation is the home page of the site. Where the app can be installed (Android with the invitation of the browser,
 * iOS with the steps of Safari) the hall has "Installa", which opens "Info e contatti".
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

test.describe('Installa @invita', () => {
  test.use({ userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1' });

  test('where the app can be installed (iOS: the steps of Safari) the hall has "Installa", which opens "Info e contatti"', async ({ page, request }) => {
    const player = await registerPlayer(request, API_URL, 'Amico');
    await signIn(page, player);

    await page.getByRole('button', { name: 'Installa' }).click();

    const dialogo = page.getByRole('dialog', { name: 'Info e contatti' });
    await expect(dialogo).toBeVisible();
    await expect(dialogo.getByText(/Aggiungi a Home/).first()).toBeVisible();
  });
});

test.describe('Invitation to the app @invita', () => {
  test('the hall has no "Installa" where there is nothing to install (a desktop browser without the invitation)', async ({ page, request }, testInfo) => {
    // On iOS (the project mobile-safari) Safari has the steps of "Aggiungi a Home": there "Installa" is there, as the test above says
    test.skip(/safari|webkit/i.test(testInfo.project.name), 'on iOS the hall has "Installa"');
    const player = await registerPlayer(request, API_URL, 'Amico');
    await signIn(page, player);

    await expect(page.getByRole('button', { name: "Invita gli amici a scaricare l'app" })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Installa' })).toHaveCount(0);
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
    expect(dato.url).toBe(`${new URL(page.url()).origin}/`);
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
    expect(copiato).toContain(`${new URL(page.url()).origin}/`);
  });
});
