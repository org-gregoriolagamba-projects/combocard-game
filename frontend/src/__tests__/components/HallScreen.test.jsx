import React from 'react';
import { screen, fireEvent, waitFor, within } from '@testing-library/react';
import '@testing-library/jest-dom';
import { HallScreen } from '../../components/game';
import { renderWithProviders, readySettings } from '../test-utils';
import { fetchSettings } from '../../store/slices/settingsSlice';
import * as gameService from '../../services/gameService';
import * as playerService from '../../services/playerService';
import * as settingsService from '../../services/settingsService';
import * as authService from '../../services/authService';

vi.mock('../../services/gameService');
vi.mock('../../services/playerService');
vi.mock('../../services/settingsService');
vi.mock('../../services/authService');
// What the app can do now to be installed (null: nothing, as in a browser that cannot, or the app already open as an app)
const installabile = vi.hoisted(() => ({ modo: null }));
vi.mock('../../hooks/useInstallaApp', () => {
  const useInstallaApp = () => ({ modo: installabile.modo, installa: vi.fn() });
  return { useInstallaApp, default: useInstallaApp };
});

const state = (credits = 100, settings = readySettings) => ({
  player: { id: 'p1', name: 'Anna', credits },
  game: { lobbies: [], currentGameId: null, game: null, currentPlayer: null },
  settings,
});

// The settings the server gives, as the store keeps them and as the service answers
const noSettings = { values: null, limits: null, status: 'idle', error: null, requestId: null };
const serve = (values = {}, limits = {}) => {
  const settings = {
    ...readySettings,
    values: { ...readySettings.values, ...values },
    limits: { ...readySettings.limits, ...limits },
  };
  settingsService.getSettings.mockResolvedValue({ values: settings.values, limits: settings.limits, defaults: readySettings.values });
  return settings;
};

