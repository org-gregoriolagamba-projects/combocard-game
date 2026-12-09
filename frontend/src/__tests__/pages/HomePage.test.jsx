import React from 'react';
import { screen, fireEvent, waitFor, within } from '@testing-library/react';
import '@testing-library/jest-dom';
import { HomePage } from '../../pages';
import { renderWithProviders } from '../test-utils';
import { setAccessToken } from '../../services/api';
import { clearDraft } from '../../utils/formDraft';

vi.mock('../../services/socketService', () => ({
  __esModule: true,
  default: { connect: vi.fn(), disconnect: vi.fn(), getSocket: vi.fn() },
}));

const jsonResponse = (status, body) => ({ ok: status < 400, status, json: async () => body });
const session = {
  data: {
    accessToken: 't1',
    player: { id: 'p1', name: 'Anna', credits: 0, currentGameId: null },
  },
};

const fill = (username, password, email = 'anna@example.com') => {
  fireEvent.change(screen.getByLabelText(/nome utente/i), { target: { value: username } });
  fireEvent.change(screen.getByLabelText(/password/i), { target: { value: password } });
  // The e-mail is asked only at the registration
  const field = screen.queryByLabelText(/e-mail/i);
  if (field) {
    fireEvent.change(field, { target: { value: email } });
  }
};

const termsBox = () => screen.getByLabelText("Ho letto l'informativa sulla privacy e accetto i termini d'uso");
const adultBox = () => screen.getByLabelText('Dichiaro di avere almeno 18 anni');

