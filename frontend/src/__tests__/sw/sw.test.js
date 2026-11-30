/**
 * The service worker, with Workbox replaced
 *
 * What sw.js registers, in which order and with which handlers: the API and the socket first and always on the network,
 * the images of the deck kept, the pages from the network with the polite page when there is none, and the new
 * version that waits for the app to say so. Workbox is replaced by recorders: a test of the real thing is the end-to-end
 * one on the build.
 */

const routes = [];
const listeners = {};
const networkHandle = vi.fn();
const matchPrecache = vi.fn();
const precacheAndRoute = vi.fn();
const cleanupOutdatedCaches = vi.fn();

vi.mock('workbox-precaching', () => ({ precacheAndRoute, cleanupOutdatedCaches, matchPrecache }));
vi.mock('workbox-routing', () => ({ registerRoute: (match, handler) => routes.push({ match, handler }) }));
vi.mock('workbox-strategies', () => ({
  NetworkOnly: class NetworkOnly {
    constructor() {
      this.kind = 'NetworkOnly';
    }
    handle(params) {
      return networkHandle(params);
    }
  },
  CacheFirst: class CacheFirst {
    constructor(options) {
      this.kind = 'CacheFirst';
      this.options = options;
    }
  },
}));
vi.mock('workbox-expiration', () => ({ ExpirationPlugin: class { constructor(o) { this.options = o; } } }));
vi.mock('workbox-cacheable-response', () => ({ CacheableResponsePlugin: class { constructor(o) { this.options = o; } } }));

const nav = (path) => ({ request: { mode: 'navigate' }, url: new URL(`https://combocard.it${path}`) });
const asset = (path) => ({ request: { mode: 'no-cors' }, url: new URL(`https://combocard.it${path}`) });
const first = (event) => routes.find((route) => route.match(event));

describe('sw.js', () => {
  let skipWaiting;
  // What sw.js did when it loaded (the mocks are reset before each test)
  let loaded;

  beforeAll(async () => {
    skipWaiting = vi.fn();
    self.__WB_MANIFEST = [{ url: 'assets/index-abc.js', revision: null }];
    self.skipWaiting = skipWaiting;
    vi.spyOn(self, 'addEventListener').mockImplementation((type, listener) => {
      listeners[type] = listener;
    });
    await import('../../sw.js');
    loaded = { precache: [...precacheAndRoute.mock.calls], cleaned: cleanupOutdatedCaches.mock.calls.length };
  });

  test('keeps the files of the build that the manifest lists, and cleans the old ones', () => {
    expect(loaded.precache).toEqual([[self.__WB_MANIFEST]]);
    expect(loaded.cleaned).toBe(1);
  });

  test('the API and the socket are the first rule and are on the network only, on any origin', () => {
    for (const url of ['/api/games', '/api/auth/refresh', '/socket.io/?EIO=4&transport=polling']) {
      const route = first(asset(url));
      expect(route.handler.kind).toBe('NetworkOnly');
    }
    expect(routes[0].match(asset('/api/games'))).toBe(true);
    // The same on the address of the backend when it is on another origin
    expect(first({ request: { mode: 'cors' }, url: new URL('http://localhost:3001/api/games') }).handler.kind).toBe('NetworkOnly');
  });

  test('a navigation to the API is not a page: it is the first rule too', () => {
    expect(first(nav('/api/games')).handler.kind).toBe('NetworkOnly');
  });

  test('the images of the deck are kept (cache first, 200 only, with a limit)', () => {
    const route = first(asset('/carte/bastoni-asso.webp'));

    expect(route.handler.kind).toBe('CacheFirst');
    expect(route.handler.options.cacheName).toBe('carte-v1');
    expect(route.handler.options.plugins.map((p) => p.options)).toEqual(
      expect.arrayContaining([{ statuses: [200] }, { maxEntries: 200, maxAgeSeconds: 60 * 24 * 60 * 60 }]),
    );
  });

  test('nothing else is kept: a file of the build that is not in the manifest, and the other images, go to the network', () => {
    expect(first(asset('/assets/other.js'))).toBeUndefined();
    expect(first(asset('/icons/pwa-192.png'))).toBeUndefined();
  });

  describe('a page that is opened', () => {
    beforeEach(() => {
      networkHandle.mockReset();
      matchPrecache.mockReset();
    });

    test('comes from the network when there is one', async () => {
      const page = new Response('<html>');
      networkHandle.mockResolvedValue(page);

      const answer = await first(nav('/')).handler({ event: {}, request: {} });

      expect(answer).toBe(page);
      expect(matchPrecache).not.toHaveBeenCalled();
    });

    test('is the polite page of "serve la connessione" when there is none', async () => {
      const offline = new Response('offline');
      networkHandle.mockRejectedValue(new TypeError('Failed to fetch'));
      matchPrecache.mockResolvedValue(offline);

      const answer = await first(nav('/')).handler({ event: {}, request: {} });

      expect(matchPrecache).toHaveBeenCalledWith('/offline.html');
      expect(answer).toBe(offline);
    });

    test('is an error of the browser only if even the polite page is not there', async () => {
      networkHandle.mockRejectedValue(new TypeError('Failed to fetch'));
      matchPrecache.mockResolvedValue(undefined);

      const answer = await first(nav('/')).handler({ event: {}, request: {} });

      expect(answer.type).toBe('error');
    });
  });

  describe('the new version', () => {
    test('waits until the app says so, with the message that it sends', () => {
      listeners.message({ data: { type: 'SKIP_WAITING' } });

      expect(skipWaiting).toHaveBeenCalledTimes(1);
    });

    test('any other message does nothing', () => {
      skipWaiting.mockClear();
      listeners.message({ data: { type: 'OTHER' } });
      listeners.message({ data: undefined });

      expect(skipWaiting).not.toHaveBeenCalled();
    });
  });
});
