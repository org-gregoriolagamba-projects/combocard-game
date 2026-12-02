/**
 * Leaving a game that is already finished
 *
 * "Torna alla hall" at the end of a game calls leaveGame. The finished game is the record of who played it and what
 * they won (the statistics read the collections from it): the player gets out of the game, but stays in its record.
 */

import { jest } from '@jest/globals';
import { createGame, joinGame, startGame, leaveGame } from '../../src/controllers/game.controller.js';
import { finishGame, activeGameOf } from '../../src/services/game.service.js';
import { registerPlayer, takeCredits, acceptRules } from '../../src/services/player.service.js';
import { createMemoryStore } from '../../src/db/store.js';

const room = { emit: () => {}, socketsJoin: () => {}, socketsLeave: () => {} };
const io = { to: () => room, in: () => room };

describe('leaving a finished game', () => {
  let gameState;
  let anna;
  let carlo;
  let store;

  const call = (handler, playerId, params = {}) =>
    new Promise((resolve, reject) => {
      const res = { status: () => res, json: (payload) => { resolve(payload.data); return res; } };
      handler({ params, body: {}, gameState, io, store, auth: { playerId } }, res, reject);
    });

  // A game that Anna won the tris of, and that is over
  const finishedGame = async () => {
    const { gameId } = await call(createGame, anna.id, {});
    await call(joinGame, anna.id, { gameId });
    await call(joinGame, carlo.id, { gameId });
    await call(startGame, anna.id, { gameId });
    const game = gameState.games[gameId];
    game.players.find((p) => p.id === anna.id).collezioni.push('tris');
    game.collezioni.tris = { vinto: true, vincitore: anna.id };
    finishGame(game, gameId, io, gameState);
    return game;
  };

  beforeEach(() => {
    gameState = { games: {}, players: {} };
    store = createMemoryStore();
    anna = registerPlayer(gameState, 'Anna');
    carlo = registerPlayer(gameState, 'Carlo');
    for (const p of [anna, carlo]) {
      acceptRules(gameState, p.id);
      takeCredits(gameState, p.id, 500);
    }
  });

  test('the player is out of the game (free to join another) but stays in its record, with what they won', async () => {
    const game = await finishedGame();

    await call(leaveGame, anna.id, { gameId: game.id });

    expect(game.players.map((p) => p.id)).toEqual(expect.arrayContaining([anna.id, carlo.id]));
    expect(game.players.find((p) => p.id === anna.id).collezioni).toEqual(['tris']);
    expect(gameState.players[anna.id].currentGameId).toBeNull();
    expect(activeGameOf(gameState, anna.id)).toBeNull();
  });

  test('when everybody has left, the record still has all the players', async () => {
    const game = await finishedGame();

    await call(leaveGame, anna.id, { gameId: game.id });
    await call(leaveGame, carlo.id, { gameId: game.id });

    expect(game.players).toHaveLength(2);
  });

  test('the record is saved as it is: the store is not asked to remove the player', async () => {
    const game = await finishedGame();
    const save = jest.spyOn(store, 'saveGame');

    await call(leaveGame, anna.id, { gameId: game.id });

    const saved = save.mock.calls.at(-1)?.[0];
    expect(saved?.players?.map((p) => p.id) ?? [anna.id, carlo.id]).toEqual(expect.arrayContaining([anna.id]));
  });

  test('leaving a game in progress still takes the player out of it', async () => {
    const { gameId } = await call(createGame, anna.id, {});
    await call(joinGame, anna.id, { gameId });
    await call(joinGame, carlo.id, { gameId });
    await call(startGame, anna.id, { gameId });
    const game = gameState.games[gameId];

    await call(leaveGame, carlo.id, { gameId });

    expect(game.players.map((p) => p.id)).toEqual([anna.id]);
  });
});
