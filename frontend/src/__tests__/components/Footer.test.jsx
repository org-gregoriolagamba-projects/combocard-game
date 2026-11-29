import React from 'react';
import { screen, fireEvent, within } from '@testing-library/react';
import '@testing-library/jest-dom';
import { HallScreen } from '../../components/game';
import { HomePage } from '../../pages';
import Footer from '../../components/common/Footer';
import { renderWithProviders } from '../test-utils';
import * as gameService from '../../services/gameService';

vi.mock('../../services/gameService');
vi.mock('../../services/socketService', () => ({
  __esModule: true,
  default: { connect: vi.fn(), disconnect: vi.fn(), getSocket: vi.fn() },
}));

const build = vi.hoisted(() => ({ date: '2026-11-08T10:00:00.000Z' }));
vi.mock('../../config/buildInfo', async (importOriginal) => {
  const original = await importOriginal();
  return {
    ...original,
    APP_VERSION: '2.4.0',
    get BUILD_DATE() {
      return build.date;
    },
  };
});

const state = () => ({
  player: { id: 'p1', name: 'Anna', credits: 100, regoleAccettateIl: '2026-11-03T10:00:00.000Z', role: 'player' },
  ui: { toasts: [], currentScreen: 'hall', modals: {}, isLoading: false, vittoriaRecente: null },
  game: { lobbies: [], currentGameId: null, game: null, currentPlayer: null },
});

describe('the footer', () => {
  beforeEach(() => {
    build.date = '2026-11-08T10:00:00.000Z';
    gameService.getLobby.mockResolvedValue([]);
  });

  test('names the app with its trademark and the version', () => {
    renderWithProviders(<Footer />);

    const footer = screen.getByRole('contentinfo');
    expect(footer).toHaveTextContent('ComboCard™');
    expect(footer).toHaveTextContent('v2.4.0');
  });

  test('leaves only the trademark: no copyright sign, year or author', () => {
    renderWithProviders(<Footer />);

    const text = screen.getByRole('contentinfo').textContent;
    expect(text).not.toContain('©');
    expect(text).not.toMatch(/copyright/i);
    expect(text).not.toContain('Gregorio La Gamba');
    expect(text).not.toMatch(/\b20\d\d\b/);
  });

  test('never claims a registered trademark: the sign is ™, not ®', () => {
    renderWithProviders(<Footer />);

    expect(screen.getByRole('contentinfo').textContent).not.toContain('®');
  });

  test('has the links to the privacy notice and to the terms of use, that remember where to go back', () => {
    const { store } = renderWithProviders(<Footer />, { preloadedState: state() });
    const footer = within(screen.getByRole('contentinfo'));

    fireEvent.click(footer.getByRole('button', { name: 'Informativa' }));
    expect(store.getState().ui.currentScreen).toBe('informativa');
    expect(store.getState().ui.legalReturn).toBe('hall');

    fireEvent.click(footer.getByRole('button', { name: 'Termini' }));
    expect(store.getState().ui.currentScreen).toBe('termini');
    expect(store.getState().ui.legalReturn).toBe('hall');
  });

  test('the link opens the "Info e contatti" dialog, and closing it gives the focus back', () => {
    renderWithProviders(<Footer />);
    const link = within(screen.getByRole('contentinfo')).getByRole('button', { name: 'Info e contatti' });

    // A real tap focuses the button first; fireEvent does not
    link.focus();
    fireEvent.click(link);
    expect(screen.getByRole('dialog', { name: 'Info e contatti' })).toBeInTheDocument();

    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(link).toHaveFocus();
  });

  test('is at the foot of the login screen and of the hall, each with a single link', async () => {
    const login = renderWithProviders(<HomePage />);
    expect(within(screen.getByRole('contentinfo')).getByText(/ComboCard™/)).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Info e contatti' })).toHaveLength(1);
    login.unmount();

    renderWithProviders(<HallScreen />, { preloadedState: state() });
    expect(await screen.findByRole('contentinfo')).toHaveTextContent('ComboCard™');
    expect(screen.getAllByRole('button', { name: 'Info e contatti' })).toHaveLength(1);
  });
});
