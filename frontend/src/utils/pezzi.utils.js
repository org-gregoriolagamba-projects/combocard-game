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

/**
 * The lentils piled for an amount of credits: one under 100, two under 300, three under 600, four from there. Nothing (or no
 * number, or a negative one) is an empty pile: the component still draws one faded lentil, so the place does not disappear.
 * @param {number} crediti - Credits
 * @returns {number} 0 to 4
 */
export function livelliPila(crediti) {
  if (typeof crediti !== "number" || !Number.isFinite(crediti) || crediti <= 0) {
    return 0;
  }
  if (crediti < 100) {
    return 1;
  }
  if (crediti < 300) {
    return 2;
  }
  return crediti < 600 ? 3 : 4;
}
