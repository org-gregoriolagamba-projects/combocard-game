import React from 'react';
import { act, waitFor } from '@testing-library/react';
import { useSocket } from '../../hooks/useSocket';
import socketService from '../../services/socketService';
import { suona, setPartitaConSuoni } from '../../services/soundService';
import * as statusService from '../../services/statusService';
import { renderWithProviders, mockGameState } from '../test-utils';
import * as gameService from '../../services/gameService';
import { setGame } from '../../store/slices/gameSlice';
import { misuraDisegno, controllaRitardo, segnaEstrazione } from '../../services/diagnostica';

vi.mock('../../services/gameService');
vi.mock('../../services/soundService');
vi.mock('../../services/diagnostica');
vi.mock('../../services/statusService');

function Probe() {
  useSocket();
  return null;
}

const hold = (overrides = {}) => ({ playerId: 'anna', name: 'Anna', tipo: 'tris', scadenza: Date.now() + 20_000, ...overrides });

// The events of the room reach the handlers the hook registered on the socket
const arrange = (playerId = 'carlo', jollyInCorso = null) => {
  const { store, unmount } = renderWithProviders(<Probe />, {
    preloadedState: {
      player: { id: playerId, name: 'Carlo' },
      game: { ...mockGameState, game: { ...mockGameState.game, jollyInCorso } },
    },
  });
  const socket = socketService.getSocket();
  const emit = (event, payload) => {
    const call = socket.on.mock.calls.filter(([name]) => name === event).at(-1);
    act(() => call[1](payload));
  };

  return { store, emit, socket, unmount };
};

describe('playerLeft', () => {
  const conPlayers = (status) => ({
    status,
    players: [{ id: 'anna', name: 'Anna', collezioni: [] }, { id: 'carlo', name: 'Carlo', collezioni: [] }],
  });
  const arrangeGame = (status) => {
    const base = arrange();
    // The handlers are registered again with the new game: the dispatch goes inside act
    act(() => {
      base.store.dispatch(setGame({ ...mockGameState.game, ...conPlayers(status) }));
    });
    return base;
  };

  test('in a game that is not over the player who left is taken out of the list, and the others are told', () => {
    for (const status of ['waiting', 'playing']) {
      const { store, emit, unmount } = arrangeGame(status);

      emit('playerLeft', { playerId: 'anna', playerName: 'Anna' });

      expect(store.getState().game.game.players.map((p) => p.id), status).toEqual(['carlo']);
      expect(store.getState().ui.toasts.map((x) => x.message), status).toContain('Anna ha lasciato la partita');
      unmount();
    }
  });

  test('in a finished game the list stays as it is, as on the server (the record of who played it), and nobody is told', () => {
    const { store, emit } = arrangeGame('finished');

    emit('playerLeft', { playerId: 'carlo', playerName: 'Carlo' });

    expect(store.getState().game.game.players.map((p) => p.id)).toEqual(['anna', 'carlo']);
    expect(store.getState().ui.toasts).toHaveLength(0);
  });
});