describe('HallScreen', () => {
  beforeEach(() => {
    gameService.getLobby.mockResolvedValue([]);
    serve();
  });

  describe('"Installa"', () => {
    afterEach(() => {
      installabile.modo = null;
    });

    test.each(['prompt', 'ios'])('where the app can be installed (%s) the hall has a link "Installa" that opens "Info e contatti"', async (modo) => {
      installabile.modo = modo;
      renderWithProviders(<HallScreen />, { preloadedState: state() });

      fireEvent.click(await screen.findByRole('button', { name: 'Installa' }));

      expect(await screen.findByRole('dialog', { name: 'Info e contatti' })).toBeInTheDocument();
    });

    test('where it cannot (or it is already installed) there is no link: nothing to offer', async () => {
      renderWithProviders(<HallScreen />, { preloadedState: state() });
      await screen.findByRole('button', { name: /Invita gli amici/ });

      expect(screen.queryByRole('button', { name: 'Installa' })).not.toBeInTheDocument();
    });

    test('the dialog can be closed', async () => {
      installabile.modo = 'ios';
      renderWithProviders(<HallScreen />, { preloadedState: state() });
      fireEvent.click(await screen.findByRole('button', { name: 'Installa' }));
      const dialogo = await screen.findByRole('dialog', { name: 'Info e contatti' });

      fireEvent.click(within(dialogo).getByRole('button', { name: /chiudi/i }));

      await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Info e contatti' })).not.toBeInTheDocument());
    });
  });

  describe('"Invita gli amici"', () => {
    afterEach(() => {
      delete navigator.share;
      delete navigator.clipboard;
    });

    test('is an icon in the header of the hall, beside the exit, with its name for the readers of the screen and a tip; easy to tap', async () => {
      renderWithProviders(<HallScreen />, { preloadedState: state() });

      const pulsante = await screen.findByRole('button', { name: "Invita gli amici a scaricare l'app" });
      expect(pulsante).toHaveAttribute('title', "Invita gli amici a scaricare l'app");
      expect(pulsante.className).toMatch(/h-11 w-11/);
      expect(pulsante.textContent).toBe('');
      expect(pulsante.parentElement).toContainElement(screen.getByRole('button', { name: "Esci dall'account" }));
    });

    test('hands the phone the text and the link of the app, with nothing of the player', async () => {
      const share = vi.fn().mockResolvedValue(undefined);
      Object.defineProperty(navigator, 'share', { value: share, configurable: true });
      renderWithProviders(<HallScreen />, { preloadedState: state() });

      fireEvent.click(await screen.findByRole('button', { name: /Invita gli amici/ }));

      await waitFor(() => expect(share).toHaveBeenCalledTimes(1));
      const dato = share.mock.calls[0][0];
      expect(dato.title).toBe('ComboCard');
      expect(dato.url).toBe(`${window.location.origin}/`);
      expect(dato.text).toMatch(/^Scarica ComboCard/);
      expect(dato.text).toMatch(/crediti di gioco/);
      expect(JSON.stringify(dato)).not.toMatch(/Anna|p1/);
    });

    test('a player who closes the sheet gets no message', async () => {
      Object.defineProperty(navigator, 'share', {
        value: vi.fn().mockRejectedValue(Object.assign(new Error('closed'), { name: 'AbortError' })),
        configurable: true,
      });
      const { store } = renderWithProviders(<HallScreen />, { preloadedState: state() });

      fireEvent.click(await screen.findByRole('button', { name: /Invita gli amici/ }));

      await waitFor(() => expect(navigator.share).toHaveBeenCalled());
      expect(store.getState().ui.toasts).toHaveLength(0);
    });

    test('where the phone cannot share it copies the text and the link and says so', async () => {
      const writeText = vi.fn().mockResolvedValue(undefined);
      Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
      const { store } = renderWithProviders(<HallScreen />, { preloadedState: state() });

      fireEvent.click(await screen.findByRole('button', { name: /Invita gli amici/ }));

      await waitFor(() => expect(writeText).toHaveBeenCalledWith(expect.stringContaining(`${window.location.origin}/`)));
      await waitFor(() => expect(store.getState().ui.toasts.at(-1).message).toMatch(/invito copiato/i));
    });

    test('if it cannot copy either it says how to do it by hand', async () => {
      Object.defineProperty(navigator, 'clipboard', { value: { writeText: vi.fn().mockRejectedValue(new Error('no')) }, configurable: true });
      document.execCommand = vi.fn().mockReturnValue(false);
      const { store } = renderWithProviders(<HallScreen />, { preloadedState: state() });

      fireEvent.click(await screen.findByRole('button', { name: /Invita gli amici/ }));

      await waitFor(() => expect(store.getState().ui.toasts.at(-1)).toMatchObject({ type: 'error' }));
      delete document.execCommand;
    });
  });

  describe('the invitations to play again', () => {
    const invito = { gameId: 'g2', daGameId: 'g1', creatore: 'Anna', maxPlayers: 4, requiredCredits: 100, scadenzaIn: 600000 };

    test('the hall reads them when it opens and shows them', async () => {
      gameService.getRematchInvites.mockResolvedValue([invito]);
      renderWithProviders(<HallScreen />, { preloadedState: state() });

      expect(await screen.findByRole('region', { name: 'Inviti a rigiocare' })).toHaveTextContent('Anna propone di rigiocare');
      expect(gameService.getRematchInvites).toHaveBeenCalled();
    });

    test('with none the hall has no panel for them', async () => {
      gameService.getRematchInvites.mockResolvedValue([]);
      renderWithProviders(<HallScreen />, { preloadedState: state() });
      await waitFor(() => expect(gameService.getRematchInvites).toHaveBeenCalled());

      expect(screen.queryByRole('region', { name: 'Inviti a rigiocare' })).not.toBeInTheDocument();
    });
  });

  describe('the dialog to take credits', () => {
    const openCassa = () => fireEvent.click(screen.getByRole('button', { name: 'Prendi crediti' }));

    test('is a dialog that says the credits are play money', () => {
      renderWithProviders(<HallScreen />, { preloadedState: state() });

      openCassa();

      const dialog = screen.getByRole('dialog', { name: 'Prendi crediti di gioco' });
      expect(dialog).toHaveTextContent('crediti di gioco');
      expect(dialog).toHaveTextContent('nessun pagamento');
    });

    test('the amount field has a name', () => {
      renderWithProviders(<HallScreen />, { preloadedState: state() });

      openCassa();

      expect(screen.getByLabelText('Quanti crediti vuoi?')).toBeInTheDocument();
    });

    test('with nothing chosen it cannot add, and says what to do', () => {
      renderWithProviders(<HallScreen />, { preloadedState: state() });

      openCassa();

      expect(screen.getByRole('button', { name: 'Scegli un importo' })).toBeDisabled();
    });

    test('the amounts are real tap targets', () => {
      renderWithProviders(<HallScreen />, { preloadedState: state() });

      openCassa();

      for (const amount of ['+10', '+100', '+500']) {
        expect(screen.getByRole('button', { name: amount }).className).toMatch(/min-h-\[44px\]/);
      }
      expect(screen.getByRole('button', { name: /Azzera/ }).className).toMatch(/min-h-\[44px\]/);
    });

    test('choosing an amount enables the button that names it', () => {
      renderWithProviders(<HallScreen />, { preloadedState: state() });
      openCassa();

      fireEvent.click(screen.getByRole('button', { name: '+100' }));
      fireEvent.click(screen.getByRole('button', { name: '+50' }));

      expect(screen.getByRole('button', { name: 'Aggiungi 150 crediti' })).toBeEnabled();
    });

    test('adding credits sends the amount once, even with a double tap', async () => {
      playerService.takeCredits.mockResolvedValue({ credits: 250 });
      renderWithProviders(<HallScreen />, { preloadedState: state() });
      openCassa();
      fireEvent.click(screen.getByRole('button', { name: '+100' }));

      const add = screen.getByRole('button', { name: 'Aggiungi 100 crediti' });
      fireEvent.click(add);
      fireEvent.click(add);

      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
      expect(playerService.takeCredits).toHaveBeenCalledTimes(1);
      expect(playerService.takeCredits).toHaveBeenCalledWith('p1', 100);
    });

    test('Esc closes it', () => {
      renderWithProviders(<HallScreen />, { preloadedState: state() });
      openCassa();

      fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });

      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
  });

  describe('creating a game', () => {
    const openCreate = () => fireEvent.click(screen.getByRole('button', { name: /Crea Nuova Partita/ }));

    test('the fields have names', () => {
      renderWithProviders(<HallScreen />, { preloadedState: state() });

      openCreate();

      expect(screen.getByLabelText('Crediti richiesti per partecipare')).toBeInTheDocument();
      expect(screen.getByLabelText('Numero massimo giocatori')).toBeInTheDocument();
    });

    test('a number of players out of range is explained in the field, and nothing is sent', () => {
      renderWithProviders(<HallScreen />, { preloadedState: state() });
      openCreate();

      fireEvent.change(screen.getByLabelText('Numero massimo giocatori'), { target: { value: '50' } });
      fireEvent.click(screen.getByRole('button', { name: /Crea Partita/ }));

      expect(screen.getByLabelText('Numero massimo giocatori')).toHaveAccessibleDescription('Da 2 a 10 giocatori');
      expect(gameService.createGame).not.toHaveBeenCalled();
    });

    test('the credits to ask start from what the player has, up to 100', () => {
      const { unmount } = renderWithProviders(<HallScreen />, { preloadedState: state(30) });
      openCreate();
      expect(screen.getByLabelText('Crediti richiesti per partecipare')).toHaveValue(30);
      unmount();

      renderWithProviders(<HallScreen />, { preloadedState: state(500) });
      openCreate();
      expect(screen.getByLabelText('Crediti richiesti per partecipare')).toHaveValue(100);
    });

    test('each field says what it means', () => {
      renderWithProviders(<HallScreen />, { preloadedState: state() });

      openCreate();

      expect(screen.getByLabelText('Crediti richiesti per partecipare')).toHaveAccessibleDescription(/crediti in palio/);
      expect(screen.getByLabelText('Numero massimo giocatori')).toHaveAccessibleDescription(/parte da sola/);
    });

    test('too few credits are explained in the field, with what to do', () => {
      renderWithProviders(<HallScreen />, { preloadedState: state(30) });
      openCreate();

      fireEvent.change(screen.getByLabelText('Crediti richiesti per partecipare'), { target: { value: '100' } });
      fireEvent.click(screen.getByRole('button', { name: /Crea Partita/ }));

      expect(screen.getByLabelText('Crediti richiesti per partecipare'))
        .toHaveAccessibleDescription('Hai 30 crediti: aggiungine con «Prendi crediti» o chiedi meno crediti');
      expect(gameService.createGame).not.toHaveBeenCalled();
    });
  });

  describe('the numeric fields can be emptied and typed again', () => {
    const openCassa = () => fireEvent.click(screen.getByRole('button', { name: 'Prendi crediti' }));
    const openCreate = () => fireEvent.click(screen.getByRole('button', { name: /Crea Nuova Partita/ }));
    const type = (label, value) => fireEvent.change(screen.getByLabelText(label), { target: { value } });

    test('in the credits dialog the field stays empty when the value is deleted, then takes a new one', () => {
      renderWithProviders(<HallScreen />, { preloadedState: state() });
      openCassa();

      type('Quanti crediti vuoi?', '50');
      type('Quanti crediti vuoi?', '');

      expect(screen.getByLabelText('Quanti crediti vuoi?')).toHaveDisplayValue('');
      expect(screen.getByRole('button', { name: 'Scegli un importo' })).toBeDisabled();

      type('Quanti crediti vuoi?', '7');

      expect(screen.getByLabelText('Quanti crediti vuoi?')).toHaveDisplayValue('7');
      expect(screen.getByRole('button', { name: 'Aggiungi 7 crediti' })).toBeEnabled();
    });

    test('the quick amounts work from an empty field', () => {
      renderWithProviders(<HallScreen />, { preloadedState: state() });
      openCassa();
      type('Quanti crediti vuoi?', '');

      fireEvent.click(screen.getByRole('button', { name: '+100' }));

      expect(screen.getByLabelText('Quanti crediti vuoi?')).toHaveDisplayValue('100');
    });

    test('more than 10000 credits are brought back to 10000', () => {
      renderWithProviders(<HallScreen />, { preloadedState: state() });
      openCassa();

      type('Quanti crediti vuoi?', '20000');

      expect(screen.getByLabelText('Quanti crediti vuoi?')).toHaveDisplayValue('10000');
    });

    test('the credits to ask for a game can be emptied and typed again, and an empty one is asked for in the field', () => {
      renderWithProviders(<HallScreen />, { preloadedState: state() });
      openCreate();

      type('Crediti richiesti per partecipare', '');
      expect(screen.getByLabelText('Crediti richiesti per partecipare')).toHaveDisplayValue('');

      fireEvent.click(screen.getByRole('button', { name: /Crea Partita/ }));
      expect(screen.getByLabelText('Crediti richiesti per partecipare'))
        .toHaveAccessibleDescription('Scrivi quanti crediti servono per entrare');
      expect(gameService.createGame).not.toHaveBeenCalled();

      type('Crediti richiesti per partecipare', '2');
      expect(screen.getByLabelText('Crediti richiesti per partecipare')).toHaveDisplayValue('2');
    });

    test('the number of players can be emptied and typed again, and an empty one is asked for in the field', () => {
      renderWithProviders(<HallScreen />, { preloadedState: state() });
      openCreate();

      type('Numero massimo giocatori', '');
      expect(screen.getByLabelText('Numero massimo giocatori')).toHaveDisplayValue('');

      fireEvent.click(screen.getByRole('button', { name: /Crea Partita/ }));
      expect(screen.getByLabelText('Numero massimo giocatori')).toHaveAccessibleDescription('Da 2 a 10 giocatori');
      expect(gameService.createGame).not.toHaveBeenCalled();

      type('Numero massimo giocatori', '4');
      expect(screen.getByLabelText('Numero massimo giocatori')).toHaveDisplayValue('4');
    });

    test('every control of the form is a whole row of 44 px to tap: the label holds the box (private game, who draws, sounds)', () => {
      renderWithProviders(<HallScreen />, { preloadedState: state() });
      openCreate();

      ['Partita Privata', 'Suoni di gioco', 'A turno, tutti i giocatori', 'Solo il creatore'].forEach((nome) => {
        const etichetta = screen.getByLabelText(new RegExp(nome)).closest('label');
        expect(etichetta, nome).not.toBeNull();
        expect(etichetta.className, nome).toMatch(/min-h-\[44px\]/);
      });
    });

    test('the radios do not shrink: a box of 20 px that stays 20 px (the first one was squashed to 13 px)', () => {
      renderWithProviders(<HallScreen />, { preloadedState: state() });
      openCreate();

      for (const nome of ['A turno, tutti i giocatori', 'Solo il creatore']) {
        expect(screen.getByLabelText(new RegExp(nome)).className, nome).toMatch(/shrink-0/);
      }
    });

    test('the sounds are on by default and the choice is sent with the game', () => {
      gameService.createGame.mockResolvedValue({ gameId: 'g1' });
      renderWithProviders(<HallScreen />, { preloadedState: state() });
      openCreate();

      expect(screen.getByLabelText('Suoni di gioco')).toBeChecked();
      fireEvent.click(screen.getByRole('button', { name: /Crea Partita/ }));
      expect(gameService.createGame).toHaveBeenLastCalledWith(expect.objectContaining({ soundsEnabled: true }));
    });

    test('everybody draws in turn by default, and the choice is sent with the game', () => {
      gameService.createGame.mockResolvedValue({ gameId: 'g1' });
      renderWithProviders(<HallScreen />, { preloadedState: state() });
      openCreate();

      expect(screen.getByRole('radio', { name: /A turno, tutti i giocatori/ })).toBeChecked();
      fireEvent.click(screen.getByRole('button', { name: /Crea Partita/ }));

      expect(gameService.createGame).toHaveBeenLastCalledWith(expect.objectContaining({ estrazione: 'tutti' }));
    });

    test('the creator can keep the draws for himself, as in the classic game', () => {
      gameService.createGame.mockResolvedValue({ gameId: 'g1' });
      renderWithProviders(<HallScreen />, { preloadedState: state() });
      openCreate();

      fireEvent.click(screen.getByRole('radio', { name: /Solo il creatore/ }));
      fireEvent.click(screen.getByRole('button', { name: /Crea Partita/ }));

      expect(gameService.createGame).toHaveBeenLastCalledWith(expect.objectContaining({ estrazione: 'creatore' }));
    });

    test('a game without sounds is sent as such', () => {
      gameService.createGame.mockResolvedValue({ gameId: 'g1' });
      renderWithProviders(<HallScreen />, { preloadedState: state() });
      openCreate();

      fireEvent.click(screen.getByLabelText('Suoni di gioco'));
      fireEvent.click(screen.getByRole('button', { name: /Crea Partita/ }));

      expect(gameService.createGame).toHaveBeenLastCalledWith(expect.objectContaining({ soundsEnabled: false }));
    });

    test('a game made with retyped values is sent with numbers, not text', () => {
      gameService.createGame.mockResolvedValue({ gameId: 'g1' });
      renderWithProviders(<HallScreen />, { preloadedState: state() });
      openCreate();

      type('Crediti richiesti per partecipare', '');
      type('Crediti richiesti per partecipare', '40');
      type('Numero massimo giocatori', '');
      type('Numero massimo giocatori', '4');
      fireEvent.click(screen.getByRole('button', { name: /Crea Partita/ }));

      expect(gameService.createGame).toHaveBeenCalledWith(
        expect.objectContaining({ requiredCredits: 40, maxPlayers: 4 }),
      );
    });
  });

  describe('the history and the statistics', () => {
    test('a button opens them', () => {
      const { store } = renderWithProviders(<HallScreen />, { preloadedState: state() });

      fireEvent.click(screen.getByRole('button', { name: /Storico e statistiche/ }));

      expect(store.getState().ui.currentScreen).toBe('storico');
    });
  });

  describe('joining', () => {
    const lobby = { id: 'g1', creatorName: 'Carla', playerCount: 1, maxPlayers: 6, requiredCredits: 50 };
    const withLobby = (credits) => ({ ...state(credits), game: { ...state(credits).game, lobbies: [lobby] } });

    beforeEach(() => {
      gameService.getLobby.mockResolvedValue([lobby]);
    });

    test('a game says what it costs and what is left, before joining', () => {
      renderWithProviders(<HallScreen />, { preloadedState: withLobby(80) });

      expect(screen.getByText(/costa 50 crediti/)).toBeInTheDocument();
      expect(screen.getByText(/te ne restano 30/)).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Unisciti' })).toBeEnabled();
    });

    test('a game that costs more than the player has says how many credits are missing', () => {
      renderWithProviders(<HallScreen />, { preloadedState: withLobby(20) });

      expect(screen.getByText('Ti mancano 30 crediti')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Unisciti' })).toBeDisabled();
    });

    describe('a list that is not refreshed says so', () => {
      const conElenco = (secondiFa) => ({
        ...state(),
        game: { ...state().game, lobbies: [], lobbyAggiornataIl: Date.now() - secondiFa * 1000 },
      });

      test('a list refreshed a moment ago says nothing', () => {
        renderWithProviders(<HallScreen />, { preloadedState: conElenco(2) });

        expect(screen.queryByTestId('elenco-vecchio')).not.toBeInTheDocument();
      });

      test('a list that has not been refreshed for a while says how long, and that the connection may be slow', () => {
        renderWithProviders(<HallScreen />, { preloadedState: conElenco(25) });

        const nota = screen.getByTestId('elenco-vecchio');
        expect(nota).toHaveTextContent('Elenco non aggiornato da 25 secondi');
        expect(nota).toHaveAttribute('role', 'status');
      });

      test('one minute is "1 minuto"', () => {
        renderWithProviders(<HallScreen />, { preloadedState: conElenco(70) });

        expect(screen.getByTestId('elenco-vecchio')).toHaveTextContent('Elenco non aggiornato da 1 minuto:');
      });

      test('over a minute it says it in minutes', () => {
        renderWithProviders(<HallScreen />, { preloadedState: conElenco(130) });

        expect(screen.getByTestId('elenco-vecchio')).toHaveTextContent('Elenco non aggiornato da 2 minuti');
      });
    });

    describe('the tutorial', () => {
      const conTutorial = (tutorialVistoIl) => ({ ...state(), player: { id: 'p1', name: 'Anna', credits: 100, tutorialVistoIl } });
      const dialogo = () => screen.queryByRole('dialog', { name: 'Questa è la tua cartella' });

      beforeEach(() => {
        playerService.tutorialVisto.mockResolvedValue({ success: true, tutorialVistoIl: '2026-12-08T10:00:00.000Z' });
      });

      test('a player the server says has not seen it finds it at the first access in the hall, with their own name', () => {
        renderWithProviders(<HallScreen />, { preloadedState: conTutorial(null) });

        expect(dialogo()).toBeInTheDocument();
        expect(screen.getAllByText(/Anna/).length).toBeGreaterThan(0);
      });

      test.each([
        ['one who saw it', '2026-12-01T10:00:00.000Z'],
        ['a server that does not say (an old one)', undefined],
      ])('%s does not get it by itself', (_, valore) => {
        renderWithProviders(<HallScreen />, { preloadedState: conTutorial(valore) });

        expect(dialogo()).not.toBeInTheDocument();
      });

      test('skipping it tells the server once, closes it, and it does not come back in this visit', async () => {
        const { rerender } = renderWithProviders(<HallScreen />, { preloadedState: conTutorial(null) });

        fireEvent.click(screen.getByRole('button', { name: 'Salta il tutorial' }));

        expect(dialogo()).not.toBeInTheDocument();
        await waitFor(() => expect(playerService.tutorialVisto).toHaveBeenCalledWith('p1'));
        expect(playerService.tutorialVisto).toHaveBeenCalledTimes(1);
        rerender(<HallScreen />);
        expect(dialogo()).not.toBeInTheDocument();
      });

      test('finishing it ("Inizia a giocare") tells the server too', { timeout: 30000 }, async () => {
        renderWithProviders(<HallScreen />, { preloadedState: conTutorial(null) });

        for (let i = 0; i < 9; i++) fireEvent.click(screen.getByRole('button', { name: /^Avanti$/ }));
        fireEvent.click(screen.getByRole('button', { name: 'Inizia a giocare' }));

        await waitFor(() => expect(playerService.tutorialVisto).toHaveBeenCalledWith('p1'));
        expect(screen.queryByRole('dialog', { name: /crediti sono di gioco/ })).not.toBeInTheDocument();
      });

      test('if the server cannot be told it is not shown again in this visit, and nothing is said to the player', async () => {
        playerService.tutorialVisto.mockRejectedValue(new Error('Impossibile contattare il server'));
        const { store } = renderWithProviders(<HallScreen />, { preloadedState: conTutorial(null) });

        fireEvent.click(screen.getByRole('button', { name: 'Salta il tutorial' }));

        await waitFor(() => expect(playerService.tutorialVisto).toHaveBeenCalled());
        expect(dialogo()).not.toBeInTheDocument();
        expect(store.getState().ui.toasts).toHaveLength(0);
        expect(store.getState().player.tutorialVistoIl).toBeNull();
      });

      test('there is a button to see it again when one wants, also after seeing it; closing it then tells nothing to the server', () => {
        renderWithProviders(<HallScreen />, { preloadedState: conTutorial('2026-12-01T10:00:00.000Z') });
        expect(dialogo()).not.toBeInTheDocument();

        fireEvent.click(screen.getByRole('button', { name: /Tutorial/ }));
        expect(dialogo()).toBeInTheDocument();
        fireEvent.click(screen.getByRole('button', { name: 'Salta il tutorial' }));

        expect(dialogo()).not.toBeInTheDocument();
        expect(playerService.tutorialVisto).not.toHaveBeenCalled();
      });
    });

    describe('the pieces of the Hall', () => {
      test('the credits are a pile of lentils as high as the amount (100 credits: two)', () => {
        const { container } = renderWithProviders(<HallScreen />, { preloadedState: state(100) });

        expect(container.querySelector('[data-livelli]')).toHaveAttribute('data-livelli', '2');
      });

      test('the button "Prendi crediti" has the same lentil as the rest of the game, not an old symbol', () => {
        renderWithProviders(<HallScreen />, { preloadedState: state() });

        expect(screen.getByRole('button', { name: /Prendi crediti/ }).querySelector('[data-lenticchia]')).not.toBeNull();
      });

      test('the buttons that were flat are pieces now: "Prendi crediti" and "Unisciti a Partita Privata"', () => {
        renderWithProviders(<HallScreen />, { preloadedState: state() });

        expect(screen.getByRole('button', { name: /Prendi crediti/ }).className).toMatch(/\bpezzo\b/);
        expect(screen.getByRole('button', { name: /Unisciti a Partita Privata/ }).className).toMatch(/\bpezzo\b/);
      });
    });

    describe('the exit from the account', () => {
      test('is an icon at the right of the title "Hall", above the credits, and not in "Il tuo account" any more', () => {
        renderWithProviders(<HallScreen />, { preloadedState: state() });

        const uscita = screen.getByRole('button', { name: "Esci dall'account" });
        const titolo = screen.getByRole('heading', { name: 'Hall' });
        expect(titolo.parentElement.parentElement).toContainElement(uscita);
        expect(uscita.textContent.trim()).toBe('');
        // The credits come after it in the page
        const crediti = screen.getByText('I tuoi crediti');
        expect(uscita.compareDocumentPosition(crediti) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

        const account = screen.getByRole('button', { name: 'Il tuo account' });
        fireEvent.click(account);
        const pannello = document.getElementById(account.getAttribute('aria-controls'));
        expect(within(pannello).queryByRole('button', { name: "Esci dall'account" })).not.toBeInTheDocument();
      });

      test('asks first: "Resta" closes the question and the player is still in', () => {
        renderWithProviders(<HallScreen />, { preloadedState: state() });

        fireEvent.click(screen.getByRole('button', { name: "Esci dall'account" }));
        expect(screen.getByRole('heading', { name: "Uscire dall'account?" })).toBeInTheDocument();
        expect(authService.logout).not.toHaveBeenCalled();

        fireEvent.click(screen.getByRole('button', { name: 'Resta' }));

        expect(screen.queryByRole('heading', { name: "Uscire dall'account?" })).not.toBeInTheDocument();
        expect(authService.logout).not.toHaveBeenCalled();
      });

      test('the key Esc closes the question too, without leaving', () => {
        renderWithProviders(<HallScreen />, { preloadedState: state() });

        fireEvent.click(screen.getByRole('button', { name: "Esci dall'account" }));
        fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });

        expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
        expect(authService.logout).not.toHaveBeenCalled();
      });

      test('"Esci" logs out, and the question says that the password is needed to come back', async () => {
        authService.logout.mockResolvedValue();
        renderWithProviders(<HallScreen />, { preloadedState: state() });

        fireEvent.click(screen.getByRole('button', { name: "Esci dall'account" }));
        expect(screen.getByText(/ti serve la password/)).toBeInTheDocument();
        fireEvent.click(screen.getByRole('button', { name: 'Esci' }));

        await waitFor(() => expect(authService.logout).toHaveBeenCalledTimes(1));
      });
    });

    describe('a private game', () => {
      const openJoin = () => fireEvent.click(screen.getByRole('button', { name: /Unisciti a Partita Privata/ }));

      test('a wrong code is explained in the field, which keeps what was typed', async () => {
        gameService.joinGameByCode.mockRejectedValue(new Error('Partita non trovata: controlla il codice'));
        renderWithProviders(<HallScreen />, { preloadedState: state() });
        openJoin();

        fireEvent.change(screen.getByLabelText('Codice Partita'), { target: { value: 'ab999zz' } });
        fireEvent.click(screen.getByRole('button', { name: 'Unisciti' }));

        await waitFor(() =>
          expect(screen.getByLabelText('Codice Partita')).toHaveAccessibleDescription('Partita non trovata: controlla il codice'),
        );
        expect(screen.getByRole('dialog')).toBeInTheDocument();
        expect(screen.getByLabelText('Codice Partita')).toHaveValue('AB-999-ZZ');
      });

      test('while it is typed the field is NOT rewritten: what the keyboard gives stays as it is (a keyboard that is composing loses characters if the page changes the text under it)', () => {
        renderWithProviders(<HallScreen />, { preloadedState: state() });
        openJoin();
        const field = screen.getByLabelText('Codice Partita');

        // The characters one by one, as a phone keyboard gives them: no hyphen is put in, no capital, nothing is cut
        for (const scritto of ['a', 'ab', 'ab1', 'ab12', 'ab123', 'ab123c', 'ab123cd']) {
          fireEvent.change(field, { target: { value: scritto } });
          expect(field).toHaveValue(scritto);
        }
      });

      test('the capitals are only to the eye (a style), and the field is set for a code: no correction, no suggestions, no capital by itself', () => {
        renderWithProviders(<HallScreen />, { preloadedState: state() });
        openJoin();
        const field = screen.getByLabelText('Codice Partita');

        expect(field.className).toContain('uppercase');
        expect(field).toHaveAttribute('placeholder', 'AB-123-CD');
        expect(field).toHaveAttribute('autocapitalize', 'characters');
        expect(field).toHaveAttribute('autocomplete', 'off');
        expect(field).toHaveAttribute('autocorrect', 'off');
        expect(field).toHaveAttribute('spellcheck', 'false');
        expect(field).toHaveAttribute('enterkeyhint', 'go');
        // The code of a game is 7 characters (9 with the hyphens), the id of before 36: no tighter limit than that
        expect(field).toHaveAttribute('maxlength', '36');
      });

      test('when the player leaves the field the code takes its format: capitals and hyphens', () => {
        renderWithProviders(<HallScreen />, { preloadedState: state() });
        openJoin();
        const field = screen.getByLabelText('Codice Partita');
        fireEvent.change(field, { target: { value: 'ab 123 cd' } });

        fireEvent.blur(field);

        expect(field).toHaveValue('AB-123-CD');
      });

      test('a pasted code takes its format at once (a paste is not typing: no keyboard is composing)', () => {
        renderWithProviders(<HallScreen />, { preloadedState: state() });
        openJoin();
        const field = screen.getByLabelText('Codice Partita');

        fireEvent.paste(field, { clipboardData: { getData: () => ' ab123cd ' } });

        expect(field).toHaveValue('AB-123-CD');
      });

      test('the code of an invitation link is shown in its format when the dialog opens', async () => {
        window.sessionStorage.setItem('combocard.codice-invito', 'ab123cd');
        renderWithProviders(<HallScreen />, { preloadedState: state() });

        expect(await screen.findByLabelText('Codice Partita')).toHaveValue('AB-123-CD');
      });

      test('with the right code the player gets in and goes to the lobby of the game the answer names', async () => {
        const game = { id: 'g-77', code: 'AB-123-CD', status: 'waiting', players: [], maxPlayers: 4, requiredCredits: 50 };
        gameService.joinGameByCode.mockResolvedValue({ success: true, gameId: 'g-77', player: { id: 'p1' } });
        gameService.getGame.mockResolvedValue(game);
        const { store } = renderWithProviders(<HallScreen />, { preloadedState: state() });
        openJoin();

        fireEvent.change(screen.getByLabelText('Codice Partita'), { target: { value: 'ab123cd' } });
        fireEvent.click(screen.getByRole('button', { name: 'Unisciti' }));

        await waitFor(() => expect(store.getState().ui.currentScreen).toBe('lobby'));
        expect(gameService.joinGameByCode).toHaveBeenCalledWith('AB-123-CD');
        expect(gameService.getGame).toHaveBeenCalledWith('g-77');
        expect(store.getState().game.currentGameId).toBe('g-77');
        expect(gameService.joinGame).not.toHaveBeenCalled();
      });

      test('an invitation that came with a link opens the dialog already filled, once', async () => {
        window.sessionStorage.setItem('combocard.codice-invito', 'AB-123-CD');
        renderWithProviders(<HallScreen />, { preloadedState: state() });

        expect(await screen.findByLabelText('Codice Partita')).toHaveValue('AB-123-CD');
        expect(window.sessionStorage.getItem('combocard.codice-invito')).toBeNull();
      });

      test('without an invitation the dialog stays closed', () => {
        window.sessionStorage.clear();
        renderWithProviders(<HallScreen />, { preloadedState: state() });

        expect(screen.queryByLabelText('Codice Partita')).not.toBeInTheDocument();
      });

      test('an empty code is asked for in the field', () => {
        renderWithProviders(<HallScreen />, { preloadedState: state() });
        openJoin();

        fireEvent.click(screen.getByRole('button', { name: 'Unisciti' }));

        expect(screen.getByLabelText('Codice Partita')).toHaveAccessibleDescription('Inserisci il codice della partita');
        expect(gameService.joinGameByCode).not.toHaveBeenCalled();
      });
    });
  });

  test('without games waiting it invites to create one', () => {
    renderWithProviders(<HallScreen />, { preloadedState: state() });

    expect(screen.getByText(/Nessuna partita in attesa/)).toBeInTheDocument();
  });

  test('a very long name does not break the header', () => {
    const long = 'A'.repeat(80);
    renderWithProviders(<HallScreen />, { preloadedState: { ...state(), player: { id: 'p1', name: long, credits: 100 } } });

    expect(screen.getByText(new RegExp(long)).className).toMatch(/break-words/);
  });
});

