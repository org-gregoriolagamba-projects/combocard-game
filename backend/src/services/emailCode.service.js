/**
 * E-mail Code Service
 *
 * The codes that verify an e-mail address (and, later, recover a password): 6 digits, kept only as a hash,
 * compared in constant time.
 */

import { createHmac, randomInt, timingSafeEqual } from "crypto";
import config from "../config/index.js";

const CODE_DIGITS = 6;

/**
 * A new code
 * @param {Function} [random] - Source of the numbers (for the tests): random(min, max) like crypto.randomInt
 * @returns {string} 6 digits, with the leading zeros
 */
export function generateCode(random = randomInt) {
  return String(random(0, 10 ** CODE_DIGITS)).padStart(CODE_DIGITS, "0");
}

/**
 * The hash of a code, the only thing that is kept. It depends on the player and on the purpose, so the
 * same code means something else for another player; the key comes from the secret of the server.
 * @param {string} playerId - Player of the code
 * @param {string} purpose - 'verify_email' or 'password_reset'
 * @param {string} code - The 6 digits
 * @param {string} [secret] - Secret of the server
 * @returns {string} 64 hexadecimal characters
 */
export function hashCode(playerId, purpose, code, secret = config.jwtSecret) {
  return createHmac("sha256", secret).update(`email-code:${playerId}:${purpose}:${code}`).digest("hex");
}

/**
 * Compare two hashes in constant time
 * @param {string} a - A hash
 * @param {string} b - Another hash
 * @returns {boolean} True if they are the same
 */
export function codesEqual(a, b) {
  const left = Buffer.from(String(a));
  const right = Buffer.from(String(b));
  return left.length === right.length && timingSafeEqual(left, right);
}

/**
 * The message that carries a code. It says what it is, how long it lasts and what to do if it was not
 * asked for: no link, no name, nothing else.
 * @param {Object} options - { code, ttlMinutes }
 * @returns {{ subject: string, text: string }} The message
 */
export function buildVerificationMessage({ code, ttlMinutes }) {
  return {
    subject: "Il tuo codice di verifica ComboCard",
    text: [
      `Il tuo codice di verifica è ${code}.`,
      `Vale ${ttlMinutes} minuti.`,
      "Se non sei stato tu, ignora questo messaggio.",
    ].join("\n"),
  };
}
