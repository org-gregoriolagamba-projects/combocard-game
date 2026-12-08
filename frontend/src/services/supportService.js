/**
 * Support Service
 *
 * The report of a problem: the data of the device go by e-mail to the support. The player is the one of the token.
 */

import api from "./api";

/**
 * Send a report
 * @param {string} diagnostica - The text of the diagnostics (see services/diagnostica.js)
 * @returns {Promise<{success: boolean}>}
 */
export const inviaSegnalazione = async (diagnostica) => {
  const response = await api.post("/support/report", { diagnostica });
  return response.data;
};
