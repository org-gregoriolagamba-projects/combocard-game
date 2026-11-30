/**
 * The invitation to install the app
 *
 * In "Info e contatti", and nowhere else. Where the browser sends its invitation (Chrome on Android) there is a
 * button that opens it; on iOS the steps of "Aggiungi a Home"; nothing for an app that is already open as an app. The
 * event of the browser is simulated: a real one depends on the browser and on the criteria of the moment.
 * @tags @mobile @pwa
 */

import { test, expect } from '@playwright/test';

const IPHONE =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1';

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

// What Chrome sends once the app can be installed
const browserInvites = (page) =>
  page.evaluate(() => {
    const event = new Event('beforeinstallprompt', { cancelable: true });
    window.__asked = 0;
    event.prompt = () => {
      window.__asked += 1;
      return Promise.resolve();
    };
    event.userChoice = Promise.resolve({ outcome: 'accepted' });
    window.dispatchEvent(event);
  });

const openInfo = async (page) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Info e contatti' }).click();
  return page.getByRole('dialog', { name: 'Info e contatti' });
};

test.describe('The invitation to install the app @pwa', () => {
  test('where the browser invites, a button opens its invitation', async ({ page }) => {
    await page.goto('/');
    await browserInvites(page);
    await page.getByRole('button', { name: 'Info e contatti' }).click();
    const dialog = page.getByRole('dialog', { name: 'Info e contatti' });

    await expect(dialog.getByRole('heading', { name: "Installa l'app" })).toBeVisible();
    await dialog.getByRole('button', { name: "Installa l'app" }).click();

    await expect.poll(() => page.evaluate(() => window.__asked)).toBe(1);
    // The event can be used once: after the choice there is no invitation left
    await expect(dialog.getByRole('button', { name: "Installa l'app" })).toHaveCount(0);
  });

  test('the invitation can arrive while the dialog is open', async ({ page }) => {
    const dialog = await openInfo(page);
    // The button is there only with the event of the browser (on iOS, as in the project of WebKit, the steps are there already)
    await expect(dialog.getByRole('button', { name: "Installa l'app" })).toHaveCount(0);

    await browserInvites(page);

    await expect(dialog.getByRole('button', { name: "Installa l'app" })).toBeVisible();
  });

  test('an app that was installed is not offered again', async ({ page }) => {
    await page.goto('/');
    await browserInvites(page);
    await page.evaluate(() => window.dispatchEvent(new Event('appinstalled')));
    await page.getByRole('button', { name: 'Info e contatti' }).click();

    await expect(page.getByRole('dialog', { name: 'Info e contatti' }).getByRole('heading', { name: "Installa l'app" })).toHaveCount(0);
  });

  test.describe('on iOS', () => {
    test.use({ userAgent: IPHONE });

    test('there is no button: the steps of "Aggiungi a Home"', async ({ page }) => {
      const dialog = await openInfo(page);

      await expect(dialog.getByRole('heading', { name: "Installa l'app" })).toBeVisible();
      await expect(dialog.getByText('Aggiungi a Home')).toBeVisible();
      await expect(dialog.getByRole('listitem').filter({ hasText: 'Condividi' })).toBeVisible();
      await expect(dialog.getByRole('button', { name: "Installa l'app" })).toHaveCount(0);
    });
  });

  test('an app that is already open as an app has nothing to offer', async ({ page }) => {
    await page.addInitScript(() => {
      const real = window.matchMedia.bind(window);
      window.matchMedia = (query) => (query === '(display-mode: standalone)' ? { matches: true, media: query, addEventListener() {}, removeEventListener() {} } : real(query));
    });
    await page.goto('/');
    await browserInvites(page);
    await page.getByRole('button', { name: 'Info e contatti' }).click();

    const dialog = page.getByRole('dialog', { name: 'Info e contatti' });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole('heading', { name: "Installa l'app" })).toHaveCount(0);
  });
});