describe('HallScreen: the entry to the admin area', () => {
  beforeEach(() => {
    gameService.getLobby.mockResolvedValue([]);
  });

  const asRole = (role) => ({ ...state(), player: { ...state().player, role } });

  test('an admin has a button to the admin area, and it opens the screen', () => {
    const { store } = renderWithProviders(<HallScreen />, { preloadedState: asRole('admin') });

    fireEvent.click(screen.getByRole('button', { name: 'Amministrazione' }));

    expect(store.getState().ui.currentScreen).toBe('admin');
  });

  test('a player has no such button, not even a disabled one', () => {
    renderWithProviders(<HallScreen />, { preloadedState: asRole('player') });

    expect(screen.queryByRole('button', { name: 'Amministrazione' })).not.toBeInTheDocument();
    expect(screen.queryByText(/amministrazione/i)).not.toBeInTheDocument();
  });
  describe('the limits of the new game come from the server', () => {
    const openCreate = () => fireEvent.click(screen.getByRole('button', { name: /Crea Nuova Partita/ }));
    const type = (label, value) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
    const PLAYERS = 'Numero massimo giocatori';
    const CREDITS = 'Crediti richiesti per partecipare';

    test('the settings are read when the hall opens', async () => {
      renderWithProviders(<HallScreen />, { preloadedState: state() });

      await waitFor(() => expect(settingsService.getSettings).toHaveBeenCalled());
    });

    test('the players field has the interval of the server, says it, and starts from the maximum', () => {
      renderWithProviders(<HallScreen />, { preloadedState: state(500, serve({ minPlayers: 3, maxPlayers: 8 })) });

      openCreate();

      const field = screen.getByLabelText(PLAYERS);
      expect(field).toHaveAttribute('min', '3');
      expect(field).toHaveAttribute('max', '8');
      expect(field).toHaveAccessibleDescription(/Da 3 a 8 giocatori/);
      expect(field).toHaveValue(8);
    });

    test('a number of players outside the interval of the server is explained with that interval', () => {
      renderWithProviders(<HallScreen />, { preloadedState: state(500, serve({ minPlayers: 3, maxPlayers: 8 })) });
      openCreate();

      type(PLAYERS, '9');
      fireEvent.click(screen.getByRole('button', { name: /Crea Partita/ }));

      expect(screen.getByLabelText(PLAYERS)).toHaveAccessibleDescription('Da 3 a 8 giocatori');
      expect(gameService.createGame).not.toHaveBeenCalled();
    });

    test('the fee starts from the one of the server, or from what the player has, and never below the minimum', () => {
      const { unmount } = renderWithProviders(<HallScreen />, { preloadedState: state(500, serve({ requiredCredits: 150 })) });
      openCreate();
      expect(screen.getByLabelText(CREDITS)).toHaveValue(150);
      unmount();

      const poor = renderWithProviders(<HallScreen />, { preloadedState: state(30, serve({ requiredCredits: 150 })) });
      openCreate();
      expect(screen.getByLabelText(CREDITS)).toHaveValue(30);
      poor.unmount();

      renderWithProviders(<HallScreen />, { preloadedState: state(0, serve({ requiredCredits: 150 })) });
      openCreate();
      expect(screen.getByLabelText(CREDITS)).toHaveValue(1);
    });

    test('the fee field has the limits of the server, and says them', () => {
      renderWithProviders(<HallScreen />, { preloadedState: state() });

      openCreate();

      expect(screen.getByLabelText(CREDITS)).toHaveAttribute('min', '1');
      expect(screen.getByLabelText(CREDITS)).toHaveAttribute('max', '10000');
      expect(screen.getByLabelText(CREDITS)).toHaveAccessibleDescription(/Da 1 a 10000 crediti/);
    });

    test('a fee of 5 is accepted and sent: the old minimum of 10 does not exist', () => {
      gameService.createGame.mockResolvedValue({ gameId: 'g1' });
      renderWithProviders(<HallScreen />, { preloadedState: state(100) });
      openCreate();

      type(CREDITS, '5');
      fireEvent.click(screen.getByRole('button', { name: /Crea Partita/ }));

      expect(gameService.createGame).toHaveBeenCalledWith(expect.objectContaining({ requiredCredits: 5 }));
    });

    test.each(['0', '10001'])('a fee of %s is explained with the limits of the server, and nothing is sent', (value) => {
      renderWithProviders(<HallScreen />, { preloadedState: state(20000) });
      openCreate();

      type(CREDITS, value);
      fireEvent.click(screen.getByRole('button', { name: /Crea Partita/ }));

      expect(screen.getByLabelText(CREDITS)).toHaveAccessibleDescription('Da 1 a 10000 crediti');
      expect(gameService.createGame).not.toHaveBeenCalled();
    });

    test('while the settings are being read there is no number in the fields and the game cannot be created', () => {
      settingsService.getSettings.mockReturnValue(new Promise(() => {}));
      renderWithProviders(<HallScreen />, { preloadedState: state(100, { ...noSettings, status: 'loading' }) });

      openCreate();

      expect(screen.getByLabelText(CREDITS)).toHaveDisplayValue('');
      expect(screen.getByLabelText(PLAYERS)).toHaveDisplayValue('');
      expect(screen.getByRole('button', { name: /Crea Partita/ })).toBeDisabled();
    });

    test('if the settings cannot be read the form says so and "Riprova" reads them again, with no invented number', async () => {
      settingsService.getSettings.mockRejectedValue(new Error('Impossibile contattare il server'));
      renderWithProviders(<HallScreen />, { preloadedState: state(100, noSettings) });
      openCreate();

      expect(await screen.findByText('Impossibile contattare il server')).toBeInTheDocument();
      expect(screen.getByLabelText(CREDITS)).toHaveDisplayValue('');
      expect(screen.getByRole('button', { name: /Crea Partita/ })).toBeDisabled();

      serve({ maxPlayers: 6 });
      fireEvent.click(screen.getByRole('button', { name: 'Riprova' }));

      await waitFor(() => expect(screen.getByLabelText(PLAYERS)).toHaveValue(6));
      expect(screen.getByRole('button', { name: /Crea Partita/ })).toBeEnabled();
      expect(screen.queryByText('Impossibile contattare il server')).not.toBeInTheDocument();
    });

    test('opening the form reads the settings again: a change of the admin is seen without reloading', async () => {
      serve({ maxPlayers: 8 });
      renderWithProviders(<HallScreen />, { preloadedState: state(100, { ...readySettings }) });

      openCreate();

      await waitFor(() => expect(screen.getByLabelText(PLAYERS)).toHaveAttribute('max', '8'));
    });

    test('values that change while the form is open: what the user wrote stays, and the sending checks the new limits', async () => {
      const { store } = renderWithProviders(<HallScreen />, { preloadedState: state(500) });
      openCreate();
      type(PLAYERS, '7');

      serve({ maxPlayers: 6 });
      store.dispatch(fetchSettings());
      await waitFor(() => expect(screen.getByLabelText(PLAYERS)).toHaveAttribute('max', '6'));

      expect(screen.getByLabelText(PLAYERS)).toHaveDisplayValue('7');
      fireEvent.click(screen.getByRole('button', { name: /Crea Partita/ }));
      expect(screen.getByLabelText(PLAYERS)).toHaveAccessibleDescription('Da 2 a 6 giocatori');
      expect(gameService.createGame).not.toHaveBeenCalled();
    });
  });
});

