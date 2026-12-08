/**
 * Request Validation Schemas
 *
 * Joi schemas for the request bodies, applied by the validate middleware.
 * Numbers are strict: a string like "5" is rejected, not converted.
 */

import Joi from "joi";
import { ACCOUNT_ROLES, COLLECTION_TYPES, GAME_DEFAULTS } from "../config/constants.js";
import { GAME_SETTING_KEYS, GAME_SETTING_LIMITS } from "../config/gameSettings.js";
import { NOMI_RITMI } from "../config/ritmi.js";
import { TERMS_VERSION } from "../config/legale.js";
import { NOTICE_MESSAGE_MAX, NOTICE_SEVERITIES } from "../config/notices.js";

const integer = Joi.number().integer().strict();
const collectionType = Joi.string().valid(...Object.values(COLLECTION_TYPES));
const gridIndex = integer.min(0).max(GAME_DEFAULTS.GRID_SIZE - 1);

const username = Joi.string()
  .trim()
  .min(3)
  .max(30)
  .pattern(/^[\p{L}\p{N}][\p{L}\p{N} _.-]*$/u)
  .messages({
    "string.pattern.base": "Username can contain only letters, numbers, spaces and _ . -",
  });

// An e-mail address: trimmed and in lower case, so the same address is always the same string
const email = Joi.string().trim().lowercase().email().max(254);

// Auth routes
// A registration carries the acceptance of the terms, with the version of the texts the player saw
export const registerSchema = Joi.object({
  username: username.required(),
  password: Joi.string().min(8).max(128).required(),
  email: email.required(),
  // The player declares to be an adult: the service is for people of 18 or more
  confirmAdult: Joi.boolean().strict().valid(true).required(),
  acceptTerms: Joi.boolean().strict().valid(true).required(),
  termsVersion: Joi.string().valid(TERMS_VERSION).required(),
});

// No length rules at login: they would only reveal the password policy
export const loginSchema = Joi.object({
  username: Joi.string().max(100).required(),
  password: Joi.string().max(128).required(),
});

// The user chooses a new password, with the current one (the temporary one, after a reset)
export const changePasswordSchema = Joi.object({
  currentPassword: Joi.string().max(128).required(),
  newPassword: Joi.string().min(8).max(128).required(),
});

// The user sets or changes the e-mail address: the password is asked again
export const setEmailSchema = Joi.object({
  email: email.required(),
  password: Joi.string().max(128).required(),
});

// The code that came by e-mail: exactly 6 digits, as written. The message does not repeat what was typed.
const emailCode = Joi.string()
  .pattern(/^\d{6}$/)
  .messages({ "string.pattern.base": "\"code\" must be 6 digits" });

export const verifyEmailSchema = Joi.object({
  code: emailCode.required(),
});

// A player who has forgotten the password asks for a code: only the address, and the answer is always the same
export const forgotPasswordSchema = Joi.object({
  email: email.required(),
});

// The report of a problem: the text of the diagnostics that the app collected (never the player: it is the one of the token)
export const supportReportSchema = Joi.object({
  diagnostica: Joi.string().trim().min(1).max(4000).required(),
});

// ... and answers with the address, the code and the new password (the same rules as at the registration)
export const resetPasswordSchema = Joi.object({
  email: email.required(),
  code: emailCode.required(),
  newPassword: Joi.string().min(8).max(128).required(),
});

// The user deletes their own account: the password is asked again
export const deleteAccountSchema = Joi.object({
  password: Joi.string().max(128).required(),
});

// Player routes
// The version is compared by the controller: an old one is a 409, not a malformed body
export const acceptTermsSchema = Joi.object({
  version: Joi.string().max(32).required(),
});

export const takeCreditsSchema = Joi.object({
  amount: integer.min(1).required(),
});

// Game routes
// A code can be any text (even empty): a wrong one is the same answer as any other, and a person types badly
export const joinByCodeSchema = Joi.object({
  code: Joi.string().trim().allow("").max(64).required(),
});

