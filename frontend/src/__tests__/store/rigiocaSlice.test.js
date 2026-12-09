import { configureStore } from '@reduxjs/toolkit';
import rigiocaReducer, { addInvito, removeInvito, clearInviti, fetchInviti, invitoScaduto, ignoraInvito } from '../../store/slices/rigiocaSlice';
import gameReducer from '../../store/slices/gameSlice';
import uiReducer from '../../store/slices/uiSlice';
import * as gameService from '../../services/gameService';
import { logout } from '../../store/slices/playerSlice';

vi.mock('../../services/gameService');

const store = () => configureStore({ reducer: { rigioca: rigiocaReducer } });
const invito = (extra = {}) => ({ gameId: 'g2', daGameId: 'g1', creatore: 'Anna', maxPlayers: 4, requiredCredits: 150, scadenzaIn: 600000, ...extra });

describe('rigiocaSlice: the invitations to a rematch', () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: new Date('2026-12-04T10:00:00Z'), toFake: ['Date'] });
  });
  afterEach(() => vi.useRealTimers());

  test('starts with none', () => {
    expect(store().getState().rigioca.inviti).toEqual([]);
  });

  test('an invitation that arrives is kept with the moment it ends, from the time left that the server says', () => {
    const s = store();

    s.dispatch(addInvito(invito()));

    expect(s.getState().rigioca.inviti).toEqual([
      { gameId: 'g2', daGameId: 'g1', creatore: 'Anna', maxPlayers: 4, requiredCredits: 150, scade: Date.now() + 600000 },
    ]);
  });

  test('the same game twice is one invitation, with the newer data', () => {
    const s = store();
    s.dispatch(addInvito(invito({ creatore: 'Anna' })));

    s.dispatch(addInvito(invito({ creatore: 'Anna Maria', scadenzaIn: 300000 })));

    expect(s.getState().rigioca.inviti).toHaveLength(1);
    expect(s.getState().rigioca.inviti[0]).toMatchObject({ creatore: 'Anna Maria', scade: Date.now() + 300000 });
  });

  test('removeInvito takes one away by the id of the game, and clearInviti all', () => {
    const s = store();
    s.dispatch(addInvito(invito()));
    s.dispatch(addInvito(invito({ gameId: 'g4', daGameId: 'g3' })));

    s.dispatch(removeInvito('g2'));
    expect(s.getState().rigioca.inviti.map((i) => i.gameId)).toEqual(['g4']);

    s.dispatch(clearInviti());
    expect(s.getState().rigioca.inviti).toEqual([]);
  });

  test('fetchInviti replaces them with what the server says now', async () => {
    gameService.getRematchInvites.mockResolvedValue([invito(), invito({ gameId: 'g4', daGameId: 'g3', scadenzaIn: 120000 })]);
    const s = store();
    s.dispatch(addInvito(invito({ gameId: 'vecchio' })));

    await s.dispatch(fetchInviti());

    expect(s.getState().rigioca.inviti.map((i) => i.gameId)).toEqual(['g2', 'g4']);
    expect(s.getState().rigioca.inviti[1].scade).toBe(Date.now() + 120000);
  });

  test('an answer that is not a list counts as none', async () => {
    gameService.getRematchInvites.mockResolvedValue(undefined);
    const s = store();
    s.dispatch(addInvito(invito()));

    await s.dispatch(fetchInviti());

    expect(s.getState().rigioca.inviti).toEqual([]);
  });

  test('if the server cannot be read the invitations that were known stay, and nothing throws', async () => {
    gameService.getRematchInvites.mockRejectedValue(new Error('giù'));
    const s = store();
    s.dispatch(addInvito(invito()));

    await s.dispatch(fetchInviti());

    expect(s.getState().rigioca.inviti.map((i) => i.gameId)).toEqual(['g2']);
  });

  test('logout throws away the invitations: the next player in the same browser must not see them', () => {
    const s = store();
    s.dispatch(addInvito(invito()));

    s.dispatch(logout.fulfilled());
    expect(s.getState().rigioca.inviti).toEqual([]);

    s.dispatch(addInvito(invito()));
    s.dispatch(logout.rejected());
    expect(s.getState().rigioca.inviti).toEqual([]);
  });
});

