/**
 * The sheets at the start of a game
 *
 * The sheets that the players got when they joined are replaced when the game starts, in a random order of the players, by sheets
 * that differ where it matters (see utils/card.utils.js). It happens when the creator starts the game and when a full game starts
 * by itself.
 */

import { createGame, joinGame, startGame } from '../../src/controllers/game.controller.js';
import { collezioniPossibili } from '../../src/utils/card.utils.js';
import { registerPlayer, takeCredits, acceptRules } from '../../src/services/player.service.js';
import { createMemoryStore } from '../../src/db/store.js';

const room = { emit: () => {}, socketsJoin: () => {}, socketsLeave: () => {} };
const io = { to: () => room, in: () => room };

function call(handler, gameState, { params = {}, body = {}, playerId }) {
  return new Promise((resolve, reject) => {
    const res = { status: () => res, json: (payload) => { resolve(payload.data); return res; } };
    handler({ params, body, gameState, io, store: createMemoryStore(), auth: { playerId } }, res, reject);
  });
}

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const chiavi = (cartella) => cartella.flat().map((c) => `${c.valore}|${c.seme}`).join(',');

describe('the sheets at the start', () => {
  let gameState;
  let giocatori;

  const nuovo = (nome) => {
    const p = registerPlayer(gameState, nome);
    acceptRules(gameState, p.id);
    takeCredits(gameState, p.id, 300);
    return p;
  };

  const partitaPronta = async (quanti, maxPlayers) => {
    const [creatore] = giocatori;
    const { gameId } = await call(createGame, gameState, { playerId: creatore.id, body: { requiredCredits: 100, maxPlayers } });
    for (const p of giocatori.slice(0, quanti)) await call(joinGame, gameState, { params: { gameId }, playerId: p.id });
    return gameState.games[gameId];
  };

  beforeEach(() => {
    gameState = { games: {}, players: {} };
    giocatori = ['Anna', 'Bruno', 'Carlo'].map(nuovo);
  });

  test('when the creator starts it, the sheets of the players are replaced by valid ones, and a sheet is still of the player who has it', async () => {
    const game = await partitaPronta(3, 6);
    const prima = game.players.map((p) => chiavi(p.cartella));

    await call(startGame, gameState, { params: { gameId: game.id }, playerId: giocatori[0].id });

    const dopo = game.players.map((p) => chiavi(p.cartella));
    expect(game.status).toBe('playing');
    // 25 cards that are not the ones of before: the chance that all three are the same is nothing
    expect(dopo.every((c, i) => c === prima[i])).toBe(false);
    for (const p of game.players) {
      expect(p.cartella.flat()).toHaveLength(25);
      expect(Object.values(collezioniPossibili(p.cartella)).every(Boolean)).toBe(true);
      expect(p.coperte.flat().every((coperta) => coperta === false)).toBe(true);
    }
  });

  test('when a full game starts by itself it is the same', async () => {
    const game = await partitaPronta(2, 2);
    const prima = game.players.map((p) => chiavi(p.cartella));

    await wait(250);

    const dopo = game.players.map((p) => chiavi(p.cartella));
    expect(game.status).toBe('playing');
    expect(dopo.every((c, i) => c === prima[i])).toBe(false);
    for (const p of game.players) {
      expect(Object.values(collezioniPossibili(p.cartella)).every(Boolean)).toBe(true);
    }
  });

  test('a game that does not start keeps the sheets it has', async () => {
    const game = await partitaPronta(3, 6);
    const prima = game.players.map((p) => chiavi(p.cartella));

    // Nobody starts it
    await wait(150);

    expect(game.status).toBe('waiting');
    expect(game.players.map((p) => chiavi(p.cartella))).toEqual(prima);
  });
});
