/**
 * The pieces of the table: how thick the pile of the deck is, and how each bean lies
 */

const CARTE_PER_LIVELLO = 10;
const LIVELLI_MASSIMI = 4;

/**
 * The layers of the pile of the deck: one for every ten cards left, up to four. Nothing left (or no number) is no layer.
 * @param {number} rimaste - Cards left in the deck
 * @returns {number} 0 to 4
 */
export function livelliMazzo(rimaste) {
  if (typeof rimaste !== "number" || !Number.isFinite(rimaste) || rimaste <= 0) {
    return 0;
  }
  return Math.min(LIVELLI_MASSIMI, Math.ceil(rimaste / CARTE_PER_LIVELLO));
}

/**
 * The angle of the bean on a place of the sheet, in degrees (from -8 to 8, in steps of 2): it depends only on the place, so
 * a bean never changes its way of lying between two draws.
 * @param {number} row - Row of the sheet
 * @param {number} col - Column of the sheet
 * @returns {number} Degrees
 */
export function giroSigillo(row, col) {
  const n = (row * 7 + col * 13 + row * col * 3) % 17;
  return ((n % 9) - 4) * 2;
}
