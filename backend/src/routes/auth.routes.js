/**
 * Auth Routes
 *
 * Routes for accounts and sessions.
 */

import { Router } from "express";
import * as authController from "../controllers/auth.controller.js";
import { validate } from "../middleware/validation.middleware.js";
import { emailLimiter, emailVerifyLimiter, loginLimiter, strictLimiter } from "../middleware/rateLimiter.middleware.js";
import { requireAuth, requireAuthToChangePassword } from "../middleware/auth.middleware.js";
import {
  registerSchema,
  loginSchema,
  changePasswordSchema,
  deleteAccountSchema,
  setEmailSchema,
  verifyEmailSchema,
  forgotPasswordSchema,
  resetPasswordSchema,
} from "../validation/schemas.js";

const router = Router();

/**
 * @route   POST /api/auth/register
 * @desc    Create an account and start a session
 * @access  Public
 */
router.post("/register", strictLimiter, validate(registerSchema), authController.register);

/**
 * @route   POST /api/auth/login
 * @desc    Start a session
 * @access  Public
 */
router.post("/login", loginLimiter, validate(loginSchema), authController.login);

/**
 * @route   POST /api/auth/refresh
 * @desc    Get a new access token from the refresh cookie
 * @access  Refresh cookie
 */
router.post("/refresh", authController.refresh);

/**
 * @route   POST /api/auth/logout
 * @desc    End the session on this device
 * @access  Refresh cookie
 */
router.post("/logout", authController.logout);

/**
 * @route   POST /api/auth/password
 * @desc    Choose a new password, with the current one: closes the other sessions and opens a new one
 * @access  Private (also with a temporary password: this is the only route open to it)
 */
router.post("/password", loginLimiter, requireAuthToChangePassword, validate(changePasswordSchema), authController.changePassword);

/**
 * @route   POST /api/auth/password/forgot
 * @desc    Ask for the code to recover a forgotten password: the answer is always the same
 * @access  Public (the player cannot log in)
 */
router.post("/password/forgot", strictLimiter, validate(forgotPasswordSchema), authController.forgotPassword);

/**
 * @route   POST /api/auth/password/reset
 * @desc    Choose a new password with the code: every session of the account ends
 * @access  Public. Only the failed tries count for the limit, as at the login
 */
router.post("/password/reset", loginLimiter, validate(resetPasswordSchema), authController.resetPassword);

/**
 * @route   PUT /api/auth/email
 * @desc    Set or change the e-mail address (the password is asked again): not verified until the code comes back
 * @access  Private. The login comes first: the limit counts by player
 */
router.put("/email", requireAuth, emailLimiter, validate(setEmailSchema), authController.setEmail);

/**
 * @route   POST /api/auth/email/code
 * @desc    Send another code to verify the address (after the wait between two sends)
 * @access  Private
 */
router.post("/email/code", requireAuth, emailLimiter, authController.requestEmailCode);

/**
 * @route   POST /api/auth/email/verify
 * @desc    Verify the address with the code that came by e-mail
 * @access  Private
 */
router.post("/email/verify", requireAuth, emailVerifyLimiter, validate(verifyEmailSchema), authController.verifyEmail);

/**
 * @route   DELETE /api/auth/account
 * @desc    Delete the own account, with the password: irreversible. Under /auth so that the refresh cookie,
 *          which only travels there, can be cleared.
 * @access  Private
 */
router.delete("/account", loginLimiter, requireAuth, validate(deleteAccountSchema), authController.deleteOwnAccount);

export default router;
