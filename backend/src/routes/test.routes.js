/**
 * Test Routes
 *
 * Only for the end-to-end tests: the messages the server "sent" while the mail was kept in memory, so that a
 * test can read the code of a verification. The routes exist only with MAIL_PROVIDER=memory.
 */

import { Router } from "express";
import { getOutbox } from "../services/mail.service.js";
import { AppError } from "../utils/AppError.js";

const router = Router();

/**
 * @route   GET /api/test/outbox?to=<address>
 * @desc    The messages sent to an address (oldest first)
 * @access  Only with MAIL_PROVIDER=memory
 */
router.get("/outbox", (req, res, next) => {
  const to = req.query.to;
  if (typeof to !== "string" || to === "") {
    return next(new AppError("The address is needed", 400));
  }
  return res.json({ messages: getOutbox(to).map(({ subject, text, html }) => ({ subject, text, ...(html ? { html } : {}) })) });
});

/**
 * Mount the test routes if, and only if, the mail is kept in memory
 * @param {Object} app - Express app
 * @param {string|null} provider - MAIL_PROVIDER
 */
export function mountTestRoutes(app, provider) {
  if (provider === "memory") {
    app.use("/api/test", router);
  }
}

export default router;