describe('the events of the jolly pause', () => {
  test('jollyInCorso: the pause is in the game state, for everybody in the room', () => {
    const { store, emit } = arrange();

    emit('jollyInCorso', hold());

    expect(store.getState().game.game.jollyInCorso).toMatchObject({ playerId: 'anna', name: 'Anna', tipo: 'tris' });
  });

  test('a message with no end time is ignored', () => {
    const { store, emit } = arrange();

    emit('jollyInCorso', { playerId: 'anna', name: 'Anna' });

    expect(store.getState().game.game.jollyInCorso).toBeNull();
  });

  test('jollyAnnullato: the pause ends, and the others are told the draws can go on', () => {
    const { store, emit } = arrange('carlo', hold());

    emit('jollyAnnullato', { playerId: 'anna' });

    expect(store.getState().game.game.jollyInCorso).toBeNull();
    expect(store.getState().ui.toasts.map((t) => t.message)).toContain('Il Jolly è stato lasciato: si può estrarre di nuovo');
  });

  test('jollyAnnullato for the own pause ends it without a notice', () => {
    const { store, emit } = arrange('anna', hold());

    emit('jollyAnnullato', { playerId: 'anna' });

    expect(store.getState().game.game.jollyInCorso).toBeNull();
    expect(store.getState().ui.toasts).toHaveLength(0);
  });

  test('an old jollyAnnullato does not end the pause of someone else', () => {
    const { store, emit } = arrange('carlo', hold({ playerId: 'bruno', name: 'Bruno' }));

    emit('jollyAnnullato', { playerId: 'anna' });

    expect(store.getState().game.game.jollyInCorso).toMatchObject({ playerId: 'bruno' });
  });

  test('jollyUsato ends the pause of the player who used it', () => {
    const { store, emit } = arrange('carlo', hold());

    emit('jollyUsato', { playerId: 'anna', tipo: 'tris' });

    expect(store.getState().game.game.jollyInCorso).toBeNull();
  });

  describe('the pause of the creator', () => {
    const toasts = (store) => store.getState().ui.toasts.map((x) => x.message);

    test('partitaInPausa: everybody sees the game paused, and the others are told who did it', () => {
      const { store, emit } = arrange('carlo');

      emit('partitaInPausa', { gameId: 'g1', di: 'anna', nome: 'Anna' });

      expect(store.getState().game.game.pausa).toMatchObject({ di: 'anna' });
      expect(toasts(store)).toContain('Anna ha messo in pausa la partita');
    });

    test('the pause has its sound for everybody, the creator who paused too (it confirms the click); and it follows the rules of the sounds (it is the service that decides)', () => {
      for (const chi of ['carlo', 'anna']) {
        vi.mocked(suona).mockClear();
        const { emit, unmount } = arrange(chi);

        emit('partitaInPausa', { gameId: 'g1', di: 'anna', nome: 'Anna' });

        expect(suona).toHaveBeenCalledTimes(1);
        expect(suona).toHaveBeenCalledWith('pausa');
        unmount();
      }
    });

    test.each(['creatore', 'uscito', 'assente'])('the resume (%s) has its sound for everybody', (motivo) => {
      const { emit } = arrange('carlo');
      emit('partitaInPausa', { gameId: 'g1', di: 'anna', nome: 'Anna' });
      vi.mocked(suona).mockClear();

      emit('partitaRiprende', { gameId: 'g1', motivo });

      expect(suona).toHaveBeenCalledTimes(1);
      expect(suona).toHaveBeenCalledWith('ripresa');
    });

    test('a screen opened on a game already paused stays quiet: only the events of the moment have a sound', () => {
      vi.mocked(suona).mockClear();
      const { store } = arrange('carlo');
      act(() => {
        store.dispatch(setGame({ ...mockGameState.game, pausa: { da: Date.now(), di: 'anna' } }));
      });

      expect(suona).not.toHaveBeenCalled();
    });

    test('the creator who paused has the game paused without a notice for himself', () => {
      const { store, emit } = arrange('anna');

      emit('partitaInPausa', { gameId: 'g1', di: 'anna', nome: 'Anna' });

      expect(store.getState().game.game.pausa).toMatchObject({ di: 'anna' });
      expect(toasts(store)).toHaveLength(0);
    });

    test.each([
      ['creatore', 'La partita riprende'],
      ['uscito', 'Il creatore è uscito dalla partita: la partita riprende'],
      ['assente', 'Il creatore non è più collegato: la partita riprende'],
    ])('partitaRiprende (%s): the pause ends and the others are told why', (motivo, messaggio) => {
      const { store, emit } = arrange('carlo');
      emit('partitaInPausa', { gameId: 'g1', di: 'anna', nome: 'Anna' });

      emit('partitaRiprende', { gameId: 'g1', motivo });

      expect(store.getState().game.game.pausa).toBeNull();
      expect(toasts(store)).toContain(messaggio);
    });

    test('partitaRiprende that the creator caused is told to him too, since the click is the only sign', () => {
      const { store, emit } = arrange('anna');
      emit('partitaInPausa', { gameId: 'g1', di: 'anna', nome: 'Anna' });

      emit('partitaRiprende', { gameId: 'g1', motivo: 'creatore' });

      expect(store.getState().game.game.pausa).toBeNull();
      expect(toasts(store)).toContain('La partita riprende');
    });

    test('the handlers are removed when the screen goes away', () => {
      const { socket, unmount } = arrange();

      unmount();

      for (const nome of ['partitaInPausa', 'partitaRiprende']) {
        const registrato = socket.on.mock.calls.find(([evento]) => evento === nome)[1];
        expect(socket.off).toHaveBeenCalledWith(nome, registrato);
      }
    });
  });

  test('the handlers are removed when the screen goes away', () => {
    const { socket, unmount } = arrange();

    unmount();

    for (const nome of ['jollyInCorso', 'jollyAnnullato', 'jollyUsato']) {
      const registrato = socket.on.mock.calls.find(([evento]) => evento === nome)[1];
      expect(socket.off).toHaveBeenCalledWith(nome, registrato);
    }
  });
});

