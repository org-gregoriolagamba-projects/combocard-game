/**
 * The short code of a game
 *
 * "AB-123-CD": two letters, three digits, two letters. Made from a secure source and unique among the games,
 * read with tolerance (case, spaces, hyphens) and never confused with the id of the game.
 */

import {
  generateGameCode,
  normalizeGameCode,
  findGameByCode,
  assignMissingCodes,
} from '../../src/utils/gameCode.js';

const FORMAT = /^[A-Z]{2}-\d{3}-[A-Z]{2}$/;

describe('generateGameCode', () => {
  test('has the format two letters, three digits, two letters, with hyphens', () => {
    for (let i = 0; i < 500; i += 1) {
      expect(generateGameCode()).toMatch(FORMAT);
    }
  });

  test('uses the whole alphabet and every digit (not a short list)', () => {
    const letters = new Set();
    const digits = new Set();
    for (let i = 0; i < 3000; i += 1) {
      const code = generateGameCode();
      [code[0], code[1], code[7], code[8]].forEach((c) => letters.add(c));
      [code[3], code[4], code[5]].forEach((c) => digits.add(c));
    }

    expect(letters.size).toBe(26);
    expect(digits.size).toBe(10);
  });

  test('is not one that another game already has: it draws again', () => {
    // A source of numbers that gives AA-000-AA twice and then AB-123-CD
    const sequences = [[0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0], [0, 1, 1, 2, 3, 2, 3]];
    let call = 0;
    let index = 0;
    const randomInt = (max) => {
      const value = sequences[call][index];
      index += 1;
      if (index === 7) {
        call += 1;
        index = 0;
      }
      return value % max;
    };

    const code = generateGameCode(new Set(['AA-000-AA']), randomInt);

    expect(code).toBe('AB-123-CD');
  });

  test('gives up with an error if it cannot find a free one (a full table is not an infinite loop)', () => {
    expect(() => generateGameCode(new Set(['AA-000-AA']), () => 0)).toThrow(/free code/);
  });
});

describe('normalizeGameCode', () => {
  test.each([
    ['AB-123-CD', 'AB-123-CD'],
    ['ab-123-cd', 'AB-123-CD'],
    ['ab123cd', 'AB-123-CD'],
    ['  AB 123 CD ', 'AB-123-CD'],
    ['Ab_123.cD', 'AB-123-CD'],
  ])('%j is read as %s', (typed, expected) => {
    expect(normalizeGameCode(typed)).toBe(expected);
  });

  test.each(['', 'AB-12-CD', 'A1-123-CD', 'ABC-123-CD', 'AB-123-C', '123-AB-CD', 'AB-123-CD-EF', null, undefined, 42, {}])(
    '%j is not a code',
    (typed) => {
      expect(normalizeGameCode(typed)).toBeNull();
    },
  );
});

describe('findGameByCode', () => {
  const games = {
    'b1f6c3a0-7e1d-4c2e-9a53-0d6f5e3c7a11': { id: 'b1f6c3a0-7e1d-4c2e-9a53-0d6f5e3c7a11', code: 'AB-123-CD', status: 'waiting' },
    'c2a7d4b1-8f2e-4d3f-8b64-1e7a6f4d8b22': { id: 'c2a7d4b1-8f2e-4d3f-8b64-1e7a6f4d8b22', code: 'ZZ-999-YY', status: 'playing' },
  };

  test('finds the game by its code, read with tolerance', () => {
    expect(findGameByCode(games, 'ab 123 cd').id).toBe('b1f6c3a0-7e1d-4c2e-9a53-0d6f5e3c7a11');
    expect(findGameByCode(games, 'zz999yy').id).toBe('c2a7d4b1-8f2e-4d3f-8b64-1e7a6f4d8b22');
  });

  test('still finds it by the id of before (a link already given keeps working)', () => {
    expect(findGameByCode(games, 'c2a7d4b1-8f2e-4d3f-8b64-1e7a6f4d8b22').code).toBe('ZZ-999-YY');
  });

  test('a code that does not exist, a malformed one and something that is not a string find nothing', () => {
    expect(findGameByCode(games, 'AB-123-CE')).toBeNull();
    expect(findGameByCode(games, 'hello')).toBeNull();
    expect(findGameByCode(games, undefined)).toBeNull();
    expect(findGameByCode(games, { $ne: 1 })).toBeNull();
  });

  test('a name that is on the prototype is not a game', () => {
    expect(findGameByCode(games, '__proto__')).toBeNull();
    expect(findGameByCode(games, 'constructor')).toBeNull();
  });
});

describe('assignMissingCodes', () => {
  test('gives a code to the games that have none, leaves the others alone and says which it changed', () => {
    const games = {
      a: { id: 'a', code: 'AB-123-CD' },
      b: { id: 'b' },
      c: { id: 'c', code: null },
    };

    const changed = assignMissingCodes(games);

    expect(changed.map((g) => g.id).sort()).toEqual(['b', 'c']);
    expect(games.a.code).toBe('AB-123-CD');
    expect(games.b.code).toMatch(FORMAT);
    expect(games.c.code).toMatch(FORMAT);
    expect(new Set([games.a.code, games.b.code, games.c.code]).size).toBe(3);
  });
});
