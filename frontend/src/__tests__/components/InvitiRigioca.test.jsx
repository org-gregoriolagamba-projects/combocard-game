import React from 'react';
import { screen, fireEvent, waitFor, act } from '@testing-library/react';
import '@testing-library/jest-dom';
import InvitiRigioca from '../../components/game/InvitiRigioca';
import { renderWithProviders } from '../test-utils';
import * as gameService from '../../services/gameService';

vi.mock('../../services/gameService');

const NOW = new Date('2026-12-04T10:00:00Z').getTime();
const invito = (extra = {}) => ({ gameId: 'g2', daGameId: 'g1', creatore: 'Anna', maxPlayers: 4, requiredCredits: 150, scade: NOW + 7 * 60000, ...extra });
const stato = (inviti, credits = 500) => ({
  player: { id: 'bruno', name: 'Bruno', credits },
  rigioca: { inviti },
});

describe('InvitiRigioca: the invitations to play again, in the hall', () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: NOW, toFake: ['Date', 'setInterval', 'clearInterval'] });
  });
  afterEach(() => vi.useRealTimers());

  test('with no invitation it shows nothing', () => {
    const { container } = renderWithProviders(<InvitiRigioca />, { preloadedState: stato([]) });

    expect(container).toBeEmptyDOMElement();
  });

  test('says who proposed it, the fee, and the minutes left, and has "Entra" and "Ignora"', () => {
    renderWithProviders(<InvitiRigioca />, { preloadedState: stato([invito()]) });

    const riquadro = screen.getByRole('region', { name: 'Inviti a rigiocare' });
    expect(riquadro).toHaveTextContent('Anna propone di rigiocare');
    expect(riquadro).toHaveTextContent('150 crediti');
    expect(riquadro).toHaveTextContent('7 minuti');
    expect(screen.getByRole('button', { name: 'Entra' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Ignora' })).toBeEnabled();
  });

  test('says "1 minuto" for exactly one minute, and a player with no credits field counts as having none', () => {
    renderWithProviders(<InvitiRigioca />, {
      preloadedState: { player: { id: 'bruno', name: 'Bruno' }, rigioca: { inviti: [invito({ scade: NOW + 60000 })] } },
    });

    expect(screen.getByRole('region')).toHaveTextContent('Restano 1 minuto.');
    expect(screen.getByRole('button', { name: 'Entra' })).toBeDisabled();
  });

  test('says "meno di un minuto" when less than a minute is left', () => {
    renderWithProviders(<InvitiRigioca />, { preloadedState: stato([invito({ scade: NOW + 20000 })]) });

    expect(screen.getByRole('region')).toHaveTextContent('meno di un minuto');
  });

  test('the time left follows the clock, and an invitation that ended goes away by itself', () => {
    renderWithProviders(<InvitiRigioca />, { preloadedState: stato([invito({ scade: NOW + 90000 })]) });
    expect(screen.getByRole('region')).toHaveTextContent('2 minuti');

    act(() => vi.advanceTimersByTime(60000));
    expect(screen.getByRole('region')).toHaveTextContent('meno di un minuto');

    act(() => vi.advanceTimersByTime(60000));
    expect(screen.queryByRole('region')).not.toBeInTheDocument();
  });

  test('"Entra" joins the new game and opens its lobby', async () => {
    gameService.joinGame.mockResolvedValue({ success: true });
    gameService.getGame.mockResolvedValue({ id: 'g2', status: 'waiting', players: [] });
    const { store } = renderWithProviders(<InvitiRigioca />, { preloadedState: stato([invito()]) });

    fireEvent.click(screen.getByRole('button', { name: 'Entra' }));

    await waitFor(() => expect(store.getState().ui.currentScreen).toBe('lobby'));
    expect(gameService.joinGame).toHaveBeenCalledWith('g2');
    expect(store.getState().game.game).toMatchObject({ id: 'g2' });
    expect(store.getState().rigioca.inviti).toEqual([]);
  });

  test('if the server refuses, the reason is told and the invitation stays', async () => {
    gameService.joinGame.mockRejectedValue(new Error('Non hai crediti sufficienti'));
    const { store } = renderWithProviders(<InvitiRigioca />, { preloadedState: stato([invito()]) });

    fireEvent.click(screen.getByRole('button', { name: 'Entra' }));

    await waitFor(() => expect(store.getState().ui.toasts.map((t) => t.message)).toContain('Non hai crediti sufficienti'));
    expect(store.getState().rigioca.inviti).toHaveLength(1);
  });

  test('without the credits for the fee "Entra" is off and says how many are needed', () => {
    renderWithProviders(<InvitiRigioca />, { preloadedState: stato([invito()], 100) });

    expect(screen.getByRole('button', { name: 'Entra' })).toBeDisabled();
    expect(screen.getByRole('region')).toHaveTextContent('Servono 150 crediti');
  });

  test('"Ignora" takes the invitation away and tells the server (a seat less in the new game)', async () => {
    gameService.declineRematch.mockResolvedValue({ success: true });
    const { store } = renderWithProviders(<InvitiRigioca />, { preloadedState: stato([invito()]) });

    fireEvent.click(screen.getByRole('button', { name: 'Ignora' }));

    expect(store.getState().rigioca.inviti).toEqual([]);
    expect(screen.queryByRole('region')).not.toBeInTheDocument();
    await waitFor(() => expect(gameService.declineRematch).toHaveBeenCalledWith('g2'));
  });

  test('if the server cannot be told (offline, the invitation is over) the invitation goes away all the same, with no error', async () => {
    gameService.declineRematch.mockRejectedValue(new Error('offline'));
    const { store } = renderWithProviders(<InvitiRigioca />, { preloadedState: stato([invito()]) });

    fireEvent.click(screen.getByRole('button', { name: 'Ignora' }));

    await waitFor(() => expect(gameService.declineRematch).toHaveBeenCalled());
    expect(store.getState().rigioca.inviti).toEqual([]);
    expect(store.getState().ui?.toasts ?? []).toHaveLength(0);
  });

  test('more invitations are listed, each with its buttons', () => {
    renderWithProviders(<InvitiRigioca />, { preloadedState: stato([invito(), invito({ gameId: 'g4', creatore: 'Carlo' })]) });

    expect(screen.getAllByRole('button', { name: 'Entra' })).toHaveLength(2);
    expect(screen.getByRole('region')).toHaveTextContent('Carlo propone di rigiocare');
  });

  test('while one is joining the buttons are off, so a double tap joins once', async () => {
    gameService.joinGame.mockResolvedValue({ success: true });
    gameService.getGame.mockResolvedValue({ id: 'g2', status: 'waiting', players: [] });
    renderWithProviders(<InvitiRigioca />, { preloadedState: stato([invito()]) });
    const entra = screen.getByRole('button', { name: 'Entra' });

    fireEvent.click(entra);

    expect(screen.getByRole('button', { name: 'Entra' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Ignora' })).toBeDisabled();
    fireEvent.click(entra);
    await waitFor(() => expect(gameService.joinGame).toHaveBeenCalledTimes(1));
  });

  test('if the game of the invitation is gone ("not found") the card goes away and the player is told, not left with a button that does nothing', async () => {
    gameService.joinGame.mockRejectedValue(new Error('Partita non trovata: controlla il codice'));
    const { store } = renderWithProviders(<InvitiRigioca />, { preloadedState: stato([invito()]) });

    fireEvent.click(screen.getByRole('button', { name: 'Entra' }));

    await waitFor(() => expect(store.getState().rigioca.inviti).toEqual([]));
    expect(store.getState().ui.toasts.map((t) => t.message)).toEqual(["L'invito a rigiocare non c'è più"]);
    expect(screen.queryByRole('region')).not.toBeInTheDocument();
  });
});