describe('the temporary password', () => {
  test('the socket does not connect while the password must change: the server would refuse it and the retries would renew the session', () => {
    const connect = vi.spyOn(socketService, 'connect');
    const disconnect = vi.spyOn(socketService, 'disconnect');

    renderWithProviders(<Probe />, {
      preloadedState: { player: { id: 'carlo', name: 'Carlo', mustChangePassword: true }, game: mockGameState },
    });

    expect(connect).not.toHaveBeenCalled();
    expect(disconnect).toHaveBeenCalled();
    connect.mockRestore();
    disconnect.mockRestore();
  });
});

describe('sessionEnded', () => {
  test.each([
    ['suspended', 'Il tuo account è stato sospeso'],
    ['revoked', "L'amministrazione ha chiuso la tua sessione: accedi di nuovo"],
    ['deleted', 'Il tuo account è stato eliminato'],
  ])('%s: the player is out, back at the start, and is told why', (reason, message) => {
    const { store, emit } = arrange('carlo');

    emit('sessionEnded', { reason });

    const state = store.getState();
    expect(state.player.id).toBeNull();
    expect(state.game.currentGameId).toBeNull();
    expect(state.ui.currentScreen).toBe('home');
    expect(state.ui.toasts.map((t) => t.message)).toContain(message);
  });
});

describe('gameCancelled', () => {
  test('the player of the game goes back to the hall, with the balance the server says, and is told', () => {
    const { store, emit } = arrange('carlo');
    const gameId = store.getState().game.currentGameId;

    emit('gameCancelled', { gameId, gettoni: 450, refund: 100 });

    const state = store.getState();
    expect(state.game.currentGameId).toBeNull();
    expect(state.game.game).toBeNull();
    expect(state.ui.currentScreen).toBe('hall');
    expect(state.player.credits).toBe(450);
    expect(state.ui.toasts.map((t) => t.message)).toContain(
      "La partita è stata annullata dall'amministrazione: ti sono stati restituiti 100 crediti",
    );
  });

  test('with no refund the notice does not mention credits', () => {
    const { store, emit } = arrange('carlo');

    emit('gameCancelled', { gameId: store.getState().game.currentGameId, gettoni: 450, refund: 0 });

    expect(store.getState().ui.toasts.map((t) => t.message)).toContain("La partita è stata annullata dall'amministrazione");
  });

  test('a cancellation of another game leaves the game on screen', () => {
    const { store, emit } = arrange('carlo');

    emit('gameCancelled', { gameId: 'another-game', gettoni: 450, refund: 100 });

    expect(store.getState().game.currentGameId).not.toBeNull();
  });
});

