/**
 * The app that can be installed
 *
 * The manifest, the icons and the service worker of the build of production: the app is installable, the API and the
 * socket never go through the cache, the images of the deck are kept, and a page opened without a network is the
 * polite one. It runs on the build served by a server (as in CI), not on the development server of Vite, which
 * has no service worker: there the tests are skipped.
 * @tags @pwa
 */

import { test, expect } from '@playwright/test';
import { PASSWORD, registerPlayer } from '../helpers/auth.js';

const API_URL = process.env.E2E_API_URL || 'http://localhost:3001';

test.use({ serviceWorkers: 'allow', viewport: { width: 390, height: 844 } });

// The worker takes the page after a reload (the first visit installs it)
async function installWorker(page) {
  await page.goto('/');
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);
}

test.describe('The app that can be installed @pwa', () => {
  test.beforeEach(async ({ request }) => {
    const manifest = await request.get('/manifest.webmanifest');
    test.skip(!manifest.ok() || /html/.test(manifest.headers()['content-type'] ?? ''), 'only on the build of production (not on the development server of Vite)');
  });

  test('the manifest says what the app is, and its icons are there', async ({ request, page }) => {
    const manifest = await (await request.get('/manifest.webmanifest')).json();

    expect(manifest).toMatchObject({
      name: 'ComboCard',
      short_name: 'ComboCard',
      lang: 'it',
      display: 'standalone',
      start_url: '/',
      scope: '/',
      theme_color: '#0b1130',
      background_color: '#070b1f',
    });
    for (const size of ['192x192', '512x512']) {
      expect(manifest.icons).toEqual(expect.arrayContaining([
        expect.objectContaining({ sizes: size, purpose: 'any' }),
        expect.objectContaining({ sizes: size, purpose: 'maskable' }),
      ]));
    }
    for (const icon of manifest.icons) {
      const response = await request.get(icon.src);
      expect(response.status(), icon.src).toBe(200);
      expect(response.headers()['content-type']).toMatch(/image\/png/);
    }

    await page.goto('/');
    await expect(page.locator('link[rel="manifest"]')).toHaveAttribute('href', '/manifest.webmanifest');
    await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute('content', '#0b1130');
    await expect(page.locator('link[rel="apple-touch-icon"]')).toHaveAttribute('href', '/icons/apple-touch-icon.png');
  });

  test('the service worker registers on the root, and Chrome finds nothing to stop the installation', async ({ page, browserName }) => {
    await installWorker(page);

    const scope = await page.evaluate(async () => (await navigator.serviceWorker.getRegistration()).scope);
    expect(new URL(scope).pathname).toBe('/');

    test.skip(browserName !== 'chromium', 'the installability errors are read from Chromium');
    const session = await page.context().newCDPSession(page);
    const { installabilityErrors } = await session.send('Page.getInstallabilityErrors');
    expect(installabilityErrors).toEqual([]);
  });

  test('the API and the socket never go through the cache of the worker', async ({ page, request }) => {
    const player = await registerPlayer(request, API_URL, 'Cache');
    await installWorker(page);

    await page.getByLabel(/nome utente/i).fill(player.name);
    await page.getByLabel(/^password/i).fill(PASSWORD);
    await page.getByRole('button', { name: /accedi/i }).click();
    await expect(page.getByRole('heading', { name: 'Hall' })).toBeVisible({ timeout: 10000 });
    // Something else that goes to the API, through the page
    await page.evaluate(async (api) => { await fetch(`${api}/api/games/lobby`).catch(() => {}); }, API_URL);

    const kept = await page.evaluate(async () => {
      const urls = [];
      for (const name of await caches.keys()) {
        for (const entry of await (await caches.open(name)).keys()) {
          urls.push(new URL(entry.url).pathname);
        }
      }
      return urls;
    });
    expect(kept.length).toBeGreaterThan(0);
    expect(kept.filter((path) => /^\/(api|socket\.io)(\/|$)/.test(path))).toEqual([]);
  });

  test('the images of the deck are kept once they are asked for', async ({ page }) => {
    await installWorker(page);

    await page.evaluate(async () => { await fetch('/carte/bastoni-asso.webp'); });

    await expect.poll(() => page.evaluate(async () => {
      const cache = await caches.open('carte-v1');
      return (await cache.keys()).map((entry) => new URL(entry.url).pathname);
    })).toContain('/carte/bastoni-asso.webp');
  });

  test('the polite page of "no connection" is kept by the worker, and it is a page with "Riprova"', async ({ page }) => {
    await installWorker(page);

    // It is in the precache: the worker serves it when a page is opened without a network (the unit tests of sw.js
    // check that; here, that it is really in the cache of the build and that it is the page it must be)
    const precached = await page.evaluate(async () => {
      for (const name of await caches.keys()) {
        if ((await (await caches.open(name)).keys()).some((entry) => new URL(entry.url).pathname === '/offline.html')) {
          return true;
        }
      }
      return false;
    });
    expect(precached).toBe(true);

    await page.goto('/offline.html');
    await expect(page.getByRole('heading', { name: 'Serve la connessione per giocare' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Riprova' })).toBeVisible();
  });
});
