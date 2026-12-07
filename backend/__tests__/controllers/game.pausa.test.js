/**
 * The pause of the creator
 *
 * The creator can stop the game (to explain the rules in the first games) and take it up again when they want. While it is
 * paused no card comes out, the times of the turns and the wait between the cards stand still (no yellow cards), and nobody
 * declares the jolly. It has no limit of time; it ends when the creator takes it up, leaves the game, or has not been
 * connected for five minutes. It survives a restart of the server.
 */

import { jest } from '@jest/globals';
import {
  createGame,
  joinGame,
  startGame,
  drawCard,
  leaveGame,
  startJollyChoice,
  useJolly,
  pausaPartita,
  riprendiPartita,
} from '../../src/controllers/game.controller.js';
import { riarmaTurni } from '../../src/services/estrazione.service.js';
import { riarmaPause, finePausa, fermaPause } from '../../src/services/pausa.service.js';
import { gameViewFor } from '../../src/services/game.service.js';
import { registerPlayer, takeCredits, acceptRules } from '../../src/services/player.service.js';
import { createMemoryStore } from '../../src/db/store.js';
import config from '../../src/config/index.js';

const COOLDOWN = config.drawCooldownSeconds * 1000;
const TURNO = config.drawTurnSeconds * 1000;
const CINQUE_MINUTI = 5 * 60 * 1000;