describe('the game is read again while it is in progress (a socket can be dead without saying so)', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    gameService.getGame.mockReset();
    gameService.getGame.mockResolvedValue(mockGameState.game);
  });
  afterEach(() => vi.useRealTimers());

  const conStato = (status) => {
    const base = arrange('player-123');
    act(() => {
      base.store.dispatch(setGame({ ...mockGameState.game, status }));
    });
    gameService.getGame.mockClear();
    return base;
  };

  test('every ten seconds, so what is seen is never older than that', () => {
    conStato('playing');

    act(() => vi.advanceTimersByTime(9_000));
    expect(gameService.getGame).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(1_500));
    expect(gameService.getGame).toHaveBeenCalledTimes(1);
    act(() => vi.advanceTimersByTime(10_000));
    expect(gameService.getGame).toHaveBeenCalledTimes(2);
  });

  test('the cards that the server has beyond the ones the screen knew go to the check of the delay, with the game', async () => {
    const { store } = arrange('player-123');
    const carte = (n) => Array.from({ length: n }, (_, i) => ({ valore: 'Asso', seme: 'Coppe', i }));
    act(() => {
      store.dispatch(setGame({ ...mockGameState.game, status: 'playing', carteEstratte: carte(10) }));
    });
    gameService.getGame.mockClear();
    gameService.getGame.mockResolvedValue({ ...mockGameState.game, status: 'playing', carteEstratte: carte(12) });
    vi.mocked(controllaRitardo).mockClear();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(10_500);
    });

    // The two cards beyond the ten that the screen knew, of the game the player is in
    expect(controllaRitardo).toHaveBeenCalledWith({ gameId: mockGameState.currentGameId, nuove: carte(12).slice(10) });
  });

  test('a game with no list of cards drawn counts as none, on the screen and on the server: no card to check', async () => {
    conStato('playing');
    vi.mocked(controllaRitardo).mockClear();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(10_500);
    });

    expect(controllaRitardo).toHaveBeenCalledWith({ gameId: mockGameState.currentGameId, nuove: [] });
  });

  test('when the re-read fails nothing is checked', async () => {
    conStato('playing');
    gameService.getGame.mockRejectedValue(new Error('offline'));
    vi.mocked(controllaRitardo).mockClear();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(10_500);
    });

    expect(controllaRitardo).not.toHaveBeenCalled();
  });

  test('not while the game waits, nor when it is over: the events are enough', () => {
    for (const status of ['waiting', 'finished']) {
      const { unmount } = conStato(status);

      act(() => vi.advanceTimersByTime(35_000));

      expect(gameService.getGame, status).not.toHaveBeenCalled();
      unmount();
    }
  });

  test('not while the page is in the background: nobody sees it, and the phone is spared', () => {
    conStato('playing');
    Object.defineProperty(document, 'hidden', { value: true, configurable: true });

    act(() => vi.advanceTimersByTime(35_000));

    expect(gameService.getGame).not.toHaveBeenCalled();
    Object.defineProperty(document, 'hidden', { value: false, configurable: true });
  });

  test('it stops when the player leaves the screen of the game', () => {
    const { unmount } = conStato('playing');
    unmount();

    act(() => vi.advanceTimersByTime(35_000));

    expect(gameService.getGame).not.toHaveBeenCalled();
  });
});

describe('the diagnostics of the events that change the sheet', () => {
  beforeEach(() => vi.mocked(misuraDisegno).mockClear());

  test.each([
    ['cardDrawn', { carta: { valore: 'Asso', seme: 'Coppe', valoreNum: 1 } }],
    ['cardCovered', { row: 0, col: 0 }],
    ['collezioneVinta', { tipo: 'tris', vincitore: 'anna', vincitori: [{ id: 'anna', name: 'Anna' }], ammontare: 20, divided: false }],
  ])('%s: the time to draw the screen after it is measured', (evento, payload) => {
    const { emit } = arrange('carlo');

    emit(evento, payload);

    expect(misuraDisegno).toHaveBeenCalledTimes(1);
    expect(misuraDisegno).toHaveBeenCalledWith(evento);
  });

  test('a card drawn is announced by its event, with the game: a later re-read that finds it does not take it for a card that was missed', () => {
    vi.mocked(segnaEstrazione).mockClear();
    const { emit } = arrange('carlo');
    const carta = { valore: 'Asso', seme: 'Coppe', valoreNum: 1 };

    emit('cardDrawn', { carta });

    expect(segnaEstrazione).toHaveBeenCalledTimes(1);
    expect(segnaEstrazione).toHaveBeenCalledWith(mockGameState.currentGameId, carta);
  });

  test('the other events announce no card', () => {
    vi.mocked(segnaEstrazione).mockClear();
    const { emit } = arrange('carlo');

    emit('cardCovered', { row: 0, col: 0 });
    emit('cardDrawn', {});

    expect(segnaEstrazione).not.toHaveBeenCalled();
  });
});

