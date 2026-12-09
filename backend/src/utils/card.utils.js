/**
 * Card Utilities
 * 
 * Utility functions for card generation and manipulation.
 */

import { randomInt, randomUUID } from "crypto";
import { SEMI, SEMI_EMOJI, VALORI, VALORI_NUM, GAME_DEFAULTS, COLLECTION_TYPES } from "../config/constants.js";
import { verificaCollezione } from "../services/game.service.js";

/**
 * Generate a complete deck of cards
 * @returns {Array} Array of card objects
 */
export function generaMazzo() {
  const mazzo = [];
  for (const seme of SEMI) {
    for (const valore of VALORI) {
      mazzo.push({
        valore,
        seme,
        emoji: SEMI_EMOJI[seme],
        valoreNum: VALORI_NUM[valore],
      });
    }
  }
  return mazzo;
}

// How many random grids are tried before giving up: a grid is refused about 3 times in 100
const TENTATIVI_CARTELLA = 1000;

/**
 * Which collections a grid allows: a collection is possible when it would be complete if every
 * card of the grid were covered. The rules are the ones of the game (verificaCollezione), the
 * jolly is not counted.
 * @param {Array} cartella - 5x5 grid of cards
 * @returns {Object} Map of collection type to boolean
 */
export function collezioniPossibili(cartella) {
  const tutteCoperte = cartella.map((riga) => riga.map(() => true));
  return Object.fromEntries(
    Object.values(COLLECTION_TYPES).map((tipo) => [tipo, verificaCollezione(cartella, tutteCoperte, tipo)]),
  );
}

/**
 * Generate a shuffled card grid (cartella) for a player. Every grid allows every collection
 * of the game: a random grid that does not (about 3 in 100 have no Combocard Reale) is
 * discarded and drawn again, so the odds of the cards stay random.
 * @returns {Array} 5x5 grid of cards
 */
export function generaCartella() {
  for (let i = 0; i < TENTATIVI_CARTELLA; i++) {
    const cartella = generaCartellaCasuale();
    if (Object.values(collezioniPossibili(cartella)).every(Boolean)) {
      return cartella;
    }
  }
  throw new Error("Impossibile generare una cartella che permetta tutte le collezioni");
}

function generaCartellaCasuale() {
  const mazzoMescolato = shuffleArray(generaMazzo());
  const carte25 = mazzoMescolato.slice(0, GAME_DEFAULTS.GRID_SIZE * GAME_DEFAULTS.GRID_SIZE);
  
  const cartella = Array(GAME_DEFAULTS.GRID_SIZE).fill(null).map(() => 
    Array(GAME_DEFAULTS.GRID_SIZE).fill(null),
  );
  
  let idx = 0;
  for (let r = 0; r < GAME_DEFAULTS.GRID_SIZE; r++) {
    for (let c = 0; c < GAME_DEFAULTS.GRID_SIZE; c++) {
      cartella[r][c] = { ...carte25[idx] };
      idx++;
    }
  }
  
  return cartella;
}

// How many sheets are tried for each player when the sheets are made different (more is better and slower: 30 is about 15 ms a sheet)
const CANDIDATE_CARTELLE = 30;
const chiaveCarta = (carta) => `${carta.valore}|${carta.seme}`;
// The card of a value (1 to 10) and a suit, as the deck makes it
const cartaDi = (valoreNum, seme) => ({ valore: VALORI.find((v) => VALORI_NUM[v] === valoreNum), seme });
// The first values of the four that can start a run that holds a value (a run of four values in a row, from 1 to 10)
const inizi = (valoreNum) => [0, 1, 2, 3].map((i) => valoreNum - i).filter((inizio) => inizio >= 1 && inizio + 3 <= VALORI.length);

/**
 * How much each card of a sheet matters: in how many structures of the collections it takes part. A tris and a napola need cards
 * of the same value (+1 when the sheet has three or more of that value, +0.5 for a pair, the half of a napola), a scopa five of the
 * same suit (+1 when the sheet has five or more of that suit), a sequenza four values in a row (+1 for each card whose value is in
 * a run of four that the sheet has) and a Combocard Reale four in a row of one suit (+1 for a card in such a run).
 * @param {Array} cartella - 5x5 grid of cards
 * @returns {Map<string, number>} The weight of each card, by "value|suit"
 */
