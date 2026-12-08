/**
 * Rigioca: a new game with the same players and the same rules, from a game that is finished
 *
 * The one who presses it first creates the new game (private, by invitation only) and the others who stayed until the
 * end are invited: they confirm by joining it, and the entry fee is charged at the start as always. The invitation lasts ten
 * minutes. One rematch for each finished game.
 */

import { jest } from '@jest/globals';
import {
  createGame,
  joinGame,
  joinGameByCode,
  startGame,
  leaveGame,
  getGame,
  rematchGame,
  declineRematch,
  getRematchInvites,
} from '../../src/controllers/game.controller.js';
import { finishGame } from '../../src/services/game.service.js';
import { riarmaInviti, fermaInviti, INVITO_MS } from '../../src/services/rigioca.service.js';
import { playerRoom } from '../../src/sockets/index.js';
import { registerPlayer, takeCredits, acceptRules } from '../../src/services/player.service.js';
import { createMemoryStore } from '../../src/db/store.js';

const MINUTE = 60 * 1000;

describe('Rigioca', () => {
  let gameState;
  let store;
  let emitted;
  let io;
  let players;

  const call = (handler, playerId, { params = {}, body = {}, role = 'player' } = {}) =>
    new Promise((resolve, reject) => {
      const res = { status: () => res, json: (payload) => { resolve(payload.data); return res; } };
      handler({ params, body, gameState, io, store, auth: { playerId, role } }, res, reject);
    });
  const events = (name) => emitted.filter((e) => e.event === name);
  const [anna, bruno, carlo, dario] = [0, 1, 2, 3].map((i) => ({ get id() { return players[i].id; } }));

  // A game of Anna, Bruno and Carlo that is over, with rules that are not the defaults
  const finishedGame = async (who = [anna, bruno, carlo]) => {
    const { gameId } = await call(createGame, who[0].id, {
      body: { requiredCredits: 150, maxPlayers: 4, estrazione: 'tutti', soundsEnabled: false, isPrivate: false },
    });
    for (const p of who) await call(joinGame, p.id, { params: { gameId } });
    await call(startGame, who[0].id, { params: { gameId } });
    const game = gameState.games[gameId];
    finishGame(game, gameId, io, gameState);
    return game;
  };

  beforeEach(() => {
    jest.useFakeTimers({ now: new Date('2026-12-04T10:00:00Z'), doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] });
    gameState = { games: {}, players: {} };
    store = createMemoryStore();
    emitted = [];
    const room = (name) => ({
      emit: (event, data) => emitted.push({ room: name, event, data: JSON.parse(JSON.stringify(data)) }),
      socketsJoin: () => {},
      socketsLeave: () => {},
    });
    io = { to: room, in: room, emit: (event, data) => emitted.push({ room: null, event, data }) };
    players = ['Anna', 'Bruno', 'Carlo', 'Dario'].map((name) => {
      const p = registerPlayer(gameState, name);
      acceptRules(gameState, p.id);
      takeCredits(gameState, p.id, 1000);
      return p;
    });
  });

  afterEach(() => {
    fermaInviti();
    jest.clearAllTimers();
    jest.useRealTimers();
  });

  describe('starting it', () => {
    test('creates a new game that is private, by invitation, with the rules of the finished one, and the player in it as the creator', async () => {
      const old = await finishedGame();

      const result = await call(rematchGame, bruno.id, { params: { gameId: old.id } });

      const nuova = gameState.games[result.gameId];
      expect(nuova).toMatchObject({
        status: 'waiting',
        isPrivate: true,
        requiredCredits: 150,
        // Not the table of the finished game (4 seats) but who reached its end: Anna, Bruno and Carlo
        maxPlayers: 3,
        estrazione: 'tutti',
        soundsEnabled: false,
        createdBy: bruno.id,
        rigiocaDa: old.id,
      });
      expect(nuova.settings).toEqual(old.settings);
      expect(nuova.players.map((p) => p.id)).toEqual([bruno.id]);
      expect(nuova.invitati.sort()).toEqual([anna.id, carlo.id].sort());
      expect(nuova.scadenzaInvito).toBe(Date.now() + INVITO_MS);
      expect(INVITO_MS).toBe(10 * MINUTE);
      expect(nuova.code).toEqual(expect.any(String));
      // The rules are the ones the game was created with, not what the admin may have changed since
      expect(result.game.id).toBe(nuova.id);
    });

    test('the finished game remembers its rematch: who made it and until when', async () => {
      const old = await finishedGame();

      const result = await call(rematchGame, anna.id, { params: { gameId: old.id } });

      expect(old.rigioca).toEqual({ gameId: result.gameId, creatore: { id: anna.id, name: 'Anna' }, scadenza: Date.now() + INVITO_MS });
    });

    test('the others are told in their own room, the creator is not', async () => {
      const old = await finishedGame();

      const result = await call(rematchGame, anna.id, { params: { gameId: old.id } });

      const proposte = events('rigiocaProposta');
      expect(proposte.map((e) => e.room).sort()).toEqual([playerRoom(bruno.id), playerRoom(carlo.id)].sort());
      expect(proposte[0].data).toMatchObject({ gameId: result.gameId, daGameId: old.id, creatore: 'Anna', requiredCredits: 150, scadenzaIn: INVITO_MS });
    });

    test('the new game and the finished one are saved', async () => {
      const old = await finishedGame();
      const save = jest.spyOn(store, 'saveGame');

      const result = await call(rematchGame, anna.id, { params: { gameId: old.id } });

      const saved = save.mock.calls.map(([g]) => g.id);
      expect(saved).toEqual(expect.arrayContaining([result.gameId, old.id]));
    });

    test('there is one rematch for each game: a second request is refused, and says which one exists', async () => {
      const old = await finishedGame();
      const first = await call(rematchGame, anna.id, { params: { gameId: old.id } });

      await expect(call(rematchGame, bruno.id, { params: { gameId: old.id } })).rejects.toMatchObject({
        statusCode: 409,
        gameId: first.gameId,
      });
      expect(Object.values(gameState.games).filter((g) => g.rigiocaDa === old.id)).toHaveLength(1);
    });

    test('the rules of an older game that has no sounds or way of drawing saved get the usual defaults', async () => {
      const old = await finishedGame();
      delete old.soundsEnabled;
      delete old.estrazione;

      const result = await call(rematchGame, anna.id, { params: { gameId: old.id } });

      expect(gameState.games[result.gameId]).toMatchObject({ soundsEnabled: true, estrazione: 'creatore' });
    });

    test('a player that the server no longer knows is told so', async () => {
      const old = await finishedGame();
      delete gameState.players[anna.id];

      await expect(call(rematchGame, anna.id, { params: { gameId: old.id } })).rejects.toMatchObject({ statusCode: 404 });
    });

    test('a game that is not finished, or a player who was not in it, is refused', async () => {
      const { gameId } = await call(createGame, anna.id, { body: {} });
      await call(joinGame, anna.id, { params: { gameId } });
      await expect(call(rematchGame, anna.id, { params: { gameId } })).rejects.toMatchObject({ statusCode: 400 });

      const old = await finishedGame([bruno, carlo]);
      await expect(call(rematchGame, dario.id, { params: { gameId: old.id } })).rejects.toMatchObject({ statusCode: 403 });
      await expect(call(rematchGame, anna.id, { params: { gameId: 'inesistente' } })).rejects.toMatchObject({ statusCode: 404 });
    });

    test('who left while the game was in progress is not invited, and cannot ask for it', async () => {
      const { gameId } = await call(createGame, anna.id, { body: {} });
      for (const p of [anna, bruno, carlo, dario]) await call(joinGame, p.id, { params: { gameId } });
      await call(startGame, anna.id, { params: { gameId } });
      await call(leaveGame, dario.id, { params: { gameId } });
      const game = gameState.games[gameId];
      finishGame(game, gameId, io, gameState);

      await expect(call(rematchGame, dario.id, { params: { gameId } })).rejects.toMatchObject({ statusCode: 403 });
      const result = await call(rematchGame, anna.id, { params: { gameId } });
      expect(gameState.games[result.gameId].invitati.sort()).toEqual([bruno.id, carlo.id].sort());
    });

    test('a game that ended because the others left has nobody to invite: no rematch', async () => {
      const { gameId } = await call(createGame, anna.id, { body: {} });
      for (const p of [anna, bruno]) await call(joinGame, p.id, { params: { gameId } });
      await call(startGame, anna.id, { params: { gameId } });
      await call(leaveGame, bruno.id, { params: { gameId } });

      await expect(call(rematchGame, anna.id, { params: { gameId } })).rejects.toMatchObject({ statusCode: 409 });
    });

    test('the usual rules to start a game apply: maintenance, another game, credits', async () => {
      const old = await finishedGame();

      gameState.maintenance = { active: true, message: 'Torno alle 22', endsAt: null };
      await expect(call(rematchGame, anna.id, { params: { gameId: old.id } })).rejects.toMatchObject({ statusCode: 503 });
      gameState.maintenance = { active: false, message: '', endsAt: null };

      const altra = await call(createGame, carlo.id, { body: {} });
      await call(joinGame, carlo.id, { params: { gameId: altra.gameId } });
      await expect(call(rematchGame, carlo.id, { params: { gameId: old.id } })).rejects.toMatchObject({ statusCode: 400 });

      gameState.players[bruno.id].credits = 10;
      await expect(call(rematchGame, bruno.id, { params: { gameId: old.id } })).rejects.toMatchObject({ statusCode: 400 });
      expect(old.rigioca).toBeUndefined();
    });
  });

  describe('how many seats the new game has', () => {
    test('the ones who reached the end of the finished game: who left on the way does not count (not the table it was created with)', async () => {
      const { gameId } = await call(createGame, anna.id, { body: { requiredCredits: 150, maxPlayers: 4, isPrivate: false } });
      for (const p of [anna, bruno, carlo, dario]) await call(joinGame, p.id, { params: { gameId } });
      await call(startGame, anna.id, { params: { gameId } });
      await call(leaveGame, dario.id, { params: { gameId } });
      finishGame(gameState.games[gameId], gameId, io, gameState);

      const result = await call(rematchGame, bruno.id, { params: { gameId } });

      expect(gameState.games[gameState.games[result.gameId].id].maxPlayers).toBe(3);
      expect(gameState.games[result.gameId].invitati.sort()).toEqual([anna.id, carlo.id].sort());
    });

    test('the creator and the invited: with two players at the end the new game has two seats', async () => {
      const old = await finishedGame([anna, bruno]);

      const { gameId } = await call(rematchGame, anna.id, { params: { gameId: old.id } });

      expect(gameState.games[gameId].maxPlayers).toBe(2);
    });
  });

  describe('ignoring the invitation', () => {
    const nuovaPartita = async (who = [anna, bruno, carlo, dario]) => {
      const old = await finishedGame(who);
      const { gameId } = await call(rematchGame, who[0].id, { params: { gameId: old.id } });
      return { old, gameId, nuova: gameState.games[gameId] };
    };

    test('takes the player out of the invited and takes a seat away, and it is saved', async () => {
      const { gameId, nuova } = await nuovaPartita();
      expect(nuova.maxPlayers).toBe(4);

      const save = jest.spyOn(store, 'saveGame');
      const result = await call(declineRematch, carlo.id, { params: { gameId } });

      expect(result).toMatchObject({ success: true, partita: 'attende' });
      expect(nuova.invitati.sort()).toEqual([bruno.id, dario.id].sort());
      expect(nuova.maxPlayers).toBe(3);
      expect(nuova.rinunce).toBe(1);
      expect(save.mock.calls.map(([g]) => g.id)).toContain(gameId);
      expect(save.mock.calls.at(-1)[0]).toMatchObject({ maxPlayers: 3, rinunce: 1 });
    });

    test('the ones in the new game are told (who gave up) in the room of the game', async () => {
      const { gameId } = await nuovaPartita();

      await call(declineRematch, carlo.id, { params: { gameId } });

      const eventi = events('rigiocaRifiutata');
      expect(eventi).toHaveLength(1);
      expect(eventi[0]).toMatchObject({ room: gameId, data: { gameId, name: 'Carlo', maxPlayers: 3 } });
    });

    test('who gave up cannot join any more, by id or by code, and is told the game does not exist', async () => {
      const { gameId, nuova } = await nuovaPartita();
      await call(declineRematch, carlo.id, { params: { gameId } });

      await expect(call(joinGame, carlo.id, { params: { gameId } })).rejects.toMatchObject({ statusCode: 404 });
      await expect(call(joinGameByCode, carlo.id, { body: { code: nuova.code } })).rejects.toMatchObject({ statusCode: 404 });
    });

    test('the invitation is no longer in the invitations of who gave up, and the others still have theirs', async () => {
      await nuovaPartita();
      await call(declineRematch, carlo.id, { params: { gameId: Object.keys(gameState.games).find((id) => gameState.games[id].invitati) } });

      expect(await call(getRematchInvites, carlo.id)).toEqual([]);
      expect(await call(getRematchInvites, bruno.id)).toHaveLength(1);
    });

    test('when everybody else who stayed is already in, the game starts by itself', async () => {
      const { gameId, nuova } = await nuovaPartita([anna, bruno, carlo]);
      await call(joinGame, bruno.id, { params: { gameId } });
      expect(nuova.status).toBe('waiting');

      await call(declineRematch, carlo.id, { params: { gameId } });
      await jest.advanceTimersByTimeAsync(200);

      expect(nuova.maxPlayers).toBe(2);
      expect(nuova.status).toBe('playing');
    });

    test('with others still to come it waits: nothing starts', async () => {
      const { gameId, nuova } = await nuovaPartita();
      await call(joinGame, bruno.id, { params: { gameId } });

      await call(declineRematch, carlo.id, { params: { gameId } });
      await jest.advanceTimersByTimeAsync(200);

      expect(nuova.status).toBe('waiting');
      expect(nuova.invitati.sort()).toEqual([bruno.id, dario.id].sort());
    });

    test('when everybody gives up the creator is alone: the game goes at once, the creator is told and the finished game is free again', async () => {
      const { old, gameId } = await nuovaPartita([anna, bruno, carlo]);

      await call(declineRematch, bruno.id, { params: { gameId } });
      await call(declineRematch, carlo.id, { params: { gameId } });

      expect(gameState.games[gameId]).toBeUndefined();
      expect(await store.findGame(gameId)).toBeNull();
      expect(gameState.players[anna.id].currentGameId).toBeNull();
      const scadute = events('rigiocaScaduta');
      expect(scadute).toHaveLength(1);
      expect(scadute[0]).toMatchObject({ room: playerRoom(anna.id), data: { gameId, motivo: 'rifiutata' } });
      expect(gameState.games[old.id].rigioca).toBeUndefined();
      // The timer of the invitation is stopped: ten minutes later nobody is told a second time
      jest.advanceTimersByTime(INVITO_MS + 1);
      expect(events('rigiocaScaduta')).toHaveLength(1);
      // And somebody can ask for another rematch
      await expect(call(rematchGame, bruno.id, { params: { gameId: old.id } })).resolves.toMatchObject({ gameId: expect.any(String) });
    });

    test('only an invited player, once: a stranger, the creator, who is already in, a second time, a game that is not a rematch, a game that has started', async () => {
      const { gameId } = await nuovaPartita([anna, bruno, carlo]);

      await expect(call(declineRematch, dario.id, { params: { gameId } })).rejects.toMatchObject({ statusCode: 404 });
      await expect(call(declineRematch, anna.id, { params: { gameId } })).rejects.toMatchObject({ statusCode: 404 });
      await call(joinGame, bruno.id, { params: { gameId } });
      await expect(call(declineRematch, bruno.id, { params: { gameId } })).rejects.toMatchObject({ statusCode: 409 });
      await call(declineRematch, carlo.id, { params: { gameId } });
      await expect(call(declineRematch, carlo.id, { params: { gameId } })).rejects.toMatchObject({ statusCode: 404 });
      await expect(call(declineRematch, carlo.id, { params: { gameId: 'does-not-exist' } })).rejects.toMatchObject({ statusCode: 404 });
      const { gameId: usuale } = await call(createGame, dario.id, { body: { requiredCredits: 150, maxPlayers: 4, isPrivate: false } });
      await expect(call(declineRematch, carlo.id, { params: { gameId: usuale } })).rejects.toMatchObject({ statusCode: 404 });
    });

    test('after the invitation ended nothing happens: the game is no more a place to give up', async () => {
      const { gameId } = await nuovaPartita([anna, bruno, carlo]);
      await call(joinGame, bruno.id, { params: { gameId } });
      jest.advanceTimersByTime(INVITO_MS + 1);
      await Promise.resolve();

      await expect(call(declineRematch, carlo.id, { params: { gameId } })).rejects.toMatchObject({ statusCode: 404 });
    });
  });

  describe('joining it', () => {
    const proposta = async () => {
      const old = await finishedGame();
      const result = await call(rematchGame, anna.id, { params: { gameId: old.id } });
      return { old, gameId: result.gameId, nuova: gameState.games[result.gameId] };
    };

    test('an invited player joins by the id of the game, and the fee is not charged yet', async () => {
      const { gameId, nuova } = await proposta();
      const prima = gameState.players[bruno.id].credits;

      await call(joinGame, bruno.id, { params: { gameId } });

      expect(nuova.players.map((p) => p.id)).toEqual([anna.id, bruno.id]);
      expect(gameState.players[bruno.id].credits).toBe(prima);
    });

    test('an invited player joins by the code too', async () => {
      const { nuova } = await proposta();

      await call(joinGameByCode, carlo.id, { body: { code: nuova.code } });

      expect(nuova.players.map((p) => p.id)).toContain(carlo.id);
    });

    test('the creator who joins again gets the usual answer (already in), not "the game does not exist"', async () => {
      const { gameId } = await proposta();

      await expect(call(joinGame, anna.id, { params: { gameId } })).rejects.toMatchObject({ statusCode: 400 });
    });

    test('somebody who was not invited does not get in, by id or by code, and is told the game does not exist', async () => {
      const { gameId, nuova } = await proposta();

      await expect(call(joinGame, dario.id, { params: { gameId } })).rejects.toMatchObject({ statusCode: 404 });
      await expect(call(joinGameByCode, dario.id, { body: { code: nuova.code } })).rejects.toMatchObject({ statusCode: 404 });
      expect(nuova.players).toHaveLength(1);
    });

    test('after ten minutes the invitation is over: nobody else gets in', async () => {
      const { gameId } = await proposta();

      jest.advanceTimersByTime(INVITO_MS + 1);

      await expect(call(joinGame, bruno.id, { params: { gameId } })).rejects.toMatchObject({ statusCode: 404 });
    });

    test('the new game is not in the public list of the hall', async () => {
      const { gameId } = await proposta();

      const lobby = Object.values(gameState.games).filter((g) => g.status === 'waiting' && !g.isPrivate);

      expect(lobby.map((g) => g.id)).not.toContain(gameId);
    });
  });

  describe('the invitations of a player', () => {
    test('are the games that invite them: the creator, how many are in, the fee and the time left', async () => {
      const old = await finishedGame();
      const { gameId } = await call(rematchGame, anna.id, { params: { gameId: old.id } });
      jest.advanceTimersByTime(3 * MINUTE);

      const inviti = await call(getRematchInvites, bruno.id);

      expect(inviti).toEqual([
        { gameId, daGameId: old.id, creatore: 'Anna', giocatori: 1, maxPlayers: 3, requiredCredits: 150, scadenzaIn: 7 * MINUTE },
      ]);
    });

    test('nobody else sees them, and the creator does not get their own', async () => {
      const old = await finishedGame();
      await call(rematchGame, anna.id, { params: { gameId: old.id } });

      expect(await call(getRematchInvites, dario.id)).toEqual([]);
      expect(await call(getRematchInvites, anna.id)).toEqual([]);
    });

    test('are gone once the player joined, and once the time is over', async () => {
      const old = await finishedGame();
      const { gameId } = await call(rematchGame, anna.id, { params: { gameId: old.id } });
      await call(joinGame, bruno.id, { params: { gameId } });
      expect(await call(getRematchInvites, bruno.id)).toEqual([]);

      jest.advanceTimersByTime(INVITO_MS + 1);
      expect(await call(getRematchInvites, carlo.id)).toEqual([]);
    });
  });

  describe('the finished game shows its rematch to its players', () => {
    test('the view carries who proposed it and where it is; a stranger still cannot read the game', async () => {
      const old = await finishedGame();
      const { gameId } = await call(rematchGame, anna.id, { params: { gameId: old.id } });

      const view = await call(getGame, bruno.id, { params: { gameId: old.id } });

      expect(view.rigioca).toMatchObject({ gameId, creatore: { name: 'Anna' } });
      await expect(call(getGame, dario.id, { params: { gameId: old.id } })).rejects.toMatchObject({ statusCode: 403 });
    });
  });

  describe('when the creator leaves the new game, alone', () => {
    const rematch = async () => {
      const old = await finishedGame();
      const { gameId } = await call(rematchGame, anna.id, { params: { gameId: old.id } });
      emitted.length = 0;
      return { old, gameId };
    };

    test('the game goes, and the invited are told it is cancelled (the one who left is not)', async () => {
      const { gameId } = await rematch();

      await call(leaveGame, anna.id, { params: { gameId } });

      expect(gameState.games[gameId]).toBeUndefined();
      expect(events('rigiocaScaduta').map((e) => e.room).sort()).toEqual([playerRoom(bruno.id), playerRoom(carlo.id)].sort());
      expect(events('rigiocaScaduta')[0].data).toEqual({ gameId, motivo: 'annullata' });
    });

    test('the finished game is free again: it can have another rematch, in memory and in the store', async () => {
      const { old, gameId } = await rematch();

      await call(leaveGame, anna.id, { params: { gameId } });

      expect(old.rigioca).toBeUndefined();
      expect((await store.findGame(old.id))?.rigioca).toBeUndefined();
      const again = await call(rematchGame, bruno.id, { params: { gameId: old.id } });
      expect(again.gameId).not.toBe(gameId);
    });

    test('the timer of the invitation is stopped: it does not tell the invited a second time', async () => {
      const { gameId } = await rematch();
      await call(leaveGame, anna.id, { params: { gameId } });
      emitted.length = 0;

      jest.advanceTimersByTime(INVITO_MS + 1);
      await Promise.resolve();

      expect(events('rigiocaScaduta')).toHaveLength(0);
    });

    test('when the finished game is only in the store (after a restart) it is freed there', async () => {
      const { old, gameId } = await rematch();
      // The memory store keeps no finished games: the store of the database answers with its copy
      const copia = structuredClone(old);
      delete gameState.games[old.id];
      store.findGame = jest.fn().mockResolvedValue(copia);
      const save = jest.spyOn(store, 'saveGame');

      await call(leaveGame, anna.id, { params: { gameId } });

      expect(store.findGame).toHaveBeenCalledWith(old.id);
      expect(copia.rigioca).toBeUndefined();
      expect(save.mock.calls.map(([g]) => g)).toContain(copia);
    });

    test('with other players in the game it stays, and nobody is told: the invitation goes on', async () => {
      const { gameId } = await rematch();
      await call(joinGame, bruno.id, { params: { gameId } });
      emitted.length = 0;

      await call(leaveGame, anna.id, { params: { gameId } });

      expect(gameState.games[gameId]).toBeDefined();
      expect(events('rigiocaScaduta')).toHaveLength(0);
    });

    test('a game that is not a rematch, left by its only player, tells nobody', async () => {
      const { gameId } = await call(createGame, dario.id, { body: { requiredCredits: 100, maxPlayers: 4, isPrivate: false } });
      await call(joinGame, dario.id, { params: { gameId } });
      emitted.length = 0;

      await call(leaveGame, dario.id, { params: { gameId } });

      expect(gameState.games[gameId]).toBeUndefined();
      expect(events('rigiocaScaduta')).toHaveLength(0);
    });
  });

  describe('when the invitation ends', () => {
    test('with only the creator in the new game, it is deleted and the invited are told', async () => {
      const old = await finishedGame();
      const { gameId } = await call(rematchGame, anna.id, { params: { gameId: old.id } });

      jest.advanceTimersByTime(INVITO_MS + 1);
      await Promise.resolve();

      expect(gameState.games[gameId]).toBeUndefined();
      expect(events('rigiocaScaduta').map((e) => e.room).sort()).toEqual([playerRoom(anna.id), playerRoom(bruno.id), playerRoom(carlo.id)].sort());
      expect(events('rigiocaScaduta')[0].data).toMatchObject({ gameId });
    });

    test('a timer that fires when the game has already started, or is gone, does nothing', async () => {
      const old = await finishedGame();
      const first = await call(rematchGame, anna.id, { params: { gameId: old.id } });
      await call(joinGame, bruno.id, { params: { gameId: first.gameId } });
      await call(startGame, anna.id, { params: { gameId: first.gameId } });

      jest.advanceTimersByTime(INVITO_MS + 1);
      await Promise.resolve();

      expect(gameState.games[first.gameId].status).toBe('playing');
      expect(events('rigiocaScaduta')).toHaveLength(0);

      // The same for a game that was deleted (the creator left it alone) before its timer
      finishGame(gameState.games[first.gameId], first.gameId, io, gameState);
      const second = await finishedGame([bruno, carlo, dario]);
      const again = await call(rematchGame, carlo.id, { params: { gameId: second.id } });
      await call(leaveGame, carlo.id, { params: { gameId: again.gameId } });
      expect(gameState.games[again.gameId]).toBeUndefined();
      // Leaving told the invited that it was cancelled; the timer, later, says nothing more
      emitted.length = 0;
      jest.advanceTimersByTime(INVITO_MS + 1);
      await Promise.resolve();
      expect(events('rigiocaScaduta')).toHaveLength(0);
    });

    test('when the finished game is no longer in memory (after a restart) its rematch is freed in the store', async () => {
      const old = await finishedGame();
      await call(rematchGame, anna.id, { params: { gameId: old.id } });
      // The memory store keeps no finished games: the store of the database answers with its copy
      const copia = structuredClone(old);
      delete gameState.games[old.id];
      store.findGame = jest.fn().mockResolvedValue(copia);
      const save = jest.spyOn(store, 'saveGame');

      jest.advanceTimersByTime(INVITO_MS + 1);
      await new Promise((resolve) => setImmediate(resolve));

      expect(store.findGame).toHaveBeenCalledWith(old.id);
      expect(copia.rigioca).toBeUndefined();
      expect(save.mock.calls.map(([g]) => g)).toContain(copia);
    });

    test('when the finished game is gone altogether the invitation still ends', async () => {
      const old = await finishedGame();
      const { gameId } = await call(rematchGame, anna.id, { params: { gameId: old.id } });
      delete gameState.games[old.id];
      await store.deleteGame(old.id);

      jest.advanceTimersByTime(INVITO_MS + 1);
      await new Promise((resolve) => setImmediate(resolve));

      expect(gameState.games[gameId]).toBeUndefined();
    });

    test('with other players in, the game stays: those who are in can start it', async () => {
      const old = await finishedGame();
      const { gameId } = await call(rematchGame, anna.id, { params: { gameId: old.id } });
      await call(joinGame, bruno.id, { params: { gameId } });

      jest.advanceTimersByTime(INVITO_MS + 1);
      await Promise.resolve();

      expect(gameState.games[gameId]).toBeDefined();
      expect(gameState.games[gameId].players.map((p) => p.id)).toEqual([anna.id, bruno.id]);
      await expect(call(joinGame, carlo.id, { params: { gameId } })).rejects.toMatchObject({ statusCode: 404 });
    });

    test('after a restart the invitations that are still valid get their timer again, and the ones that ended are closed', async () => {
      const old = await finishedGame();
      const { gameId } = await call(rematchGame, anna.id, { params: { gameId: old.id } });
      jest.clearAllTimers();

      riarmaInviti(gameState, io, () => store);
      jest.advanceTimersByTime(INVITO_MS + 1);
      await Promise.resolve();
      expect(gameState.games[gameId]).toBeUndefined();

      // A game with an invitation that ended while the server was off is closed at once
      const second = await finishedGame([bruno, carlo, dario]);
      const again = await call(rematchGame, bruno.id, { params: { gameId: second.id } });
      jest.clearAllTimers();
      jest.setSystemTime(new Date('2026-12-04T12:00:00Z'));
      riarmaInviti(gameState, io, () => store);
      await Promise.resolve();
      expect(gameState.games[again.gameId]).toBeUndefined();
    });
  });
});