describe('the sounds of the events', () => {
  const carta = (valore, seme) => ({ valore, seme, valoreNum: 1 });
  // A game where carlo has the Asso di Coppe in his sheet
  const arrangeWithSheet = (soundsEnabled) => {
    const { store, unmount } = renderWithProviders(<Probe />, {
      preloadedState: {
        player: { id: 'carlo', name: 'Carlo' },
        game: {
          ...mockGameState,
          game: {
            ...mockGameState.game,
            soundsEnabled,
            players: [{ id: 'carlo', name: 'Carlo', gettoni: 0, cartella: [[carta('Asso', 'Coppe')]], coperte: [[false]], collezioni: [] }],
          },
        },
      },
    });
    const socket = socketService.getSocket();
    const emit = (event, payload) => {
      const call = socket.on.mock.calls.filter(([name]) => name === event).at(-1);
      act(() => call[1](payload));
    };
    return { store, emit, unmount };
  };

  beforeEach(() => vi.mocked(suona).mockClear());

  test('a card drawn sounds with the tone of its suit', () => {
    const { emit } = arrangeWithSheet(true);

    emit('cardDrawn', { carta: carta('Re', 'Spade') });

    expect(suona).toHaveBeenCalledWith('estratta', { seme: 'Spade' });
    expect(suona).not.toHaveBeenCalledWith('miaCarta', expect.anything());
  });

  test('a card drawn that is in the own sheet also gets its own chime, a moment later', () => {
    const { emit } = arrangeWithSheet(true);

    emit('cardDrawn', { carta: carta('Asso', 'Coppe') });

    expect(suona).toHaveBeenCalledWith('estratta', { seme: 'Coppe' });
    expect(suona).toHaveBeenCalledWith('miaCarta', expect.objectContaining({ ritardo: expect.any(Number) }));
  });

  test('a collection won by the player sounds as a fanfare, one won by another softly', () => {
    const { emit } = arrangeWithSheet(true);

    emit('collezioneVinta', { tipo: 'tris', vincitore: { id: 'carlo', name: 'Carlo' }, vincitori: [{ id: 'carlo', name: 'Carlo' }], ammontare: 20, divided: false });
    emit('collezioneVinta', { tipo: 'scopa', vincitore: { id: 'anna', name: 'Anna' }, vincitori: [{ id: 'anna', name: 'Anna' }], ammontare: 25, divided: false });

    expect(suona).toHaveBeenNthCalledWith(1, 'collezioneMia');
    expect(suona).toHaveBeenNthCalledWith(2, 'collezioneAltrui');
  });

  test('the combocard reale is left to the sound of the end of the game', () => {
    const { emit } = arrangeWithSheet(true);

    emit('collezioneVinta', { tipo: 'combocard_reale', vincitore: { id: 'carlo', name: 'Carlo' }, vincitori: [{ id: 'carlo', name: 'Carlo' }], ammontare: 100, divided: false });
    emit('gameFinished', { vincitori: [{ id: 'carlo', name: 'Carlo' }] });

    expect(suona).toHaveBeenCalledTimes(1);
    expect(suona).toHaveBeenCalledWith('fine');
  });

  test('a game that ends because the others left says so, and the prizes the player takes are told apart', () => {
    const { store, emit } = arrangeWithSheet(true);

    emit('gameFinished', { vincitore: null, vincitori: [], motivo: 'abbandono' });

    const messaggi = store.getState().ui.toasts.map((t) => t.message);
    expect(messaggi).toContain('Partita terminata: gli altri giocatori sono usciti');
    expect(messaggi).not.toContain('Partita terminata');
  });

  test('a game that ends with no winner and no reason keeps the old message', () => {
    const { store, emit } = arrangeWithSheet(true);

    emit('gameFinished', { vincitore: null, vincitori: [] });

    expect(store.getState().ui.toasts.map((t) => t.message)).toContain('Partita terminata');
  });

  test('the jolly declared and used have their sounds', () => {
    const { emit } = arrangeWithSheet(true);

    emit('jollyInCorso', { playerId: 'anna', name: 'Anna', tipo: 'tris', scadenza: Date.now() + 20_000 });
    emit('jollyUsato', { playerId: 'anna', tipo: 'tris' });

    expect(suona).toHaveBeenNthCalledWith(1, 'jollyDichiarato');
    expect(suona).toHaveBeenNthCalledWith(2, 'jollyUsato');
  });

  test('the game says whether it has sounds, and the service is told', () => {
    arrangeWithSheet(false);

    expect(setPartitaConSuoni).toHaveBeenLastCalledWith(false);
  });
});

