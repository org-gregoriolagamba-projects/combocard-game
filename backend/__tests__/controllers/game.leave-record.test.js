/**
 * The record of who leaves a game in progress
 *
 * The one who leaves a game in progress is out of the game, but the saved game keeps who they were and the collections
 * they had already won (`usciti`), so the statistics count them. The credits are not touched here: the player loses
 * only the entry fee and keeps the prizes won until then.
 */

import { createGame, joinGame, startGame, leaveGame, getGame } from '../../src/controllers/game.controller.js';
import { gameViewFor } from '../../src/services/game.service.js';
import { registerPlayer, takeCredits, acceptRules } from '../../src/services/player.service.js';
import { createMemoryStore } from '../../src/db/store.js';

describe('the record of who leaves a game in progress', () => {
  let gameState;
  let store;
  let players;

  const room = { emit: () => {}, socketsJoin: () => {}, socketsLeave: () => {} };
  const io = { to: () => room, in: () => room };
  const call = (handler, playerId, params = {}) =>
    new Promise((resolve, reject) => {
      const res = { status: () => res, json: (payload) => { resolve(payload.data); return res; } };
      handler({ params, body: {}, gameState, io, store, auth: { playerId } }, res, reject);
    });

  const started = async (n) => {
    const who = players.slice(0, n);
    const { gameId } = await call(createGame, who[0].id, {});
    for (const p of who) await call(joinGame, p.id, { gameId });
    await call(startGame, who[0].id, { gameId });
    return gameState.games[gameId];
  };

  beforeEach(() => {
    gameState = { games: {}, players: {} };
    store = createMemoryStore();
    players = ['Anna', 'Bruno', 'Carlo'].map((name) => {
      const p = registerPlayer(gameState, name);
      acceptRules(gameState, p.id);
      takeCredits(gameState, p.id, 500);
      return p;
    });
  });

  test('who leaves is recorded with the name and the collections already won, and is out of the players', async () => {
    const game = await started(3);
    const [anna, bruno, carlo] = players;
    game.players.find((p) => p.id === carlo.id).collezioni.push('tris', 'napola');

    await call(leaveGame, carlo.id, { gameId: game.id });

    expect(game.usciti).toEqual([{ id: carlo.id, name: 'Carlo', collezioni: ['tris', 'napola'], uscitoIl: expect.any(String) }]);
    expect(Number.isNaN(Date.parse(game.usciti[0].uscitoIl))).toBe(false);
    expect(game.players.map((p) => p.id)).toEqual([anna.id, bruno.id]);
  });

  test('the leavers add up in the order they left, and the record keeps a copy of the collections', async () => {
    const game = await started(3);
    const [, bruno, carlo] = players;
    game.players.find((p) => p.id === bruno.id).collezioni.push('scopa');

    await call(leaveGame, bruno.id, { gameId: game.id });
    game.usciti[0].collezioni.push('tris');

    expect(game.usciti.map((u) => u.id)).toEqual([bruno.id]);
    expect(game.collezioni.scopa).toBeDefined();
    // The game then ends (one player left): the record is still there, with who left
    await call(leaveGame, carlo.id, { gameId: game.id });
    expect(game.usciti.map((u) => u.id)).toEqual([bruno.id, carlo.id]);
  });

  test('a game still waiting records nobody: leaving it costs nothing and leaves no trace', async () => {
    const [anna, bruno] = players;
    const { gameId } = await call(createGame, anna.id, {});
    await call(joinGame, anna.id, { gameId });
    await call(joinGame, bruno.id, { gameId });

    await call(leaveGame, bruno.id, { gameId });

    expect(gameState.games[gameId].usciti ?? []).toEqual([]);
  });

  test('a finished game records nobody: the players stay in it', async () => {
    const game = await started(2);
    const [anna, bruno] = players;
    await call(leaveGame, bruno.id, { gameId: game.id });
    const dopoUno = (game.usciti ?? []).length;

    await call(leaveGame, anna.id, { gameId: game.id });

    expect(game.status).toBe('finished');
    expect((game.usciti ?? []).length).toBe(dopoUno);
    expect(game.players.map((p) => p.id)).toEqual([anna.id]);
  });

  test('the credits are as before: the entry fee is lost, the prizes already won are kept', async () => {
    const game = await started(3);
    const [, bruno, carlo] = players;
    const { tris } = game.collezioniDistribuzione;
    const gameCarlo = game.players.find((p) => p.id === carlo.id);
    gameCarlo.collezioni.push('tris');
    gameCarlo.gettoni += tris;
    game.collezioni.tris = { vinto: true, vincitore: carlo.id };

    await call(leaveGame, carlo.id, { gameId: game.id });

    expect(gameState.players[carlo.id].credits).toBe(500 - 100 + tris);
    expect(gameState.players[bruno.id].credits).toBe(400);
  });

  test('the clients do not get the record: the view of the game has the players, not who left', async () => {
    const game = await started(3);
    await call(leaveGame, players[2].id, { gameId: game.id });

    expect(gameViewFor(game, players[0].id).usciti).toBeUndefined();
    const view = await call(getGame, players[0].id, { gameId: game.id });
    expect((view.game ?? view).usciti).toBeUndefined();
  });
});
