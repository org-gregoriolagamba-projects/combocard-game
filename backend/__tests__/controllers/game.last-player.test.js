/**
 * The last player left in a game
 *
 * When the others leave a game in progress (the leaving is the only way out of it), the player who stays wins all the
 * prizes that nobody had won until the second to last left, and the game ends.
 */

import { jest } from '@jest/globals';
import { createGame, joinGame, startGame, leaveGame, drawCard } from '../../src/controllers/game.controller.js';
import { registerPlayer, takeCredits, acceptRules } from '../../src/services/player.service.js';
import { createMemoryStore } from '../../src/db/store.js';

describe('the last player left in a game', () => {
  let gameState;
  let store;
  let emitted;
  let io;
  let players;

  const call = (handler, playerId, params = {}) =>
    new Promise((resolve, reject) => {
      const res = { status: () => res, json: (payload) => { resolve(payload.data); return res; } };
      handler({ params, body: {}, gameState, io, store, auth: { playerId } }, res, reject);
    });
  const events = (name) => emitted.filter((e) => e.event === name);

  const startedGame = async (who) => {
    const { gameId } = await call(createGame, who[0].id, {});
    for (const p of who) await call(joinGame, p.id, { gameId });
    await call(startGame, who[0].id, { gameId });
    return gameState.games[gameId];
  };

  beforeEach(() => {
    gameState = { games: {}, players: {} };
    store = createMemoryStore();
    emitted = [];
    const room = {
      emit: (event, data) => emitted.push({ event, data: JSON.parse(JSON.stringify(data)) }),
      socketsJoin: () => {},
      socketsLeave: () => {},
    };
    io = { to: () => room, in: () => room };
    players = ['Anna', 'Bruno', 'Carlo'].map((name) => {
      const p = registerPlayer(gameState, name);
      acceptRules(gameState, p.id);
      takeCredits(gameState, p.id, 500);
      return p;
    });
  });

  const [anna, bruno, carlo] = [0, 1, 2].map((i) => ({ get id() { return players[i].id; } }));

  test('two players: when one leaves, the game ends and the other wins all the prizes nobody had won', async () => {
    const game = await startedGame([anna, bruno]);
    const total = Object.values(game.collezioniDistribuzione).reduce((a, b) => a + b, 0);

    await call(leaveGame, bruno.id, { gameId: game.id });

    expect(game.status).toBe('finished');
    // 500 - 100 (fee) + every prize of the pot
    expect(gameState.players[anna.id].credits).toBe(400 + total);
    // The one who left loses the fee and takes nothing
    expect(gameState.players[bruno.id].credits).toBe(400);
    expect(events('gameFinished')).toHaveLength(1);
    expect(events('gameFinished')[0].data).toMatchObject({ motivo: 'abbandono' });
    expect(events('premiRimanentiDivisi')[0].data).toMatchObject({ ammontare: total });
  });

  test('the prizes already won stay with who won them: only the rest goes to the last player', async () => {
    const game = await startedGame([anna, bruno]);
    const { tris } = game.collezioniDistribuzione;
    const total = Object.values(game.collezioniDistribuzione).reduce((a, b) => a + b, 0);
    // Bruno had won the tris before leaving
    const gameBruno = game.players.find((p) => p.id === bruno.id);
    gameBruno.collezioni.push('tris');
    gameBruno.gettoni += tris;
    game.collezioni.tris = { vinto: true, vincitore: bruno.id };

    await call(leaveGame, bruno.id, { gameId: game.id });

    expect(game.status).toBe('finished');
    expect(gameState.players[anna.id].credits).toBe(400 + total - tris);
    expect(gameState.players[bruno.id].credits).toBe(400 + tris);
    expect(events('premiRimanentiDivisi')[0].data.collezioniNonVinte).not.toContain('tris');
  });

  test('three players: the first one to leave does not end the game, the second one does', async () => {
    const game = await startedGame([anna, bruno, carlo]);

    await call(leaveGame, carlo.id, { gameId: game.id });
    expect(game.status).toBe('playing');
    expect(events('gameFinished')).toHaveLength(0);

    await call(leaveGame, bruno.id, { gameId: game.id });
    expect(game.status).toBe('finished');
    expect(game.players.map((p) => p.id)).toEqual([anna.id]);
    expect(events('gameFinished')).toHaveLength(1);
  });

  test('it ends once: nothing is paid twice, and nobody can draw any more', async () => {
    const game = await startedGame([anna, bruno]);
    await call(leaveGame, bruno.id, { gameId: game.id });
    const credits = gameState.players[anna.id].credits;

    await expect(call(drawCard, anna.id, { gameId: game.id })).rejects.toMatchObject({ statusCode: 400 });
    expect(gameState.players[anna.id].credits).toBe(credits);
  });

  test('the payment is saved with the game, as a movement of the last player', async () => {
    const game = await startedGame([anna, bruno]);
    const total = Object.values(game.collezioniDistribuzione).reduce((a, b) => a + b, 0);
    const save = jest.spyOn(store, 'saveGame');

    await call(leaveGame, bruno.id, { gameId: game.id });

    const [saved, movements] = save.mock.calls.at(-1);
    expect(saved.status).toBe('finished');
    expect(movements).toEqual(expect.arrayContaining([{ playerId: anna.id, gameId: game.id, type: 'game_payout', amount: total }]));
  });

  test('a game that is still waiting is not ended by one leaving', async () => {
    const { gameId } = await call(createGame, anna.id, {});
    await call(joinGame, anna.id, { gameId });
    await call(joinGame, bruno.id, { gameId });
    const game = gameState.games[gameId];

    await call(leaveGame, bruno.id, { gameId });

    expect(game.status).toBe('waiting');
    expect(events('gameFinished')).toHaveLength(0);
  });
});
