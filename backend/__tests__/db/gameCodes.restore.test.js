/**
 * The games that existed before the codes
 *
 * A game that was waiting when the server was updated has no code: it gets one when the saved state is restored,
 * and the change is saved, so that the code is the same after the next restart.
 */

import { giveCodesToRestoredGames } from '../../src/db/index.js';

describe('giveCodesToRestoredGames', () => {
  test('gives a code to each game that has none and saves exactly those', async () => {
    const saved = [];
    const store = { saveGame: async (game) => saved.push(game.id) };
    const games = { a: { id: 'a', code: 'AB-123-CD' }, b: { id: 'b' }, c: { id: 'c' } };

    const count = await giveCodesToRestoredGames(store, games);

    expect(count).toBe(2);
    expect(saved.sort()).toEqual(['b', 'c']);
    expect(games.b.code).toMatch(/^[A-Z]{2}-\d{3}-[A-Z]{2}$/);
    expect(games.a.code).toBe('AB-123-CD');
  });

  test('with nothing to give it saves nothing', async () => {
    const store = { saveGame: async () => { throw new Error('must not save'); } };

    expect(await giveCodesToRestoredGames(store, { a: { id: 'a', code: 'AB-123-CD' } })).toBe(0);
  });
});
