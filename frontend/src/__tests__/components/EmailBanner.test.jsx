import React from 'react';
import { screen, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom';
import { EmailBanner } from '../../components/game';
import { renderWithProviders } from '../test-utils';

const withEmail = (email) => ({ player: { id: 'p1', name: 'Anna', credits: 0, email } });

describe('EmailBanner', () => {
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
