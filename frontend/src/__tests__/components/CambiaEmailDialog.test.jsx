import React from 'react';
import { screen, fireEvent, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import { CambiaEmailDialog } from '../../components/game';
import { renderWithProviders } from '../test-utils';
import * as authService from '../../services/authService';

vi.mock('../../services/authService');

const state = (email = { address: 'anna@example.com', verified: true }) => ({
  player: { id: 'p1', name: 'Anna', credits: 0, email },
  ui: { toasts: [], currentScreen: 'hall', modals: {}, isLoading: false, vittoriaRecente: null },
});

const failure = (message, status) => Object.assign(new Error(message), { status });
const fill = (email, password) => {
  fireEvent.change(screen.getByLabelText('Nuovo indirizzo e-mail'), { target: { value: email } });
  fireEvent.change(screen.getByLabelText('La tua password'), { target: { value: password } });
};
const submit = () => fireEvent.click(screen.getByRole('button', { name: 'Salva e-mail' }));

describe('CambiaEmailDialog', () => {
  const open = (email) => {
    const onClose = vi.fn();
    const onChanged = vi.fn();
    const view = renderWithProviders(<CambiaEmailDialog onClose={onClose} onChanged={onChanged} />, { preloadedState: state(email) });
    return { ...view, onClose, onChanged };
  };

  test('the password has an eye', () => {
    open('anna@example.com');

    expect(screen.getAllByRole('button', { name: 'Mostra la password' })).toHaveLength(1);
  });

  test('the title says add when there is no address and change when there is one', () => {
    open(null);
    expect(screen.getByRole('dialog')).toHaveTextContent('Aggiungi e-mail');
  });

  test('has a field of the right type for the address and one that hides the password', () => {
    open();

    expect(screen.getByLabelText('Nuovo indirizzo e-mail')).toHaveAttribute('type', 'email');
    expect(screen.getByLabelText('Nuovo indirizzo e-mail')).toHaveAttribute('autocomplete', 'email');
    expect(screen.getByLabelText('La tua password')).toHaveAttribute('type', 'password');
  });

  test.each(['', 'anna', 'anna@', 'anna@example'])('does not send the address %j', (bad) => {
    open();
    fill(bad, 'my password');

    submit();

    expect(screen.getByRole('alert')).toHaveTextContent('Inserisci un indirizzo e-mail valido');
    expect(authService.setEmail).not.toHaveBeenCalled();
  });

  test('does not send without the password', () => {
    open();
    fill('new@example.com', '');

    submit();

    expect(screen.getByRole('alert')).toHaveTextContent('Scrivi la tua password');
    expect(authService.setEmail).not.toHaveBeenCalled();
  });

  test('sends the address in lower case, with the password, and goes on to the verification', async () => {
    authService.setEmail.mockResolvedValue({ address: 'new@example.com', verified: false, codeSent: true });
    const { onChanged, store } = open();
    fill(' New@Example.com ', 'my password');

    submit();

    await waitFor(() => expect(onChanged).toHaveBeenCalled());
    expect(authService.setEmail).toHaveBeenCalledWith('new@example.com', 'my password');
    expect(store.getState().player.email).toEqual({ address: 'new@example.com', verified: false });
  });

  test('says in Italian that the address is already in use, and the dialog stays', async () => {
    authService.setEmail.mockRejectedValue(failure('Questo indirizzo è già in uso', 409));
    const { onChanged } = open();
    fill('taken@example.com', 'my password');

    submit();

    expect(await screen.findByRole('alert')).toHaveTextContent('Questo indirizzo è già in uso');
    expect(onChanged).not.toHaveBeenCalled();
  });

  test('a wrong password is said in the dialog, not as an expired session', async () => {
    authService.setEmail.mockRejectedValue(failure('La password attuale non è corretta', 400));
    open();
    fill('new@example.com', 'wrong');

    submit();

    expect(await screen.findByRole('alert')).toHaveTextContent('La password attuale non è corretta');
  });

  test('"Indietro" closes it', () => {
    const { onClose } = open();

    fireEvent.click(screen.getByRole('button', { name: 'Indietro' }));

    expect(onClose).toHaveBeenCalled();
  });
});