describe('the events of the draws by turns', () => {
  const arrangeTurns = (playerId = 'carlo') => {
    const { store } = renderWithProviders(<Probe />, {
      preloadedState: {
        player: { id: playerId, name: 'Carlo' },
        game: { ...mockGameState, game: { ...mockGameState.game, estrazione: 'tutti', turno: null } },
      },
    });
    const socket = socketService.getSocket();
    const emit = (event, payload) => {
      const call = socket.on.mock.calls.filter(([name]) => name === event).at(-1);
      act(() => call[1](payload));
    };
    return { store, emit };
  };

  beforeEach(() => vi.mocked(suona).mockClear());

  test('turnoEstrazione puts the turn in the game, with the times left', () => {
    const { store, emit } = arrangeTurns();

    emit('turnoEstrazione', { playerId: 'anna', name: 'Anna', attesaIn: 8_000, scadenzaIn: 60_000, sospeso: false });

    expect(store.getState().game.game.turno).toMatchObject({ playerId: 'anna', attesaIn: 8_000, scadenzaIn: 60_000 });
  });

  test('a yellow card is told to everybody, and sounds', () => {
    const { store, emit } = arrangeTurns();

    emit('ammonizione', { playerId: 'anna', name: 'Anna', colore: 'gialla', ammonizioni: 1 });

    expect(store.getState().ui.toasts.map((t) => t.message)).toContain('Anna non ha estratto in tempo: cartellino giallo');
    expect(suona).toHaveBeenCalledWith('ammonizione');
  });

  test('a red card says that the player no longer draws', () => {
    const { store, emit } = arrangeTurns();

    emit('ammonizione', { playerId: 'anna', name: 'Anna', colore: 'rossa', ammonizioni: 2 });

    expect(store.getState().ui.toasts.map((t) => t.message)).toContain('Anna non ha estratto in tempo: cartellino rosso, non estrae più');
  });

  test('the own card is told in the second person', () => {
    const { store, emit } = arrangeTurns('carlo');

    emit('ammonizione', { playerId: 'carlo', name: 'Carlo', colore: 'gialla', ammonizioni: 1 });
    emit('ammonizione', { playerId: 'carlo', name: 'Carlo', colore: 'rossa', ammonizioni: 2 });

    const messaggi = store.getState().ui.toasts.map((t) => t.message);
    expect(messaggi).toContain('Non hai estratto in tempo: cartellino giallo. Al prossimo ritardo sarà rosso');
    expect(messaggi).toContain('Non hai estratto in tempo: cartellino rosso. Non estrai più in questa partita');
  });
});

describe('the events of the notices', () => {
  const announcement = { id: 2, message: 'Alle 22 manutenzione', severity: 'importante', startsAt: null, endsAt: null };

  beforeEach(() => {
    statusService.getStatus.mockResolvedValue({ announcement: null, maintenance: null });
  });

  test('avviso puts the announcement in the state, and an avviso with null takes it away', () => {
    const { store, emit } = arrange();

    emit('avviso', { announcement });
    expect(store.getState().notices.announcement).toEqual(announcement);

    emit('avviso', { announcement: null });
    expect(store.getState().notices.announcement).toBeNull();
  });

  test('manutenzione puts the maintenance in the state, and null takes it away', () => {
    const { store, emit } = arrange();

    emit('manutenzione', { maintenance: { active: true, message: 'Torno alle 22', endsAt: null } });
    expect(store.getState().notices.maintenance).toMatchObject({ active: true, message: 'Torno alle 22' });

    emit('manutenzione', { maintenance: null });
    expect(store.getState().notices.maintenance).toBeNull();
  });

  test('a message without the field is ignored: nothing is cleared by mistake', () => {
    const { store, emit } = arrange();
    emit('avviso', { announcement });

    emit('avviso', undefined);
    emit('avviso', {});

    expect(store.getState().notices.announcement).toEqual(announcement);
  });

  test('every time the socket connects the status is read again', () => {
    const { emit } = arrange();
    statusService.getStatus.mockClear();

    emit('connect');

    expect(statusService.getStatus).toHaveBeenCalledTimes(1);
  });
});

