import React from 'react';
import { screen, fireEvent, waitFor, act } from '@testing-library/react';
import '@testing-library/jest-dom';
import SegnalazioneRitardo from '../../components/game/SegnalazioneRitardo';
import { renderWithProviders } from '../test-utils';
import { ascoltaRitardo, proposteSospese, rinviaSegnalazione, raccogliDiagnostica } from '../../services/diagnostica';
import { inviaSegnalazione } from '../../services/supportService';

vi.mock('../../services/diagnostica');
vi.mock('../../services/supportService');

const TESTO = 'Diagnostica ComboCard\nVersione: 3.9.2';
const stato = (segnalazioni = true) => ({ notices: { announcement: null, maintenance: null, segnalazioni, status: 'ready', seq: 0 } });

describe('SegnalazioneRitardo: the app found a delay, the player can report it', () => {
  let ritardo;
  let smetti;

  const apri = (segnalazioni = true) => renderWithProviders(<SegnalazioneRitardo />, { preloadedState: stato(segnalazioni) });
  // The app finds a delay (the service tells the component)
  const trovaRitardo = (dati = { mancanti: 2, numero: 1 }) => act(() => ritardo(dati));

  beforeEach(() => {
    smetti = vi.fn();
    ascoltaRitardo.mockImplementation((fn) => {
      ritardo = fn;
      return smetti;
    });
    proposteSospese.mockReturnValue(false);
    raccogliDiagnostica.mockResolvedValue(TESTO);
    inviaSegnalazione.mockResolvedValue({ success: true });
  });

  test('it shows nothing until the app finds a delay', () => {
    apri();

    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  test('when the app finds a delay it says it, says what goes if the player presses, and has "Segnala" and "Non ora"', () => {
    apri();

    trovaRitardo();

    const striscia = screen.getByRole('status');
    expect(striscia).toHaveTextContent(/in ritardo/i);
    expect(striscia).toHaveTextContent(/nome utente/i);
    expect(striscia).toHaveTextContent(/dati tecnici/i);
    expect(screen.getByRole('button', { name: 'Segnala' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Non ora' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Segnala' }).className).toContain('min-h-[44px]');
    expect(screen.getByRole('button', { name: 'Non ora' }).className).toContain('min-h-[44px]');
  });

  test('where the reports are off (the server has no address for them) it never shows', () => {
    apri(false);

    trovaRitardo();

    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  test('the player who saw it a short while ago is not asked again', () => {
    proposteSospese.mockReturnValue(true);
    apri();

    trovaRitardo();

    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  test('"Segnala" measures, sends the text to the server, says thanks, and the notice is not offered again for a while', async () => {
    apri();
    trovaRitardo();

    fireEvent.click(screen.getByRole('button', { name: 'Segnala' }));

    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Segnalazione inviata, grazie'));
    expect(raccogliDiagnostica).toHaveBeenCalled();
    expect(inviaSegnalazione).toHaveBeenCalledWith(TESTO);
    expect(rinviaSegnalazione).toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: 'Segnala' })).not.toBeInTheDocument();
  });

  test('while it sends the button waits and says so', async () => {
    let finisci;
    inviaSegnalazione.mockReturnValue(new Promise((resolve) => { finisci = resolve; }));
    apri();
    trovaRitardo();

    fireEvent.click(screen.getByRole('button', { name: 'Segnala' }));

    expect(await screen.findByRole('button', { name: /Invio/ })).toBeDisabled();
    finisci({ success: true });
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Segnalazione inviata'));
  });

  test('if the sending fails it says so and says to try again later, and the player can press "Segnala" again: no copying by hand', async () => {
    inviaSegnalazione.mockRejectedValueOnce(new Error('Report not sent'));
    apri();
    trovaRitardo();

    fireEvent.click(screen.getByRole('button', { name: 'Segnala' }));

    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent(/non sono riuscito a inviare la segnalazione: riprova più tardi/i));
    expect(screen.queryByRole('button', { name: /copia/i })).not.toBeInTheDocument();
    expect(rinviaSegnalazione).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Segnala' }));
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Segnalazione inviata'));
  });

  test('"Non ora" closes it and it is not offered again for a while', () => {
    apri();
    trovaRitardo();

    fireEvent.click(screen.getByRole('button', { name: 'Non ora' }));

    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    expect(rinviaSegnalazione).toHaveBeenCalled();
  });

  test('a second delay while it is on the screen does not make a second one', () => {
    apri();
    trovaRitardo();

    trovaRitardo({ mancanti: 3, numero: 2 });

    expect(screen.getAllByRole('status')).toHaveLength(1);
  });

  test('the thanks can be closed', async () => {
    apri();
    trovaRitardo();
    fireEvent.click(screen.getByRole('button', { name: 'Segnala' }));
    await screen.findByText(/Segnalazione inviata/);

    fireEvent.click(screen.getByRole('button', { name: 'Chiudi' }));

    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  test('it stops listening when the screen goes away', () => {
    const { unmount } = apri();

    unmount();

    expect(smetti).toHaveBeenCalled();
  });
});