export const createGameSchema = Joi.object({
  // The absolute limits of the settings: the current ones can be narrower, and the controller checks them
  requiredCredits: integer.min(GAME_SETTING_LIMITS.requiredCredits.min).max(GAME_SETTING_LIMITS.requiredCredits.max),
  isPrivate: Joi.boolean().strict(),
  maxPlayers: integer.min(GAME_SETTING_LIMITS.maxPlayers.min).max(GAME_SETTING_LIMITS.maxPlayers.max),
  // Whether the game has sounds; the creator chooses, and without a choice it has them
  soundsEnabled: Joi.boolean().strict(),
  // Who draws: the creator (classic, the default) or every player in turn
  estrazione: Joi.string().valid("creatore", "tutti"),
  // How fast it goes: tranquillo, normale (the usual one) or veloce
  ritmo: Joi.string().valid(...NOMI_RITMI),
});

export const claimCollectionSchema = Joi.object({
  tipo: collectionType.required(),
});

export const startJollySchema = Joi.object({
  tipo: collectionType.required(),
});

export const useJollySchema = Joi.object({
  tipo: collectionType.required(),
  row: gridIndex.required(),
  col: gridIndex.required(),
});

// Admin routes. A query string is text: numbers are read from it, not strict.
const pageQuery = {
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(100).default(20),
};

// The history of the own credit movements: the types a player may see, a period, a page
export const MOVEMENT_TYPES = ["initial", "credits_taken", "game_entry", "game_payout", "game_refund", "admin_adjustment", "account_closed"];
export const meMovementsQuerySchema = Joi.object({
  type: Joi.string().valid(...MOVEMENT_TYPES),
  from: Joi.date().iso(),
  to: Joi.date().iso().min(Joi.ref("from")),
  ...pageQuery,
});

export const adminListUsersQuerySchema = Joi.object({
  q: Joi.string().trim().max(30).allow(""),
  role: Joi.string().valid(...ACCOUNT_ROLES),
  ...pageQuery,
});

// One change at a time: a rename and a role change that fails halfway would leave one of them done
export const adminUpdateUserSchema = Joi.object({
  username,
  role: Joi.string().valid(...ACCOUNT_ROLES),
}).xor("username", "role");

// Credits to add (positive) or take away (negative), with the reason that goes in the audit log
export const adminAdjustCreditsSchema = Joi.object({
  amount: integer.min(-1000000).max(1000000).invalid(0).required(),
  reason: Joi.string().trim().min(1).max(200).required(),
});

// Suspend, reinstate or close the sessions of a user: always with the reason that goes in the audit log
export const adminUserActionSchema = Joi.object({
  reason: Joi.string().trim().min(1).max(200).required(),
});

// Some of the game settings, each a whole number inside its interval (a string is not converted), with the
// reason that goes in the audit log. An unknown key is refused here, not dropped by the validate middleware
// (a typo next to a valid key would vanish while the rest is changed). That the maximum of players is not below the minimum depends on the
// current values: the service checks it on the result
export const adminUpdateSettingsSchema = Joi.object({
  values: Joi.object(
    Object.fromEntries(GAME_SETTING_KEYS.map((key) => [key, integer.min(GAME_SETTING_LIMITS[key].min).max(GAME_SETTING_LIMITS[key].max)])),
  ).min(1).required().prefs({ stripUnknown: false }),
  reason: Joi.string().trim().min(1).max(200).required(),
});

// An announcement to all the players: text only (the server never transforms it, the screen shows it as
// text), with a severity and a window that is optional; an end must come after the start
export const adminAnnouncementSchema = Joi.object({
  message: Joi.string().trim().min(1).max(NOTICE_MESSAGE_MAX).required(),
  severity: Joi.string().valid(...NOTICE_SEVERITIES).required(),
  startsAt: Joi.date().iso(),
  endsAt: Joi.date().iso().when("startsAt", { is: Joi.exist(), then: Joi.date().greater(Joi.ref("startsAt")) }),
});

// The maintenance mode: turning it on needs the message the players will read
export const adminMaintenanceSchema = Joi.object({
  active: Joi.boolean().strict().required(),
  message: Joi.string().trim().min(1).max(NOTICE_MESSAGE_MAX).when("active", { is: true, then: Joi.required() }),
  endsAt: Joi.date().iso(),
});

export const adminListGamesQuerySchema = Joi.object({
  // Only the games that can still be cancelled
  status: Joi.string().valid("waiting", "playing"),
  ...pageQuery,
});
export const adminCancelGameSchema = Joi.object({
  reason: Joi.string().trim().min(1).max(200).required(),
});
export const adminAuditQuerySchema = Joi.object({
  targetId: Joi.string().max(64),
  ...pageQuery,
});
