import React from 'react';
import { screen, fireEvent, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import { LobbyScreen } from '../../components/game';
import { renderWithProviders } from '../test-utils';
import * as gameService from '../../services/gameService';

vi.mock('../../services/gameService');

const state = ({ isPrivate = true, asCreator = true } = {}) => {
  const me = { id: 'p1', name: 'Anna' };
  const other = { id: 'p2', name: 'Bruno' };
  return {
    player: { id: 'p1', name: 'Anna', credits: 100 },
    game: {
      lobbies: [],
      currentGameId: 'abc123',
      currentPlayer: null,
      game: {
        id: 'abc123',
        code: 'AB-123-CD',
        status: 'waiting',
        isPrivate,
        requiredCredits: 50,
        maxPlayers: 4,
        players: asCreator ? [me] : [other, me],
      },
    },
  };
};

describe('LobbyScreen', () => {
  beforeEach(() => {
    gameService.getGame.mockResolvedValue(state().game.game);
  });

  afterEach(() => {
    delete navigator.clipboard;
    document.execCommand = undefined;
  });

  test('shows the game code and how friends join with it', () => {
    renderWithProviders(<LobbyScreen />, { preloadedState: state() });

    expect(screen.getByText('AB-123-CD')).toBeInTheDocument();
    expect(screen.getByText(/Unisciti a Partita Privata/i)).toBeInTheDocument();
  });

  test('has the button of the rules, to read them again before the start', () => {
    renderWithProviders(<LobbyScreen />, { preloadedState: state() });

    fireEvent.click(screen.getByRole('button', { name: 'Le regole' }));

    expect(screen.getByRole('dialog', { name: 'Le regole del gioco' })).toBeInTheDocument();
  });

  test('a public game does not explain the private entrance', () => {
    renderWithProviders(<LobbyScreen />, { preloadedState: state({ isPrivate: false }) });

    expect(screen.queryByText(/Unisciti a Partita Privata/i)).not.toBeInTheDocument();
  });

  test('copies the code and says so', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    const { store } = renderWithProviders(<LobbyScreen />, { preloadedState: state() });

    fireEvent.click(screen.getByRole('button', { name: 'Copia il codice della partita' }));

    await waitFor(() => expect(writeText).toHaveBeenCalledWith('AB-123-CD'));
    await waitFor(() => expect(store.getState().ui.toasts.at(-1).message).toMatch(/codice copiato/i));
  });

  test('says that leaving a game that has not started costs nothing', () => {
    renderWithProviders(<LobbyScreen />, { preloadedState: state() });

    expect(screen.getByText(/Uscire ora non costa niente: la quota d'ingresso si paga quando la partita parte/)).toBeInTheDocument();
  });

  test('shows the short code, big, and not the id of the game', () => {
    renderWithProviders(<LobbyScreen />, { preloadedState: state() });

    expect(screen.getByText('AB-123-CD')).toBeInTheDocument();
    expect(screen.queryByText('abc123')).not.toBeInTheDocument();
  });

  describe('a rematch says who is still to come', () => {
    const rigiocata = (invitati, extra = {}) => {
      const s = state();
      s.game.game = { ...s.game.game, invitati, rigiocaDa: 'vecchia', scadenzaInvito: Date.now() + 8 * 60 * 1000 + 30_000, ...extra };
      return s;
    };

    test('tells how many invited are not in yet and how long they have', () => {
      renderWithProviders(<LobbyScreen />, { preloadedState: rigiocata(['p2', 'p3', 'p4']) });

      expect(screen.getByTestId('invitati')).toHaveTextContent('Aspettiamo 3 giocatori invitati');
      expect(screen.getByTestId('invitati')).toHaveTextContent('9 minuti');
    });

    test('one invited is "giocatore", not "giocatori"', () => {
      renderWithProviders(<LobbyScreen />, { preloadedState: rigiocata(['p2']) });

      expect(screen.getByTestId('invitati')).toHaveTextContent('Aspettiamo 1 giocatore invitato');
    });

    test('one minute left, and one invited: "ha ancora 1 minuto"', () => {
      renderWithProviders(<LobbyScreen />, { preloadedState: rigiocata(['p2'], { scadenzaInvito: Date.now() + 20_000 }) });

      expect(screen.getByTestId('invitati')).toHaveTextContent('ha ancora 1 minuto per entrare');
    });

    test('a rematch saved without the end of the invitation says who is missing, with no time', () => {
      renderWithProviders(<LobbyScreen />, { preloadedState: rigiocata(['p2', 'p3'], { scadenzaInvito: undefined }) });

      expect(screen.getByTestId('invitati')).toHaveTextContent('Aspettiamo 2 giocatori invitati.');
    });

    test('who gave up is not waited for, and the text says how many gave up', () => {
      renderWithProviders(<LobbyScreen />, { preloadedState: rigiocata(['p2'], { rinunce: 2 }) });

      const testo = screen.getByTestId('invitati');
      expect(testo).toHaveTextContent('Aspettiamo 1 giocatore invitato');
      expect(testo).toHaveTextContent('2 hanno rinunciato');
    });

    test('one who gave up is "ha rinunciato"', () => {
      renderWithProviders(<LobbyScreen />, { preloadedState: rigiocata(['p2', 'p3'], { rinunce: 1 }) });

      expect(screen.getByTestId('invitati')).toHaveTextContent('1 ha rinunciato');
    });

    test('with nobody who gave up the text is the one it was', () => {
      renderWithProviders(<LobbyScreen />, { preloadedState: rigiocata(['p2'], { rinunce: 0 }) });

      expect(screen.getByTestId('invitati')).not.toHaveTextContent('rinunciat');
    });

    test('everybody who wanted to is in: it says so, and who gave up', () => {
      const s = rigiocata(['p2'], { rinunce: 1 });
      s.game.game.players = [{ id: 'p1', name: 'Anna' }, { id: 'p2', name: 'Bruno' }];
      renderWithProviders(<LobbyScreen />, { preloadedState: s });

      expect(screen.getByTestId('invitati')).toHaveTextContent('Sono entrati tutti gli invitati');
      expect(screen.getByTestId('invitati')).toHaveTextContent('1 ha rinunciato');
    });

    test('with everybody in it says so', () => {
      const s = rigiocata(['p2']);
      s.game.game.players = [{ id: 'p1', name: 'Anna' }, { id: 'p2', name: 'Bruno' }];
      renderWithProviders(<LobbyScreen />, { preloadedState: s });

      expect(screen.getByTestId('invitati')).toHaveTextContent('Sono entrati tutti gli invitati');
    });

    test('when the invitation is over, who did not come is out', () => {
      renderWithProviders(<LobbyScreen />, { preloadedState: rigiocata(['p2', 'p3'], { scadenzaInvito: Date.now() - 1000 }) });

      expect(screen.getByTestId('invitati')).toHaveTextContent('L\u2019invito è scaduto');
    });

    test('an ordinary game says nothing about invitations', () => {
      renderWithProviders(<LobbyScreen />, { preloadedState: state() });

      expect(screen.queryByTestId('invitati')).not.toBeInTheDocument();
    });
  });

  describe('"Condividi"', () => {
    afterEach(() => {
      delete navigator.share;
    });

    test('hands the invitation to the phone: the text with the code and the link that opens the code', async () => {
      const share = vi.fn().mockResolvedValue(undefined);
      Object.defineProperty(navigator, 'share', { value: share, configurable: true });
      renderWithProviders(<LobbyScreen />, { preloadedState: state() });

      fireEvent.click(screen.getByRole('button', { name: 'Condividi' }));

      await waitFor(() =>
        expect(share).toHaveBeenCalledWith({
          title: 'ComboCard',
          text: 'Entra nella mia partita su ComboCard: AB-123-CD',
          url: `${window.location.origin}/?codice=AB-123-CD`,
        }),
      );
    });

    test('a player who closes the sheet of the phone gets no error', async () => {
      const share = vi.fn().mockRejectedValue(Object.assign(new Error('closed'), { name: 'AbortError' }));
      Object.defineProperty(navigator, 'share', { value: share, configurable: true });
      const { store } = renderWithProviders(<LobbyScreen />, { preloadedState: state() });

      fireEvent.click(screen.getByRole('button', { name: 'Condividi' }));

      await waitFor(() => expect(share).toHaveBeenCalled());
      expect(store.getState().ui.toasts).toHaveLength(0);
    });

    test('where the phone cannot share, it copies the invitation (text and link) and says so', async () => {
      const writeText = vi.fn().mockResolvedValue(undefined);
      Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
      const { store } = renderWithProviders(<LobbyScreen />, { preloadedState: state() });

      fireEvent.click(screen.getByRole('button', { name: 'Condividi' }));

      await waitFor(() =>
        expect(writeText).toHaveBeenCalledWith(`Entra nella mia partita su ComboCard: AB-123-CD\n${window.location.origin}/?codice=AB-123-CD`),
      );
      await waitFor(() => expect(store.getState().ui.toasts.at(-1).message).toMatch(/invito copiato/i));
    });

    test('if it cannot copy either it says how to do it by hand', async () => {
      Object.defineProperty(navigator, 'clipboard', { value: { writeText: vi.fn().mockRejectedValue(new Error('no')) }, configurable: true });
      document.execCommand = vi.fn().mockReturnValue(false);
      const { store } = renderWithProviders(<LobbyScreen />, { preloadedState: state() });

      fireEvent.click(screen.getByRole('button', { name: 'Condividi' }));

      await waitFor(() => expect(store.getState().ui.toasts.at(-1)).toMatchObject({ type: 'error', message: expect.stringMatching(/non riesco a copiare/i) }));
      delete document.execCommand;
    });

    test('its button is easy to tap', () => {
      renderWithProviders(<LobbyScreen />, { preloadedState: state() });

      expect(screen.getByRole('button', { name: 'Condividi' }).className).toContain('min-h-[44px]');
    });
  });

  test('without the clipboard (plain http on the LAN) it still copies', async () => {
    document.execCommand = vi.fn().mockReturnValue(true);
    const { store } = renderWithProviders(<LobbyScreen />, { preloadedState: state() });

    fireEvent.click(screen.getByRole('button', { name: 'Copia il codice della partita' }));

    await waitFor(() => expect(document.execCommand).toHaveBeenCalledWith('copy'));
    expect(store.getState().ui.toasts.at(-1).message).toMatch(/codice copiato/i);
  });

  test('if copying is impossible it tells how to do it by hand', async () => {
    document.execCommand = vi.fn().mockReturnValue(false);
    const { store } = renderWithProviders(<LobbyScreen />, { preloadedState: state() });

    fireEvent.click(screen.getByRole('button', { name: 'Copia il codice della partita' }));

    await waitFor(() => expect(store.getState().ui.toasts.at(-1).type).toBe('error'));
    expect(store.getState().ui.toasts.at(-1).message).toMatch(/tieni premuto/i);
  });

  describe('players who have not confirmed the rules', () => {
    const withReaders = (regole, { asCreator = true } = {}) => {
      const s = state({ asCreator });
      const bruno = { id: 'p2', name: 'Bruno', regoleLette: regole.bruno };
      const carla = { id: 'p3', name: 'Carla', regoleLette: regole.carla };
      s.game.game.players = [...s.game.game.players.map((p) => ({ ...p, regoleLette: true })), bruno, carla].filter(
        (p) => p.regoleLette !== undefined,
      );
      gameService.getGame.mockResolvedValue(s.game.game);
      return s;
    };

    test('the lobby says who the game is waiting for, to everybody', () => {
      renderWithProviders(<LobbyScreen />, { preloadedState: withReaders({ bruno: false }) });

      expect(screen.getByRole('status', { name: /regole/i })).toHaveTextContent(
        'In attesa che Bruno confermi di aver letto le regole',
      );
    });

    test('with two players missing, the sentence is in the plural', () => {
      renderWithProviders(<LobbyScreen />, { preloadedState: withReaders({ bruno: false, carla: false }) });

      expect(screen.getByRole('status', { name: /regole/i })).toHaveTextContent(
        'In attesa che Bruno e Carla confermino di aver letto le regole',
      );
    });

    test('also a player who is not the creator sees it', () => {
      renderWithProviders(<LobbyScreen />, { preloadedState: withReaders({ bruno: false }, { asCreator: false }) });

      expect(screen.getByRole('status', { name: /regole/i })).toBeInTheDocument();
    });

    test('the creator cannot start until everybody has confirmed', () => {
      renderWithProviders(<LobbyScreen />, { preloadedState: withReaders({ bruno: false }) });

      expect(screen.queryByRole('button', { name: 'Inizia Partita' })).not.toBeInTheDocument();
      expect(screen.getByText(/La partita inizia appena tutti hanno confermato/)).toBeInTheDocument();
    });

    test('the player list marks who is still reading', () => {
      renderWithProviders(<LobbyScreen />, { preloadedState: withReaders({ bruno: false }) });

      expect(screen.getByText('Sta leggendo le regole')).toBeInTheDocument();
    });

    test('once everybody has confirmed there is no wait and the creator can start', () => {
      renderWithProviders(<LobbyScreen />, { preloadedState: withReaders({ bruno: true }) });

      expect(screen.queryByRole('status', { name: /regole/i })).not.toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Inizia Partita' })).toBeEnabled();
    });
  });

  test('marks who created the game with a word, not a crown', () => {
    renderWithProviders(<LobbyScreen />, { preloadedState: state({ asCreator: false }) });

    expect(screen.getByText('Creatore')).toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/👑|⏳|🔒|🌐|🎴/u);
  });

  test('says who draws: every player in turn, or only the creator', () => {
    const turni = state();
    turni.game.game.estrazione = 'tutti';
    const { unmount } = renderWithProviders(<LobbyScreen />, { preloadedState: turni });
    expect(screen.getByText(/Le carte le estraggono a turno tutti i giocatori/)).toBeInTheDocument();
    unmount();

    renderWithProviders(<LobbyScreen />, { preloadedState: state() });
    expect(screen.getByText(/Le carte le estrae il creatore/)).toBeInTheDocument();
  });
  describe('the players needed come from the settings of the game', () => {
    const SETTINGS = { minPlayers: 3, maxPlayers: 6, requiredCredits: 50, jollyHoldSeconds: 30, jollyMaxDeclarations: 3, drawCooldownSeconds: 8 };
    const stateWith = (gameOverrides) => {
      const base = state({ asCreator: false });
      // Anna (p1) creates: she is the first of the list
      base.game.game = { ...base.game.game, players: [{ id: 'p1', name: 'Anna' }, { id: 'p2', name: 'Bruno' }], ...gameOverrides };
      return base;
    };
    const threePlayers = [{ id: 'p1', name: 'Anna' }, { id: 'p2', name: 'Bruno' }, { id: 'p3', name: 'Carla' }];

    test('says how many players are needed, and the start waits for them', () => {
      renderWithProviders(<LobbyScreen />, { preloadedState: stateWith({ settings: SETTINGS }) });

      expect(screen.getByText('Servono almeno 3 giocatori per iniziare')).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /Inizia Partita/ })).not.toBeInTheDocument();
    });

    test('with enough players the creator can start', () => {
      renderWithProviders(<LobbyScreen />, { preloadedState: stateWith({ settings: SETTINGS, players: threePlayers }) });

      expect(screen.getByRole('button', { name: /Inizia Partita/ })).toBeInTheDocument();
    });

    test('the counter uses the maximum of the game', () => {
      renderWithProviders(<LobbyScreen />, { preloadedState: stateWith({ settings: SETTINGS, maxPlayers: 6 }) });

      expect(screen.getByRole('heading', { name: /Giocatori \(2\/6\)/ })).toBeInTheDocument();
    });

    test('without the settings nor the maximum the lobby is drawn with no number invented', () => {
      const preloaded = stateWith({ maxPlayers: undefined });
      renderWithProviders(<LobbyScreen />, { preloadedState: preloaded });

      expect(screen.getByRole('heading', { name: /Giocatori \(2\)/ })).toBeInTheDocument();
      expect(screen.queryByText(/Servono almeno/)).not.toBeInTheDocument();
      expect(screen.queryByText(/\/10/)).not.toBeInTheDocument();
    });

    test('without the settings a creator alone sees that more players are needed, with no number', () => {
      const preloaded = stateWith({ maxPlayers: undefined, players: [{ id: 'p1', name: 'Anna' }] });
      renderWithProviders(<LobbyScreen />, { preloadedState: preloaded });

      expect(screen.getByText('Non ci sono ancora abbastanza giocatori per iniziare')).toBeInTheDocument();
      expect(screen.queryByText(/Servono almeno/)).not.toBeInTheDocument();
    });
  });

  test('if the game is no longer there (deleted: its invitation ended) the lobby does not freeze: back to the Hall, told', async () => {
    const errori = vi.spyOn(console, 'error').mockImplementation(() => {});
    gameService.getGame.mockRejectedValue(Object.assign(new Error('Partita non trovata: controlla il codice'), { status: 404 }));
    const { store } = renderWithProviders(<LobbyScreen />, { preloadedState: { ...state(), ui: { currentScreen: 'lobby', toasts: [], modals: {} } } });

    await waitFor(() => expect(store.getState().ui.currentScreen).toBe('hall'));
    expect(store.getState().game.currentGameId).toBeNull();
    expect(store.getState().ui.toasts.map((t) => t.message)).toEqual(["La partita non c'è più"]);
    errori.mockRestore();
  });

  test('any other failure of the poll leaves the lobby where it is (the network may come back)', async () => {
    const errori = vi.spyOn(console, 'error').mockImplementation(() => {});
    gameService.getGame.mockRejectedValue(Object.assign(new Error('Impossibile contattare il server'), { status: undefined }));
    const { store } = renderWithProviders(<LobbyScreen />, { preloadedState: { ...state(), ui: { currentScreen: 'lobby', toasts: [], modals: {} } } });

    await waitFor(() => expect(gameService.getGame).toHaveBeenCalled());
    expect(store.getState().ui.currentScreen).toBe('lobby');
    expect(store.getState().game.currentGameId).toBe('abc123');
    errori.mockRestore();
  });

  test('says the rhythm of the game, with the wait and the limit that it plays by', () => {
    const s = state();
    s.game.game = { ...s.game.game, estrazione: 'tutti', ritmo: 'tranquillo', cartellini: false, settings: { drawCooldownSeconds: 15, drawTurnSeconds: 120 } };
    gameService.getGame.mockResolvedValue(s.game.game);
    renderWithProviders(<LobbyScreen />, { preloadedState: s });

    expect(screen.getByText('Ritmo Tranquillo: una carta ogni 15 secondi, turno di 2 minuti, senza cartellini.')).toBeInTheDocument();
  });

  test('a game that is Normale says it too, and Veloce with its numbers', () => {
    const s = state();
    s.game.game = { ...s.game.game, estrazione: 'tutti', ritmo: 'normale', cartellini: true, settings: { drawCooldownSeconds: 8, drawTurnSeconds: 60 } };
    gameService.getGame.mockResolvedValue(s.game.game);
    const { unmount } = renderWithProviders(<LobbyScreen />, { preloadedState: s });
    expect(screen.getByText('Ritmo Normale: una carta ogni 8 secondi, turno di 1 minuto, con i cartellini.')).toBeInTheDocument();
    unmount();

    const v = state();
    v.game.game = { ...v.game.game, estrazione: 'tutti', ritmo: 'veloce', cartellini: true, settings: { drawCooldownSeconds: 5, drawTurnSeconds: 45 } };
    gameService.getGame.mockResolvedValue(v.game.game);
    renderWithProviders(<LobbyScreen />, { preloadedState: v });
    expect(screen.getByText('Ritmo Veloce: una carta ogni 5 secondi, turno di 45 secondi, con i cartellini.')).toBeInTheDocument();
  });

  test('when only the creator draws it says only the wait', () => {
    const s = state();
    s.game.game = { ...s.game.game, estrazione: 'creatore', ritmo: 'tranquillo', cartellini: false, settings: { drawCooldownSeconds: 15, drawTurnSeconds: 120 } };
    gameService.getGame.mockResolvedValue(s.game.game);
    renderWithProviders(<LobbyScreen />, { preloadedState: s });

    expect(screen.getByText('Ritmo Tranquillo: una carta ogni 15 secondi.')).toBeInTheDocument();
  });

  test('a game saved before the rhythm existed says nothing about it', () => {
    renderWithProviders(<LobbyScreen />, { preloadedState: state() });

    expect(screen.queryByText(/^Ritmo /)).not.toBeInTheDocument();
  });
});
