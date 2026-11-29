import React from 'react';
import { screen, fireEvent, within } from '@testing-library/react';
import '@testing-library/jest-dom';
import { RegoleLink } from '../../components/game';
import { renderWithProviders, readySettings } from '../test-utils';

vi.mock('../../services/settingsService');

const preloaded = {
  player: { id: 'p1', name: 'Anna', credits: 100 },
  settings: { ...readySettings },
};

describe('RegoleLink', () => {
  test('is a button that opens the rules of the game, with the numbers of the server', () => {
    renderWithProviders(<RegoleLink />, { preloadedState: preloaded });

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Le regole' }));

    const dialog = screen.getByRole('dialog', { name: 'Le regole del gioco' });
    for (const titolo of ['Lo scopo', 'Come funziona una partita', 'La cartella', 'Le collezioni', 'Il Jolly', 'Come finisce']) {
      expect(within(dialog).getByRole('heading', { name: titolo })).toBeInTheDocument();
    }
    expect(dialog).toHaveTextContent('Si gioca da 2 a 10.');
    expect(dialog).toHaveTextContent('almeno 8 secondi');
  });

  test('closes with its button, with Esc, and gives the focus back to the button', () => {
    renderWithProviders(<RegoleLink />, { preloadedState: preloaded });
    const open = screen.getByRole('button', { name: 'Le regole' });
    open.focus();

    fireEvent.click(open);
    fireEvent.click(screen.getByRole('button', { name: 'Chiudi' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(open).toHaveFocus();

    fireEvent.click(open);
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  test('it is not asking to accept anything: it is only to read', () => {
    renderWithProviders(<RegoleLink />, { preloadedState: preloaded });
    fireEvent.click(screen.getByRole('button', { name: 'Le regole' }));

    const dialog = screen.getByRole('dialog');
    expect(within(dialog).queryByRole('checkbox')).not.toBeInTheDocument();
    expect(within(dialog).queryByText(/Confermo e continuo/)).not.toBeInTheDocument();
  });

  test('inside a game it gives the shares of that game', () => {
    const game = { montepremi: 200, collezioniDistribuzione: { tris: 20, sequenza: 30, scopa: 40, napola: 50, combocard_reale: 60 } };
    renderWithProviders(<RegoleLink game={game} />, { preloadedState: preloaded });
    fireEvent.click(screen.getByRole('button', { name: 'Le regole' }));

    expect(screen.getByRole('dialog')).toHaveTextContent('(10% dei crediti in palio)');
  });

  test('its button is easy to tap', () => {
    renderWithProviders(<RegoleLink />, { preloadedState: preloaded });

    expect(screen.getByRole('button', { name: 'Le regole' }).className).toContain('min-h-[44px]');
  });
});
