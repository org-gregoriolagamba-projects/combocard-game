import { livelliMazzo, giroSigillo } from '../../utils/pezzi.utils';

describe('livelliMazzo: how thick the pile of the deck is', () => {
  test.each([
    [40, 4],
    [31, 4],
    [30, 3],
    [21, 3],
    [20, 2],
    [11, 2],
    [10, 1],
    [1, 1],
    [0, 0],
  ])('%i cards left: %i layers', (rimaste, livelli) => {
    expect(livelliMazzo(rimaste)).toBe(livelli);
  });

  test('a game that does not say how many are left, or says nonsense, has an empty pile and never breaks', () => {
    expect(livelliMazzo(undefined)).toBe(0);
    expect(livelliMazzo(null)).toBe(0);
    expect(livelliMazzo(-3)).toBe(0);
    expect(livelliMazzo('x')).toBe(0);
  });

  test('more cards than the deck still make the thickest pile', () => {
    expect(livelliMazzo(99)).toBe(4);
  });
});

describe('giroSigillo: each bean lies a little differently, always in the same way for the same place', () => {
  test('the same place gives the same angle', () => {
    expect(giroSigillo(2, 3)).toBe(giroSigillo(2, 3));
  });

  test('the angle stays between -8 and 8 degrees, for every place of the sheet', () => {
    for (let row = 0; row < 10; row++) {
      for (let col = 0; col < 4; col++) {
        const g = giroSigillo(row, col);
        expect(g).toBeGreaterThanOrEqual(-8);
        expect(g).toBeLessThanOrEqual(8);
      }
    }
  });

  test('the places are not all the same: at least five different angles on the sheet', () => {
    const angoli = new Set();
    for (let row = 0; row < 10; row++) for (let col = 0; col < 4; col++) angoli.add(giroSigillo(row, col));
    expect(angoli.size).toBeGreaterThanOrEqual(5);
  });
});
