/**
 * Support Routes
 *
 * The report of a problem, sent by e-mail to the support. For a logged player; a few reports an hour for each.
 */

import { Router } from "express";
import * as supportController from "../controllers/support.controller.js";
import { validate } from "../middleware/validation.middleware.js";
import { requireAuth } from "../middleware/auth.middleware.js";
import { supportReportLimiter } from "../middleware/rateLimiter.middleware.js";
import { supportReportSchema } from "../validation/schemas.js";

const router = Router();

/**
 * @route   POST /api/support/report
 * @desc    The player reports a problem: the data of the device go by e-mail to SUPPORT_EMAIL
 * @access  Authenticated
 */
router.post("/report", requireAuth, supportReportLimiter, validate(supportReportSchema), supportController.sendReport);

export default router;
