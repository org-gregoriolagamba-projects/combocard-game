import gameReducer, {
  clearJollyInCorso,
  createGame,
  declareJolly,
  fetchLobby,
  drawCard,
  joinGame,
  joinGameByCode,
  playJolly,
  setGame,
  startRematch,
  setJollyInCorso,
  setTurno,
  setPausa,
  pausaPartita,
  riprendiPartita,
} from '../../store/slices/gameSlice';
import * as gameService from '../../services/gameService';
import { logout } from '../../store/slices/playerSlice';
import { createTestStore, mockGameState } from '../test-utils';

vi.mock('../../services/gameService');

const hold = (overrides = {}) => ({ playerId: 'anna', name: 'Anna', tipo: 'tris', scadenza: 1_000_000, ...overrides });
const withGame = (jollyInCorso = null) => ({
  ...mockGameState,
  game: { ...mockGameState.game, jollyInCorso },
});

describe('the pause for the jolly choice in the game state', () => {
  test('setJollyInCorso keeps who is choosing with the game', () => {
    const state = gameReducer(withGame(), setJollyInCorso(hold()));

    expect(state.game.jollyInCorso).toEqual(hold());
  });

  test('without a game there is nothing to change and nothing breaks', () => {
    const state = gameReducer({ ...mockGameState, game: null }, setJollyInCorso(hold()));

    expect(state.game).toBeNull();
  });

  test('clearJollyInCorso without a player ends any pause', () => {
    const state = gameReducer(withGame(hold()), clearJollyInCorso());

    expect(state.game.jollyInCorso).toBeNull();
  });

  test('with a player it ends only that player\'s pause: an old message cannot end another one', () => {
    const state = gameReducer(withGame(hold({ playerId: 'carlo' })), clearJollyInCorso('anna'));

    expect(state.game.jollyInCorso).toEqual(hold({ playerId: 'carlo' }));
  });

  test('declaring the jolly stores the pause the server answers with', async () => {
    gameService.startJollyChoice.mockResolvedValue({ success: true, jollyInCorso: hold() });
    const store = createTestStore({ game: withGame() });

    await store.dispatch(declareJolly({ gameId: 'game-456', tipo: 'tris' }));

    expect(gameService.startJollyChoice).toHaveBeenCalledWith('game-456', 'tris');
    expect(store.getState().game.game.jollyInCorso).toEqual(hold());
  });

  test('a refused declaration changes nothing and carries the reason', async () => {
    gameService.startJollyChoice.mockRejectedValue(new Error('Un altro giocatore sta scegliendo il Jolly'));
    const store = createTestStore({ game: withGame() });

    const result = await store.dispatch(declareJolly({ gameId: 'game-456', tipo: 'tris' }));

    expect(result.payload).toBe('Un altro giocatore sta scegliendo il Jolly');
    expect(store.getState().game.game.jollyInCorso).toBeNull();
  });

  test('using the jolly ends the pause', async () => {
    gameService.useJolly.mockResolvedValue({ convertedTo: { valore: 'Sei', seme: 'Denari' } });
    const store = createTestStore({ game: withGame(hold()) });

    await store.dispatch(playJolly({ gameId: 'game-456', row: 0, col: 0, tipo: 'tris' }));

    expect(store.getState().game.game.jollyInCorso).toBeNull();
  });
});

describe('the turn of the draws in the game state', () => {
  const turno = { playerId: 'anna', attesaIn: 8_000, scadenzaIn: 60_000, sospeso: false };

  beforeEach(() => vi.useFakeTimers({ now: new Date('2026-01-01T10:00:00Z') }));
  afterEach(() => vi.useRealTimers());

  test('a game that arrives with a turn remembers when it arrived, to count the time left', () => {
    const state = gameReducer(withGame(), setGame({ ...mockGameState.game, turno }));

    expect(state.game.turno).toMatchObject({ ...turno, ricevutoA: Date.now() });
  });

  test('a game with no turn (the classic mode) keeps none', () => {
    const state = gameReducer(withGame(), setGame({ ...mockGameState.game, turno: null }));

    expect(state.game.turno).toBeNull();
  });

  test('setTurno puts the new turn in the game, with the moment it arrived', () => {
    const state = gameReducer(withGame(), setTurno(turno));

    expect(state.game.turno).toMatchObject({ ...turno, ricevutoA: Date.now() });
  });

  test('without a game there is nothing to change and nothing breaks', () => {
    const state = gameReducer({ ...mockGameState, game: null }, setTurno(turno));

    expect(state.game).toBeNull();
  });
});

