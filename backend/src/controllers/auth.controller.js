/**
 * Auth Controller
 *
 * Handles registration, login, session renewal and logout.
 */

import { asyncHandler } from "../utils/asyncHandler.js";
import { sendSuccess, sendCreated } from "../utils/response.utils.js";
import { AppError } from "../utils/AppError.js";
import config from "../config/index.js";
import mailConfig from "../config/mail.js";
import * as playerService from "../services/player.service.js";
import { assertNotInMaintenance } from "../services/notices.service.js";
import {
  normalizeUsername,
  hashPassword,
  verifyPassword,
  signAccessToken,
  generateRefreshToken,
  hashRefreshToken,
  generateTokenFamilyId,
  refreshTokenExpiry,
} from "../services/auth.service.js";
import { deleteAccount } from "../services/account.service.js";
import { hashCode, requestVerification } from "../services/emailCode.service.js";
import { playerRoom } from "../sockets/index.js";
import { USERNAME_TAKEN } from "../db/store.js";

const REFRESH_COOKIE = "combocard_refresh";
const STORAGE_UNAVAILABLE = "Storage temporarily unavailable, please try again";

// The cookie is sent only to the auth routes and is never readable by JavaScript
const cookieOptions = () => ({
  httpOnly: true,
  secure: config.cookieSecure,
  sameSite: config.cookieSameSite,
  path: "/api/auth",
});

function setRefreshCookie(res, token) {
  res.cookie(REFRESH_COOKIE, token, {
    ...cookieOptions(),
    maxAge: config.refreshTokenTtlDays * 24 * 60 * 60 * 1000,
  });
}

function clearRefreshCookie(res) {
  res.clearCookie(REFRESH_COOKIE, cookieOptions());
}

// The e-mail of an account as the answers show it: only to its owner, and never cached
const emailViewOf = (account) => (account?.email ? { address: account.email, verified: Boolean(account.emailVerified) } : null);

async function startSession(req, res, player, { role, sessionVersion, mustChangePassword = false, email = null }) {
  const refreshToken = generateRefreshToken();
  await req.store.createRefreshToken({
    tokenHash: hashRefreshToken(refreshToken),
    familyId: generateTokenFamilyId(),
    playerId: player.id,
    expiresAt: refreshTokenExpiry(),
  });
  setRefreshCookie(res, refreshToken);
  // The answer carries the e-mail of the player: it must not stay in a cache
  res.set("Cache-Control", "no-store");
  // The role is beside the player, not inside it: the player is what the game shows, the role is
  // only for whoever logs in (the screen of the admin needs it)
  return {
    accessToken: signAccessToken(player.id, role, sessionVersion),
    player: playerService.toPlayerView(player),
    role,
    mustChangePassword,
    email,
  };
}

/**
 * Refuse an address that another account has verified. The check is made before anything is created.
 * @param {Object} store - Store of the application
 * @param {string} email - Address, in lower case
 * @param {string|null} [exceptPlayerId] - The account that asks, which does not count
 * @throws {AppError} 409 if it is taken, 503 if the store cannot answer
 */
async function assertEmailFree(store, email, exceptPlayerId = null) {
  let taken;
  try {
    taken = await store.emailTaken(email, { exceptPlayerId });
  } catch (err) {
    console.error(`❌ Could not check an e-mail: ${err.message}`);
    throw new AppError(STORAGE_UNAVAILABLE, 503);
  }
  if (taken) {
    throw new AppError("Email already in use", 409);
  }
}

/**
 * Send the code that verifies an address, without failing the request that asked for it: the answer says
 * whether the message left.
 * @param {Object} store - Store of the application
 * @param {string} playerId - Player of the account
 * @param {string} email - Address
 * @returns {Promise<Object>} What requestVerification answers; { sent: false, reason: "mail" } if the store fails
 */
async function sendVerification(store, playerId, email) {
  try {
    return await requestVerification(store, { playerId, email });
  } catch (err) {
    console.error(`❌ Could not issue the verification code of player ${playerId}: ${err.message}`);
    return { sent: false, reason: "mail" };
  }
}

/**
 * Create an account and start a session
 * POST /api/auth/register
 */