export function importanzaCarte(cartella) {
  const carte = cartella.flat();
  const perValore = {};
  const perSeme = {};
  for (const carta of carte) {
    perValore[carta.valoreNum] = (perValore[carta.valoreNum] ?? 0) + 1;
    perSeme[carta.seme] = (perSeme[carta.seme] ?? 0) + 1;
  }
  const presenti = new Set(carte.map(chiaveCarta));
  const valoriPresenti = new Set(carte.map((carta) => carta.valoreNum));
  const inSequenza = (valoreNum) => inizi(valoreNum).some((inizio) => [0, 1, 2, 3].every((k) => valoriPresenti.has(inizio + k)));
  const inReale = (carta) =>
    inizi(carta.valoreNum).some((inizio) => [0, 1, 2, 3].every((k) => presenti.has(chiaveCarta(cartaDi(inizio + k, carta.seme)))));

  return new Map(
    carte.map((carta) => {
      const stessiValori = perValore[carta.valoreNum];
      const peso =
        (stessiValori >= 3 ? 1 : stessiValori === 2 ? 0.5 : 0) +
        (perSeme[carta.seme] >= 5 ? 1 : 0) +
        (inSequenza(carta.valoreNum) ? 1 : 0) +
        (inReale(carta) ? 1 : 0);
      return [chiaveCarta(carta), peso];
    }),
  );
}

/**
 * What two sheets share that matters: for each card that both have, the smaller of its weights in the two sheets. A shared card that
 * is of no use to one of them adds nothing. It is the same in both directions.
 * @param {Array} a - 5x5 grid of cards
 * @param {Array} b - 5x5 grid of cards
 * @param {Object} [pesi] - The weights of the two sheets if they are already known: { pesiA, pesiB }
 * @returns {number}
 */
export function somiglianzaCartelle(a, b, { pesiA = importanzaCarte(a), pesiB = importanzaCarte(b) } = {}) {
  let somma = 0;
  for (const [chiave, pesoA] of pesiA) {
    if (pesiB.has(chiave)) {
      somma += Math.min(pesoA, pesiB.get(chiave));
    }
  }
  return somma;
}

/**
 * Give the players of a game sheets that are different where it matters. Players who hold the same cards complete the same
 * collection on the same draw and split the prize. The players are taken in a random order (so nobody is always the one who gets
 * what the others left); the first one has a plain valid sheet, each of the others the least similar to the sheets already given
 * among a few valid random ones. The odds stay random: every candidate is a valid random sheet.
 * @param {Array<{cartella: Array}>} giocatori - The players of the game (their sheets are replaced)
 * @param {Object} [opzioni] - { candidati, genera, mescola, assegna }: for the tests, how many candidates, where a sheet comes from,
 *   how the order is shuffled, and what is done with the sheet chosen for a player
 */
export function diversificaCartelle(
  giocatori,
  {
    candidati = CANDIDATE_CARTELLE,
    genera = generaCartella,
    mescola = shuffleArray,
    assegna = (giocatore, cartella) => {
      giocatore.cartella = cartella;
    },
  } = {},
) {
  if (giocatori.length < 2) {
    return;
  }
  const date = [];
  for (const indice of mescola(giocatori.map((_, i) => i))) {
    let scelta;
    if (date.length === 0) {
      const cartella = genera();
      scelta = { cartella, pesi: importanzaCarte(cartella) };
    } else {
      let minimo = Infinity;
      for (let i = 0; i < candidati; i++) {
        const cartella = genera();
        const pesi = importanzaCarte(cartella);
        const somiglianza = date.reduce(
          (totale, altra) => totale + somiglianzaCartelle(cartella, altra.cartella, { pesiA: pesi, pesiB: altra.pesi }),
          0,
        );
        if (somiglianza < minimo) {
          minimo = somiglianza;
          scelta = { cartella, pesi };
        }
      }
    }
    date.push(scelta);
    assegna(giocatori[indice], scelta.cartella);
  }
}

/**
 * Check if a card exists in the player's grid
 * @param {Array} cartella - Player's card grid
 * @param {Object|null} jollyPos - Position to leave out of the search; the jolly passes null, its own card counts
 * @param {string} valore - Card value to search
 * @param {string} seme - Card suit to search
 * @returns {boolean} True if card exists
 */
export function cartaEsisteInCartella(cartella, jollyPos, valore, seme) {
  for (let r = 0; r < GAME_DEFAULTS.GRID_SIZE; r++) {
    for (let c = 0; c < GAME_DEFAULTS.GRID_SIZE; c++) {
      if (jollyPos && jollyPos.row === r && jollyPos.col === c) {
        continue;
      }
      
      const carta = cartella[r][c];
      if (carta.valore === valore && carta.seme === seme) {
        return true;
      }
    }
  }
  return false;
}

/**
 * Shuffle an array using Fisher-Yates algorithm. The deck and the grids decide who wins
 * prizes, so the indexes come from a cryptographically secure source, never Math.random.
 * @param {Array} array - Array to shuffle
 * @returns {Array} Shuffled copy: the original is not changed
 */
export function shuffleArray(array) {
  const shuffled = [...array];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled;
}

/**
 * Generate a unique ID, from a cryptographically secure source. The ID of a private game is also
 * its invite code, so it must not be guessable.
 * @returns {string} Random version 4 UUID
 */
export function generateId() {
  return randomUUID();
}
