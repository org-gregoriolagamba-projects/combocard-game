/**
 * Support Controller
 *
 * The report of a problem. The player is the one of the token; the body is only the text of the diagnostics.
 */

import { sendMail } from "../services/mail.service.js";
import { componiSegnalazione } from "../services/support.service.js";
import mailConfig from "../config/mail.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { AppError } from "../utils/AppError.js";
import { sendSuccess } from "../utils/response.utils.js";

/**
 * Send the report of a problem to the support
 * POST /api/support/report
 */
export const sendReport = asyncHandler(async (req, res) => {
  // Without an address the reports are off (the status says so, and the app does not offer them)
  if (!mailConfig.supportEmail) {
    throw new AppError("Reports are not active", 503);
  }
  const player = req.gameState.players[req.auth.playerId];
  if (!player) {
    throw new AppError("Player not found", 404);
  }

  const { subject, text } = componiSegnalazione({ player, gameId: player.currentGameId, diagnostica: req.body.diagnostica });
  try {
    await sendMail({ to: mailConfig.supportEmail, subject, text });
  } catch (error) {
    // Only the name of the error: its text could carry the address
    console.error(`❌ Could not send a report (${error.name})`);
    throw new AppError("Report not sent, please try again later", 503);
  }
  sendSuccess(res, { success: true });
});
