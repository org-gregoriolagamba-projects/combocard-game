import { tessereCheServono, servono, tessereConNomi } from '../../utils/servono.utils';

const NUM = { Asso: 1, Due: 2, Tre: 3, Quattro: 4, Cinque: 5, Sei: 6, Sette: 7, Fante: 8, Cavallo: 9, Re: 10 };
const carta = (valore, seme) => ({ valore, seme, valoreNum: NUM[valore] });

// A sheet of 25 cards that make nothing (every filler is its own value and suit), with the cards of the test at their place:
// [row, col, valore, seme, covered]
const cartellaCon = (posti) => {
  const cartella = Array.from({ length: 5 }, (_, r) => Array.from({ length: 5 }, (_, c) => ({ valore: `Riempitivo${r}${c}`, seme: `Seme${r}${c}`, valoreNum: 0 })));
  const coperte = Array.from({ length: 5 }, () => Array(5).fill(false));
  posti.forEach(([r, c, valore, seme, coperta]) => {
    cartella[r][c] = carta(valore, seme);
    coperte[r][c] = Boolean(coperta);
  });
  return { cartella, coperte };
};
const posti = (lista) => lista.map(({ row, col }) => `${row}-${col}`).sort();

describe('the cards of the sheet that would complete a collection', () => {
  test('tris: two of a value covered and a third one still to cover: that card', () => {
    const { cartella, coperte } = cartellaCon([[0, 0, 'Asso', 'Denari', true], [0, 1, 'Asso', 'Coppe', true], [0, 2, 'Asso', 'Spade', false]]);

    expect(posti(tessereCheServono(cartella, coperte, 'tris'))).toEqual(['0-2']);
  });

  test('two cards are missing: none yet', () => {
    const { cartella, coperte } = cartellaCon([[0, 0, 'Asso', 'Denari', true], [0, 1, 'Asso', 'Coppe', false], [0, 2, 'Asso', 'Spade', false]]);

    expect(tessereCheServono(cartella, coperte, 'tris')).toEqual([]);
  });

  test('scopa: four of a suit covered and the fifth still to cover', () => {
    const { cartella, coperte } = cartellaCon([
      [1, 0, 'Asso', 'Denari', true], [1, 1, 'Tre', 'Denari', true], [1, 2, 'Cinque', 'Denari', true], [1, 3, 'Sette', 'Denari', true], [1, 4, 'Re', 'Denari', false],
    ]);

    expect(posti(tessereCheServono(cartella, coperte, 'scopa'))).toEqual(['1-4']);
  });

  test('sequenza: three consecutive values covered; each card that makes four is a card that serves, even more than one', () => {
    const { cartella, coperte } = cartellaCon([
      [0, 0, 'Tre', 'Denari', true], [0, 1, 'Quattro', 'Coppe', true], [0, 2, 'Cinque', 'Spade', true],
      [1, 0, 'Sei', 'Bastoni', false], [1, 1, 'Due', 'Coppe', false],
    ]);

    expect(posti(tessereCheServono(cartella, coperte, 'sequenza'))).toEqual(['1-0', '1-1']);
  });

  test('napola: a covered tris, one of the pair covered and the other still to cover', () => {
    const { cartella, coperte } = cartellaCon([
      [0, 0, 'Asso', 'Denari', true], [0, 1, 'Asso', 'Coppe', true], [0, 2, 'Asso', 'Spade', true],
      [1, 0, 'Due', 'Denari', true], [1, 1, 'Due', 'Coppe', false],
    ]);

    expect(posti(tessereCheServono(cartella, coperte, 'napola'))).toEqual(['1-1']);
  });

  test('combocard reale: three consecutive of one suit covered and the fourth still to cover (another suit does not do)', () => {
    const { cartella, coperte } = cartellaCon([
      [0, 0, 'Tre', 'Coppe', true], [0, 1, 'Quattro', 'Coppe', true], [0, 2, 'Cinque', 'Coppe', true],
      [1, 0, 'Sei', 'Coppe', false], [1, 1, 'Sei', 'Spade', false],
    ]);

    expect(posti(tessereCheServono(cartella, coperte, 'combocard_reale'))).toEqual(['1-0']);
  });

  test('a card already covered is never one that serves, and a collection that is already complete has none', () => {
    const { cartella, coperte } = cartellaCon([[0, 0, 'Asso', 'Denari', true], [0, 1, 'Asso', 'Coppe', true], [0, 2, 'Asso', 'Spade', true]]);

    expect(tessereCheServono(cartella, coperte, 'tris')).toEqual([]);
  });
});

describe('servono: for every collection that nobody has obtained yet', () => {
  const sheet = () => cartellaCon([
    [0, 0, 'Asso', 'Denari', true], [0, 1, 'Asso', 'Coppe', true], [0, 2, 'Asso', 'Spade', false],
    [1, 0, 'Tre', 'Bastoni', true], [1, 1, 'Cinque', 'Bastoni', true], [1, 2, 'Sette', 'Bastoni', true], [1, 3, 'Fante', 'Bastoni', true], [1, 4, 'Re', 'Bastoni', false],
  ]);

  test('only the collections with something that serves are in the answer', () => {
    const { cartella, coperte } = sheet();

    const mappa = servono(cartella, coperte, []);

    expect(Object.keys(mappa).sort()).toEqual(['scopa', 'tris']);
    expect(posti(mappa.tris)).toEqual(['0-2']);
    expect(posti(mappa.scopa)).toEqual(['1-4']);
  });

  test('a collection that somebody obtained is not asked for any more', () => {
    const { cartella, coperte } = sheet();

    expect(Object.keys(servono(cartella, coperte, ['tris']))).toEqual(['scopa']);
  });
});

describe('tessereConNomi: for the ring on the sheet', () => {
  test('one entry for each place, with the names of the collections that it would complete, in the order of the collections', () => {
    const mappa = { tris: [{ row: 0, col: 2 }], scopa: [{ row: 0, col: 2 }, { row: 1, col: 4 }] };

    expect(tessereConNomi(mappa)).toEqual([
      { row: 0, col: 2, nomi: ['Tris', 'Scopa'] },
      { row: 1, col: 4, nomi: ['Scopa'] },
    ]);
  });

  test('nothing serves: nothing to ring', () => {
    expect(tessereConNomi({})).toEqual([]);
  });
});