describe('the wait after a draw, from the settings of the game', () => {
  const carta = { valore: 'Re', seme: 'Coppe' };
  const withSettings = (settings, extra = {}) => ({
    ...mockGameState,
    game: { ...mockGameState.game, settings },
    ...extra,
  });

  test.each([12, 5])('after a draw the wait starts from the %i seconds of the game, not from a fixed number', async (seconds) => {
    gameService.drawCard.mockResolvedValue({ carta });
    const store = createTestStore({ game: withSettings({ drawCooldownSeconds: seconds }) });

    await store.dispatch(drawCard({ gameId: 'game-456' }));

    expect(store.getState().game.drawCooldown).toBe(seconds);
    expect(store.getState().game.ultimaCartaEstratta).toEqual(carta);
  });

  test('a game without settings gives no wait of its own: no number is invented', async () => {
    gameService.drawCard.mockResolvedValue({ carta });
    const store = createTestStore({ game: withSettings(undefined) });

    await store.dispatch(drawCard({ gameId: 'game-456' }));

    expect(store.getState().game.drawCooldown).toBe(0);
  });

  test('a 429 with the seconds left starts the wait from them, and the message is the one of the error', async () => {
    const tooSoon = Object.assign(new Error("Attendi 4 secondi prima di estrarre un'altra carta"), { status: 429, retryAfter: 4 });
    gameService.drawCard.mockRejectedValue(tooSoon);
    const store = createTestStore({ game: withSettings({ drawCooldownSeconds: 8 }, { drawCooldown: 0 }) });

    const result = await store.dispatch(drawCard({ gameId: 'game-456' }));

    expect(result.payload).toBe("Attendi 4 secondi prima di estrarre un'altra carta");
    expect(store.getState().game.drawCooldown).toBe(4);
  });

  test('a refusal without the seconds leaves the wait as it was: the time is not invented', async () => {
    gameService.drawCard.mockRejectedValue(Object.assign(new Error('Le carte sono finite'), { status: 400 }));
    const store = createTestStore({ game: withSettings({ drawCooldownSeconds: 8 }, { drawCooldown: 2 }) });

    await store.dispatch(drawCard({ gameId: 'game-456' }));

    expect(store.getState().game.drawCooldown).toBe(2);
  });

  describe('logout', () => {
    test('clears the game, so the next player in the same browser starts with none (fulfilled or rejected)', () => {
      const dentro = gameReducer(undefined, setGame({ id: 'g1', status: 'playing', players: [] }));
      const conId = { ...dentro, currentGameId: 'g1' };

      expect(gameReducer(conId, logout.fulfilled())).toEqual(gameReducer(undefined, { type: 'x' }));
      expect(gameReducer(conId, logout.rejected())).toEqual(gameReducer(undefined, { type: 'x' }));
    });
  });

  describe('entering another game: nothing of the one before stays', () => {
    const dopo = { currentGameId: 'vecchia', game: { id: 'vecchia', status: 'finished', carteRimaste: 0 }, ultimaCartaEstratta: { valore: 'Tre', seme: 'Denari' }, jollyMode: 'tris' };
    const prima = () => ({ ...gameReducer(undefined, { type: 'x' }), ...dopo });

    test('joining by id: the new game and its player, and no card, no Jolly and no game of before', () => {
      const stato = gameReducer(prima(), joinGame.fulfilled({ gameId: 'nuova', player: { id: 'p1', cartella: [] } }, 'r', { gameId: 'nuova' }));

      expect(stato).toMatchObject({ currentGameId: 'nuova', currentPlayer: { id: 'p1' }, game: null, ultimaCartaEstratta: null, jollyMode: null });
    });

    test('joining by code: the same', () => {
      const stato = gameReducer(prima(), joinGameByCode.fulfilled({ gameId: 'nuova' }, 'r', { code: 'AB-123-CD' }));

      expect(stato).toMatchObject({ currentGameId: 'nuova', game: null, ultimaCartaEstratta: null, jollyMode: null });
    });

    test('creating one, or asking for a rematch: the new game, and no card and no Jolly of before', () => {
      const nuova = { id: 'nuova', status: 'waiting', players: [] };
      for (const azione of [createGame.fulfilled({ gameId: 'nuova', game: nuova }, 'r', {}), startRematch.fulfilled({ gameId: 'nuova', game: nuova }, 'r', { gameId: 'vecchia' })]) {
        const stato = gameReducer(prima(), azione);

        expect(stato).toMatchObject({ currentGameId: 'nuova', game: { id: 'nuova' }, ultimaCartaEstratta: null, jollyMode: null });
      }
    });
  });
});

