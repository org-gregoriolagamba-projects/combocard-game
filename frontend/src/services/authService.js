/**
 * Auth Service
 *
 * API calls for accounts and sessions.
 */

import api, { refreshSession, setAccessToken } from "./api";
import { LEGALE } from "../config/legale";

const startSession = (session) => {
  setAccessToken(session.accessToken);
  return session;
};

/**
 * Create an account. The registration carries the acceptance of the terms of use, with the
 * version of the texts the app shows.
 * @param {string} username - Username
 * @param {string} password - Password
 * @param {string} email - E-mail address: the server sends the code that verifies it
 * @returns {Promise<Object>} { accessToken, player, role, email }
 */
export const register = async (username, password, email) => {
  const response = await api.post("/auth/register", {
    username,
    password,
    email,
    confirmAdult: true,
    acceptTerms: true,
    termsVersion: LEGALE.versione,
  });
  return startSession(response.data);
};

/**
 * Log in
 * @param {string} username - Username
 * @param {string} password - Password
 * @returns {Promise<Object>} { accessToken, player, role }
 */
export const login = async (username, password) => {
  const response = await api.post("/auth/login", { username, password });
  return startSession(response.data);
};

/**
 * Bring back the session after a page load, if the refresh cookie is still valid
 * @returns {Promise<Object|null>} Player with their role in it (a player, unless the server says
 *   otherwise), or null without a session
 */
export const restoreSession = async () => {
  const session = await refreshSession();
  return session?.player
    ? {
        ...session.player,
        role: session.role ?? "player",
        mustChangePassword: session.mustChangePassword === true,
        email: session.email ?? null,
      }
    : null;
};

/**
 * Set or change the e-mail address (the password is asked again). The new address is not verified: the server
 * sends it a code.
 * @param {string} email - New address
 * @param {string} password - Current password
 * @returns {Promise<Object>} { address, verified, codeSent }
 */
export const setEmail = async (email, password) => {
  const response = await api.put("/auth/email", { email, password });
  return response.data.email;
};

/**
 * Ask for another code to verify the address. Too soon, the error carries `retryAfter` (seconds).
 * @returns {Promise<Object>} { address, verified, codeSent }
 */
export const requestEmailCode = async () => {
  const response = await api.post("/auth/email/code");
  return response.data.email;
};

/**
 * Verify the address with the code that came by e-mail
 * @param {string} code - The 6 digits
 * @returns {Promise<Object>} { address, verified }
 */
export const verifyEmail = async (code) => {
  const response = await api.post("/auth/email/verify", { code });
  return response.data.email;
};

/**
 * Choose a new password, with the current one (the temporary one, after a reset by an admin). The other
 * sessions close, and the server opens a new one for this device.
 * @param {string} currentPassword - Current password
 * @param {string} newPassword - New password
 * @returns {Promise<Object>} { accessToken, player, role, mustChangePassword }
 */
export const changePassword = async (currentPassword, newPassword) => {
  const response = await api.post("/auth/password", { currentPassword, newPassword });
  return startSession(response.data);
};

/**
 * A player who has forgotten the password asks for a code. The answer is the same for any address: it does not
 * say if there is an account, so there is nothing to return.
 * @param {string} email - The address of the account
 * @returns {Promise<void>}
 */
export const forgotPassword = async (email) => {
  await api.post("/auth/password/forgot", { email });
};

/**
 * Choose a new password with the code that came by e-mail. Every session of the account ends and nobody is
 * logged in: the player logs in with the new password.
 * @param {Object} recovery - { email, code, newPassword }
 * @returns {Promise<void>}
 */
export const resetPassword = async ({ email, code, newPassword }) => {
  await api.post("/auth/password/reset", { email, code, newPassword });
};

/**
 * Delete the own account, for good, with the password. The token is forgotten: it is no longer worth anything.
 * @param {string} password - Current password
 * @returns {Promise<Object>} { playerId, credits }
 */
export const deleteAccount = async (password) => {
  const response = await api.delete("/auth/account", { password });
  setAccessToken(null);
  return response.data;
};

/**
 * Log out from this device. The token is forgotten even if the server cannot be reached.
 */
export const logout = async () => {
  setAccessToken(null);
  await api.post("/auth/logout");
};
