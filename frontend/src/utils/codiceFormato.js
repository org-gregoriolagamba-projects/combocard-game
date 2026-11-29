/**
 * Read a code typed or pasted by a person: capitals or not, with spaces, hyphens or nothing between the parts
 * (the same rule as the server, backend/src/utils/gameCode.js)
 * @param {*} scritto - What was typed
 * @returns {string|null} The code in its form (AB-123-CD), or null if it is not one
 */
export function normalizeGameCode(scritto) {
  if (typeof scritto !== "string") {
    return null;
  }
  const lettere = scritto.replace(/[^A-Za-z0-9]/g, "").toUpperCase();
  return /^[A-Z]{2}\d{3}[A-Z]{2}$/.test(lettere) ? `${lettere.slice(0, 2)}-${lettere.slice(2, 5)}-${lettere.slice(5)}` : null;
}
