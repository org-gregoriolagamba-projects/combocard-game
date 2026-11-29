import React from 'react';
import { screen, fireEvent, waitFor, within } from '@testing-library/react';
import '@testing-library/jest-dom';
import { RegoleScreen } from '../../components/game';
import { renderWithProviders, readySettings } from '../test-utils';
import * as playerService from '../../services/playerService';
import * as settingsService from '../../services/settingsService';

vi.mock('../../services/playerService');
vi.mock('../../services/settingsService');

const noSettings = { values: null, limits: null, status: 'idle', error: null, requestId: null };
const state = (settings = readySettings) => ({
  player: { id: 'p1', name: 'Anna', credits: 0, regoleAccettateIl: null },
  settings,
});
const serve = (values = {}) => settingsService.getSettings.mockResolvedValue({
  values: { ...readySettings.values, ...values },
  limits: readySettings.limits,
  defaults: readySettings.values,
});

const label = /Ho letto l'essenziale delle regole/;
const openAll = () => fireEvent.click(screen.getByRole('button', { name: 'Leggi tutte le regole' }));

describe('RegoleScreen: the rules every new player must read', () => {
  beforeEach(() => {
    serve();
  });

  test('says why it is there and gives the essential, with the whole rules closed under a button', () => {
    renderWithProviders(<RegoleScreen />, { preloadedState: state() });

    expect(screen.getByRole('heading', { name: 'Prima di giocare: le regole' })).toBeInTheDocument();
    expect(screen.getByText(/non inizia finché tutti i giocatori nuovi/)).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: "L'essenziale" })).toBeInTheDocument();
    expect(within(screen.getByRole('list')).getByText(/perdi i crediti d'ingresso/)).toBeInTheDocument();
    // The whole rules are there, closed: their sections are not seen until the button opens them
    expect(screen.getByRole('button', { name: 'Leggi tutte le regole' })).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('heading', { name: 'Come funziona una partita' })).not.toBeInTheDocument();
  });

  test('"Leggi tutte le regole" opens the whole rules, the same sections as the dialog "Le regole"', () => {
    renderWithProviders(<RegoleScreen />, { preloadedState: state() });

    openAll();

    expect(screen.getByRole('button', { name: 'Leggi tutte le regole' })).toHaveAttribute('aria-expanded', 'true');
    for (const titolo of ['Lo scopo', 'Come funziona una partita', 'La cartella', 'Le collezioni', 'Il Jolly', 'Come finisce']) {
      expect(screen.getByRole('heading', { name: titolo })).toBeInTheDocument();
    }
  });

  test('the declaration can be ticked at once, without scrolling anything, and only then the player can continue', () => {
    renderWithProviders(<RegoleScreen />, { preloadedState: state() });

    const casella = screen.getByLabelText(label);
    expect(casella).toBeEnabled();
    expect(screen.queryByText(/Scorri fino in fondo/)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Confermo e continuo' })).toBeDisabled();

    fireEvent.click(casella);

    expect(screen.getByRole('button', { name: 'Confermo e continuo' })).toBeEnabled();
  });

  test('the declaration does not say that everything was read: only the essential', () => {
    renderWithProviders(<RegoleScreen />, { preloadedState: state() });

    expect(screen.queryByLabelText(/letto e compreso/)).not.toBeInTheDocument();
    expect(screen.getByLabelText(label)).toBeInTheDocument();
  });

  test('confirming tells the server and stores the date', async () => {
    playerService.acceptRules.mockResolvedValue({ regoleAccettateIl: '2026-11-03T10:00:00.000Z' });
    const { store } = renderWithProviders(<RegoleScreen />, { preloadedState: state() });
    fireEvent.click(screen.getByLabelText(label));

    fireEvent.click(screen.getByRole('button', { name: 'Confermo e continuo' }));

    await waitFor(() => expect(store.getState().player.regoleAccettateIl).toBe('2026-11-03T10:00:00.000Z'));
    expect(playerService.acceptRules).toHaveBeenCalledWith('p1');
  });

  test('a double tap confirms once', async () => {
    playerService.acceptRules.mockResolvedValue({ regoleAccettateIl: '2026-11-03T10:00:00.000Z' });
    renderWithProviders(<RegoleScreen />, { preloadedState: state() });
    fireEvent.click(screen.getByLabelText(label));

    const conferma = screen.getByRole('button', { name: 'Confermo e continuo' });
    fireEvent.click(conferma);
    fireEvent.click(conferma);

    await waitFor(() => expect(playerService.acceptRules).toHaveBeenCalledTimes(1));
  });

  test('if the server cannot be reached the reason is shown and the player can try again', async () => {
    playerService.acceptRules.mockRejectedValue(new Error('Impossibile contattare il server: controlla la connessione e riprova'));
    renderWithProviders(<RegoleScreen />, { preloadedState: state() });
    fireEvent.click(screen.getByLabelText(label));

    fireEvent.click(screen.getByRole('button', { name: 'Confermo e continuo' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Impossibile contattare il server');
    expect(screen.getByRole('button', { name: 'Confermo e continuo' })).toBeEnabled();
  });

  describe('the numbers of the rules are the ones of the server', () => {
    test('with the settings already read, the rules say them', () => {
      renderWithProviders(<RegoleScreen />, { preloadedState: state({ ...readySettings, values: { ...readySettings.values, minPlayers: 3, maxPlayers: 8, drawCooldownSeconds: 12 } }) });

      expect(screen.getByText(/Si gioca da 3 a 8\./)).toBeInTheDocument();
      expect(screen.getByText(/Estrae una carta alla volta/)).toHaveTextContent('almeno 12 secondi');
      expect(settingsService.getSettings).not.toHaveBeenCalled();
    });

    test('without them the screen reads them, and the numbers appear', async () => {
      serve({ maxPlayers: 7 });
      renderWithProviders(<RegoleScreen />, { preloadedState: state(noSettings) });

      expect(screen.getByText(/Il numero di giocatori lo decide chi gestisce il gioco/)).toBeInTheDocument();
      expect(await screen.findByText(/Si gioca da 2 a 7\./)).toBeInTheDocument();
    });

    test('if they cannot be read the rules say so with "Riprova", and no number is invented', async () => {
      settingsService.getSettings.mockRejectedValue(new Error('Impossibile contattare il server'));
      renderWithProviders(<RegoleScreen />, { preloadedState: state(noSettings) });
      openAll();

      expect(await screen.findByText('Impossibile contattare il server')).toBeInTheDocument();
      expect(screen.getByText(/Il numero di giocatori lo decide chi gestisce il gioco/)).toBeInTheDocument();

      serve({ maxPlayers: 6 });
      fireEvent.click(screen.getByRole('button', { name: 'Riprova' }));

      expect(await screen.findByText(/Si gioca da 2 a 6\./)).toBeInTheDocument();
      expect(screen.queryByText('Impossibile contattare il server')).not.toBeInTheDocument();
    });
  });
});