export const register = asyncHandler(async (req, res) => {
  // Nobody new while the game is in maintenance (there is no session: not even an admin registers)
  assertNotInMaintenance(req.gameState);

  const { username, password, termsVersion, email } = req.body;
  await assertEmailFree(req.store, email);
  const passwordHash = await hashPassword(password);
  // A registration carries the acceptance of the terms: the schema has already checked the version
  const player = playerService.registerPlayer(req.gameState, username, { termsVersion });

  try {
    await req.store.createAccount(player, {
      username: player.name,
      usernameKey: normalizeUsername(username),
      passwordHash,
      email,
    });
  } catch (err) {
    delete req.gameState.players[player.id];
    if (err.code === USERNAME_TAKEN) {
      throw new AppError("Username already taken", 409);
    }
    console.error(`❌ Could not save account: ${err.message}`);
    throw new AppError(STORAGE_UNAVAILABLE, 503);
  }

  // The account exists even if the code cannot be sent: the player asks for another from the hall
  const verification = await sendVerification(req.store, player.id, email);
  const session = await startSession(req, res, player, {
    role: "player",
    sessionVersion: 0,
    email: { address: email, verified: false, codeSent: verification.sent },
  });
  sendCreated(res, session, "Account created successfully");
});

/**
 * Check the credentials and start a session
 * POST /api/auth/login
 */
export const login = asyncHandler(async (req, res) => {
  const { username, password } = req.body;
  const account = await req.store.findAccountByUsernameKey(normalizeUsername(username));
  const valid = await verifyPassword(account?.passwordHash ?? null, password);
  const player = valid ? req.gameState.players[account.playerId] : null;

  // The same error in every case: it must not reveal which usernames exist
  if (!player) {
    throw new AppError("Invalid username or password", 401);
  }

  // The password is right, so saying that the account is suspended reveals nothing to a stranger
  if (account.suspended) {
    throw new AppError("This account is suspended", 403);
  }

  sendSuccess(res, await startSession(req, res, player, { ...account, email: emailViewOf(account) }), "Logged in successfully");
});

/**
 * Exchange the refresh cookie for a new access token.
 * Without a cookie there is simply no session: that is not an error.
 * POST /api/auth/refresh
 */
export const refresh = asyncHandler(async (req, res) => {
  const token = req.cookies?.[REFRESH_COOKIE];
  if (!token) {
    return sendSuccess(res, { accessToken: null, player: null, role: null });
  }

  const nextToken = generateRefreshToken();
  const playerId = await req.store.rotateRefreshToken(hashRefreshToken(token), {
    tokenHash: hashRefreshToken(nextToken),
    expiresAt: refreshTokenExpiry(),
    graceSeconds: config.refreshReuseGraceSeconds,
  });

  const account = playerId ? await req.store.findAccountById(playerId) : null;
  const player = account && !account.suspended ? req.gameState.players[playerId] : null;

  if (!player) {
    clearRefreshCookie(res);
    throw new AppError("Session expired, please log in again", 401);
  }

  setRefreshCookie(res, nextToken);
  res.set("Cache-Control", "no-store");
  sendSuccess(res, {
    accessToken: signAccessToken(playerId, account.role, account.sessionVersion),
    player: playerService.toPlayerView(player),
    role: account.role,
    mustChangePassword: account.mustChangePassword,
    email: emailViewOf(account),
  });
});

/**
 * Choose a new password. The current one is checked again (a stolen token is not enough), every
 * session closes and the caller gets a new one.
 * POST /api/auth/password
 */
export const changePassword = asyncHandler(async (req, res) => {
  const { currentPassword, newPassword } = req.body;
  const { playerId } = req.auth;

  const valid = await verifyPassword(await req.store.getPasswordHash(playerId), currentPassword);
  if (!valid) {
    // Not a 401: the client would take it for an expired session
    throw new AppError("Current password is incorrect", 400);
  }
  if (newPassword === currentPassword) {
    throw new AppError("The new password must be different", 400);
  }

  const passwordHash = await hashPassword(newPassword);
  let changed;
  try {
    changed = await req.store.changeAccountPassword(playerId, passwordHash, { actor: { type: "player", id: playerId } });
  } catch (err) {
    console.error(`❌ Could not save the new password of player ${playerId}: ${err.message}`);
    throw new AppError(STORAGE_UNAVAILABLE, 503);
  }
  const player = req.gameState.players[playerId];
  if (!changed || !player) {
    throw new AppError("Authentication required", 401);
  }

  const session = await startSession(req, res, player, {
    role: req.auth.role,
    sessionVersion: changed.sessionVersion,
    email: emailViewOf(await req.store.findAccountById(playerId)),
  });
  sendSuccess(res, session, "Password changed successfully");
});

