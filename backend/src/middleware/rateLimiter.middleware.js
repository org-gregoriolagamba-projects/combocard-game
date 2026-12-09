/**
 * Rate Limiter Middleware
 * 
 * Implements rate limiting to prevent abuse.
 */

import rateLimit, { ipKeyGenerator } from "express-rate-limit";
import config from "../config/index.js";

/**
 * Create the general limit on the requests of an IP address
 * @param {Object} [options] - Values to use instead of the configured ones
 * @returns {Function} Express middleware
 */
export const createApiLimiter = ({
  windowMs = config.rateLimitWindowMs,
  limit = config.rateLimitMaxRequests,
  skip = () => config.nodeEnv === "test" || config.rateLimitDisabled,
} = {}) => rateLimit({
  windowMs,
  limit,
  skip,
  message: {
    status: "error",
    message: "Too many requests from this IP, please try again later.",
  },
  standardHeaders: true,
  legacyHeaders: false,
});

export const apiLimiter = createApiLimiter();

/**
 * Strict rate limiter for sensitive endpoints
 */
export const strictLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  limit: 10,
  skip: () => config.nodeEnv === "test" || config.rateLimitDisabled,
  message: {
    status: "error",
    message: "Too many requests, please try again later.",
  },
  standardHeaders: true,
  legacyHeaders: false,
});

/**
 * Limit on the changes of the game settings: the admin changes them rarely
 */
export const settingsLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  limit: 10,
  skip: () => config.nodeEnv === "test" || config.rateLimitDisabled,
  message: {
    status: "error",
    message: "Too many changes to the settings, please try again later.",
  },
  standardHeaders: true,
  legacyHeaders: false,
});

/**
 * What the e-mail routes count by: the player (a school or a café shares one address among many players),
 * or the address when there is no token
 * @param {Object} req - Express request
 * @returns {string} The key of the limit
 */
export const emailLimitKey = (req) => (req.auth?.playerId ? `player:${req.auth.playerId}` : ipKeyGenerator(req.ip));

/**
 * Limit on the requests that send an e-mail (an address to verify, a new code): per player
 */
export const emailLimiter = rateLimit({
  windowMs: 60 * 60 * 1000, // 1 hour
  limit: 10,
  keyGenerator: emailLimitKey,
  skip: () => config.nodeEnv === "test" || config.rateLimitDisabled,
  message: {
    status: "error",
    message: "Too many requests for an e-mail, please try again later.",
  },
  standardHeaders: true,
  legacyHeaders: false,
});

/**
 * Limit on the reports of a problem (each one is an e-mail to the support): a few an hour, per player
 */
export const supportReportLimiter = rateLimit({
  windowMs: 60 * 60 * 1000, // 1 hour
  limit: 3,
  keyGenerator: emailLimitKey,
  skip: () => config.nodeEnv === "test" || config.rateLimitDisabled,
  message: {
    status: "error",
    message: "Too many reports, please try again later.",
  },
  standardHeaders: true,
  legacyHeaders: false,
});

// The short code of a game has 456 million combinations: it is a way in that can be guessed in theory, so
// the route that takes it counts the failed attempts, and the ones that succeed do not count
export const JOIN_CODE_LIMIT = 10;
export const JOIN_CODE_WINDOW_MS = 15 * 60 * 1000;

const joinCodeLimiter = (keyGenerator) => rateLimit({
  windowMs: JOIN_CODE_WINDOW_MS,
  limit: JOIN_CODE_LIMIT,
  skipSuccessfulRequests: true,
  ...(keyGenerator ? { keyGenerator } : {}),
  skip: () => config.nodeEnv === "test" || config.rateLimitDisabled,
  message: {
    status: "error",
    message: "Too many wrong codes, please try again later.",
  },
  standardHeaders: true,
  legacyHeaders: false,
});

/**
 * Limit on the wrong game codes: ten in 15 minutes for each player, and the same for each address (a
 * person with many accounts does not get more tries)
 */
export const joinCodeLimiters = [joinCodeLimiter(emailLimitKey), joinCodeLimiter()];

/**
 * Limit on the tries of a code: per player (the code itself has its own few tries)
 */
export const emailVerifyLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  limit: 10,
  keyGenerator: emailLimitKey,
  skip: () => config.nodeEnv === "test" || config.rateLimitDisabled,
  message: {
    status: "error",
    message: "Too many tries, please try again later.",
  },
  standardHeaders: true,
  legacyHeaders: false,
});

/**
 * Limit on login attempts: only failed ones count, per IP address
 */
export const loginLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  limit: 10,
  skipSuccessfulRequests: true,
  skip: () => config.nodeEnv === "test" || config.rateLimitDisabled,
  message: {
    status: "error",
    message: "Too many failed login attempts, please try again later.",
  },
  standardHeaders: true,
  legacyHeaders: false,
});
