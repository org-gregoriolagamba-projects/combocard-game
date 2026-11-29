/**
 * E-mail Code Service
 *
 * The codes that verify an e-mail address and recover a password: 6 digits, kept only as a hash, compared in
 * constant time, and the messages that carry them (text and page).
 */

import { createHmac, randomInt, timingSafeEqual } from "crypto";
import config from "../config/index.js";
import mailConfig from "../config/mail.js";
import { sendMail } from "./mail.service.js";
import { renderCodeBox, renderHeading, renderMailLayout, renderParagraph } from "./mailLayout.js";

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

// What every message of a code says at the end: not to give it to anybody (a stranger who asks for it is the
// way an account is lost) and what the service is
const WARNING = "Non dare questo codice a nessuno: ComboCard non te lo chiederà mai.";
const FOOT = "ComboCard · crediti di gioco, senza pagamenti e senza valore reale.";

/**
 * A message that carries a code, in its two versions: the text and the page (HTML, with the layout of the
 * service). Both say the same: what the code is, how long it lasts, what to do if it was not asked for and not to
 * give it away. No link, no name, nothing of the account; the preview of the page is neutral, so that the code is
 * not read on the lock screen of a phone.
 * @param {Object} message - { subject, title, intro, code, ttlMinutes, ignore }
 * @returns {{ subject: string, text: string, html: string }} The message
 */
function buildCodeMessage({ subject, title, intro, code, ttlMinutes, ignore }) {
  const validity = `Vale ${ttlMinutes} minuti.`;
  const text = [`${intro} ${code}.`, validity, ignore, WARNING, FOOT].join("\n");
  const bodyHtml = [
    renderHeading(title),
    renderParagraph(`${intro}:`),
    renderCodeBox(code),
    renderParagraph(validity),
    renderParagraph(ignore),
    renderParagraph(WARNING, { muted: true, small: true }),
  ].join("\n");

  return { subject, text, html: renderMailLayout({ title, preheader: subject, bodyHtml }) };
}

/**
 * The message that verifies an e-mail address
 * @param {Object} options - { code, ttlMinutes }
 * @returns {{ subject: string, text: string, html: string }} The message
 */
export function buildVerificationMessage({ code, ttlMinutes }) {
  return buildCodeMessage({
    subject: "Il tuo codice di verifica ComboCard",
    title: "Verifica la tua e-mail",
    intro: "Il tuo codice di verifica è",
    code,
    ttlMinutes,
    ignore: "Se non sei stato tu, ignora questo messaggio.",
  });
}

/**
 * The message that carries the code to recover a password: it does not say anything about the account.
 * @param {Object} options - { code, ttlMinutes }
 * @returns {{ subject: string, text: string, html: string }} The message
 */
export function buildPasswordResetMessage({ code, ttlMinutes }) {
  return buildCodeMessage({
    subject: "Il tuo codice per reimpostare la password di ComboCard",
    title: "Reimposta la password",
    intro: "Il tuo codice per reimpostare la password è",
    code,
    ttlMinutes,
    ignore: "Se non sei stato tu, ignora questo messaggio: la tua password non cambia.",
  });
}

// The message of each purpose of a code
const MESSAGES = { verify_email: buildVerificationMessage, password_reset: buildPasswordResetMessage };

/**
 * A limit on how many codes an address can receive in a window, whoever asks. Unverified addresses are not
 * unique, so many accounts can use the address of somebody else: without this, a stranger could fill that
 * mailbox and use up the daily quota of the mail provider. It lives in memory (a restart empties it) and
 * forgets the addresses that have nothing in the window.
 * @param {Object} options - { max, windowMs }
 * @returns {Object} { take(address, now), size(), reset() }
 */
export function createRecipientLimiter({ max, windowMs }) {
  const sends = new Map();
  const keyOf = (address) => String(address).trim().toLowerCase();

  const forget = (now) => {
    for (const [key, times] of sends) {
      const recent = times.filter((time) => now - time < windowMs);
      if (recent.length === 0) {
        sends.delete(key);
      } else {
        sends.set(key, recent);
      }
    }
  };

  return {
    /**
     * Ask for a place for one more code to an address. A refusal does not use a place.
     * @param {string} address - E-mail address
     * @param {number} [now] - Milliseconds (for the tests)
     * @returns {{ allowed: true } | { allowed: false, retryAfter: number }} retryAfter in seconds
     */
    take(address, now = Date.now()) {
      forget(now);
      const key = keyOf(address);
      const recent = sends.get(key) ?? [];
      if (recent.length >= max) {
        return { allowed: false, retryAfter: Math.ceil((recent[0] + windowMs - now) / 1000) };
      }
      sends.set(key, [...recent, now]);
      return { allowed: true };
    },
    size: () => sends.size,
    reset: () => sends.clear(),
  };
}

// The codes that each address can receive in an hour
export const recipientLimiter = createRecipientLimiter({ max: mailConfig.codeMaxPerAddress, windowMs: 60 * 60 * 1000 });

/**
 * Issue a code and send it: to verify an address or to recover a password. The code is kept only as a hash; if
 * the message cannot be sent the code stays (the player asks for another after the wait).
 * @param {Object} store - Store of the application
 * @param {Object} account - { playerId, email, purpose }: purpose is 'verify_email' (the default) or 'password_reset'
 * @param {Object} [cfg] - Mail settings (for the tests)
 * @returns {Promise<Object>} { sent: true }, or { sent: false, reason: "cooldown" | "recipient", retryAfter } (too
 *   soon for the account, or too many codes to that address), or { sent: false, reason: "mail" } if the message
 *   could not be sent
 */
export async function requestVerification(store, { playerId, email, purpose = "verify_email" }, cfg = mailConfig) {
  const code = generateCode();
  const issued = await store.issueEmailCode(playerId, purpose, {
    email,
    codeHash: hashCode(playerId, purpose, code),
    ttlSeconds: cfg.codeTtlMinutes * 60,
    cooldownSeconds: cfg.codeResendSeconds,
  });
  if (!issued) {
    return { sent: false, reason: "mail" };
  }
  if (!issued.issued) {
    return { sent: false, reason: "cooldown", retryAfter: issued.retryAfter };
  }
  const place = recipientLimiter.take(email);
  if (!place.allowed) {
    return { sent: false, reason: "recipient", retryAfter: place.retryAfter };
  }
  try {
    await sendMail({ to: email, ...MESSAGES[purpose]({ code, ttlMinutes: cfg.codeTtlMinutes }) }, cfg);
    return { sent: true };
  } catch (err) {
    // Never the address, and never the code
    console.error(`❌ Could not send the ${purpose === "verify_email" ? "verification" : "password recovery"} code of player ${playerId}: ${err.message}`);
    return { sent: false, reason: "mail" };
  }
}
