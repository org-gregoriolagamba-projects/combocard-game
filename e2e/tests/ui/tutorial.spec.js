/**
 * The tutorial on screen
 *
 * A player who never saw it finds it at the first access in the hall (the registered ones too: the server says they have not seen
 * it), as a lesson on the real screen of the game, with a real sheet. It can be skipped; the server remembers it, so it does not
 * come back, and it can be seen again from the hall whenever one wants.
 * @tags @mobile @tutorial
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
}

const dialog = (page) => page.getByRole('dialog');
const next = (page) => page.getByRole('button', { name: /^Avanti$/ });

test.describe('Tutorial @tutorial', () => {
  test('is shown at the first access in the hall, on the real screen of the game with a real sheet, and walks through the lesson', async ({ page, request }) => {
    const player = await registerPlayer(request, API_URL, 'Tutor', { tutorialSeen: false });

    await signIn(page, player);

    await expect(dialog(page)).toBeVisible({ timeout: 15000 });
    await expect(dialog(page).getByText('Passo 1 di 10')).toBeVisible();
    // The screen under the card is the real one: the sheet of 25 cards, the header and the bar of the game
    const schermo = page.locator('[data-schermo-di-prova]');
    await expect(schermo.locator('table td button')).toHaveCount(25);
    await expect(schermo.locator('header')).toBeVisible();
    await expect(schermo.getByTestId('barra-azione')).toBeVisible();
    await expect(schermo).toHaveAttribute('inert', '');

    // The lesson: a card comes out, the ring, the collection, the Jolly
    await next(page).click();
    await expect(page.getByRole('dialog', { name: 'Esce una carta' })).toBeVisible();
    await expect(schermo.locator('button[aria-label="Cinque di Coppe, coperta"]')).toHaveCount(1);
    // The time of the turn, with its details (the cards) in the bubble
    await next(page).click();
    await expect(page.getByRole('dialog', { name: 'Il tempo del turno' })).toBeVisible();
    await expect(page.locator('[data-fumetto]').getByText(/cartellino giallo/)).toHaveCount(0);
    await page.locator('[data-fumetto]').getByRole('button', { name: /Dettagli/ }).click();
    await expect(page.locator('[data-fumetto]').getByText(/cartellino giallo/)).toBeVisible();
    await next(page).click();
    await next(page).click();
    await expect(page.getByRole('dialog', { name: 'La carta che ti serve' })).toBeVisible();
    await expect(schermo.locator('button[aria-label^="Cinque di Spade"]')).toHaveAttribute('aria-label', /ti serve per Tris/);
    await next(page).click();
    await expect(schermo.getByTestId('collezione-tris')).toContainText('Ottenuta da');
    for (let i = 0; i < 3; i++) await next(page).click();
    await expect(schermo.getByTestId('collezione-sequenza')).toContainText('Ottenuta da');

    // The last step ends it
    await next(page).click();
    await expect(dialog(page).getByText('Passo 10 di 10')).toBeVisible();
    await page.getByRole('button', { name: 'Inizia a giocare' }).click();
    await expect(dialog(page)).toBeHidden();
    await expect(page.getByRole('heading', { name: 'Hall' })).toBeVisible();
  });

  test('the lesson touches nothing of the real game: nothing is written to a game and the game of the lesson is never asked for', async ({ page, request }) => {
    const player = await registerPlayer(request, API_URL, 'Tutor', { tutorialSeen: false });
    const richieste = [];
    // The hall reads the lobby and the invitations by itself (GET): what the lesson must not do is write anything to a game,
    // or ask for the game of the lesson
    page.on('request', (r) => {
      if (/\/api\/games\//.test(r.url()) && (r.method() !== 'GET' || /\/games\/prova/.test(r.url()))) richieste.push(r.method() + ' ' + r.url());
    });

    await signIn(page, player);
    await expect(dialog(page)).toBeVisible({ timeout: 15000 });
    for (let i = 0; i < 9; i++) await next(page).click();
    await page.getByRole('button', { name: 'Inizia a giocare' }).click();

    expect(richieste).toEqual([]);
  });

  test('skipped, it does not come back: the server remembers it, at the next access and on another device', async ({ page, request, browser }) => {
    const player = await registerPlayer(request, API_URL, 'Tutor', { tutorialSeen: false });
    await signIn(page, player);
    await expect(dialog(page)).toBeVisible({ timeout: 15000 });

    await page.getByRole('button', { name: 'Salta il tutorial' }).click();
    await expect(dialog(page)).toBeHidden();
    await expect(page.getByRole('heading', { name: 'Hall' })).toBeVisible();

    await page.reload();
    await expect(page.getByRole('heading', { name: 'Hall' })).toBeVisible({ timeout: 15000 });
    await expect(dialog(page)).toBeHidden();

    // A device that never saw the player: the same account, the same answer
    const altro = await browser.newContext({ viewport: { width: 360, height: 640 } });
    const paginaAltroTelefono = await altro.newPage();
    await signIn(paginaAltroTelefono, player);
    await expect(paginaAltroTelefono.getByRole('heading', { name: 'Hall' })).toBeVisible({ timeout: 15000 });
    await expect(paginaAltroTelefono.getByRole('dialog')).toBeHidden();
    await altro.close();
  });

  test('can be seen again from the hall, with the key Esc to leave it, and nothing changes for the server', async ({ page, request }) => {
    const player = await registerPlayer(request, API_URL, 'Tutor');
    await signIn(page, player);
    await expect(page.getByRole('heading', { name: 'Hall' })).toBeVisible({ timeout: 15000 });
    await expect(dialog(page)).toBeHidden();

    await page.getByRole('button', { name: 'Tutorial' }).click();
    await expect(dialog(page)).toBeVisible();
    await page.keyboard.press('Escape');

    await expect(dialog(page)).toBeHidden();
    const dopo = await (await request.get(`${API_URL}/api/players/${player.id}`, { headers: player.headers })).json();
    expect(dopo.data.tutorialVistoIl).toMatch(/^\d{4}-/);
  });

  test('on a desktop the bubble is beside the lit part, close to it and not over it', async ({ page, request }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    const player = await registerPlayer(request, API_URL, 'Tutor', { tutorialSeen: false });
    await signIn(page, player);
    await expect(dialog(page)).toBeVisible({ timeout: 15000 });

    // The step of the ring lights up one card of the sheet
    for (let i = 0; i < 4; i++) await next(page).click();
    await page.waitForTimeout(2500);
    const m = await page.evaluate(() => {
      const f = document.querySelector('[data-fumetto]').getBoundingClientRect();
      const buchi = [...document.querySelectorAll('[data-buco]')].map((b) => ({ x: +b.getAttribute('x'), y: +b.getAttribute('y'), w: +b.getAttribute('width'), h: +b.getAttribute('height') }));
      return { f: { l: f.left, r: f.right, t: f.top, b: f.bottom }, buchi };
    });
    const b = m.buchi[0];
    expect(m.f.l - (b.x + b.w)).toBeLessThanOrEqual(40);
    for (const q of m.buchi) {
      const sopra = m.f.l < q.x + q.w && m.f.r > q.x && m.f.t < q.y + q.h && m.f.b > q.y;
      expect(sopra).toBe(false);
    }
  });

  test('fits a small phone: no sideways scroll, and the card of the lesson stays inside the screen', async ({ page, request }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    const player = await registerPlayer(request, API_URL, 'Tutor', { tutorialSeen: false });
    await signIn(page, player);
    await expect(dialog(page)).toBeVisible({ timeout: 15000 });

    for (let i = 0; i < 10; i++) {
      const box = await page.getByRole('button', { name: /^Avanti$|Inizia a giocare/ }).boundingBox();
      expect(box.y).toBeGreaterThanOrEqual(0);
      expect(box.y + box.height).toBeLessThanOrEqual(568);
      expect(box.height).toBeGreaterThanOrEqual(43.5);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
      if (i < 9) await next(page).click();
    }
  });
});
