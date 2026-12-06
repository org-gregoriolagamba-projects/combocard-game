/**
 * The cards of the sheet that would complete a collection
 *
 * For every card of the player that is not covered yet, the question is the one the game asks when a card is drawn: if this card
 * came out and covered its place, would a collection be complete? The answer is given by the same check that lights the places of
 * a won collection (`celleVincenti`), so it is right for all five collections, including the sequenza and the combocard reale, where
 * more than one card can be the one that serves.
 */

import { celleVincenti } from "./vincite.utils";

export const TIPI_COLLEZIONE = ["tris", "sequenza", "scopa", "napola", "combocard_reale"];

export const NOMI_COLLEZIONE = {
  tris: "Tris",
  sequenza: "Sequenza",
  scopa: "Scopa",
  napola: "Napola",
  combocard_reale: "Combocard Reale",
};

/**
 * @param {Array} cartella - The 5×5 cards of the player
 * @param {Array} coperte - The 5×5 covered places
 * @param {string} tipo - tris, sequenza, scopa, napola or combocard_reale
 * @returns {Array<{row: number, col: number}>} The places that complete the collection if they are covered ([] if it is complete already, or if it needs more than one card)
 */
export function tessereCheServono(cartella, coperte, tipo) {
  if (celleVincenti(cartella, coperte, tipo).length > 0) {
    return [];
  }
  const servono = [];
  cartella.forEach((riga, row) =>
    riga.forEach((_, col) => {
      if (coperte[row]?.[col]) {
        return;
      }
      const ipotesi = coperte.map((r, i) => (i === row ? r.map((v, j) => (j === col ? true : v)) : r));
      if (celleVincenti(cartella, ipotesi, tipo).length > 0) {
        servono.push({ row, col });
      }
    })
  );
  return servono;
}

/**
 * For every collection nobody has obtained yet that has a card that serves: which ones
 * @param {Array} cartella
 * @param {Array} coperte
 * @param {string[]} ottenute - The collections obtained by anybody (they cannot be won again)
 * @returns {Object} { [tipo]: [{ row, col }] }, only the collections with at least one
 */
export function servono(cartella, coperte, ottenute = []) {
  const mappa = {};
  for (const tipo of TIPI_COLLEZIONE) {
    if (ottenute.includes(tipo)) {
      continue;
    }
    const posti = tessereCheServono(cartella, coperte, tipo);
    if (posti.length > 0) {
      mappa[tipo] = posti;
    }
  }
  return mappa;
}

/**
 * The same cards, one entry for each place, with the names of the collections it would complete (for the ring on the sheet)
 * @param {Object} mappa - What `servono` gives
 * @returns {Array<{row: number, col: number, nomi: string[]}>}
 */
export function tessereConNomi(mappa) {
  const perPosto = new Map();
  for (const tipo of TIPI_COLLEZIONE) {
    for (const { row, col } of mappa[tipo] ?? []) {
      const chiave = `${row}-${col}`;
      if (!perPosto.has(chiave)) {
        perPosto.set(chiave, { row, col, nomi: [] });
      }
      perPosto.get(chiave).nomi.push(NOMI_COLLEZIONE[tipo]);
    }
  }
  return [...perPosto.values()];
}