describe('HallScreen: the e-mail', () => {
  const withEmail = (email) => ({ ...state(), player: { id: 'p1', name: 'Anna', credits: 100, email } });

  beforeEach(() => {
    gameService.getLobby.mockResolvedValue([]);
    settingsService.getSettings.mockResolvedValue({ values: readySettings.values, limits: readySettings.limits, defaults: readySettings.values });
  });

  test('has the button of the rules, with no value that can change', () => {
    renderWithProviders(<HallScreen />, { preloadedState: withEmail({ address: 'anna@example.com', verified: true }) });

    fireEvent.click(screen.getByRole('button', { name: 'Le regole' }));

    expect(screen.getByRole('dialog', { name: 'Le regole del gioco' })).not.toHaveTextContent('Si gioca da');
  });

  test('a player with an address not verified sees the notice, and it opens the verification and sends the code', async () => {
    authService.requestEmailCode.mockResolvedValue({ address: 'anna@example.com', verified: false, codeSent: true });
    renderWithProviders(<HallScreen />, { preloadedState: withEmail({ address: 'anna@example.com', verified: false }) });

    expect(screen.getByRole('status')).toHaveTextContent('Verifica la tua e-mail');
    fireEvent.click(screen.getByRole('button', { name: 'Verifica e-mail' }));

    expect(await screen.findByRole('dialog')).toHaveTextContent('anna@example.com');
    await waitFor(() => expect(authService.requestEmailCode).toHaveBeenCalledTimes(1));
    expect(await screen.findByText(/Ti abbiamo mandato un codice di 6 cifre a/)).toBeInTheDocument();
  });

  test('a player with the address verified does not see the notice', () => {
    renderWithProviders(<HallScreen />, { preloadedState: withEmail({ address: 'anna@example.com', verified: true }) });

    expect(screen.queryByRole('button', { name: 'Verifica e-mail' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Aggiungi e-mail' })).not.toBeInTheDocument();
  });

  test('"Cambia e-mail" is beside the deletion of the account, and after the change the verification opens', async () => {
    authService.setEmail.mockResolvedValue({ address: 'new@example.com', verified: false, codeSent: true });
    renderWithProviders(<HallScreen />, { preloadedState: withEmail({ address: 'anna@example.com', verified: true }) });

    fireEvent.click(screen.getByRole('button', { name: 'Il tuo account' }));
    fireEvent.click(screen.getByRole('button', { name: 'Cambia e-mail' }));
    fireEvent.change(await screen.findByLabelText('Nuovo indirizzo e-mail'), { target: { value: 'new@example.com' } });
    fireEvent.change(screen.getByLabelText('La tua password'), { target: { value: 'my password' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salva e-mail' }));

    expect(await screen.findByLabelText('Il codice che ti abbiamo mandato')).toBeInTheDocument();
    // The code left with the change of address: the dialog does not send a second one
    expect(authService.requestEmailCode).not.toHaveBeenCalled();
  });

  test('without an address the button says add', () => {
    renderWithProviders(<HallScreen />, { preloadedState: withEmail(null) });

    expect(screen.getAllByRole('button', { name: 'Aggiungi e-mail' }).length).toBeGreaterThan(0);
  });
});

describe('the Hall: one main action, the account out of the way', () => {
  beforeEach(() => {
    gameService.getLobby.mockResolvedValue([]);
    settingsService.getSettings.mockResolvedValue({ values: readySettings.values, limits: readySettings.limits, defaults: readySettings.values });
  });

  const lobby = { id: 'g1', creatorName: 'Bruno', playerCount: 1, maxPlayers: 4, requiredCredits: 50 };
  const oro = (container) => [...container.querySelectorAll('button')].filter((b) => /(^|\s)bg-oro(\s|$)/.test(b.className));

  test('only "Crea Nuova Partita" is gold: the credits, the rows to join and the exits are quiet', () => {
    const { container } = renderWithProviders(<HallScreen />, {
      preloadedState: { ...state(), game: { ...state().game, lobbies: [lobby] }, player: { id: 'p1', name: 'Anna', credits: 100, email: { address: 'a@b.it', verified: true } } },
    });

    expect(oro(container).map((b) => b.textContent)).toEqual(['Crea Nuova Partita']);
    expect(screen.getByRole('button', { name: 'Prendi crediti' }).className).not.toMatch(/border-oro|text-oro/);
    expect(screen.getByRole('button', { name: 'Unisciti' }).className).not.toMatch(/bg-oro/);
  });

  test('the way in of an admin is a link like the others, not gold', () => {
    renderWithProviders(<HallScreen />, { preloadedState: { ...state(), player: { id: 'p1', name: 'Anna', credits: 100, role: 'admin' } } });

    // Not gold at rest (it may light up on hover, like the other links)
    expect(screen.getByRole('button', { name: /Amministrazione/ }).className).not.toMatch(/(^|\s)text-oro/);
  });

  test('the links of every day stay in view: the history and the rules', () => {
    renderWithProviders(<HallScreen />, { preloadedState: state() });

    expect(screen.getByRole('button', { name: /Storico e statistiche/ })).toBeVisible();
    expect(screen.getByRole('button', { name: /Le regole/ })).toBeVisible();
  });

  test('"Il tuo account" is closed: the e-mail and the deletion are inside, and the deletion comes last', () => {
    // With the address verified the banner is not there, so the e-mail button can only be the one of the account
    renderWithProviders(<HallScreen />, { preloadedState: { ...state(), player: { id: 'p1', name: 'Anna', credits: 100, email: { address: 'a@b.it', verified: true } } } });
    const account = screen.getByRole('button', { name: 'Il tuo account' });

    expect(account).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('button', { name: 'Elimina il mio account' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /e-mail$/ })).not.toBeInTheDocument();

    fireEvent.click(account);

    expect(account).toHaveAttribute('aria-expanded', 'true');
    const nomi = screen.getAllByRole('button').map((b) => b.textContent);
    expect(nomi.indexOf('Elimina il mio account')).toBeGreaterThan(nomi.indexOf('Cambia e-mail'));
    expect(nomi.indexOf('Cambia e-mail')).toBeGreaterThan(nomi.indexOf('Il tuo account'));
    expect(screen.getByRole('button', { name: 'Cambia e-mail' })).toBeVisible();
  });
});

describe('the Hall: the rhythm of the game', () => {
  beforeEach(() => {
    gameService.getLobby.mockResolvedValue([]);
    settingsService.getSettings.mockResolvedValue({ values: readySettings.values, limits: readySettings.limits, defaults: readySettings.values, ritmi: readySettings.ritmi });
  });
  const openCreate = () => fireEvent.click(screen.getByRole('button', { name: /Crea Nuova Partita/ }));
  const gruppo = () => screen.getByRole('radiogroup', { name: 'Ritmo del gioco' });

  test('the form opens with the rhythm as its first control: three choices, each with its numbers, and Normale is chosen', () => {
    renderWithProviders(<HallScreen />, { preloadedState: state() });
    openCreate();

    const scelte = within(gruppo()).getAllByRole('radio');
    expect(scelte.map((r) => r.value)).toEqual(['tranquillo', 'normale', 'veloce']);
    expect(scelte.map((r) => r.checked)).toEqual([false, true, false]);
    expect(within(gruppo()).getByLabelText(/Tranquillo/)).toHaveAccessibleDescription('una carta ogni 15 secondi, turno di 2 minuti, senza cartellini');
    expect(within(gruppo()).getByLabelText(/Normale/)).toHaveAccessibleDescription('una carta ogni 8 secondi, turno di 1 minuto, con i cartellini');
    expect(within(gruppo()).getByLabelText(/Veloce/)).toHaveAccessibleDescription('una carta ogni 5 secondi, turno di 45 secondi, con i cartellini');
    // The first control of the dialog, before the fee
    const dialog = screen.getByRole('dialog');
    const primo = dialog.querySelector('input, select, textarea');
    expect(primo.name).toBe('ritmo');
  });

  test('the rows are whole rows of 44 px to tap', () => {
    renderWithProviders(<HallScreen />, { preloadedState: state() });
    openCreate();

    within(gruppo()).getAllByRole('radio').forEach((radio) => {
      expect(radio.closest('label').className).toMatch(/min-h-\[44px\]/);
      expect(radio.className).toMatch(/shrink-0/);
    });
  });

  test('the choice goes to the server with the game', async () => {
    gameService.createGame.mockResolvedValue({ gameId: 'g1' });
    gameService.joinGame.mockResolvedValue({ gameId: 'g1' });
    gameService.getGame.mockResolvedValue({ id: 'g1', status: 'waiting', players: [] });
    renderWithProviders(<HallScreen />, { preloadedState: state() });
    openCreate();

    fireEvent.click(within(gruppo()).getByLabelText(/Tranquillo/));
    fireEvent.click(screen.getByRole('button', { name: /Crea Partita/ }));

    await waitFor(() => expect(gameService.createGame).toHaveBeenCalledWith(expect.objectContaining({ ritmo: 'tranquillo' })));
  });

  test('without a choice the game is Normale', async () => {
    gameService.createGame.mockResolvedValue({ gameId: 'g1' });
    gameService.joinGame.mockResolvedValue({ gameId: 'g1' });
    gameService.getGame.mockResolvedValue({ id: 'g1', status: 'waiting', players: [] });
    renderWithProviders(<HallScreen />, { preloadedState: state() });
    openCreate();

    fireEvent.click(screen.getByRole('button', { name: /Crea Partita/ }));

    await waitFor(() => expect(gameService.createGame).toHaveBeenCalledWith(expect.objectContaining({ ritmo: 'normale' })));
  });

  test('when only the creator draws, the descriptions say only the wait (there is no turn and no card)', () => {
    renderWithProviders(<HallScreen />, { preloadedState: state() });
    openCreate();

    fireEvent.click(screen.getByLabelText(/Solo il creatore/));

    expect(within(gruppo()).getByLabelText(/Tranquillo/)).toHaveAccessibleDescription('una carta ogni 15 secondi');
    expect(within(gruppo()).getByLabelText(/Veloce/)).toHaveAccessibleDescription('una carta ogni 5 secondi');
  });

  test('without the rhythms from the server (an old answer) the form has no such choice, and the game goes with no rhythm', async () => {
    const senza = { ...readySettings, ritmi: null };
    gameService.createGame.mockResolvedValue({ gameId: 'g1' });
    gameService.joinGame.mockResolvedValue({ gameId: 'g1' });
    gameService.getGame.mockResolvedValue({ id: 'g1', status: 'waiting', players: [] });
    settingsService.getSettings.mockResolvedValue({ values: senza.values, limits: senza.limits, defaults: senza.values });
    renderWithProviders(<HallScreen />, { preloadedState: { ...state(100, senza) } });
    openCreate();

    expect(screen.queryByRole('radiogroup', { name: 'Ritmo del gioco' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Crea Partita/ }));
    await waitFor(() => expect(gameService.createGame).toHaveBeenCalled());
    expect(gameService.createGame.mock.calls[0][0].ritmo).toBeUndefined();
  });

  test('in the list a game that is not Normale says its rhythm; Normale and the games with none say nothing', async () => {
    gameService.getLobby.mockResolvedValue([
      { id: 'a', creatorName: 'Anna', playerCount: 1, maxPlayers: 4, requiredCredits: 50, ritmo: 'tranquillo' },
      { id: 'b', creatorName: 'Bruno', playerCount: 1, maxPlayers: 4, requiredCredits: 50, ritmo: 'normale' },
      { id: 'c', creatorName: 'Carla', playerCount: 1, maxPlayers: 4, requiredCredits: 50, ritmo: 'veloce' },
      { id: 'd', creatorName: 'Dario', playerCount: 1, maxPlayers: 4, requiredCredits: 50 },
    ]);
    renderWithProviders(<HallScreen />, { preloadedState: state() });

    const righe = await screen.findAllByRole('listitem');
    const testo = (nome) => righe.find((r) => r.textContent.includes(nome)).textContent;
    expect(testo('Anna')).toContain('Ritmo tranquillo');
    expect(testo('Carla')).toContain('Ritmo veloce');
    expect(testo('Bruno')).not.toMatch(/Ritmo/);
    expect(testo('Dario')).not.toMatch(/Ritmo/);
  });
});