describe('the list of the games of the hall remembers when it was refreshed', () => {
  test('a list that arrives is stamped with the time', () => {
    const prima = Date.now();
    const state = gameReducer(undefined, fetchLobby.fulfilled([{ id: 'g1' }]));

    expect(state.lobbyAggiornataIl).toBeGreaterThanOrEqual(prima);
    expect(state.lobbies).toEqual([{ id: 'g1' }]);
  });

  test('a refresh that fails keeps the old list and the old time: the screen can say it is old', () => {
    const buono = gameReducer(undefined, fetchLobby.fulfilled([{ id: 'g1' }]));
    const dopo = gameReducer(buono, fetchLobby.rejected(null, 'x', undefined, 'rete'));

    expect(dopo.lobbies).toEqual([{ id: 'g1' }]);
    expect(dopo.lobbyAggiornataIl).toBe(buono.lobbyAggiornataIl);
  });
});

describe('the pause of the creator in the game state', () => {
  test('setPausa keeps who paused and since when with the game, and null takes it away', () => {
    const inPausa = gameReducer(mockGameState, setPausa({ da: 123, di: 'anna' }));
    expect(inPausa.game.pausa).toEqual({ da: 123, di: 'anna' });

    expect(gameReducer(inPausa, setPausa(null)).game.pausa).toBeNull();
  });

  test('without a game it does nothing and does not break', () => {
    const vuoto = gameReducer(undefined, setPausa({ da: 1, di: 'anna' }));

    expect(vuoto.game).toBeNull();
  });

  test('an answer that arrives when there is no game any more changes nothing', async () => {
    gameService.pausaPartita.mockResolvedValue({ pausa: { da: 5, di: 'anna' } });
    gameService.riprendiPartita.mockResolvedValue({ pausa: null });
    const store = createTestStore({});

    await store.dispatch(pausaPartita({ gameId: 'g1' }));
    await store.dispatch(riprendiPartita({ gameId: 'g1' }));

    expect(store.getState().game.game).toBeNull();
  });

  test('an answer of the server with no pause in it is a game that is not paused', async () => {
    gameService.pausaPartita.mockResolvedValue({});
    const store = createTestStore({ game: { ...mockGameState, game: { ...mockGameState.game, pausa: { da: 1, di: 'anna' } } } });

    await store.dispatch(pausaPartita({ gameId: 'g1' }));

    expect(store.getState().game.game.pausa).toBeNull();
  });

  test('pausaPartita asks the server and keeps the pause it answers', async () => {
    gameService.pausaPartita.mockResolvedValue({ pausa: { da: 5, di: 'anna' } });
    const store = createTestStore({ game: mockGameState });

    await store.dispatch(pausaPartita({ gameId: 'g1' }));

    expect(gameService.pausaPartita).toHaveBeenCalledWith('g1');
    expect(store.getState().game.game.pausa).toEqual({ da: 5, di: 'anna' });
  });

  test('riprendiPartita asks the server and takes the pause away', async () => {
    gameService.riprendiPartita.mockResolvedValue({ pausa: null });
    const store = createTestStore({ game: { ...mockGameState, game: { ...mockGameState.game, pausa: { da: 5, di: 'anna' } } } });

    await store.dispatch(riprendiPartita({ gameId: 'g1' }));

    expect(gameService.riprendiPartita).toHaveBeenCalledWith('g1');
    expect(store.getState().game.game.pausa).toBeNull();
  });

  test('when the server refuses, the pause stays as it was and the reason is the payload', async () => {
    gameService.pausaPartita.mockRejectedValue(new Error('La partita è già in pausa'));
    const store = createTestStore({ game: mockGameState });

    const risposta = await store.dispatch(pausaPartita({ gameId: 'g1' }));

    expect(risposta.payload).toBe('La partita è già in pausa');
    expect(store.getState().game.game.pausa ?? null).toBeNull();
  });

  test('a refusal to resume keeps the pause', async () => {
    gameService.riprendiPartita.mockRejectedValue(new Error('Solo il creatore può riprendere la partita'));
    const store = createTestStore({ game: { ...mockGameState, game: { ...mockGameState.game, pausa: { da: 5, di: 'anna' } } } });

    const risposta = await store.dispatch(riprendiPartita({ gameId: 'g1' }));

    expect(risposta.payload).toBe('Solo il creatore può riprendere la partita');
    expect(store.getState().game.game.pausa).toEqual({ da: 5, di: 'anna' });
  });
});
