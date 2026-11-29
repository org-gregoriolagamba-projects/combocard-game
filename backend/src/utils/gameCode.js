/**
 * The short code of a game
 *
 * "AB-123-CD": two letters, three digits, two letters (26 x 26 x 1000 x 26 x 26 = 456 million). It is what
 * the players say to each other to get into a game; the id of the game stays the UUID. The letters and the
 * digits have fixed places, so an O is never taken for a 0. It is made from a secure source and is unique
 * among the games that exist. It is a way in, not a secret that cannot be guessed: the route that takes it
 * counts the failed attempts and refuses after a few (see joinCodeLimiter).
 */

import { randomInt } from "node:crypto";

const LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
const MAX_TRIES = 1000;
const CODE_PATTERN = /^[A-Z]{2}\d{3}[A-Z]{2}$/;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const letter = (random) => LETTERS[random(LETTERS.length)];
const digit = (random) => String(random(10));

/**
 * A new code, different from the ones that are taken
 * @param {Set<string>} [taken] - The codes that other games have
 * @param {Function} [random] - Source of integers (max) => 0..max-1; the secure one by default
 * @returns {string} A code such as AB-123-CD
 */
export function generateGameCode(taken = new Set(), random = randomInt) {
  for (let i = 0; i < MAX_TRIES; i += 1) {
    const code = `${letter(random)}${letter(random)}-${digit(random)}${digit(random)}${digit(random)}-${letter(random)}${letter(random)}`;
    if (!taken.has(code)) {
      return code;
    }
  }
  throw new Error("Could not find a free code");
}

/**
 * Read a code typed or pasted by a person: capitals or not, with spaces, hyphens or nothing between the parts
 * @param {*} input - What was typed
 * @returns {string|null} The code in its form (AB-123-CD), or null if it is not one
 */
export function normalizeGameCode(input) {
  if (typeof input !== "string") {
    return null;
  }
  const letters = input.replace(/[^A-Za-z0-9]/g, "").toUpperCase();
  if (!CODE_PATTERN.test(letters)) {
    return null;
  }
  return `${letters.slice(0, 2)}-${letters.slice(2, 5)}-${letters.slice(5)}`;
}

/**
 * The game that a code (or the id of before) points to
 * @param {Object} games - The games by id
 * @param {*} input - What was typed or pasted
 * @returns {Object|null} The game, or null
 */
export function findGameByCode(games, input) {
  if (typeof input !== "string") {
    return null;
  }
  // The id of before keeps working: a link that was already given is still good
  if (UUID_PATTERN.test(input.trim())) {
    const id = input.trim().toLowerCase();
    return Object.hasOwn(games, id) ? games[id] : null;
  }
  const code = normalizeGameCode(input);
  if (!code) {
    return null;
  }
  return Object.values(games).find((game) => game.code === code) ?? null;
}

/**
 * Give a code to the games that have none (the ones that existed before the codes)
 * @param {Object} games - The games by id
 * @returns {Object[]} The games that were changed, to save
 */
export function assignMissingCodes(games) {
  const taken = new Set(Object.values(games).map((game) => game.code).filter(Boolean));
  const changed = [];
  for (const game of Object.values(games)) {
    if (!game.code) {
      game.code = generateGameCode(taken);
      taken.add(game.code);
      changed.push(game);
    }
  }
  return changed;
}
