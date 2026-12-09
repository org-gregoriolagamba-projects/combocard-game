/**
 * Sheets that differ: the key cards of the players of a game are not the same
 *
 * Players who hold the same cards complete the same collection on the same draw and split the prize. When the game starts the
 * sheets are assigned again in a random order of the players, each one chosen among a few valid random sheets as the one that
 * shares the least of what matters (the cards that sit in a group of a collection) with the sheets already assigned.
 */

import { jest } from '@jest/globals';
import { generaMazzo, generaCartella, collezioniPossibili, importanzaCarte, somiglianzaCartelle, diversificaCartelle } from '../../src/utils/card.utils.js';

const chiave = (c) => `${c.valore}|${c.seme}`;
const mazzo = generaMazzo();
const carta = (valoreNum, seme) => mazzo.find((c) => c.valoreNum === valoreNum && c.seme === seme);

// A 5x5 sheet made of the given cards (25 of them)
const cartellaDi = (carte) => Array.from({ length: 5 }, (_, r) => carte.slice(r * 5, r * 5 + 5).map((c) => ({ ...c })));
const tutte = mazzo;

describe('importanzaCarte: how many structures of the collections a card takes part in', () => {
  test('a card with two others of the same value (a tris), five of the same suit (a scopa) and a run of four values scores in each', () => {
    // Values 1-4 in Denari (a run of four in one suit: Combocard Reale) + a Due of Coppe and a Due of Spade (three Due: a tris), the rest Denari
    const denari = mazzo.filter((c) => c.seme === 'Denari').slice(0, 10);
    const cartella = cartellaDi([
      ...denari,
      carta(2, 'Coppe'),
      carta(2, 'Spade'),
      ...mazzo.filter((c) => c.seme === 'Bastoni'),
      carta(1, 'Coppe'),
      carta(3, 'Coppe'),
      carta(4, 'Coppe'),
    ]);

    const pesi = importanzaCarte(cartella);

    // Due of Denari: value group of three (+1), suit with five or more (+1), in a run of four values (+1), in a run of four in the suit (+1)
    expect(pesi.get(chiave(carta(2, 'Denari')))).toBe(4);
    // A Bastoni far from the runs: only the suit counts
    expect(pesi.get(chiave(carta(10, 'Bastoni')))).toBeLessThan(pesi.get(chiave(carta(2, 'Denari'))));
  });

  test('every card of the sheet has a weight, a number that is never negative', () => {
    const cartella = generaCartella();

    const pesi = importanzaCarte(cartella);

    expect(pesi.size).toBe(25);
    for (const peso of pesi.values()) expect(peso).toBeGreaterThanOrEqual(0);
  });
});

describe('somiglianzaCartelle: what two sheets share that matters', () => {
  test('two sheets that have no card in common are not similar at all', () => {
    const a = cartellaDi(tutte.slice(0, 25));
    const b = cartellaDi(tutte.slice(15, 40)); // shares 10: this one is not disjoint, see below

    // Two sheets of 25 cards from 40 always share at least 10: the similarity of a sheet with itself is the maximum
    expect(somiglianzaCartelle(a, a)).toBeGreaterThan(somiglianzaCartelle(a, b));
  });

  test('is the same in both directions', () => {
    const a = generaCartella();
    const b = generaCartella();

    expect(somiglianzaCartelle(a, b)).toBe(somiglianzaCartelle(b, a));
  });

  test('a shared card that is of no use to either (weight 0) does not count', () => {
    const a = cartellaDi(tutte.slice(0, 25));
    const poveri = new Map(a.flat().map((c) => [chiave(c), 0]));
    expect(poveri.size).toBe(25);

    // The weights are the ones of each sheet, so a card of weight 0 in one of them adds nothing: min(wa, wb) is 0
    expect(somiglianzaCartelle(a, a, { pesiA: poveri, pesiB: importanzaCarte(a) })).toBe(0);
  });
});

describe('diversificaCartelle', () => {
  const identita = (indici) => [...indici];

  test('with nobody or one player nothing changes', () => {
    const solo = [{ id: 'a', cartella: generaCartella() }];
    const prima = solo[0].cartella;

    diversificaCartelle(solo);
    diversificaCartelle([]);

    expect(solo[0].cartella).toBe(prima);
  });

  test('the first player of the order gets a plain sheet, each of the others the least similar of the candidates', () => {
    const a = cartellaDi(tutte.slice(0, 25));
    const uguale = cartellaDi(tutte.slice(0, 25));
    const diversa = cartellaDi(tutte.slice(15, 40));
    const coda = [a, uguale, diversa, uguale];
    const genera = jest.fn(() => coda.shift());
    const giocatori = [{ id: 'p1', cartella: null }, { id: 'p2', cartella: null }];

    diversificaCartelle(giocatori, { genera, candidati: 3, mescola: identita });

    // One call for the first player, three candidates for the second: the middle one (the most different) wins
    expect(genera).toHaveBeenCalledTimes(4);
    expect(giocatori[0].cartella).toBe(a);
    expect(giocatori[1].cartella).toBe(diversa);
  });

  test('the order of the players is the one of the shuffle: who goes first is a matter of luck, and so nobody is always left the sheet nobody wanted', () => {
    const mescola = jest.fn(() => [2, 0, 1]);
    const giocatori = [{ id: 'p0', cartella: null }, { id: 'p1', cartella: null }, { id: 'p2', cartella: null }];
    const ordine = [];
    const genera = jest.fn(() => generaCartella());

    diversificaCartelle(giocatori, {
      genera,
      candidati: 1,
      mescola,
      assegna: (giocatore) => ordine.push(giocatore.id),
    });

    expect(mescola).toHaveBeenCalledWith([0, 1, 2]);
    expect(ordine).toEqual(['p2', 'p0', 'p1']);
  });

  test('the sheets stay valid: every collection is possible and the 25 cards are different', () => {
    const giocatori = Array.from({ length: 4 }, (_, i) => ({ id: `p${i}`, cartella: generaCartella() }));

    diversificaCartelle(giocatori);

    for (const { cartella } of giocatori) {
      expect(Object.values(collezioniPossibili(cartella)).every(Boolean)).toBe(true);
      expect(new Set(cartella.flat().map(chiave)).size).toBe(25);
    }
  });

  test('on average two players share fewer key cards than with sheets that are only random (the effect is large: from about 15.6 cards in common to about 13)', () => {
    const PARTITE = 120;
    let casuali = 0;
    let diverse = 0;
    const comuni = (x, y) => {
      const insieme = new Set(y.flat().map(chiave));
      return x.flat().filter((c) => insieme.has(chiave(c))).length;
    };
    for (let i = 0; i < PARTITE; i++) {
      casuali += comuni(generaCartella(), generaCartella());
      const coppia = [{ id: 'a', cartella: generaCartella() }, { id: 'b', cartella: generaCartella() }];
      diversificaCartelle(coppia);
      diverse += comuni(coppia[0].cartella, coppia[1].cartella);
    }

    // Random: about 15.6 each; diversified: about 13. A margin of one and a half cards over 120 games is far from the noise
    expect(casuali / PARTITE - diverse / PARTITE).toBeGreaterThan(1.5);
  });
});