describe('rigiocaSlice: giving an invitation up (Ignora)', () => {
  test('the invitation goes away at once, and the server is told', async () => {
    gameService.declineRematch.mockResolvedValue({ success: true });
    const s = configureStore({ reducer: { rigioca: rigiocaReducer }, preloadedState: { rigioca: { inviti: [{ gameId: 'g2' }, { gameId: 'g3' }] } } });

    const fatto = s.dispatch(ignoraInvito('g2'));

    expect(s.getState().rigioca.inviti).toEqual([{ gameId: 'g3' }]);
    await fatto;
    expect(gameService.declineRematch).toHaveBeenCalledWith('g2');
  });

  test('a server that cannot be told changes nothing: the invitation stays away and nothing throws', async () => {
    gameService.declineRematch.mockRejectedValue(new Error('offline'));
    const s = configureStore({ reducer: { rigioca: rigiocaReducer }, preloadedState: { rigioca: { inviti: [{ gameId: 'g2' }] } } });

    await expect(s.dispatch(ignoraInvito('g2'))).resolves.toBeUndefined();

    expect(s.getState().rigioca.inviti).toEqual([]);
  });
});

describe('rigiocaSlice: when an invitation ends (the event rigiocaScaduta)', () => {
  const completo = (game = {}, ui = {}) =>
    configureStore({
      reducer: { rigioca: rigiocaReducer, game: gameReducer, ui: uiReducer },
      preloadedState: {
        rigioca: { inviti: [] },
        game: { ...gameReducer(undefined, { type: 'x' }), ...game },
        ui: { ...uiReducer(undefined, { type: 'x' }), ...ui },
      },
    });
  const messaggi = (s) => s.getState().ui.toasts.map((t) => t.message);

  test('the finished game on the screen forgets its rematch: the end screen offers "Rigioca" again', () => {
    const s = completo({ currentGameId: 'g1', game: { id: 'g1', status: 'finished', rigioca: { gameId: 'g2' } } }, { currentScreen: 'game' });

    s.dispatch(invitoScaduto({ gameId: 'g2' }));

    expect(s.getState().game.game.rigioca).toBeUndefined();
    expect(s.getState().ui.currentScreen).toBe('game');
  });

  test('the rematch of another game stays', () => {
    const s = completo({ currentGameId: 'g1', game: { id: 'g1', status: 'finished', rigioca: { gameId: 'g9' } } });

    s.dispatch(invitoScaduto({ gameId: 'g2' }));

    expect(s.getState().game.game.rigioca).toEqual({ gameId: 'g9' });
  });

  test('the creator who waits in the lobby of that game goes back to the Hall, told that nobody came in', () => {
    const s = completo({ currentGameId: 'g2', game: { id: 'g2', status: 'waiting' } }, { currentScreen: 'lobby' });

    s.dispatch(invitoScaduto({ gameId: 'g2' }));

    expect(s.getState().game.currentGameId).toBeNull();
    expect(s.getState().game.game).toBeNull();
    expect(s.getState().ui.currentScreen).toBe('hall');
    expect(messaggi(s)).toEqual(["Nessuno è entrato: l'invito a rigiocare è scaduto"]);
  });

  test('the creator whose invited all gave up goes back to the Hall, told that nobody accepted (not that the time is over)', () => {
    const s = completo({ currentGameId: 'g2', game: { id: 'g2', status: 'waiting' } }, { currentScreen: 'lobby' });

    s.dispatch(invitoScaduto({ gameId: 'g2', motivo: 'rifiutata' }));

    expect(s.getState().game.currentGameId).toBeNull();
    expect(s.getState().ui.currentScreen).toBe('hall');
    expect(messaggi(s)).toEqual(['Nessuno ha accettato di rigiocare']);
  });

  test('somebody in the lobby of another game is not moved', () => {
    const s = completo({ currentGameId: 'g5', game: { id: 'g5', status: 'waiting' } }, { currentScreen: 'lobby' });

    s.dispatch(invitoScaduto({ gameId: 'g2' }));

    expect(s.getState().game.currentGameId).toBe('g5');
    expect(s.getState().ui.currentScreen).toBe('lobby');
    expect(messaggi(s)).toEqual([]);
  });

  test('an invitation that was known goes away and the player is told; "cancelled" says so with its own words', () => {
    const s = completo();
    s.dispatch(addInvito(invito()));
    s.dispatch(invitoScaduto({ gameId: 'g2' }));
    expect(s.getState().rigioca.inviti).toEqual([]);
    expect(messaggi(s)).toEqual(["L'invito a rigiocare è scaduto"]);

    const t = completo();
    t.dispatch(addInvito(invito()));
    t.dispatch(invitoScaduto({ gameId: 'g2', motivo: 'annullata' }));
    expect(messaggi(t)).toEqual(["L'invito a rigiocare non c'è più"]);
  });

  test('a message without the id of the game is ignored', () => {
    const s = completo({ currentGameId: 'g2', game: { id: 'g2', status: 'waiting' } }, { currentScreen: 'lobby' });

    s.dispatch(invitoScaduto(undefined));
    s.dispatch(invitoScaduto({}));

    expect(s.getState().game.currentGameId).toBe('g2');
    expect(messaggi(s)).toEqual([]);
  });
});
