/**
 * Mail Configuration
 *
 * How the server sends e-mail (the codes that verify an address). The provider is one of:
 * - resend: the API of Resend over HTTPS (the one to use in production)
 * - console: writes the message in the console (development)
 * - memory: keeps the messages in a list that the end-to-end tests read (tests only)
 */

import config from "./index.js";

export const MAIL_PROVIDERS = ["resend", "console", "memory"];

// One address: no spaces, no second address after a comma
const INDIRIZZO = /^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/;

const integer = (value, fallback) => parseInt(value, 10) || fallback;

/**
 * Read the mail settings from an environment
 * @param {Object} env - Environment variables
 * @param {string} nodeEnv - 'production', 'development' or 'test'
 * @returns {Object} The settings; in production there is no default provider
 */
export function loadMailConfig(env = process.env, nodeEnv = config.nodeEnv) {
  return {
    provider: env.MAIL_PROVIDER || (nodeEnv === "production" ? null : "console"),
    resendApiKey: env.RESEND_API_KEY || "",
    from: env.MAIL_FROM || "",
    allowConsole: env.MAIL_ALLOW_CONSOLE === "true",
    allowMemory: env.MAIL_ALLOW_MEMORY === "true",
    // Where the reports of a problem go (the "Segnala" of the game); with none, the reports are off
    supportEmail: (env.SUPPORT_EMAIL || "").trim(),
    codeTtlMinutes: integer(env.EMAIL_CODE_TTL_MINUTES, 10),
    codeMaxAttempts: integer(env.EMAIL_CODE_MAX_ATTEMPTS, 5),
    codeResendSeconds: integer(env.EMAIL_CODE_RESEND_SECONDS, 60),
    // How many codes an address can receive in an hour, from any account: nobody can fill a mailbox
    codeMaxPerAddress: integer(env.EMAIL_CODE_MAX_PER_ADDRESS, 3),
  };
}

// The variables are named here, one by one, so that it is clear what the server reads from the environment
const mailConfig = loadMailConfig({
  MAIL_PROVIDER: process.env.MAIL_PROVIDER,
  RESEND_API_KEY: process.env.RESEND_API_KEY,
  MAIL_FROM: process.env.MAIL_FROM,
  MAIL_ALLOW_CONSOLE: process.env.MAIL_ALLOW_CONSOLE,
  MAIL_ALLOW_MEMORY: process.env.MAIL_ALLOW_MEMORY,
  SUPPORT_EMAIL: process.env.SUPPORT_EMAIL,
  EMAIL_CODE_TTL_MINUTES: process.env.EMAIL_CODE_TTL_MINUTES,
  EMAIL_CODE_MAX_ATTEMPTS: process.env.EMAIL_CODE_MAX_ATTEMPTS,
  EMAIL_CODE_RESEND_SECONDS: process.env.EMAIL_CODE_RESEND_SECONDS,
  EMAIL_CODE_MAX_PER_ADDRESS: process.env.EMAIL_CODE_MAX_PER_ADDRESS,
});

/**
 * Check the mail settings. In production the server must not start with a provider that would lose the
 * messages, or that would show the codes to anyone, by mistake.
 * @param {Object} cfg - Settings from loadMailConfig
 * @param {string} nodeEnv - 'production', 'development' or 'test'
 * @throws {Error} If the configuration is not safe
 */
export function assertMailConfig(cfg = mailConfig, nodeEnv = config.nodeEnv) {
  if (cfg.supportEmail && !INDIRIZZO.test(cfg.supportEmail)) {
    throw new Error("SUPPORT_EMAIL must be one e-mail address");
  }
  if (cfg.provider !== null && !MAIL_PROVIDERS.includes(cfg.provider)) {
    throw new Error(`MAIL_PROVIDER must be one of ${MAIL_PROVIDERS.join(", ")}`);
  }
  if (nodeEnv !== "production") {
    return;
  }
  if (cfg.provider === null) {
    throw new Error(`MAIL_PROVIDER must be set in production (${MAIL_PROVIDERS.join(", ")})`);
  }
  if (cfg.provider === "resend") {
    if (!cfg.resendApiKey) {
      throw new Error("RESEND_API_KEY must be set when MAIL_PROVIDER is resend");
    }
    if (!cfg.from) {
      throw new Error("MAIL_FROM must be set when MAIL_PROVIDER is resend");
    }
  }
  if (cfg.provider === "console" && !cfg.allowConsole) {
    throw new Error("MAIL_PROVIDER=console in production needs MAIL_ALLOW_CONSOLE=true: the messages would only be written in the log");
  }
  if (cfg.provider === "memory" && !cfg.allowMemory) {
    throw new Error("MAIL_PROVIDER=memory in production needs MAIL_ALLOW_MEMORY=true, and only for the end-to-end tests: it shows the codes");
  }
}

export default mailConfig;