describe('the events of Rigioca', () => {
  beforeEach(() => {
    statusService.getStatus.mockResolvedValue({ announcement: null, maintenance: null });
    gameService.getRematchInvites.mockResolvedValue([]);
  });

  test('rigiocaProposta keeps the invitation and tells the player who proposed it', () => {
    const { store, emit } = arrange();

    emit('rigiocaProposta', { gameId: 'g2', daGameId: 'g1', creatore: 'Anna', requiredCredits: 150, maxPlayers: 4, scadenzaIn: 600000 });

    expect(store.getState().rigioca.inviti).toMatchObject([{ gameId: 'g2', daGameId: 'g1', creatore: 'Anna', requiredCredits: 150 }]);
    expect(store.getState().ui.toasts.map((t) => t.message)).toContain('Anna propone di rigiocare');
  });

  test('rigiocaScaduta takes the invitation away and says it ended, only if it was known', () => {
    const { store, emit } = arrange();
    emit('rigiocaProposta', { gameId: 'g2', daGameId: 'g1', creatore: 'Anna', requiredCredits: 150, maxPlayers: 4, scadenzaIn: 600000 });

    emit('rigiocaScaduta', { gameId: 'g2' });

    expect(store.getState().rigioca.inviti).toEqual([]);
    expect(store.getState().ui.toasts.map((t) => t.message)).toContain("L'invito a rigiocare è scaduto");
  });

  test('rigiocaRifiutata tells the ones in the game who gave up and reads the game again (a seat less, who is still waited for)', () => {
    gameService.getGame.mockResolvedValue({ ...mockGameState.game, maxPlayers: 2 });
    const { store, emit } = arrange();

    emit('rigiocaRifiutata', { gameId: 'g2', name: 'Bruno', maxPlayers: 2 });

    expect(store.getState().ui.toasts.map((t) => t.message)).toContain('Bruno ha rinunciato a rigiocare');
    expect(gameService.getGame).toHaveBeenCalledWith(store.getState().game.currentGameId);
  });

  test('rigiocaRifiutata without the data is ignored', () => {
    const { store, emit } = arrange();

    emit('rigiocaRifiutata', undefined);

    expect(store.getState().ui.toasts).toHaveLength(0);
  });

  test('rigiocaScaduta for an invitation that is not known says nothing', () => {
    const { store, emit } = arrange();

    emit('rigiocaScaduta', { gameId: 'sconosciuta' });

    expect(store.getState().ui.toasts).toHaveLength(0);
  });

  test('a message without the data is ignored', () => {
    const { store, emit } = arrange();

    emit('rigiocaProposta', undefined);
    emit('rigiocaProposta', {});
    emit('rigiocaScaduta', undefined);

    expect(store.getState().rigioca.inviti).toEqual([]);
    expect(store.getState().ui.toasts).toHaveLength(0);
  });

  test('every time the socket connects the invitations are read again (those that arrived while it was down)', () => {
    const { emit } = arrange();
    gameService.getRematchInvites.mockClear();

    emit('connect');

    expect(gameService.getRematchInvites).toHaveBeenCalledTimes(1);
  });
});

