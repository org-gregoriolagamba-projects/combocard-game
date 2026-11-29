/**
 * The short code of a game
 *
 * A game is born with a code such as AB-123-CD, which is how the players get in: POST /games/join-by-code does
 * the same checks as joining by id. A wrong code, whatever is wrong with it, is the same answer. The code is
 * not in the list of the public games.
 */

import { createGame, joinGame, joinGameByCode, startGame, getLobby } from '../../src/controllers/game.controller.js';
import { registerPlayer, takeCredits, acceptRules } from '../../src/services/player.service.js';
import { createMemoryStore } from '../../src/db/store.js';

const room = { emit: () => {}, socketsJoin: () => {}, socketsLeave: () => {} };
const io = { to: () => room, in: () => room };

function call(handler, gameState, { params = {}, body = {}, playerId }) {
  return new Promise((resolve, reject) => {
    const res = {
      status: () => res,
      json: (payload) => {
        resolve(payload.data);
        return res;
      },
    };
    handler({ params, body, gameState, io, store: createMemoryStore(), auth: { playerId } }, res, reject);
  });
}

const FORMAT = /^[A-Z]{2}-\d{3}-[A-Z]{2}$/;

describe('the short code of a game', () => {
  let gameState;
  let anna;
  let carlo;
  let dina;

  const newPlayer = (name, credits = 300) => {
    const player = registerPlayer(gameState, name);
    acceptRules(gameState, player.id);
    takeCredits(gameState, player.id, credits);
    return player;
  };

  const create = async (player, body = { requiredCredits: 100, maxPlayers: 4 }) => {
    const { gameId } = await call(createGame, gameState, { playerId: player.id, body });
    await call(joinGame, gameState, { params: { gameId }, playerId: player.id });
    return gameState.games[gameId];
  };
  const byCode = (player, code) => call(joinGameByCode, gameState, { body: { code }, playerId: player.id });

  beforeEach(() => {
    gameState = { games: {}, players: {} };
    anna = newPlayer('Anna');
    carlo = newPlayer('Carlo');
    dina = newPlayer('Dina');
  });

  test('a game is born with a code, which its creator sees in the game and nobody else sees in the list', async () => {
    const created = await call(createGame, gameState, { playerId: anna.id, body: { requiredCredits: 100, isPrivate: false } });

    expect(created.game.code).toMatch(FORMAT);
    expect(gameState.games[created.gameId].code).toBe(created.game.code);
    const lobby = await call(getLobby, gameState, { playerId: carlo.id });
    expect(lobby).toHaveLength(1);
    expect(JSON.stringify(lobby)).not.toContain(created.game.code);
    expect(lobby[0]).not.toHaveProperty('code');
  });

  test('two games do not have the same code', async () => {
    const first = await create(anna);
    const second = await create(carlo);

    expect(first.code).not.toBe(second.code);
  });

  test('a player gets in with the code, and is answered with the id of the game', async () => {
    const game = await create(anna);

    const answer = await byCode(carlo, game.code);

    expect(answer.gameId).toBe(game.id);
    expect(game.players.map((p) => p.id)).toContain(carlo.id);
    expect(carlo.currentGameId).toBe(game.id);
  });

  test.each([
    ['lower case', (c) => c.toLowerCase()],
    ['without hyphens', (c) => c.replaceAll('-', '')],
    ['with spaces', (c) => `  ${c.replaceAll('-', ' ')} `],
  ])('the code is read %s', async (_name, change) => {
    const game = await create(anna);

    await byCode(carlo, change(game.code));

    expect(game.players.map((p) => p.id)).toContain(carlo.id);
  });

  test('the id of before still gets in (a link that was already given keeps working)', async () => {
    const game = await create(anna);

    await byCode(carlo, game.id);

    expect(game.players.map((p) => p.id)).toContain(carlo.id);
  });

  test('every wrong code is the same answer: not found', async () => {
    const game = await create(anna);
    const wrong = game.code.replace(/\d{3}/, (digits) => String((Number(digits) + 1) % 1000).padStart(3, '0'));

    for (const code of [wrong, 'hello', '', 'AB-12-CD', undefined, { $ne: 1 }, '__proto__']) {
      await expect(byCode(carlo, code)).rejects.toMatchObject({ statusCode: 404, message: 'Game not found' });
    }
    expect(game.players).toHaveLength(1);
  });

  test('it has the checks of joining: a game that started, a full one, and not enough credits', async () => {
    const game = await create(anna, { requiredCredits: 100, maxPlayers: 2 });
    const poor = newPlayer('Poor', 10);

    await expect(byCode(poor, game.code)).rejects.toMatchObject({ statusCode: 400, message: 'Insufficient credits' });
    await byCode(carlo, game.code);
    await expect(byCode(dina, game.code)).rejects.toMatchObject({ statusCode: 400 });

    const started = await create(newPlayer('Eva'), { requiredCredits: 100, maxPlayers: 4 });
    await byCode(newPlayer('Gina'), started.code);
    await call(startGame, gameState, { params: { gameId: started.id }, playerId: started.createdBy });
    await expect(byCode(dina, started.code)).rejects.toMatchObject({ statusCode: 400, message: 'Game already started' });
  });

  test('somebody who is already in a game cannot get into another one with a code', async () => {
    const first = await create(anna);
    const second = await create(carlo);

    await expect(byCode(anna, second.code)).rejects.toMatchObject({ statusCode: 400, message: 'You are already in another game' });
    expect(first.players).toHaveLength(1);
  });
});
