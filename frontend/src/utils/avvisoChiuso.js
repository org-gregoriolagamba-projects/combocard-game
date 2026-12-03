/**
 * The announcement a player closed
 *
 * The id of the last announcement the player closed is kept in the browser: the banner does not
 * come back until the id goes up (a new announcement: every announcement published has a higher id). The storage can be blocked or missing
 * (a private window, blocked site data): then nothing is remembered and the banner comes back at
 * every reload, but nothing breaks.
 */

const CHIAVE = "combocard.avviso-chiuso";

/**
 * The id of the last announcement the player closed
 * @returns {number} The id, 0 if none (or if the storage cannot be read)
 */
export const idChiuso = () => {
  try {
    const id = Number.parseInt(window.localStorage.getItem(CHIAVE) ?? "", 10);
    return Number.isInteger(id) && id > 0 ? id : 0;
  } catch {
    return 0;
  }
};

/**
 * Remember that the player closed this announcement
 * @param {number} id - The id of the announcement that was closed
 */
export const chiudiAvviso = (id) => {
  try {
    window.localStorage.setItem(CHIAVE, String(id));
  } catch {
    // Without the storage the banner comes back at the next reload: nothing to do
  }
};
