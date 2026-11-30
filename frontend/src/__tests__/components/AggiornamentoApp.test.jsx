import React from 'react';
import { screen, fireEvent, act } from '@testing-library/react';
import '@testing-library/jest-dom';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { AggiornamentoApp } from '../../components/notices';
import { renderWithProviders } from '../test-utils';

vi.mock('virtual:pwa-register/react', () => ({ useRegisterSW: vi.fn() }));

const worker = ({ needRefresh = false, update = vi.fn() } = {}) => {
  useRegisterSW.mockReturnValue({
    needRefresh: [needRefresh, vi.fn()],
    offlineReady: [false, vi.fn()],
    updateServiceWorker: update,
  });
  return update;
};

const inGame = (status) => ({
  player: { id: 'p1', name: 'Anna', credits: 0 },
  game: { lobbies: [], currentGameId: 'g1', currentPlayer: null, game: { id: 'g1', status, players: [] } },
});
const inHall = () => ({ player: { id: 'p1', name: 'Anna', credits: 0 }, game: { lobbies: [], currentGameId: null, currentPlayer: null, game: null } });

describe('AggiornamentoApp', () => {
  test('says nothing while there is no new version', () => {
    worker({ needRefresh: false });
    renderWithProviders(<AggiornamentoApp />, { preloadedState: inHall() });

    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  test('a new version is told, and "Ricarica" applies it: the page is reloaded with the new worker', () => {
    const update = worker({ needRefresh: true });
    renderWithProviders(<AggiornamentoApp />, { preloadedState: inHall() });

    expect(screen.getByRole('status')).toHaveTextContent('Nuova versione disponibile');
    const button = screen.getByRole('button', { name: 'Ricarica' });
    expect(button.className).toContain('min-h-[44px]');
    fireEvent.click(button);

    expect(update).toHaveBeenCalledWith(true);
  });

  test('"Più tardi" hides it, and it does not come back by itself', () => {
    worker({ needRefresh: true });
    renderWithProviders(<AggiornamentoApp />, { preloadedState: inHall() });

    fireEvent.click(screen.getByRole('button', { name: 'Più tardi' }));

    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  test('in a game in progress it does not offer to reload: it says to update after the game', () => {
    const update = worker({ needRefresh: true });
    renderWithProviders(<AggiornamentoApp />, { preloadedState: inGame('playing') });

    expect(screen.getByRole('status')).toHaveTextContent('Nuova versione disponibile');
    expect(screen.getByRole('status')).toHaveTextContent('quando la partita finisce');
    expect(screen.queryByRole('button', { name: 'Ricarica' })).not.toBeInTheDocument();
    expect(update).not.toHaveBeenCalled();
  });

  test.each(['waiting', 'finished'])('in a game that is %s the update can be applied', (status) => {
    worker({ needRefresh: true });
    renderWithProviders(<AggiornamentoApp />, { preloadedState: inGame(status) });

    expect(screen.getByRole('button', { name: 'Ricarica' })).toBeInTheDocument();
  });

  describe('the check for a new version', () => {
    beforeEach(() => vi.useFakeTimers());
    afterEach(() => vi.useRealTimers());

    test('an app that stays open for days looks for a new version every hour', () => {
      worker();
      renderWithProviders(<AggiornamentoApp />, { preloadedState: inHall() });
      const { onRegisteredSW } = useRegisterSW.mock.calls[0][0];
      const registration = { update: vi.fn() };

      onRegisteredSW('/sw.js', registration);
      expect(registration.update).not.toHaveBeenCalled();
      act(() => vi.advanceTimersByTime(60 * 60 * 1000));

      expect(registration.update).toHaveBeenCalledTimes(1);
    });

    test('without a registration (no worker) there is nothing to check', () => {
      worker();
      renderWithProviders(<AggiornamentoApp />, { preloadedState: inHall() });
      const { onRegisteredSW } = useRegisterSW.mock.calls[0][0];

      expect(() => onRegisteredSW('/sw.js', undefined)).not.toThrow();
    });
  });
});