describe('HomePage', () => {
  let errorSpy;

  beforeEach(() => {
    clearDraft();
    setAccessToken(null);
    global.fetch = vi.fn();
    errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    errorSpy.mockRestore();
  });

  test('a login with a temporary password does not go to the hall: the password comes first', async () => {
    global.fetch.mockResolvedValue(jsonResponse(200, { data: { ...session.data, role: 'player', mustChangePassword: true } }));
    const { store } = renderWithProviders(<HomePage />);

    fill('Anna', 'K7QM-X2PD-9WJT');
    fireEvent.click(screen.getByRole('button', { name: /accedi/i }));

    await waitFor(() => expect(store.getState().player.mustChangePassword).toBe(true));
    expect(store.getState().ui.currentScreen).not.toBe('hall');
  });

  test('logs in by default, with a password field that hides the text', async () => {
    global.fetch.mockResolvedValue(jsonResponse(200, session));
    const { store } = renderWithProviders(<HomePage />);

    expect(screen.getByLabelText(/password/i)).toHaveAttribute('type', 'password');
    fill('Anna', 'x');
    fireEvent.click(screen.getByRole('button', { name: /accedi/i }));

    await waitFor(() => expect(store.getState().ui.currentScreen).toBe('hall'));
    const [url, options] = global.fetch.mock.calls[0];
    expect(url).toMatch(/\/auth\/login$/);
    expect(JSON.parse(options.body)).toEqual({ username: 'Anna', password: 'x' });
    expect(store.getState().player.id).toBe('p1');
  });

  test('switches to the registration', async () => {
    global.fetch.mockResolvedValue(jsonResponse(201, session));
    const { store } = renderWithProviders(<HomePage />);

    fireEvent.click(screen.getByRole('button', { name: /crea un account/i }));
    fill('Anna', 'long enough');
    fireEvent.click(termsBox());
    fireEvent.click(adultBox());
    fireEvent.click(screen.getByRole('button', { name: /registrati/i }));

    await waitFor(() => expect(store.getState().ui.currentScreen).toBe('hall'));
    expect(global.fetch.mock.calls[0][0]).toMatch(/\/auth\/register$/);
  });

  describe('the recovery of the password', () => {
    test('the link is in the login, not in the registration', () => {
      renderWithProviders(<HomePage />);
      expect(screen.getByRole('button', { name: 'Password dimenticata?' })).toBeInTheDocument();

      fireEvent.click(screen.getByRole('button', { name: /crea un account/i }));

      expect(screen.queryByRole('button', { name: 'Password dimenticata?' })).not.toBeInTheDocument();
    });

    test('opens the dialog, which asks for the address, and "Annulla" closes it', () => {
      renderWithProviders(<HomePage />);

      fireEvent.click(screen.getByRole('button', { name: 'Password dimenticata?' }));

      expect(screen.getByRole('dialog')).toHaveTextContent('Recupera la password');
      expect(screen.getByLabelText('La tua e-mail')).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: 'Annulla' }));
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    test('the link is easy to tap', () => {
      renderWithProviders(<HomePage />);

      expect(screen.getByRole('button', { name: 'Password dimenticata?' }).className).toContain('min-h-[44px]');
    });
  });

  describe('the declaration of age at the registration', () => {
    test('is only in the registration, not in the login', () => {
      renderWithProviders(<HomePage />);
      expect(screen.queryByLabelText(/almeno 18 anni/)).not.toBeInTheDocument();

      fireEvent.click(screen.getByRole('button', { name: /crea un account/i }));

      expect(adultBox()).not.toBeChecked();
    });

    test('the registration does not go on without it, and says why', () => {
      renderWithProviders(<HomePage />);
      fireEvent.click(screen.getByRole('button', { name: /crea un account/i }));
      fill('Anna', 'password1');
      fireEvent.click(termsBox());

      fireEvent.click(screen.getByRole('button', { name: /registrati/i }));

      expect(screen.getByRole('alert')).toHaveTextContent('Per registrarti devi dichiarare di avere almeno 18 anni');
      expect(adultBox()).toHaveFocus();
      expect(global.fetch).not.toHaveBeenCalled();
    });

    test('ticking it takes the error away, and the registration carries the declaration', async () => {
      global.fetch.mockResolvedValue(jsonResponse(201, session));
      renderWithProviders(<HomePage />);
      fireEvent.click(screen.getByRole('button', { name: /crea un account/i }));
      fill('Anna', 'password1');
      fireEvent.click(termsBox());
      fireEvent.click(screen.getByRole('button', { name: /registrati/i }));

      fireEvent.click(adultBox());
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: /registrati/i }));

      await waitFor(() => expect(global.fetch).toHaveBeenCalledTimes(1));
      expect(JSON.parse(global.fetch.mock.calls[0][1].body)).toMatchObject({ confirmAdult: true, acceptTerms: true });
    });
  });

  describe('the e-mail at the registration', () => {
    test('is asked only in the registration, not in the login', () => {
      renderWithProviders(<HomePage />);
      expect(screen.queryByLabelText(/e-mail/i)).not.toBeInTheDocument();

      fireEvent.click(screen.getByRole('button', { name: /crea un account/i }));

      const field = screen.getByLabelText(/e-mail/i);
      expect(field).toHaveAttribute('type', 'email');
      expect(field).toHaveAttribute('autocomplete', 'email');
    });

    test.each(['', 'anna', 'anna@', 'anna@example', 'anna rossi@example.com'])('does not send a registration with the e-mail %j', (bad) => {
      renderWithProviders(<HomePage />);
      fireEvent.click(screen.getByRole('button', { name: /crea un account/i }));
      fill('Anna', 'password1', bad);
      fireEvent.click(termsBox());
      fireEvent.click(adultBox());

      fireEvent.click(screen.getByRole('button', { name: /registrati/i }));

      const said = bad === '' ? 'Inserisci il tuo indirizzo e-mail' : 'Inserisci un indirizzo e-mail valido';
      expect(screen.getByRole('alert')).toHaveTextContent(said);
      expect(screen.getByLabelText(/e-mail/i)).toHaveAccessibleDescription(said);
      expect(global.fetch).not.toHaveBeenCalled();
    });

    test('the registration carries the e-mail, and the session brings it back', async () => {
      global.fetch.mockResolvedValue(
        jsonResponse(201, { data: { ...session.data, role: 'player', email: { address: 'anna@example.com', verified: false, codeSent: true } } }),
      );
      const { store } = renderWithProviders(<HomePage />);
      fireEvent.click(screen.getByRole('button', { name: /crea un account/i }));
      fill('Anna', 'password1', ' Anna@Example.com ');
      fireEvent.click(termsBox());
      fireEvent.click(adultBox());

      fireEvent.click(screen.getByRole('button', { name: /registrati/i }));

      await waitFor(() => expect(store.getState().player.email).toEqual({ address: 'anna@example.com', verified: false }));
      const body = JSON.parse(global.fetch.mock.calls[0][1].body);
      expect(body.email).toBe('anna@example.com');
    });

    test('an address that is already in use is said in Italian', async () => {
      global.fetch.mockResolvedValue(jsonResponse(409, { message: 'Email already in use' }));
      renderWithProviders(<HomePage />);
      fireEvent.click(screen.getByRole('button', { name: /crea un account/i }));
      fill('Anna', 'password1');
      fireEvent.click(termsBox());
      fireEvent.click(adultBox());

      fireEvent.click(screen.getByRole('button', { name: /registrati/i }));

      expect(await screen.findByRole('alert')).toHaveTextContent('Questo indirizzo è già in uso');
      // under the e-mail field, and only that one points to it
      expect(screen.getByLabelText(/e-mail/i)).toHaveAccessibleDescription('Questo indirizzo è già in uso');
      expect(screen.getByLabelText(/nome utente/i)).not.toHaveAttribute('aria-invalid');
    });
  });

  describe('the acceptance of the terms at the registration', () => {
    test('the box is only in the registration, not in the login', () => {
      renderWithProviders(<HomePage />);
      expect(screen.queryByLabelText(/Ho letto l'informativa/)).not.toBeInTheDocument();

      fireEvent.click(screen.getByRole('button', { name: /crea un account/i }));
      expect(termsBox()).not.toBeChecked();
    });

    test('without the tick nothing is sent: the error is under the box and the focus goes there', () => {
      renderWithProviders(<HomePage />);
      fireEvent.click(screen.getByRole('button', { name: /crea un account/i }));
      fill('Anna', 'long enough');
      fireEvent.click(adultBox());

      fireEvent.click(screen.getByRole('button', { name: /registrati/i }));

      expect(global.fetch).not.toHaveBeenCalled();
      expect(screen.getByRole('alert')).toHaveTextContent("Per registrarti devi accettare l'informativa e i termini d'uso");
      expect(termsBox()).toHaveFocus();
      expect(termsBox()).toHaveAttribute('aria-invalid', 'true');
    });

    test('ticking the box takes the error away, and the registration carries the acceptance', async () => {
      global.fetch.mockResolvedValue(jsonResponse(201, session));
      renderWithProviders(<HomePage />);
      fireEvent.click(screen.getByRole('button', { name: /crea un account/i }));
      fill('Anna', 'long enough');
      fireEvent.click(screen.getByRole('button', { name: /registrati/i }));

      fireEvent.click(termsBox());
      fireEvent.click(adultBox());
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: /registrati/i }));

      await waitFor(() => expect(global.fetch).toHaveBeenCalledTimes(1));
      expect(JSON.parse(global.fetch.mock.calls[0][1].body)).toEqual({
        username: 'Anna',
        password: 'long enough',
        email: 'anna@example.com',
        confirmAdult: true,
        acceptTerms: true,
        termsVersion: '2026-3',
      });
    });

    test('opening a text from the form keeps what was typed for when the player comes back', () => {
      const first = renderWithProviders(<HomePage />);
      fireEvent.click(screen.getByRole('button', { name: /crea un account/i }));
      fill('Anna', 'long enough');
      fireEvent.click(termsBox());

      fireEvent.click(screen.getByRole('button', { name: "Termini d'uso" }));
      first.unmount();
      renderWithProviders(<HomePage />);

      expect(screen.getByLabelText(/nome utente/i)).toHaveValue('Anna');
      expect(screen.getByLabelText(/password/i)).toHaveValue('long enough');
      expect(termsBox()).toBeChecked();
      expect(screen.getByRole('button', { name: /registrati/i })).toBeInTheDocument();
    });

    test('a registration that went through leaves nothing to restore', async () => {
      global.fetch.mockResolvedValue(jsonResponse(201, session));
      const first = renderWithProviders(<HomePage />);
      fireEvent.click(screen.getByRole('button', { name: /crea un account/i }));
      fill('Anna', 'long enough');
      fireEvent.click(termsBox());
      fireEvent.click(adultBox());
      fireEvent.click(screen.getByRole('button', { name: "Termini d'uso" }));
      fireEvent.click(screen.getByRole('button', { name: /registrati/i }));
      await waitFor(() => expect(global.fetch).toHaveBeenCalledTimes(1));
      await waitFor(() => expect(first.store.getState().ui.currentScreen).toBe('hall'));
      first.unmount();

      renderWithProviders(<HomePage />);

      expect(screen.getByLabelText(/nome utente/i)).toHaveValue('');
      expect(screen.queryByLabelText(/Ho letto l'informativa/)).not.toBeInTheDocument();
    });

    test('the links of the box open the two texts and do not tick it', () => {
      const { store } = renderWithProviders(<HomePage />);
      fireEvent.click(screen.getByRole('button', { name: /crea un account/i }));

      fireEvent.click(screen.getByRole('button', { name: 'Informativa sulla privacy' }));

      expect(store.getState().ui.currentScreen).toBe('informativa');
      expect(termsBox()).not.toBeChecked();
    });
  });

  test('does not send a registration with a short password', () => {
    renderWithProviders(<HomePage />);

    fireEvent.click(screen.getByRole('button', { name: /crea un account/i }));
    fill('Anna', 'short');
    fireEvent.click(screen.getByRole('button', { name: /registrati/i }));

    expect(global.fetch).not.toHaveBeenCalled();
  });

  test('shows a clear message for a taken username, in Italian', async () => {
    global.fetch.mockResolvedValue(jsonResponse(409, { message: 'Username already taken' }));
    const { store } = renderWithProviders(<HomePage />);

    fireEvent.click(screen.getByRole('button', { name: /crea un account/i }));
    fill('Anna', 'long enough');
    fireEvent.click(termsBox());
    fireEvent.click(adultBox());
    fireEvent.click(screen.getByRole('button', { name: /registrati/i }));

    expect(await screen.findByText('Questo nome utente è già in uso')).toBeInTheDocument();
    expect(screen.getByLabelText(/nome utente/i)).toHaveAccessibleDescription('Questo nome utente è già in uso');
    expect(store.getState().ui.currentScreen).toBe('home');
  });

  describe('errors appear in one place only', () => {
    test('a wrong password is an inline alert and not also a notice', async () => {
      global.fetch.mockResolvedValue(jsonResponse(401, { message: 'Invalid username or password' }));
      const { store } = renderWithProviders(<HomePage />);

      fill('Anna', 'wrong password');
      fireEvent.click(screen.getByRole('button', { name: /accedi/i }));

      expect(await screen.findByRole('alert')).toHaveTextContent('Nome utente o password non corretti');
      expect(store.getState().ui.toasts).toHaveLength(0);
    });

    test('empty fields are explained under each field, without sending anything', () => {
      const { store } = renderWithProviders(<HomePage />);

      fireEvent.click(screen.getByRole('button', { name: /accedi/i }));

      expect(screen.getByLabelText(/nome utente/i)).toHaveAccessibleDescription('Inserisci il nome utente');
      expect(screen.getByLabelText(/password/i)).toHaveAccessibleDescription('Inserisci la password');
      expect(store.getState().ui.toasts).toHaveLength(0);
      expect(global.fetch).not.toHaveBeenCalled();
    });

    test('a short password says what is needed, in the form', () => {
      renderWithProviders(<HomePage />);

      fireEvent.click(screen.getByRole('button', { name: /crea un account/i }));
      fill('Anna', 'short');
      fireEvent.click(termsBox());
      fireEvent.click(adultBox());
      fireEvent.click(screen.getByRole('button', { name: /registrati/i }));

      expect(screen.getByRole('alert')).toHaveTextContent('La password deve avere almeno 8 caratteri');
      expect(screen.getByLabelText(/password/i)).toHaveAccessibleDescription('La password deve avere almeno 8 caratteri');
    });

    test('the message of a field goes away when the player changes that field, and only that one', () => {
      renderWithProviders(<HomePage />);
      fireEvent.click(screen.getByRole('button', { name: /accedi/i }));
      expect(screen.getAllByRole('alert')).toHaveLength(2);

      fireEvent.change(screen.getByLabelText(/nome utente/i), { target: { value: 'A' } });

      expect(screen.getAllByRole('alert')).toHaveLength(1);
      expect(screen.getByRole('alert')).toHaveTextContent('Inserisci la password');
    });
  });

  describe('the eye of the password', () => {
    test('the login can show what is written in the password, and hide it again', () => {
      renderWithProviders(<HomePage />);
      fireEvent.change(screen.getByLabelText(/password/i), { target: { value: 'segreta123' } });

      fireEvent.click(screen.getByRole('button', { name: 'Mostra la password' }));
      expect(screen.getByLabelText(/password/i)).toHaveAttribute('type', 'text');
      expect(screen.getByLabelText(/password/i)).toHaveValue('segreta123');
      expect(screen.getByRole('button', { name: 'Mostra la password' })).toHaveAttribute('aria-pressed', 'true');

      fireEvent.click(screen.getByRole('button', { name: 'Mostra la password' }));
      expect(screen.getByLabelText(/password/i)).toHaveAttribute('type', 'password');
    });

    test('the registration has it too, and sending the form hides the password again', () => {
      renderWithProviders(<HomePage />);
      fireEvent.click(screen.getByRole('button', { name: /crea un account/i }));
      fireEvent.click(screen.getByRole('button', { name: 'Mostra la password' }));
      expect(screen.getByLabelText(/password/i)).toHaveAttribute('type', 'text');

      fireEvent.click(screen.getByRole('button', { name: /registrati/i }));

      expect(screen.getByLabelText(/password/i)).toHaveAttribute('type', 'password');
    });

    test('the eye does not send the form and does not add a second label to the field', () => {
      renderWithProviders(<HomePage />);

      fireEvent.click(screen.getByRole('button', { name: 'Mostra la password' }));

      expect(global.fetch).not.toHaveBeenCalled();
      expect(screen.getAllByLabelText(/password/i)).toHaveLength(1);
    });
  });

  describe('every problem under its own field', () => {
    const goToRegistration = () => {
      renderWithProviders(<HomePage />);
      fireEvent.click(screen.getByRole('button', { name: /crea un account/i }));
    };
    const fillAndAccept = (username, password, email) => {
      fill(username, password, email);
      fireEvent.click(termsBox());
      fireEvent.click(adultBox());
    };

    test('an empty registration says everything at once, and the cursor goes to the first field', () => {
      goToRegistration();

      fireEvent.click(screen.getByRole('button', { name: /registrati/i }));

      expect(screen.getByLabelText(/nome utente/i)).toHaveAccessibleDescription('Inserisci un nome utente');
      expect(screen.getByLabelText(/password/i)).toHaveAccessibleDescription('Inserisci la password');
      expect(screen.getByLabelText(/e-mail/i)).toHaveAccessibleDescription("Inserisci il tuo indirizzo e-mail");
      expect(screen.getByText('Per registrarti devi accettare l\'informativa e i termini d\'uso')).toBeInTheDocument();
      expect(screen.getByText('Per registrarti devi dichiarare di avere almeno 18 anni')).toBeInTheDocument();
      expect(screen.getByLabelText(/nome utente/i)).toHaveFocus();
      expect(global.fetch).not.toHaveBeenCalled();
    });

    test('only the fields that are wrong are marked invalid', () => {
      goToRegistration();
      fillAndAccept('Anna', 'short', 'anna@example.com');

      fireEvent.click(screen.getByRole('button', { name: /registrati/i }));

      expect(screen.getByLabelText(/password/i)).toHaveAttribute('aria-invalid', 'true');
      expect(screen.getByLabelText(/nome utente/i)).not.toHaveAttribute('aria-invalid');
      expect(screen.getByLabelText(/e-mail/i)).not.toHaveAttribute('aria-invalid');
      expect(screen.getByLabelText(/password/i)).toHaveFocus();
    });

    test('an e-mail that the server refuses is said under the e-mail, not as a generic message', async () => {
      global.fetch.mockResolvedValue(jsonResponse(400, {
        message: '"email" must be a valid email',
        fields: [{ field: 'email', type: 'string.email' }],
      }));
      goToRegistration();
      fillAndAccept('Anna', 'password1', 'prova@example.test');

      fireEvent.click(screen.getByRole('button', { name: /registrati/i }));

      expect(await screen.findByRole('alert')).toHaveTextContent("Controlla l'indirizzo e-mail");
      expect(screen.getByLabelText(/e-mail/i)).toHaveAccessibleDescription("Controlla l'indirizzo e-mail: non sembra valido");
      expect(screen.getByLabelText(/e-mail/i)).toHaveAttribute('aria-invalid', 'true');
      expect(screen.getByLabelText(/e-mail/i)).toHaveFocus();
      expect(screen.getByLabelText(/nome utente/i)).not.toHaveAttribute('aria-invalid');
      expect(screen.queryByText('I dati inseriti non sono validi')).not.toBeInTheDocument();
    });

    test('a username with symbols is said under the username, with what is allowed', async () => {
      global.fetch.mockResolvedValue(jsonResponse(400, {
        message: 'Username can contain only letters, numbers, spaces and _ . -',
        fields: [{ field: 'username', type: 'string.pattern.base' }],
      }));
      goToRegistration();
      fillAndAccept('Anna!!', 'password1', 'anna@example.com');

      fireEvent.click(screen.getByRole('button', { name: /registrati/i }));

      expect(await screen.findByRole('alert')).toHaveTextContent('Il nome utente può contenere solo lettere, numeri, spazi e i simboli _ . -');
      expect(screen.getByLabelText(/nome utente/i)).toHaveAccessibleDescription('Il nome utente può contenere solo lettere, numeri, spazi e i simboli _ . -');
      expect(screen.getByLabelText(/nome utente/i)).toHaveAttribute('aria-invalid', 'true');
    });

    test('several fields refused by the server are all said, each under its own field', async () => {
      global.fetch.mockResolvedValue(jsonResponse(400, {
        message: 'x',
        fields: [{ field: 'password', type: 'string.min' }, { field: 'email', type: 'string.email' }],
      }));
      goToRegistration();
      fillAndAccept('Anna', 'password1', 'prova@example.test');

      fireEvent.click(screen.getByRole('button', { name: /registrati/i }));

      await waitFor(() => expect(screen.getAllByRole('alert')).toHaveLength(2));
      expect(screen.getByLabelText(/password/i)).toHaveAccessibleDescription('La password deve avere almeno 8 caratteri');
      expect(screen.getByLabelText(/e-mail/i)).toHaveAccessibleDescription("Controlla l'indirizzo e-mail: non sembra valido");
    });

    test('a declaration that the server refuses shows the error of its box', async () => {
      global.fetch.mockResolvedValue(jsonResponse(400, {
        message: 'x',
        fields: [{ field: 'confirmAdult', type: 'any.only' }],
      }));
      goToRegistration();
      fillAndAccept('Anna', 'password1', 'anna@example.com');

      fireEvent.click(screen.getByRole('button', { name: /registrati/i }));

      expect(await screen.findByText('Per registrarti devi dichiarare di avere almeno 18 anni')).toBeInTheDocument();
      expect(adultBox()).toHaveFocus();
    });

    test('a refusal that names no field stays a message of the form, and no field is marked', async () => {
      global.fetch.mockResolvedValue(jsonResponse(400, { message: 'Something else' }));
      goToRegistration();
      fillAndAccept('Anna', 'password1', 'anna@example.com');

      fireEvent.click(screen.getByRole('button', { name: /registrati/i }));

      expect(await screen.findByRole('alert')).toHaveTextContent('Qualcosa non ha funzionato');
      for (const campo of [/nome utente/i, /password/i, /e-mail/i]) {
        expect(screen.getByLabelText(campo)).not.toHaveAttribute('aria-invalid');
      }
    });

    test('a wrong login is a message of the form: the fields are not marked, the player did not make a field mistake', async () => {
      global.fetch.mockResolvedValue(jsonResponse(401, { message: 'Invalid username or password' }));
      renderWithProviders(<HomePage />);
      fill('Anna', 'wrong password');

      fireEvent.click(screen.getByRole('button', { name: /accedi/i }));

      expect(await screen.findByRole('alert')).toHaveTextContent('Nome utente o password non corretti');
      expect(screen.getByLabelText(/nome utente/i)).not.toHaveAttribute('aria-invalid');
      expect(screen.getByLabelText(/password/i)).not.toHaveAttribute('aria-invalid');
    });

    test('typing in a field with a server error takes that error away', async () => {
      global.fetch.mockResolvedValue(jsonResponse(400, { message: 'x', fields: [{ field: 'email', type: 'string.email' }] }));
      goToRegistration();
      fillAndAccept('Anna', 'password1', 'prova@example.test');
      fireEvent.click(screen.getByRole('button', { name: /registrati/i }));
      await screen.findByRole('alert');
      expect(screen.getByLabelText(/e-mail/i)).toHaveAttribute('aria-invalid', 'true');

      fireEvent.change(screen.getByLabelText(/e-mail/i), { target: { value: 'prova@example.com' } });

      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
      expect(screen.getByLabelText(/e-mail/i)).not.toHaveAttribute('aria-invalid');
      expect(within(document.body).queryByText(/Controlla l'indirizzo/)).not.toBeInTheDocument();
    });
  });

  test('goes back to the game in progress after the login', async () => {
    const game = {
      id: 'g1',
      status: 'playing',
      carteEstratte: [{ valore: 'Re' }],
      players: [{ id: 'p1', name: 'Anna' }],
    };
    // The answer depends on what is asked, not on the order: the settings are read at the same time
    global.fetch.mockImplementation(async (url) => {
      if (url.endsWith('/settings')) {
        return jsonResponse(200, { data: { values: {}, limits: {}, defaults: {} } });
      }
      if (url.endsWith('/games/g1')) {
        return jsonResponse(200, { data: game });
      }
      return jsonResponse(200, {
        data: { accessToken: 't1', player: { id: 'p1', name: 'Anna', credits: 0, currentGameId: 'g1' } },
      });
    });
    const { store } = renderWithProviders(<HomePage />);

    fill('Anna', 'x');
    fireEvent.click(screen.getByRole('button', { name: /accedi/i }));

    await waitFor(() => expect(store.getState().ui.currentScreen).toBe('game'));
    expect(store.getState().game.currentGameId).toBe('g1');
    expect(store.getState().game.ultimaCartaEstratta).toEqual({ valore: 'Re' });
  });
});
