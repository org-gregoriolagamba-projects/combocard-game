/**
 * The rules of the service worker
 *
 * ComboCard is a real-time game: the worker makes it installable and quick to open, not playable offline.
 * - The API and the socket never go through the cache: a token, a game or a code kept by the worker would be
 *   somebody else's tomorrow.
 * - The images of the deck (carte, carte-mini, semi) are kept: they do not change and weigh a megabyte and a half.
 * - A page that is opened without a network is the polite one (offline.html), not the error of the browser.
 * sw.js applies these rules; they are here, as plain functions, so that a test can read them.
 */

const NEVER_CACHED = /^\/(api|socket\.io)(\/|$)/;
const DECK_IMAGE = /^\/(carte|carte-mini|semi)\/[^/]+\.(webp|png|jpg|jpeg|svg)$/;

/** Where the polite page of "there is no connection" is */
export const OFFLINE_URL = "/offline.html";

/** The cache of the images of the deck: kept for 60 days, at most 200 of them (the deck has 40 cards, in two sizes, and 4 suits) */
export const DECK_CACHE = { name: "carte-v1", maxAgeSeconds: 60 * 24 * 60 * 60, maxEntries: 200 };

/**
 * Whether a path is the API or the socket: they are never in the cache, whatever the origin
 * @param {string} pathname - The path of the request
 * @returns {boolean} True if the request must always go to the network
 */
export const isNeverCached = (pathname) => NEVER_CACHED.test(pathname);

/**
 * Whether a path is an image of the deck
 * @param {string} pathname - The path of the request
 * @returns {boolean} True if the image is kept
 */
export const isDeckImage = (pathname) => DECK_IMAGE.test(pathname);

/**
 * Whether a request opens a page of the app (and not the API or the socket)
 * @param {{ request: Request, url: URL }} event - What a Workbox route is given
 * @returns {boolean} True if it is a navigation to handle
 */
export const isPageNavigation = ({ request, url }) => request.mode === "navigate" && !isNeverCached(url.pathname);
