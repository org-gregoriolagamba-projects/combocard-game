import React from 'react';
import { screen, fireEvent, waitFor, act } from '@testing-library/react';
import '@testing-library/jest-dom';
import { RecuperaPasswordDialog } from '../../components/game';
import { renderWithProviders } from '../test-utils';
import * as authService from '../../services/authService';

vi.mock('../../services/authService');

const failure = (message, extra = {}) => Object.assign(new Error(message), extra);
const emailField = () => screen.getByLabelText('La tua e-mail');
const codeField = () => screen.getByLabelText('Il codice che ti abbiamo mandato');
const passwordField = () => screen.getByLabelText('Nuova password');
const repeatField = () => screen.getByLabelText('Ripeti la nuova password');

describe('RecuperaPasswordDialog', () => {
  const open = () => {
    const onClose = vi.fn();
    const onRecovered = vi.fn();
    const view = renderWithProviders(<RecuperaPasswordDialog onClose={onClose} onRecovered={onRecovered} />, {
      preloadedState: { ui: { toasts: [], currentScreen: 'home', modals: {}, isLoading: false, vittoriaRecente: null } },
    });
    return { ...view, onClose, onRecovered };
  };

  // The first step done: the code is asked for and the second step is shown
  const toSecondStep = async (address = 'anna@example.com') => {
    authService.forgotPassword.mockResolvedValue(undefined);
    fireEvent.change(emailField(), { target: { value: address } });
    fireEvent.click(screen.getByRole('button', { name: 'Invia il codice' }));
    await screen.findByLabelText('Il codice che ti abbiamo mandato');
  };

  describe('the eyes of the passwords', () => {
    test('the second step has one for each of the two passwords, and the first step has none', async () => {
      open();
      expect(screen.queryAllByRole('button', { name: 'Mostra la password' })).toHaveLength(0);

      await toSecondStep();

      expect(screen.getAllByRole('button', { name: 'Mostra la password' })).toHaveLength(2);
    });
  });

  describe('the first step: the address', () => {
    test('asks for the e-mail, with the field of an address', () => {
      open();

      expect(screen.getByRole('dialog')).toHaveTextContent('Recupera la password');
      expect(emailField()).toHaveAttribute('type', 'email');
      expect(emailField()).toHaveAttribute('autocomplete', 'email');
    });

    test.each(['', 'anna', 'anna@', 'anna@example'])('does not send the address %j', (bad) => {
      open();
      fireEvent.change(emailField(), { target: { value: bad } });

      fireEvent.click(screen.getByRole('button', { name: 'Invia il codice' }));

      expect(screen.getByRole('alert')).toHaveTextContent('Inserisci un indirizzo e-mail valido');
      expect(authService.forgotPassword).not.toHaveBeenCalled();
    });

    test('sends the address in lower case and goes on, whatever the answer says about the address', async () => {
      open();

      await toSecondStep(' Anna@Example.com ');

      expect(authService.forgotPassword).toHaveBeenCalledWith('anna@example.com');
      expect(screen.getByRole('dialog')).toHaveTextContent('Se l’indirizzo è registrato e verificato');
      expect(screen.getByRole('dialog')).toHaveTextContent('anna@example.com');
    });

    test('"Annulla" closes it', () => {
      const { onClose } = open();

      fireEvent.click(screen.getByRole('button', { name: 'Annulla' }));

      expect(onClose).toHaveBeenCalled();
    });

    test('a failure is said, and the player stays on the first step', async () => {
      authService.forgotPassword.mockRejectedValue(failure('Troppe richieste: riprova tra poco', { status: 429 }));
      open();
      fireEvent.change(emailField(), { target: { value: 'anna@example.com' } });

      fireEvent.click(screen.getByRole('button', { name: 'Invia il codice' }));

      expect(await screen.findByRole('alert')).toHaveTextContent('Troppe richieste');
      expect(emailField()).toBeInTheDocument();
    });
  });

  describe('the second step: the code and the new password', () => {
    test('has a field for the code, one for the new password and one to repeat it', async () => {
      open();
      await toSecondStep();

      expect(codeField()).toHaveAttribute('inputmode', 'numeric');
      expect(codeField()).toHaveAttribute('autocomplete', 'one-time-code');
      expect(codeField()).toHaveAttribute('maxlength', '6');
      expect(passwordField()).toHaveAttribute('type', 'password');
      expect(passwordField()).toHaveAttribute('autocomplete', 'new-password');
      expect(repeatField()).toHaveAttribute('autocomplete', 'new-password');
    });

    test('keeps only the digits of the code', async () => {
      open();
      await toSecondStep();

      fireEvent.change(codeField(), { target: { value: '12a 3-4' } });

      expect(codeField()).toHaveValue('1234');
    });

    test.each([
      ['a code that is not of 6 digits', { code: '123', password: 'long enough', repeat: 'long enough' }, 'Scrivi le 6 cifre del codice'],
      ['a password that is too short', { code: '123456', password: 'short', repeat: 'short' }, 'La password deve avere almeno 8 caratteri'],
      ['two passwords that are not the same', { code: '123456', password: 'long enough', repeat: 'long enouGH' }, 'Le due password non coincidono'],
    ])('does not send %s', async (_label, { code, password, repeat }, message) => {
      open();
      await toSecondStep();
      fireEvent.change(codeField(), { target: { value: code } });
      fireEvent.change(passwordField(), { target: { value: password } });
      fireEvent.change(repeatField(), { target: { value: repeat } });

      fireEvent.click(screen.getByRole('button', { name: 'Cambia password' }));

      expect(screen.getByRole('alert')).toHaveTextContent(message);
      expect(authService.resetPassword).not.toHaveBeenCalled();
    });

    test('sends the address, the code and the new password, then says it is done', async () => {
      authService.resetPassword.mockResolvedValue(undefined);
      const { onRecovered, store } = open();
      await toSecondStep();
      fireEvent.change(codeField(), { target: { value: '123456' } });
      fireEvent.change(passwordField(), { target: { value: 'long enough' } });
      fireEvent.change(repeatField(), { target: { value: 'long enough' } });

      fireEvent.click(screen.getByRole('button', { name: 'Cambia password' }));

      await waitFor(() => expect(onRecovered).toHaveBeenCalled());
      expect(authService.resetPassword).toHaveBeenCalledWith({ email: 'anna@example.com', code: '123456', newPassword: 'long enough' });
      expect(store.getState().ui.toasts.map((t) => t.message)).toContain('Password cambiata: accedi con quella nuova');
    });

    test('a code that is not valid says only that, and keeps what was typed but the passwords', async () => {
      authService.resetPassword.mockRejectedValue(failure('Codice non valido o scaduto', { status: 400 }));
      const { onRecovered } = open();
      await toSecondStep();
      fireEvent.change(codeField(), { target: { value: '000000' } });
      fireEvent.change(passwordField(), { target: { value: 'long enough' } });
      fireEvent.change(repeatField(), { target: { value: 'long enough' } });

      fireEvent.click(screen.getByRole('button', { name: 'Cambia password' }));

      expect(await screen.findByRole('alert')).toHaveTextContent('Codice non valido o scaduto');
      expect(onRecovered).not.toHaveBeenCalled();
      expect(codeField()).toHaveValue('000000');
    });

    test('"Indietro" goes back to the address, to correct it', async () => {
      open();
      await toSecondStep();

      fireEvent.click(screen.getByRole('button', { name: 'Indietro' }));

      expect(emailField()).toHaveValue('anna@example.com');
    });

    test('the buttons are easy to tap', async () => {
      open();
      await toSecondStep();

      expect(screen.getByRole('button', { name: 'Cambia password' }).className).toContain('min-h-[44px]');
    });
  });

  describe('another code', () => {
    beforeEach(() => {
      vi.useFakeTimers({ shouldAdvanceTime: true });
    });

    afterEach(() => {
      vi.useRealTimers();
    });

    test('can be asked for after the wait of 60 seconds that starts as the first one is sent', async () => {
      open();
      await toSecondStep();

      expect(screen.getByRole('button', { name: /Puoi chiederne un altro/ })).toBeDisabled();
      expect(screen.getByText(/tra 60 secondi/)).toBeInTheDocument();
      // The timer of the countdown is started by an effect: let it start before the time goes on
      await act(async () => {});
      await act(async () => {
        vi.advanceTimersByTime(60000);
      });

      const another = screen.getByRole('button', { name: 'Invia un altro codice' });
      expect(another).toBeEnabled();
      authService.forgotPassword.mockClear();
      fireEvent.click(another);

      await waitFor(() => expect(authService.forgotPassword).toHaveBeenCalledWith('anna@example.com'));
      expect(await screen.findByText(/tra 60 secondi/)).toBeInTheDocument();
    });
  });
});
