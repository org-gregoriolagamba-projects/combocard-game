import React from 'react';
import { screen, fireEvent, waitFor, act } from '@testing-library/react';
import '@testing-library/jest-dom';
import { VerificaEmailDialog } from '../../components/game';
import { renderWithProviders } from '../test-utils';
import * as authService from '../../services/authService';

vi.mock('../../services/authService');

const state = () => ({
  player: { id: 'p1', name: 'Anna', credits: 0, email: { address: 'anna@example.com', verified: false } },
  ui: { toasts: [], currentScreen: 'hall', modals: {}, isLoading: false, vittoriaRecente: null },
});

const failure = (message, extra = {}) => Object.assign(new Error(message), extra);
const codeField = () => screen.getByLabelText('Il codice che ti abbiamo mandato');

describe('VerificaEmailDialog', () => {
  const open = () => {
    const onClose = vi.fn();
    const view = renderWithProviders(<VerificaEmailDialog onClose={onClose} />, { preloadedState: state() });
    return { ...view, onClose };
  };

  test('says where the code was sent and has a field made for a code', () => {
    open();

    expect(screen.getByRole('dialog')).toHaveTextContent('anna@example.com');
    expect(codeField()).toHaveAttribute('inputmode', 'numeric');
    expect(codeField()).toHaveAttribute('autocomplete', 'one-time-code');
    expect(codeField()).toHaveAttribute('maxlength', '6');
  });

  test('keeps only the digits that are typed', () => {
    open();

    fireEvent.change(codeField(), { target: { value: '12a 3-4' } });

    expect(codeField()).toHaveValue('1234');
  });

  test('does not send a code that is not of 6 digits', () => {
    open();
    fireEvent.change(codeField(), { target: { value: '123' } });

    fireEvent.click(screen.getByRole('button', { name: 'Verifica' }));

    expect(screen.getByRole('alert')).toHaveTextContent('Scrivi le 6 cifre del codice');
    expect(authService.verifyEmail).not.toHaveBeenCalled();
  });

  test('the right code verifies the address, closes and says it', async () => {
    authService.verifyEmail.mockResolvedValue({ address: 'anna@example.com', verified: true });
    const { onClose, store } = open();
    fireEvent.change(codeField(), { target: { value: '123456' } });

    fireEvent.click(screen.getByRole('button', { name: 'Verifica' }));

    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(authService.verifyEmail).toHaveBeenCalledWith('123456');
    expect(store.getState().player.email).toEqual({ address: 'anna@example.com', verified: true });
    expect(store.getState().ui.toasts.map((t) => t.message)).toContain('E-mail verificata');
  });

  test('a wrong code says only that it is not valid, and the dialog stays', async () => {
    authService.verifyEmail.mockRejectedValue(failure('Codice non valido o scaduto', { status: 400 }));
    const { onClose } = open();
    fireEvent.change(codeField(), { target: { value: '000000' } });

    fireEvent.click(screen.getByRole('button', { name: 'Verifica' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Codice non valido o scaduto');
    expect(onClose).not.toHaveBeenCalled();
    expect(codeField()).toHaveValue('000000');
  });

  describe('another code', () => {
    beforeEach(() => {
      vi.useFakeTimers({ shouldAdvanceTime: true });
    });

    afterEach(() => {
      vi.useRealTimers();
    });

    test('is asked with the button, which then waits 60 seconds with a countdown', async () => {
      authService.requestEmailCode.mockResolvedValue({ address: 'anna@example.com', verified: false, codeSent: true });
      open();

      fireEvent.click(screen.getByRole('button', { name: 'Invia un altro codice' }));

      expect(await screen.findByText(/tra 60 secondi/)).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Puoi chiederne un altro/ })).toBeDisabled();
      await act(async () => {
        vi.advanceTimersByTime(30000);
      });
      expect(screen.getByText(/tra 30 secondi/)).toBeInTheDocument();
      await act(async () => {
        vi.advanceTimersByTime(30000);
      });
      expect(screen.getByRole('button', { name: 'Invia un altro codice' })).toBeEnabled();
    });

    test('too soon, the wait that the server says is the one shown', async () => {
      authService.requestEmailCode.mockRejectedValue(failure('Aspetta un momento prima di chiedere un altro codice', { status: 429, retryAfter: 25 }));
      open();

      fireEvent.click(screen.getByRole('button', { name: 'Invia un altro codice' }));

      expect(await screen.findByText(/tra 25 secondi/)).toBeInTheDocument();
    });

    test('if the e-mail cannot be sent it says so and does not make the player wait', async () => {
      authService.requestEmailCode.mockRejectedValue(failure("Non siamo riusciti a mandare l'e-mail: riprova tra poco", { status: 503 }));
      open();

      fireEvent.click(screen.getByRole('button', { name: 'Invia un altro codice' }));

      expect(await screen.findByRole('alert')).toHaveTextContent("Non siamo riusciti a mandare l'e-mail");
      expect(screen.getByRole('button', { name: 'Invia un altro codice' })).toBeEnabled();
    });
  });

  test('its buttons are easy to tap, and "Indietro" closes it', () => {
    const { onClose } = open();

    expect(screen.getByRole('button', { name: 'Verifica' }).className).toContain('min-h-[44px]');
    fireEvent.click(screen.getByRole('button', { name: 'Indietro' }));

    expect(onClose).toHaveBeenCalled();
  });
});
