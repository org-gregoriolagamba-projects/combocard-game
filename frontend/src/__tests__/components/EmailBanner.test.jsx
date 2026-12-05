import React from 'react';
import { screen, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom';
import { EmailBanner } from '../../components/game';
import { renderWithProviders } from '../test-utils';

const withEmail = (email) => ({ player: { id: 'p1', name: 'Anna', credits: 0, email } });

describe('EmailBanner', () => {
  beforeEach(() => window.sessionStorage.clear());

  test('can be closed for the session, and then it stays closed when the Hall opens again', () => {
    const { unmount } = renderWithProviders(<EmailBanner onOpen={vi.fn()} />, { preloadedState: withEmail(null) });

    fireEvent.click(screen.getByRole('button', { name: "Chiudi l'avviso sull'e-mail" }));
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    unmount();

    renderWithProviders(<EmailBanner onOpen={vi.fn()} />, { preloadedState: withEmail(null) });
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  test('the close button is a 44 px target', () => {
    renderWithProviders(<EmailBanner onOpen={vi.fn()} />, { preloadedState: withEmail(null) });

    const chiudi = screen.getByRole('button', { name: "Chiudi l'avviso sull'e-mail" });
    expect(chiudi.className).toMatch(/min-h-\[44px\]/);
    expect(chiudi.className).toMatch(/min-w-\[44px\]/);
  });

  test('is closed for one player, not for the next one in the same browser', () => {
    const { unmount } = renderWithProviders(<EmailBanner onOpen={vi.fn()} />, { preloadedState: withEmail(null) });
    fireEvent.click(screen.getByRole('button', { name: "Chiudi l'avviso sull'e-mail" }));
    unmount();

    renderWithProviders(<EmailBanner onOpen={vi.fn()} />, { preloadedState: { player: { id: 'p2', name: 'Bruno', credits: 0, email: null } } });
    expect(screen.getByRole('status')).toBeInTheDocument();
  });

  test('without the storage it can be closed anyway, and nothing breaks', () => {
    const scrivi = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('storage bloccato');
    });
    renderWithProviders(<EmailBanner onOpen={vi.fn()} />, { preloadedState: withEmail(null) });

    fireEvent.click(screen.getByRole('button', { name: "Chiudi l'avviso sull'e-mail" }));

    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    scrivi.mockRestore();
  });

  test('is not shown when the e-mail is verified', () => {
    renderWithProviders(<EmailBanner onOpen={vi.fn()} />, { preloadedState: withEmail({ address: 'anna@example.com', verified: true }) });

    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  test('asks to verify an address that is not verified, and opens the verification', () => {
    const onOpen = vi.fn();
    renderWithProviders(<EmailBanner onOpen={onOpen} />, { preloadedState: withEmail({ address: 'anna@example.com', verified: false }) });

    expect(screen.getByRole('status')).toHaveTextContent('Verifica la tua e-mail: senza, non puoi recuperare la password');
    fireEvent.click(screen.getByRole('button', { name: 'Verifica e-mail' }));

    expect(onOpen).toHaveBeenCalledWith('verify');
  });

  test.each([[null], [undefined]])('asks to add an address when there is none (%s), and opens the change', (email) => {
    const onOpen = vi.fn();
    renderWithProviders(<EmailBanner onOpen={onOpen} />, { preloadedState: withEmail(email) });

    expect(screen.getByRole('status')).toHaveTextContent('Aggiungi la tua e-mail: senza, non puoi recuperare la password');
    fireEvent.click(screen.getByRole('button', { name: 'Aggiungi e-mail' }));

    expect(onOpen).toHaveBeenCalledWith('change');
  });

  test('the button is easy to tap, and the notice does not hide the address', () => {
    renderWithProviders(<EmailBanner onOpen={vi.fn()} />, { preloadedState: withEmail({ address: 'anna@example.com', verified: false }) });

    expect(screen.getByRole('button', { name: 'Verifica e-mail' }).className).toContain('min-h-[44px]');
    expect(screen.getByRole('status')).toHaveTextContent('anna@example.com');
  });
});
