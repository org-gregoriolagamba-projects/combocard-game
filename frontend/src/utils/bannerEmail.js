/**
 * The e-mail banner a player closed
 *
 * The banner of the Hall ("Aggiungi la tua e-mail") can be closed: it stays closed for the session of the tab (it comes
 * back when the app is opened again), for that player only. The storage can be blocked or missing (a private window,
 * blocked site data): then nothing is remembered and the banner comes back when the Hall opens, but nothing breaks.
 */

const chiave = (playerId) => `combocard.banner-email-chiuso.${playerId}`;

/**
 * @param {string} playerId
 * @returns {boolean} true if this player closed the banner in this session
 */
export const bannerEmailChiuso = (playerId) => {
  try {
    return window.sessionStorage.getItem(chiave(playerId)) === "1";
  } catch {
    return false;
  }
};

/**
 * Remember that this player closed the banner
 * @param {string} playerId
 */
export const chiudiBannerEmail = (playerId) => {
  try {
    window.sessionStorage.setItem(chiave(playerId), "1");
  } catch {
    // Without the storage the banner comes back when the Hall opens again: nothing to do
  }
};
