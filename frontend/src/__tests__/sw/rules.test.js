/**
 * The rules of the service worker
 *
 * The game is real time: the API and the socket never go through the cache (a token or a game kept by the worker
 * would be somebody else's tomorrow), and only the images of the deck are kept. These are the rules that
 * sw.js applies, kept in a module that a test can read.
 */

import {
  isNeverCached,
  isDeckImage,
  isPageNavigation,
  DECK_CACHE,
  OFFLINE_URL,
} from '../../sw/rules';

describe('isNeverCached: the API and the socket do not go through the cache', () => {
  test.each([
    '/api/games',
    '/api/auth/refresh',
    '/api/games/join-by-code',
    '/api',
    '/socket.io/',
    '/socket.io/?EIO=4&transport=polling',
    '/socket.io',
  ])('%s is never cached', (path) => {
    expect(isNeverCached(path)).toBe(true);
  });

  test.each(['/', '/assets/index-abc123.js', '/carte/bastoni-asso.webp', '/apiary', '/api-docs', '/socket.iot', '/offline.html'])(
    '%s may be',
    (path) => {
      expect(isNeverCached(path)).toBe(false);
    },
  );

  test('the address of the backend on another origin (development) is the same: the path decides', () => {
    expect(isNeverCached(new URL('http://localhost:3001/api/games').pathname)).toBe(true);
    expect(isNeverCached(new URL('http://localhost:3001/socket.io/?EIO=4').pathname)).toBe(true);
  });
});

describe('isDeckImage: only the images of the deck are kept', () => {
  test.each(['/carte/bastoni-asso.webp', '/carte-mini/coppe-due.webp', '/semi/denari.webp'])('%s is kept', (path) => {
    expect(isDeckImage(path)).toBe(true);
  });

  test.each(['/api/carte/1', '/assets/logo.svg', '/carte', '/carte/CREDITI.md', '/semi/', '/icons/pwa-192.png', '/sw.js'])(
    '%s is not',
    (path) => {
      expect(isDeckImage(path)).toBe(false);
    },
  );

  test('the images are kept for months and not without limit', () => {
    expect(DECK_CACHE.maxAgeSeconds).toBe(60 * 24 * 60 * 60);
    expect(DECK_CACHE.maxEntries).toBeGreaterThanOrEqual(100);
    expect(DECK_CACHE.maxEntries).toBeLessThanOrEqual(300);
    expect(DECK_CACHE.name).toMatch(/^carte-v\d+$/);
  });
});

describe('isPageNavigation: the page that is opened, when there is no network, is the polite one', () => {
  const nav = (path, mode = 'navigate') => ({ request: { mode }, url: new URL(`https://combocard.it${path}`) });

  test('a navigation of the app is handled', () => {
    expect(isPageNavigation(nav('/'))).toBe(true);
    expect(isPageNavigation(nav('/?codice=AB-123-CD'))).toBe(true);
  });

  test('a request that is not a navigation, or that goes to the API, is not', () => {
    expect(isPageNavigation(nav('/assets/x.js', 'no-cors'))).toBe(false);
    expect(isPageNavigation(nav('/api/games'))).toBe(false);
    expect(isPageNavigation(nav('/socket.io/'))).toBe(false);
  });

  test('the offline page is one file of the site', () => {
    expect(OFFLINE_URL).toBe('/offline.html');
  });
});