describe('the app comes back in front', () => {
  const away = (ms) => {
    const now = vi.spyOn(Date, 'now');
    now.mockReturnValue(10_000);
    Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    now.mockReturnValue(10_000 + ms);
    Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true });
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
  };

  afterEach(() => {
    vi.restoreAllMocks();
    socketService.disconnect();
    Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true });
  });

  test('with the socket down it connects again at once, and does not read the game twice (the return of the socket reads it)', async () => {
    gameService.getGame.mockResolvedValue(mockGameState.game);
    vi.spyOn(socketService, 'assicuraConnessione').mockReturnValue(true);
    arrange();

    away(60_000);

    expect(socketService.assicuraConnessione).toHaveBeenCalledTimes(1);
    await Promise.resolve();
    expect(gameService.getGame).not.toHaveBeenCalled();
  });

  test('with the socket connected it reads the game and the notices again: events may have been missed while it slept', async () => {
    gameService.getGame.mockResolvedValue(mockGameState.game);
    statusService.getStatus.mockResolvedValue({ announcement: null, maintenance: { active: false } });
    vi.spyOn(socketService, 'assicuraConnessione').mockReturnValue(false);
    arrange();

    away(60_000);

    await waitFor(() => expect(gameService.getGame).toHaveBeenCalledWith(mockGameState.currentGameId));
    await waitFor(() => expect(statusService.getStatus).toHaveBeenCalled());
  });

  test('the network that comes back is the same: the socket first, the game if it is up', async () => {
    gameService.getGame.mockResolvedValue(mockGameState.game);
    vi.spyOn(socketService, 'assicuraConnessione').mockReturnValue(false);
    arrange();

    act(() => {
      window.dispatchEvent(new Event('online'));
    });

    expect(socketService.assicuraConnessione).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(gameService.getGame).toHaveBeenCalled());
  });

  test('a lapse of a moment is nothing', () => {
    vi.spyOn(socketService, 'assicuraConnessione').mockReturnValue(false);
    arrange();

    away(1_000);

    expect(socketService.assicuraConnessione).not.toHaveBeenCalled();
  });

  test('somebody who is not logged in has no socket to look after', () => {
    vi.spyOn(socketService, 'assicuraConnessione').mockReturnValue(false);
    renderWithProviders(<Probe />, { preloadedState: { player: { id: null, name: '' } } });

    away(60_000);
    act(() => {
      window.dispatchEvent(new Event('online'));
    });

    expect(socketService.assicuraConnessione).not.toHaveBeenCalled();
  });
});

describe('the state of the connection', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    socketService.disconnect();
  });

  test('every change of the service is copied into the store', () => {
    const { store } = arrange();

    act(() => socketService.impostaStato('riprovo', 2));

    expect(store.getState().ui.connessione).toMatchObject({ stato: 'riprovo', tentativo: 2 });

    act(() => socketService.impostaStato('persa', 9));

    expect(store.getState().ui.connessione).toMatchObject({ stato: 'persa', tentativo: 9 });
  });

  test('coming back after a few seconds says so and reads the game again, for what was missed while offline', async () => {
    gameService.getGame.mockResolvedValue(mockGameState.game);
    const { store } = arrange();
    const now = vi.spyOn(Date, 'now');
    now.mockReturnValue(10_000);
    act(() => socketService.impostaStato('riprovo', 1));
    now.mockReturnValue(16_000);

    act(() => socketService.impostaStato('ok', 0));

    expect(store.getState().ui.toasts.map((t) => t.message)).toContain('Sei di nuovo connesso');
    await waitFor(() => expect(gameService.getGame).toHaveBeenCalledWith(mockGameState.currentGameId));
    expect(store.getState().ui.connessione.stato).toBe('ok');
  });

  test('a lapse of a second is not told (the banner did not even show), but the game is read again', async () => {
    gameService.getGame.mockResolvedValue(mockGameState.game);
    const { store } = arrange();
    const now = vi.spyOn(Date, 'now');
    now.mockReturnValue(10_000);
    act(() => socketService.impostaStato('riprovo', 0));
    now.mockReturnValue(10_800);

    act(() => socketService.impostaStato('ok', 0));

    expect(store.getState().ui.toasts.map((t) => t.message)).not.toContain('Sei di nuovo connesso');
    await waitFor(() => expect(gameService.getGame).toHaveBeenCalled());
  });

  test('the first connection is not a return: nothing is told', () => {
    const { store } = arrange();

    act(() => socketService.impostaStato('ok', 0));

    expect(store.getState().ui.toasts).toHaveLength(0);
  });
});
