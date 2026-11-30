/**
 * The service worker of ComboCard
 *
 * Made with Workbox by vite-plugin-pwa (injectManifest: the list of the files of the build, with their hashes,
 * is put where self.__WB_MANIFEST is). The rules are in sw/rules.js, where a test reads them.
 *
 * It makes the app installable and quick to open; it does not make it playable offline.
 * - The code and the style of the build (files with a hash) and the icons are kept when the app is installed
 *   and every time a new version arrives; the page itself (index.html) is always asked to the network, so that
 *   a new deploy is seen at once by whoever opens the app.
 * - The API and the socket never go through the cache: network only.
 * - The images of the deck are kept (they do not change).
 * - A page opened without a network is the polite one (offline.html), with "Riprova".
 * - A new version waits: the app tells the player, who decides when to update (a game must not be cut).
 */

import { cleanupOutdatedCaches, matchPrecache, precacheAndRoute } from "workbox-precaching";
import { registerRoute } from "workbox-routing";
import { CacheFirst, NetworkOnly } from "workbox-strategies";
import { ExpirationPlugin } from "workbox-expiration";
import { CacheableResponsePlugin } from "workbox-cacheable-response";
import { DECK_CACHE, OFFLINE_URL, isDeckImage, isNeverCached, isPageNavigation } from "./sw/rules";

precacheAndRoute(self.__WB_MANIFEST);
cleanupOutdatedCaches();

// The API and the socket: always the network, first of all the other rules
registerRoute(({ url }) => isNeverCached(url.pathname), new NetworkOnly());

// The images of the deck
registerRoute(
  ({ url }) => isDeckImage(url.pathname),
  new CacheFirst({
    cacheName: DECK_CACHE.name,
    plugins: [
      new CacheableResponsePlugin({ statuses: [200] }),
      new ExpirationPlugin({ maxEntries: DECK_CACHE.maxEntries, maxAgeSeconds: DECK_CACHE.maxAgeSeconds }),
    ],
  }),
);

// The pages: the network, and the polite page when there is none
const network = new NetworkOnly();
registerRoute(isPageNavigation, async (params) => {
  try {
    return await network.handle(params);
  } catch {
    return (await matchPrecache(OFFLINE_URL)) ?? Response.error();
  }
});

// The new version waits for the player to say so (the app sends this message)
self.addEventListener("message", (event) => {
  if (event.data?.type === "SKIP_WAITING") {
    self.skipWaiting();
  }
});