/**
 * Set or change the e-mail address. The password is checked again (a stolen token is not enough). The new
 * address is not verified until the code that is sent to it comes back; the change stands even if the
 * message cannot be sent.
 * PUT /api/auth/email
 */
export const setEmail = asyncHandler(async (req, res) => {
  const { email, password } = req.body;
  const { playerId } = req.auth;

  const valid = await verifyPassword(await req.store.getPasswordHash(playerId), password);
  if (!valid) {
    // Not a 401: the client would take it for an expired session
    throw new AppError("Current password is incorrect", 400);
  }
  const account = await req.store.findAccountById(playerId);
  if (!account) {
    throw new AppError("Authentication required", 401);
  }
  if (account.email === email) {
    throw new AppError("That is already your e-mail", 400);
  }
  await assertEmailFree(req.store, email, playerId);

  try {
    await req.store.setAccountEmail(playerId, email, { actor: { type: "player", id: playerId } });
  } catch (err) {
    console.error(`❌ Could not save the e-mail of player ${playerId}: ${err.message}`);
    throw new AppError(STORAGE_UNAVAILABLE, 503);
  }

  const verification = await sendVerification(req.store, playerId, email);
  res.set("Cache-Control", "no-store");
  sendSuccess(res, { email: { address: email, verified: false, codeSent: verification.sent } }, "E-mail changed");
});

/**
 * Send another code to verify the address. Not before the wait since the last one (429 with retryAfter).
 * POST /api/auth/email/code
 */
export const requestEmailCode = asyncHandler(async (req, res) => {
  const { playerId } = req.auth;
  const account = await req.store.findAccountById(playerId);
  if (!account?.email || account.emailVerified) {
    throw new AppError("There is no e-mail to verify", 409);
  }
  // Another account may have verified the address since: the codes would only end in a 409
  await assertEmailFree(req.store, account.email, playerId);

  let result;
  try {
    result = await requestVerification(req.store, { playerId, email: account.email });
  } catch (err) {
    console.error(`❌ Could not issue the verification code of player ${playerId}: ${err.message}`);
    throw new AppError(STORAGE_UNAVAILABLE, 503);
  }
  if (!result.sent && (result.reason === "cooldown" || result.reason === "recipient")) {
    // reason: "cooldown" (a code left a moment ago) or "recipient" (too many codes to this address: nothing was sent)
    throw Object.assign(new AppError("Please wait before asking for another code", 429), {
      retryAfter: result.retryAfter,
      reason: result.reason,
    });
  }
  if (!result.sent) {
    throw new AppError("Could not send the e-mail, please try again", 503);
  }

  res.set("Cache-Control", "no-store");
  sendSuccess(res, { email: { address: account.email, verified: false, codeSent: true } }, "Code sent");
});

/**
 * Verify the address with the code that came by e-mail. A code that is wrong, expired, already used, never
 * asked for or tried too many times all get the same answer: it must not say which.
 * POST /api/auth/email/verify
 */
export const verifyEmail = asyncHandler(async (req, res) => {
  const { playerId } = req.auth;
  const account = await req.store.findAccountById(playerId);
  if (!account?.email || account.emailVerified) {
    throw new AppError("Invalid or expired code", 400);
  }

  let result;
  try {
    result = await req.store.verifyEmailCode(playerId, "verify_email", {
      codeHash: hashCode(playerId, "verify_email", req.body.code),
      maxAttempts: mailConfig.codeMaxAttempts,
      actor: { type: "player", id: playerId },
    });
  } catch (err) {
    console.error(`❌ Could not check the verification code of player ${playerId}: ${err.message}`);
    throw new AppError(STORAGE_UNAVAILABLE, 503);
  }
  if (result.status === "taken") {
    throw new AppError("Email already in use", 409);
  }
  if (result.status !== "verified") {
    throw new AppError("Invalid or expired code", 400);
  }

  res.set("Cache-Control", "no-store");
  sendSuccess(res, { email: { address: account.email, verified: true } }, "E-mail verified");
});

