/**
 * The short code of a game, on screen
 *
 * "AB-123-CD": it is shown with the hyphens while it is typed, it travels in an invitation (the text with the code and
 * a link with ?codice=), and the code of a link waits in the session until the player has logged in.
 */

import { normalizeGameCode } from "./codiceFormato";

const CHIAVE = "combocard.codice-invito";
const ID_VECCHIO = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * What the field of the code shows while the player types or pastes: capitals, hyphens where they go, at most
 * seven characters. The id of before (36 characters) is left as it is: a link already given keeps working.
 * @param {string} scritto - What is in the field
 * @returns {string} What the field shows
 */
export function formattaCodice(scritto) {
  const testo = String(scritto ?? "").trim();
  if (ID_VECCHIO.test(testo)) {
    return testo;
  }
  const pulito = testo.replace(/[^A-Za-z0-9]/g, "").toUpperCase().slice(0, 7);
  return [pulito.slice(0, 2), pulito.slice(2, 5), pulito.slice(5, 7)].filter(Boolean).join("-");
}

/**
 * The code in the address of the page (?codice=)
 * @param {string} [ricerca] - window.location.search
 * @returns {string|null} The code in its form, or null if there is none or it is not a code
 */
export function codiceDaUrl(ricerca) {
  if (!ricerca) {
    return null;
  }
  return normalizeGameCode(new URLSearchParams(ricerca).get("codice"));
}

/**
 * The link of an invitation: the site, which opens the dialog of the code already filled
 * @param {string} codice - The code
 * @param {string} origine - The address of the site
 * @returns {string} The link
 */
export const linkInvito = (codice, origine) => `${origine}/?codice=${codice}`;

/**
 * The text of an invitation, to be read aloud or typed
 * @param {string} codice - The code
 * @returns {string} The text
 */
export const testoInvito = (codice) => `Entra nella mia partita su ComboCard: ${codice}`;

// The session of the browser keeps the code from the link until the login; a storage that fails keeps nothing
export function salvaCodiceInvito(codice) {
  try {
    window.sessionStorage.setItem(CHIAVE, codice);
  } catch {
    // nothing is kept: the player types the code
  }
}

export function leggiCodiceInvito() {
  try {
    return window.sessionStorage.getItem(CHIAVE);
  } catch {
    return null;
  }
}

export function cancellaCodiceInvito() {
  try {
    window.sessionStorage.removeItem(CHIAVE);
  } catch {
    // nothing to forget
  }
}

/**
 * The link of the invitation to the app: the site, which opens "Info e contatti" where the app is installed. Nothing else is added
 * (no name, no tracking).
 * @param {string} origine - The address of the site
 * @returns {string} The link
 */
export const linkApp = (origine) => `${origine}/?installa=1`;

/**
 * Does the address ask for the dialog "Info e contatti" (the link of the invitation to the app)?
 * @param {string} [ricerca] - window.location.search
 * @returns {boolean}
 */
export const chiedeInstallazione = (ricerca) => new URLSearchParams(ricerca ?? "").has("installa");

/**
 * The text of the invitation to download the app (the same for everybody). ComboCard is an installable app: the link opens the
 * site and the text says how to keep it on the phone. The credits are play money, and that is said.
 * @returns {string} The text
 */
export const testoInvitoApp = () =>
  "Scarica ComboCard, il gioco di carte napoletane da fare con gli amici: apri il link e aggiungilo alla schermata Home. Si gioca con crediti di gioco, senza valore reale.";
