/**
 * Mail Service
 *
 * Sends the e-mail of the service (the codes that verify an address and recover a password). The transport is chosen by
 * MAIL_PROVIDER. A message has its text and, if it has one, its page (HTML): the same message in two versions.
 * An error never carries the address of the recipient: it would end up in the logs.
 */

import mailConfig from "../config/mail.js";

const RESEND_URL = "https://api.resend.com/emails";
const RESEND_TIMEOUT_MS = 5000;

/** The message could not be sent. The text never has the address of the recipient. */
export class MailError extends Error {
  constructor(message) {
    super(message);
    this.name = "MailError";
  }
}

// The messages of the `memory` transport, for the end-to-end tests
let outbox = [];

/**
 * The messages sent to an address with the `memory` transport
 * @param {string} to - Address of the recipient
 * @returns {Array<{ to: string, subject: string, text: string, html?: string }>} The messages, the oldest first
 */
export function getOutbox(to) {
  return outbox.filter((message) => message.to === to);
}

/** Empty the outbox of the `memory` transport */
export function clearOutbox() {
  outbox = [];
}

async function sendWithResend({ to, subject, text, html }, cfg) {
  let response;
  try {
    response = await fetch(RESEND_URL, {
      method: "POST",
      headers: { Authorization: `Bearer ${cfg.resendApiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: cfg.from, to: [to], subject, text, ...(html ? { html } : {}) }),
      signal: AbortSignal.timeout(RESEND_TIMEOUT_MS),
    });
  } catch (err) {
    // The text of the error of fetch may carry the address: only its name goes on
    throw new MailError(`Mail provider not reachable (${err.name})`);
  }
  if (!response.ok) {
    throw new MailError(`Mail provider answered ${response.status}`);
  }
}

/**
 * Send a message
 * @param {Object} message - { to, subject, text, html? }
 * @param {Object} [cfg] - Mail settings (for the tests); by default the ones of the environment
 * @returns {Promise<void>}
 * @throws {MailError} If the message could not be sent
 */
export async function sendMail({ to, subject, text, html }, cfg = mailConfig) {
  if (cfg.provider === "resend") {
    return sendWithResend({ to, subject, text, html }, cfg);
  }
  if (cfg.provider === "memory") {
    outbox.push({ to, subject, text, ...(html ? { html } : {}) });
    return undefined;
  }
  if (cfg.provider === "console") {
    console.log(`📧 [mail:console] to: ${to}\nsubject: ${subject}\n${text}`);
    return undefined;
  }
  throw new MailError("No mail provider is configured");
}