/**
 * A player who has forgotten the password asks for a code. The answer is **always the same**, and it leaves
 * before any work is done, so that neither what it says nor how long it takes shows whether the address has an
 * account: the code is issued and sent after it, and only to an account that has verified that address and is
 * not suspended.
 * POST /api/auth/password/forgot
 */
export const forgotPassword = asyncHandler(async (req, res) => {
  const { email } = req.body;
  res.set("Cache-Control", "no-store");
  sendSuccess(res, null, "If the address belongs to an account that has verified it, a code has been sent");

  try {
    const account = await req.store.findAccountByVerifiedEmail(email);
    if (account && !account.suspended) {
      await requestVerification(req.store, { playerId: account.playerId, email, purpose: "password_reset" });
    }
  } catch (err) {
    // The answer has already gone: nothing to tell, only to write down (never the address)
    console.error(`❌ Could not issue a code to recover a password: ${err.message}`);
  }
});

/**
 * Choose a new password with the code. Wrong, expired, used, never asked for, too tried, an unknown address
 * or an account that cannot recover: always the same 400. When it works every session of the account ends.
 * POST /api/auth/password/reset
 */
export const resetPassword = asyncHandler(async (req, res) => {
  const { email, code, newPassword } = req.body;
  // The new password is always hashed first: an unknown address costs the same time as a known one
  const passwordHash = await hashPassword(newPassword);

  let account;
  try {
    account = await req.store.findAccountByVerifiedEmail(email);
  } catch (err) {
    console.error(`❌ Could not look for the account of a recovery: ${err.message}`);
    throw new AppError(STORAGE_UNAVAILABLE, 503);
  }
  if (!account || account.suspended) {
    throw new AppError("Invalid or expired code", 400);
  }

  let result;
  try {
    result = await req.store.resetPasswordWithCode(account.playerId, {
      codeHash: hashCode(account.playerId, "password_reset", code),
      maxAttempts: mailConfig.codeMaxAttempts,
      passwordHash,
      actor: { type: "player", id: account.playerId },
    });
  } catch (err) {
    console.error(`❌ Could not recover the password of player ${account.playerId}: ${err.message}`);
    throw new AppError(STORAGE_UNAVAILABLE, 503);
  }
  if (result.status !== "recovered") {
    throw new AppError("Invalid or expired code", 400);
  }

  // The sessions are over: the connections are told and closed, and this browser forgets its cookie
  req.io.to(playerRoom(account.playerId)).emit("sessionEnded", { reason: "revoked" });
  req.io.in(playerRoom(account.playerId)).disconnectSockets(true);
  clearRefreshCookie(res);
  res.set("Cache-Control", "no-store");
  sendSuccess(res, { recovered: true }, "Password recovered");
});

/**
 * Delete the own account, for good. The password is asked again (a stolen token is not enough); nobody who
 * is in a game, and not the last active admin, can. The sessions of every device end.
 * DELETE /api/auth/account
 */
export const deleteOwnAccount = asyncHandler(async (req, res) => {
  const { playerId } = req.auth;

  const valid = await verifyPassword(await req.store.getPasswordHash(playerId), req.body.password);
  if (!valid) {
    // Not a 401: the client would take it for an expired session
    throw new AppError("Current password is incorrect", 400);
  }

  const result = await deleteAccount(req.store, req.gameState, playerId, {}, { type: "player", id: playerId });

  req.io.to(playerRoom(playerId)).emit("sessionEnded", { reason: "deleted" });
  req.io.in(playerRoom(playerId)).disconnectSockets(true);
  clearRefreshCookie(res);
  sendSuccess(res, result, "Account deleted");
});

/**
 * End the session on this device. Always succeeds, even without a session.
 * POST /api/auth/logout
 */
export const logout = asyncHandler(async (req, res) => {
  const token = req.cookies?.[REFRESH_COOKIE];
  if (token) {
    await req.store.revokeRefreshToken(hashRefreshToken(token));
  }
  clearRefreshCookie(res);
  sendSuccess(res, { success: true }, "Logged out successfully");
});
