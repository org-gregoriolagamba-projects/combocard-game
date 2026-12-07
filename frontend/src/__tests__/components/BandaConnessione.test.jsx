import React from 'react';
import { screen, fireEvent, act } from '@testing-library/react';
import '@testing-library/jest-dom';
import { BandaConnessione } from '../../components/notices';
import socketService from '../../services/socketService';
import { renderWithProviders } from '../test-utils';

vi.mock('../../services/socketService', () => ({
  __esModule: true,
  default: { connect: vi.fn(), disconnect: vi.fn(), getSocket: vi.fn(), riconnetti: vi.fn(), onStato: vi.fn() },
}));

const state = (connessione, playerId = 'p1') => ({
  player: { id: playerId, name: 'Anna', credits: 0 },
  ui: { toasts: [], currentScreen: 'game', modals: {}, isLoading: false, vittoriaRecente: null, connessione },
});
const problem = (stato, tentativo = 0, dal = Date.now()) => ({ stato, tentativo, dal });

describe('BandaConnessione', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  describe('stays in view', () => {
    afterEach(() => {
      delete HTMLElement.prototype.offsetHeight;
      document.documentElement.style.removeProperty('--banda-h');
    });

    test('is fixed at the top (above the sticky header of the game) and says its height to the page', () => {
      Object.defineProperty(HTMLElement.prototype, 'offsetHeight', { configurable: true, get: () => 48 });
      renderWithProviders(<BandaConnessione />, { preloadedState: state(problem('riprovo', 0, Date.now() - 3000)) });

      const banda = screen.getByRole('status');
      expect(banda.className).toMatch(/\bsticky\b/);
      expect(banda.className).toMatch(/\btop-0\b/);
      expect(banda.className).toMatch(/\bz-40\b/);
      expect(document.documentElement.style.getPropertyValue('--banda-h')).toBe('48px');
    });

    test('follows the banner when it changes height (a line that wraps): the page is told again', () => {
      let altezza = 48;
      Object.defineProperty(HTMLElement.prototype, 'offsetHeight', { configurable: true, get: () => altezza });
      let richiamo = null;
      const osservati = [];
      const disconnessi = [];
      vi.stubGlobal('ResizeObserver', class {
        constructor(fn) { richiamo = fn; }
        observe(el) { osservati.push(el); }
        disconnect() { disconnessi.push(true); }
      });
      const { unmount } = renderWithProviders(<BandaConnessione />, { preloadedState: state(problem('riprovo', 0, Date.now() - 3000)) });
      expect(osservati).toHaveLength(1);

      altezza = 72;
      act(() => richiamo());
      expect(document.documentElement.style.getPropertyValue('--banda-h')).toBe('72px');

      unmount();
      expect(disconnessi).toHaveLength(1);
      vi.unstubAllGlobals();
    });

    test('when the connection is back the page gets its space back', () => {
      Object.defineProperty(HTMLElement.prototype, 'offsetHeight', { configurable: true, get: () => 48 });
      const { unmount } = renderWithProviders(<BandaConnessione />, { preloadedState: state(problem('riprovo', 0, Date.now() - 3000)) });
      expect(document.documentElement.style.getPropertyValue('--banda-h')).toBe('48px');

      unmount();

      expect(document.documentElement.style.getPropertyValue('--banda-h')).toBe('');
    });
  });

  test('shows nothing while the connection is fine', () => {
    renderWithProviders(<BandaConnessione />, { preloadedState: state({ stato: 'ok', tentativo: 0, dal: null }) });

    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  test('shows nothing to somebody who is not logged in: there is no connection to lose', () => {
    renderWithProviders(<BandaConnessione />, { preloadedState: state(problem('riprovo'), null) });
    act(() => vi.advanceTimersByTime(5000));

    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  test('waits two seconds before showing a problem: a lapse of a moment is not worth a banner', () => {
    renderWithProviders(<BandaConnessione />, { preloadedState: state(problem('riprovo')) });

    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    act(() => vi.advanceTimersByTime(1900));
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    act(() => vi.advanceTimersByTime(200));

    expect(screen.getByRole('status')).toHaveTextContent('Connessione persa, riprovo…');
  });

  test('a problem that began long ago shows at once (the screen was opened during it)', () => {
    renderWithProviders(<BandaConnessione />, { preloadedState: state(problem('riprovo', 3, Date.now() - 10_000)) });

    expect(screen.getByRole('status')).toHaveTextContent('Connessione persa, riprovo…');
  });

  test('says the number of the attempt, and has no button while it is only trying', () => {
    renderWithProviders(<BandaConnessione />, { preloadedState: state(problem('riprovo', 4, Date.now() - 10_000)) });

    expect(screen.getByRole('status')).toHaveTextContent('tentativo 4');
    expect(screen.queryByRole('button', { name: 'Ricollegati' })).not.toBeInTheDocument();
  });

  test('after 30 seconds it says it cannot, and "Ricollegati" connects again at once', () => {
    renderWithProviders(<BandaConnessione />, { preloadedState: state(problem('persa', 9, Date.now() - 40_000)) });

    expect(screen.getByRole('status')).toHaveTextContent('Non riesco a ricollegarmi');
    const button = screen.getByRole('button', { name: 'Ricollegati' });
    expect(button.className).toContain('min-h-[44px]');

    fireEvent.click(button);

    expect(socketService.riconnetti).toHaveBeenCalledTimes(1);
  });

  test('goes away when the connection is back', () => {
    const { store } = renderWithProviders(<BandaConnessione />, { preloadedState: state(problem('riprovo', 1, Date.now() - 10_000)) });
    expect(screen.getByRole('status')).toBeInTheDocument();

    act(() => store.dispatch({ type: 'ui/setConnessione', payload: { stato: 'ok', tentativo: 0, ora: Date.now() } }));

    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });
});