describe('the pause of the creator', () => {
  let gameState;
  let players;
  let emitted;
  let online;
  let io;
  const store = createMemoryStore();

  const call = (handler, playerId, { params = {}, body = {} } = {}) =>
    new Promise((resolve, reject) => {
      const res = {
        status: () => res,
        json: (payload) => {
          resolve(JSON.parse(JSON.stringify(payload.data)));
          return res;
        },
      };
      handler({ params, body, gameState, io, store, auth: { playerId, role: 'player' } }, res, reject);
    });

  const eventsNamed = (event) => emitted.filter((e) => e.event === event).map((e) => e.payload);
  const avanza = (ms) => jest.advanceTimersByTimeAsync(ms);

  const newGame = async (names, body = { estrazione: 'tutti' }) => {
    players = names.map((n) => {
      const p = registerPlayer(gameState, n);
      acceptRules(gameState, p.id);
      takeCredits(gameState, p.id, 500);
      online.add(p.id);
      return p;
    });
    const { gameId } = await call(createGame, players[0].id, { body: { requiredCredits: 100, maxPlayers: 10, ...body } });
    for (const p of players) await call(joinGame, p.id, { params: { gameId } });
    await call(startGame, players[0].id, { params: { gameId } });
    const game = gameState.games[gameId];
    // Sheets with cards that are not in the deck: nothing is covered and the game never ends by chance
    for (const p of game.players) {
      p.cartella = p.cartella.map((row) => row.map(() => ({ valore: 'Nessuno', seme: 'Nessuno', emoji: '', valoreNum: 0 })));
    }
    return { gameId, game };
  };

  const pausa = (gameId, id = players[0].id) => call(pausaPartita, id, { params: { gameId } });
  const riprendi = (gameId, id = players[0].id) => call(riprendiPartita, id, { params: { gameId } });
  const draw = (id, gameId) => call(drawCard, id, { params: { gameId } });

  beforeEach(() => {
    jest.useFakeTimers({ now: new Date('2026-01-01T10:00:00Z') });
    gameState = { games: {}, players: {} };
    emitted = [];
    online = new Set();
    const room = (name) => ({ emit: (event, payload) => emitted.push({ room: name, event, payload }) });
    io = {
      to: room,
      in: () => ({ socketsJoin: () => {}, socketsLeave: () => {} }),
      sockets: { adapter: { rooms: { get: (name) => (online.has(name.replace(/^player:/, '')) ? new Set(['s']) : undefined) } } },
    };
  });

  afterEach(() => {
    fermaPause();
    jest.useRealTimers();
  });

  describe('who can pause and when', () => {
    test('the creator pauses, everybody in the game is told, and the game remembers who and since when', async () => {
      const { gameId, game } = await newGame(['Anna', 'Carlo']);

      await pausa(gameId);

      expect(game.pausa).toMatchObject({ di: players[0].id, da: Date.now() });
      expect(eventsNamed('partitaInPausa')).toEqual([{ gameId, di: players[0].id, nome: 'Anna' }]);
      expect(emitted.find((e) => e.event === 'partitaInPausa').room).toBe(gameId);
    });

    test('only the creator: another player is refused', async () => {
      const { gameId, game } = await newGame(['Anna', 'Carlo']);

      await expect(pausa(gameId, players[1].id)).rejects.toMatchObject({ statusCode: 403 });
      expect(game.pausa ?? null).toBeNull();
    });

    test('a game that is not in progress cannot be paused', async () => {
      players = ['Anna', 'Carlo'].map((n) => {
        const p = registerPlayer(gameState, n);
        acceptRules(gameState, p.id);
        takeCredits(gameState, p.id, 500);
        return p;
      });
      const { gameId } = await call(createGame, players[0].id, { body: { requiredCredits: 100, maxPlayers: 4 } });
      await call(joinGame, players[0].id, { params: { gameId } });

      await expect(pausa(gameId)).rejects.toMatchObject({ statusCode: 400 });
    });

    test('a game that does not exist is a 404', async () => {
      await newGame(['Anna', 'Carlo']);

      await expect(pausa('nessuna')).rejects.toMatchObject({ statusCode: 404 });
    });

    test('pausing twice is a 409, and the first pause stays', async () => {
      const { gameId, game } = await newGame(['Anna', 'Carlo']);
      await pausa(gameId);
      const prima = game.pausa.da;
      await avanza(1000);

      await expect(pausa(gameId)).rejects.toMatchObject({ statusCode: 409 });
      expect(game.pausa.da).toBe(prima);
    });

    test('while a player is choosing the jolly the pause waits (409)', async () => {
      const { gameId, game } = await newGame(['Anna', 'Carlo']);
      game.players[1].cartella[0][0] = { valore: 'Asso', seme: 'Denari', emoji: '', valoreNum: 1 };
      game.players[1].cartella[0][1] = { valore: 'Asso', seme: 'Coppe', emoji: '', valoreNum: 1 };
      game.players[1].coperte[0][0] = true;
      game.players[1].coperte[0][1] = true;
      await call(startJollyChoice, players[1].id, { params: { gameId }, body: { tipo: 'tris' } });

      await expect(pausa(gameId)).rejects.toMatchObject({ statusCode: 409 });
    });

    test('taking up a game that does not exist is a 404', async () => {
      await newGame(['Anna', 'Carlo']);

      await expect(riprendi('nessuna')).rejects.toMatchObject({ statusCode: 404 });
    });

    test('taking it up: only the creator, and only when there is a pause', async () => {
      const { gameId, game } = await newGame(['Anna', 'Carlo']);

      await expect(riprendi(gameId)).rejects.toMatchObject({ statusCode: 409 });
      await pausa(gameId);
      await expect(riprendi(gameId, players[1].id)).rejects.toMatchObject({ statusCode: 403 });
      await riprendi(gameId);

      expect(game.pausa).toBeNull();
      expect(eventsNamed('partitaRiprende')).toEqual([{ gameId, motivo: 'creatore' }]);
    });
  });

  describe('what stands still', () => {
    test('by turns nobody draws, not even the one on turn', async () => {
      const { gameId, game } = await newGame(['Anna', 'Carlo']);
      await avanza(COOLDOWN);
      await pausa(gameId);

      await expect(draw(game.turno.playerId, gameId)).rejects.toMatchObject({ statusCode: 409 });
      expect(game.carteEstratte).toHaveLength(0);
    });

    test('in the classic mode the creator does not draw either', async () => {
      const { gameId } = await newGame(['Anna', 'Carlo'], {});
      await avanza(COOLDOWN);
      await pausa(gameId);

      await expect(draw(players[0].id, gameId)).rejects.toMatchObject({ statusCode: 409 });
    });

    test('the time of the turn stops: ten minutes of pause do not make a card come out by itself, nor a yellow card', async () => {
      const { gameId, game } = await newGame(['Anna', 'Carlo']);
      const diTurno = game.turno.playerId;
      await avanza(TURNO / 2);
      await pausa(gameId);

      await avanza(10 * 60 * 1000);

      expect(game.carteEstratte).toHaveLength(0);
      expect(game.players.find((p) => p.id === diTurno).ammonizioni ?? 0).toBe(0);
      expect(game.turno.sospesoDa).toBe(game.pausa.da);
    });

    test('taken up, the player has the time he had left: the deadline moves by the length of the pause', async () => {
      const { gameId, game } = await newGame(['Anna', 'Carlo']);
      const diTurno = game.turno.playerId;
      await avanza(TURNO / 2);
      const restava = game.turno.scadenza - Date.now();
      await pausa(gameId);
      await avanza(10 * 60 * 1000);

      await riprendi(gameId);

      expect(game.turno.sospesoDa).toBeNull();
      expect(game.turno.scadenza - Date.now()).toBe(restava);
      // The time that was left runs again: the card comes out by itself, with the yellow card (this rhythm has them)
      await avanza(restava + 100);
      expect(game.carteEstratte).toHaveLength(1);
      expect(game.players.find((p) => p.id === diTurno).ammonizioni).toBe(1);
    });

    test('the turn event says the turn is suspended, and when it is taken up it says it is not', async () => {
      const { gameId } = await newGame(['Anna', 'Carlo']);
      await pausa(gameId);
      expect(eventsNamed('turnoEstrazione').at(-1)).toMatchObject({ sospeso: true });

      await riprendi(gameId);

      expect(eventsNamed('turnoEstrazione').at(-1)).toMatchObject({ sospeso: false });
    });

    test('in the classic mode the wait between two cards is kept: the pause does not eat it', async () => {
      const { gameId, game } = await newGame(['Anna', 'Carlo'], {});
      await avanza(COOLDOWN);
      await draw(players[0].id, gameId);
      await avanza(COOLDOWN / 2);
      const restava = game.attesaFino - Date.now();
      await pausa(gameId);
      await avanza(10 * 60 * 1000);

      await riprendi(gameId);

      expect(game.attesaFino - Date.now()).toBe(restava);
      await expect(draw(players[0].id, gameId)).rejects.toMatchObject({ statusCode: 429 });
      await avanza(restava + 10);
      await expect(draw(players[0].id, gameId)).resolves.toBeDefined();
    });

    test('the jolly cannot be declared during the pause', async () => {
      const { gameId, game } = await newGame(['Anna', 'Carlo']);
      game.players[1].cartella[0][0] = { valore: 'Asso', seme: 'Denari', emoji: '', valoreNum: 1 };
      game.players[1].cartella[0][1] = { valore: 'Asso', seme: 'Coppe', emoji: '', valoreNum: 1 };
      game.players[1].coperte[0][0] = true;
      game.players[1].coperte[0][1] = true;
      await pausa(gameId);

      await expect(call(startJollyChoice, players[1].id, { params: { gameId }, body: { tipo: 'tris' } })).rejects.toMatchObject({ statusCode: 409 });
    });
  });

  describe('the jolly in the other ways in', () => {
    test('using the jolly directly is refused during the pause too', async () => {
      const { gameId } = await newGame(['Anna', 'Carlo']);
      await pausa(gameId);

      await expect(
        call(useJolly, players[1].id, { params: { gameId }, body: { tipo: 'tris', row: 0, col: 0 } }),
      ).rejects.toMatchObject({ statusCode: 409 });
    });
  });

  describe('a game that has not drawn yet', () => {
    test('in the classic mode, paused and taken up before the first card, there is no wait to move', async () => {
      const { gameId, game } = await newGame(['Anna', 'Carlo'], {});
      expect(game.attesaFino ?? null).toBeNull();
      await pausa(gameId);
      await avanza(60 * 1000);

      await riprendi(gameId);

      expect(game.pausa).toBeNull();
      expect(game.attesaFino ?? null).toBeNull();
    });
  });

  describe('how it ends', () => {
    test('when the creator leaves the game the pause is over at once, and the game goes on with who is left', async () => {
      const { gameId, game } = await newGame(['Anna', 'Carlo', 'Dora']);
      await pausa(gameId);

      await call(leaveGame, players[0].id, { params: { gameId } });

      expect(game.pausa).toBeNull();
      expect(eventsNamed('partitaRiprende').at(-1)).toEqual({ gameId, motivo: 'uscito' });
      expect(game.turno.sospesoDa).toBeNull();
    });

    test('another player who leaves does not end it', async () => {
      const { gameId, game } = await newGame(['Anna', 'Carlo', 'Dora']);
      await pausa(gameId);

      await call(leaveGame, players[2].id, { params: { gameId } });

      expect(game.pausa).not.toBeNull();
    });

    test('if the player on turn leaves during the pause, the new turn is suspended too: no timer runs', async () => {
      const { gameId, game } = await newGame(['Anna', 'Carlo', 'Dora']);
      await pausa(gameId);
      const diTurno = game.turno.playerId === players[0].id ? players[1].id : game.turno.playerId;
      game.turno.playerId = diTurno;

      await call(leaveGame, diTurno, { params: { gameId } });
      await avanza(10 * 60 * 1000);

      expect(game.carteEstratte).toHaveLength(0);
      expect(game.turno.sospesoDa).not.toBeNull();
    });

    test('the creator who is not connected for five minutes: the game goes on by itself', async () => {
      const { gameId, game } = await newGame(['Anna', 'Carlo']);
      await pausa(gameId);
      online.delete(players[0].id);

      await avanza(CINQUE_MINUTI - 60 * 1000);
      expect(game.pausa).not.toBeNull();
      await avanza(2 * 60 * 1000);

      expect(game.pausa).toBeNull();
      expect(eventsNamed('partitaRiprende').at(-1)).toEqual({ gameId, motivo: 'assente' });
    });

    test('the creator who comes back in time keeps the pause, and the five minutes start again at the next absence', async () => {
      const { gameId, game } = await newGame(['Anna', 'Carlo']);
      await pausa(gameId);
      online.delete(players[0].id);
      await avanza(4 * 60 * 1000);
      online.add(players[0].id);
      await avanza(60 * 1000);
      online.delete(players[0].id);

      await avanza(4 * 60 * 1000);

      expect(game.pausa).not.toBeNull();
    });

    test('a game that ends during the pause stops the watch of the creator: nothing is resumed afterwards', async () => {
      const { gameId, game } = await newGame(['Anna', 'Carlo']);
      await pausa(gameId);
      game.status = 'finished';

      await avanza(30 * 1000);

      expect(jest.getTimerCount()).toBe(0);
      expect(eventsNamed('partitaRiprende')).toHaveLength(0);
    });

    test('ending a pause twice (the creator and the five minutes at the same moment) ends it once', async () => {
      const { gameId, game } = await newGame(['Anna', 'Carlo']);
      await pausa(gameId);
      const ctx = { io, gameState, getStore: () => store };

      await finePausa(game, gameId, ctx, 'creatore');
      await finePausa(game, gameId, ctx, 'assente');

      expect(eventsNamed('partitaRiprende')).toEqual([{ gameId, motivo: 'creatore' }]);
    });

    test('if the end of an absence cannot be announced the error is logged and the watch goes on', async () => {
      const { gameId, game } = await newGame(['Anna', 'Carlo']);
      await pausa(gameId);
      online.delete(players[0].id);
      const errore = jest.spyOn(console, 'error').mockImplementation(() => {});
      const to = io.to;
      io.to = () => ({ emit: (evento) => { if (evento === 'partitaRiprende') throw new Error('rete'); } });

      await avanza(CINQUE_MINUTI + 30 * 1000);

      expect(errore).toHaveBeenCalledWith(expect.stringContaining('Could not end the pause'));
      errore.mockRestore();
      io.to = to;
      expect(game.pausa ?? null).toBeNull();
    });

    test('a creator who stays connected can keep the pause for an hour', async () => {
      const { gameId, game } = await newGame(['Anna', 'Carlo']);
      await pausa(gameId);

      await avanza(60 * 60 * 1000);

      expect(game.pausa).not.toBeNull();
      expect(game.carteEstratte).toHaveLength(0);
    });
  });

  describe('what the others see and what is saved', () => {
    test('the view of the game carries who paused and since when, but not the absence of the creator', async () => {
      const { gameId, game } = await newGame(['Anna', 'Carlo']);
      await pausa(gameId);
      online.delete(players[0].id);
      await avanza(60 * 1000);

      const vista = gameViewFor(game, players[1].id);

      expect(vista.pausa).toEqual({ da: game.pausa.da, di: players[0].id });
      expect(vista.turno.sospeso).toBe(true);
    });

    test('a game that is not paused says so', async () => {
      const { game } = await newGame(['Anna', 'Carlo']);

      expect(gameViewFor(game, players[1].id).pausa).toBeNull();
    });

    test('the pause is saved with the game, and so is the end of it', async () => {
      const salvati = [];
      const spia = jest.spyOn(store, 'saveGame').mockImplementation(async (game) => {
        salvati.push(JSON.parse(JSON.stringify(game)));
      });
      const { gameId } = await newGame(['Anna', 'Carlo']);
      salvati.length = 0;

      await pausa(gameId);
      expect(salvati.at(-1).pausa).toMatchObject({ di: players[0].id });

      await riprendi(gameId);
      expect(salvati.at(-1).pausa).toBeNull();
      spia.mockRestore();
    });

    test('after a restart a game that is no longer in progress is not watched', async () => {
      const { game } = await newGame(['Anna', 'Carlo']);
      game.pausa = { da: Date.now(), di: players[0].id, assenteDal: null };
      game.status = 'finished';
      const prima = jest.getTimerCount();

      riarmaPause(gameState, io, () => store);

      expect(jest.getTimerCount()).toBe(prima);
    });

    test('after a restart the game is still paused: the turn is not armed, and the absence of the creator is watched again', async () => {
      const { gameId, game } = await newGame(['Anna', 'Carlo']);
      await pausa(gameId);
      const riavviato = { ...gameState };

      riarmaTurni(riavviato, io, () => store);
      riarmaPause(riavviato, io, () => store);
      await avanza(10 * 60 * 1000);

      expect(game.pausa).not.toBeNull();
      expect(game.carteEstratte).toHaveLength(0);
      expect(game.turno.sospesoDa).toBe(game.pausa.da);

      // The creator is not there after the restart: five minutes and it goes on
      online.delete(players[0].id);
      await avanza(CINQUE_MINUTI + 30 * 1000);
      expect(game.pausa).toBeNull();
      expect(gameId).toBeDefined();
    });
  });
});
