/**
 * Authentication helpers for the API tests
 */

import { readFileSync } from 'node:fs';

// The version of the terms the frontend shows, read from its file as text: the frontend package is
// not an ES module (importing the file fails on some Node versions), and a regular expression is enough
const FRONTEND_TERMS_VERSION = readFileSync(new URL('../../../frontend/src/config/legale.js', import.meta.url), 'utf8')
  .match(/versione:\s*["']([^"']+)["']/)?.[1];
if (!FRONTEND_TERMS_VERSION) {
  throw new Error('Cannot read the version of the terms from frontend/src/config/legale.js');
}

export const PASSWORD = 'test-password-123';

/**
 * What a registration carries: the acceptance of the terms of use, with the version the frontend
 * shows. The test passes only if that version is the one of the server (that is the check that the
 * two constants are aligned).
 */
export const TERMS = { acceptTerms: true, termsVersion: FRONTEND_TERMS_VERSION, confirmAdult: true };

export const TERMS_LABEL = "Ho letto l'informativa sulla privacy e accetto i termini d'uso";
export const ADULT_LABEL = 'Dichiaro di avere almeno 18 anni';

/**
 * Fill what the registration asks besides the name and the password, an e-mail (a new one each time) and the
 * two boxes: the terms and the declaration of age. Called before pressing "Registrati".
 * @param {Page} page - Playwright page, on the registration form
 */
export const acceptTermsOnForm = async (page) => {
  const email = uniqueEmail('ui');
  await page.getByLabel(/e-mail/i).fill(email);
  await page.getByLabel(TERMS_LABEL).check();
  await page.getByLabel(ADULT_LABEL).check();
  return email;
};

let counter = 0;

/**
 * Build a username no other test is using: usernames are unique
 * @param {string} base - Readable prefix
 * @returns {string} Unique username, within the length limit
 */
export function uniqueUsername(base = 'Player') {
  counter += 1;
  const suffix = `${Date.now().toString(36)}${process.pid.toString(36)}${counter}`;
  return `${base.slice(0, 29 - suffix.length)}_${suffix}`;
}

/**
 * Build an e-mail address no other test is using: an address is asked at the registration
 * @param {string} base - Readable prefix
 * @returns {string} Unique address, in lower case
 */
export function uniqueEmail(base = 'player') {
  counter += 1;
  return `${base.toLowerCase().replace(/[^a-z0-9]/g, '')}.${Date.now().toString(36)}${process.pid.toString(36)}${counter}@example.com`;
}

/**
 * Create an account
 * @param {APIRequestContext} request - Playwright request context
 * @param {string} apiUrl - Backend URL
 * @param {string} base - Readable prefix of the username
 * @param {Object} [options]
 * @param {boolean} [options.acceptRules=true] - Confirm the rules too: a game does not start for a
 *   player who has not. Pass false to test what happens to a new player.
 * @param {boolean} [options.tutorialSeen=true] - Say that the tutorial was seen: a new player gets it at the first access in the hall,
 *   on top of the screen, and the tests that are about something else must not find it in the way. Pass false to test it.
 * @returns {Promise<Object>} Player, with `token` and ready-to-use `headers`
 */
export async function registerPlayer(request, apiUrl, base, { acceptRules = true, tutorialSeen = true } = {}) {
  const email = uniqueEmail(base);
  const response = await request.post(`${apiUrl}/api/auth/register`, {
    data: { username: uniqueUsername(base), password: PASSWORD, email, ...TERMS },
  });
  if (!response.ok()) {
    throw new Error(`Registration failed: ${response.status()} ${await response.text()}`);
  }

  const { accessToken, player } = (await response.json()).data;
  const headers = { Authorization: `Bearer ${accessToken}` };
  // The address the registration used: a test that verifies it needs to know it

  if (acceptRules) {
    const accepted = await request.post(`${apiUrl}/api/players/${player.id}/accept-rules`, { headers });
    if (!accepted.ok()) {
      throw new Error(`Rules confirmation failed: ${accepted.status()} ${await accepted.text()}`);
    }
  }

  if (tutorialSeen) {
    const seen = await request.post(`${apiUrl}/api/players/${player.id}/tutorial-seen`, { headers });
    if (!seen.ok()) {
      throw new Error(`Tutorial seen failed: ${seen.status()} ${await seen.text()}`);
    }
  }

  return { ...player, token: accessToken, headers, email };
}

/**
 * Close the tutorial that a new player finds in the hall (the sign-ups through the form reach it): skip it, if it is there
 * @param {Page} page - Playwright page, in the hall
 */
export async function saltaIlTutorial(page) {
  const salta = page.getByRole('button', { name: 'Salta il tutorial' });
  await salta.waitFor({ state: 'visible', timeout: 10000 });
  await salta.click();
  await salta.waitFor({ state: 'hidden' });
}

/**
 * How many messages were sent to an address (the server keeps the mail in memory while the tests run)
 * @param {APIRequestContext} request - Playwright request context
 * @param {string} apiUrl - Backend URL
 * @param {string} address - E-mail address
 * @returns {Promise<Array<{ subject: string, text: string }>>} The messages, the oldest first
 */
export async function messagesTo(request, apiUrl, address) {
  const response = await request.get(`${apiUrl}/api/test/outbox`, { params: { to: address } });
  return (await response.json()).messages;
}

/**
 * The code of the message that arrives after the ones already known: a code that is asked for is sent after the
 * answer, so the test waits for it.
 * @param {APIRequestContext} request - Playwright request context
 * @param {string} apiUrl - Backend URL
 * @param {string} address - E-mail address
 * @param {number} known - How many messages there were before
 * @returns {Promise<string>} The 6 digits of the new message
 * @throws {Error} If no message arrives in 8 seconds
 */
export async function nextCode(request, apiUrl, address, known) {
  for (let i = 0; i < 40; i++) {
    const messages = await messagesTo(request, apiUrl, address);
    if (messages.length > known) {
      return messages.at(-1).text.match(/\b(\d{6})\b/)[1];
    }
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  throw new Error(`No message arrived for ${address}`);
}

/**
 * The code of the last message sent to an address. The server keeps the mail in memory while the end-to-end
 * tests run (MAIL_PROVIDER=memory) and shows it at /api/test/outbox.
 * @param {APIRequestContext} request - Playwright request context
 * @param {string} apiUrl - Backend URL
 * @param {string} address - E-mail address the message was sent to
 * @returns {Promise<string|undefined>} The 6 digits, or undefined if no message arrived
 */
export async function latestCode(request, apiUrl, address) {
  const response = await request.get(`${apiUrl}/api/test/outbox`, { params: { to: address } });
  if (!response.ok()) {
    throw new Error(`The outbox is not available: ${response.status()} (is the server running with MAIL_PROVIDER=memory?)`);
  }
  const { messages } = await response.json();
  return messages.at(-1)?.text.match(/\b(\d{6})\b/)?.[1];
}
