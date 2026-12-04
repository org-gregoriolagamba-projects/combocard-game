import React from 'react';
import { screen, fireEvent, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import { AdminScreen } from '../../../components/admin';
import { renderWithProviders } from '../../test-utils';
import * as adminService from '../../../services/adminService';
import { adminState, anna, failure, pageOf } from './fixtures';

vi.mock('../../../services/adminService');

const OFF = {
  announcement: { id: null, active: false, inCorso: false, stato: 'nessuno', message: '', severity: 'info', startsAt: null, endsAt: null, updatedAt: null, updatedBy: null },
  maintenance: { active: false, message: '', endsAt: null, updatedAt: null, updatedBy: null },
};
const ACTIVE = {
  announcement: { id: 2, active: true, inCorso: true, stato: 'in_corso', message: 'Alle 22 manutenzione', severity: 'importante', startsAt: null, endsAt: null, updatedAt: '2026-11-20T10:30:00.000Z', updatedBy: 'p3' },
  maintenance: { active: true, message: 'Torno alle 22', endsAt: null, updatedAt: '2026-11-20T10:30:00.000Z', updatedBy: 'p3' },
};

describe('AdminScreen: the Avvisi tab', () => {
  beforeEach(() => {
    adminService.listUsers.mockResolvedValue(pageOf([anna]));
    adminService.listAudit.mockResolvedValue(pageOf([]));
    adminService.listGames.mockResolvedValue(pageOf([]));
    adminService.getNotices.mockResolvedValue(OFF);
  });

  const open = async (notices = OFF) => {
    adminService.getNotices.mockResolvedValue(notices);
    const view = renderWithProviders(<AdminScreen />, { preloadedState: adminState() });
    fireEvent.click(await screen.findByRole('tab', { name: 'Avvisi' }));
    await screen.findByLabelText("Testo dell'avviso");
    return view;
  };
  const write = (label, value) => fireEvent.change(screen.getByLabelText(label), { target: { value } });

  test('is the sixth tab, and it is not read until it is opened', async () => {
    renderWithProviders(<AdminScreen />, { preloadedState: adminState() });

    const tabs = await screen.findAllByRole('tab');

    expect(tabs.map((t) => t.textContent)).toEqual(['Utenti', 'Partite', 'Statistiche', 'Registro', 'Parametri', 'Avvisi']);
    expect(adminService.getNotices).not.toHaveBeenCalled();
  });

  test('shows the state of both: none active, then an active announcement and the maintenance on', async () => {
    const view = await open(OFF);
    expect(screen.getByText('Nessun avviso attivo')).toBeInTheDocument();
    expect(screen.getByText('Manutenzione spenta')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Ritira' })).toBeDisabled();
    view.unmount();

    await open(ACTIVE);
    expect(screen.getByText(/Avviso attivo: «Alle 22 manutenzione»/)).toBeInTheDocument();
    expect(screen.getByText(/Manutenzione accesa/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Ritira' })).toBeEnabled();
  });

  describe('the dates written by keyboard', () => {
    const CAMPI = ['Inizio (facoltativo)', 'Fine (facoltativa)', 'Fine prevista (facoltativa)'];

    test('every date and time field stops the year at four digits (a limit from 2000 to 2099)', async () => {
      await open(OFF);

      for (const etichetta of CAMPI.slice(0, 2)) {
        expect(screen.getByLabelText(etichetta)).toHaveAttribute('min', '2000-01-01T00:00');
        expect(screen.getByLabelText(etichetta)).toHaveAttribute('max', '2099-12-31T23:59');
      }
      expect(screen.getByLabelText('Fine prevista (facoltativa)')).toHaveAttribute('max', '2099-12-31T23:59');
    });

    test('an announcement with a year that is not complete is not published, and the field says it', async () => {
      await open(OFF);
      write("Testo dell'avviso", 'Alle 22 manutenzione');
      write('Inizio (facoltativo)', '0002-06-01T10:00');

      fireEvent.click(screen.getByRole('button', { name: 'Pubblica' }));

      expect(await screen.findByText(/Controlla l'anno: da 2000 a 2099/)).toBeInTheDocument();
      expect(adminService.publishAnnouncement).not.toHaveBeenCalled();
    });

    test('the maintenance with a year that is not complete is not turned on', async () => {
      await open(OFF);
      write('Messaggio per i giocatori', 'Torno alle 22');
      write('Fine prevista (facoltativa)', '0202-06-01T10:00');

      fireEvent.click(screen.getByRole('button', { name: 'Accendi la manutenzione' }));

      expect(await screen.findByText(/Controlla l'anno: da 2000 a 2099/)).toBeInTheDocument();
      expect(adminService.setMaintenance).not.toHaveBeenCalled();
    });
  });

  describe('the form follows the state of the announcement: locked while there is one, free when there is none', () => {
    const testo = () => screen.getByLabelText("Testo dell'avviso");
    const con = (extra) => ({ ...ACTIVE, announcement: { ...ACTIVE.announcement, ...extra } });

    test('with an announcement in progress its text is in the field, which is not editable; the buttons are Pubblica off and Ritira on', async () => {
      await open(ACTIVE);

      expect(testo()).toHaveValue('Alle 22 manutenzione');
      expect(testo()).toHaveAttribute('readonly');
      expect(screen.getByLabelText('Importante')).toBeChecked();
      expect(screen.getByLabelText('Importante')).toBeDisabled();
      expect(screen.getByLabelText('Informativo')).toBeDisabled();
      expect(screen.getByLabelText('Inizio (facoltativo)')).toBeDisabled();
      expect(screen.getByLabelText('Fine (facoltativa)')).toBeDisabled();
      expect(screen.getByRole('button', { name: 'Pubblica' })).toBeDisabled();
      expect(screen.getByRole('button', { name: 'Ritira' })).toBeEnabled();
    });

    test('a locked form does not publish even if it is sent (the Enter key, a script)', async () => {
      await open(ACTIVE);

      fireEvent.submit(screen.getByRole('button', { name: 'Pubblica' }).closest('form'));

      expect(adminService.publishAnnouncement).not.toHaveBeenCalled();
    });

    test('a locked field cannot be typed in', async () => {
      await open(ACTIVE);

      write("Testo dell'avviso", 'cambiato');

      expect(testo()).toHaveValue('Alle 22 manutenzione');
    });

    test('the window of the announcement is shown in the locked fields', async () => {
      const inizio = new Date(2026, 11, 1, 10, 0).toISOString();
      const fine = new Date(2026, 11, 1, 22, 30).toISOString();
      await open(con({ stato: 'in_corso', startsAt: inizio, endsAt: fine }));

      expect(screen.getByLabelText('Inizio (facoltativo)')).toHaveValue('2026-12-01T10:00');
      expect(screen.getByLabelText('Fine (facoltativa)')).toHaveValue('2026-12-01T22:30');
    });

    test('an announcement that starts later is locked too, and the line says it is scheduled', async () => {
      const inizio = new Date(2030, 0, 15, 9, 0).toISOString();
      await open(con({ inCorso: false, stato: 'programmato', startsAt: inizio }));

      expect(testo()).toHaveValue('Alle 22 manutenzione');
      expect(testo()).toHaveAttribute('readonly');
      expect(screen.getByText(/Avviso programmato/)).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Pubblica' })).toBeDisabled();
      expect(screen.getByRole('button', { name: 'Ritira' })).toBeEnabled();
    });

    test('with none (or one that has expired) the field is empty and editable; Pubblica is on and Ritira is off', async () => {
      for (const notices of [OFF, con({ inCorso: false, stato: 'scaduto', endsAt: '2026-11-20T10:30:00.000Z' })]) {
        const view = await open(notices);

        expect(testo()).toHaveValue('');
        expect(testo()).not.toHaveAttribute('readonly');
        expect(screen.getByLabelText('Informativo')).toBeEnabled();
        expect(screen.getByLabelText('Inizio (facoltativo)')).toBeEnabled();
        expect(screen.getByRole('button', { name: 'Pubblica' })).toBeEnabled();
        expect(screen.getByRole('button', { name: 'Ritira' })).toBeDisabled();
        view.unmount();
      }
    });

    test('after publishing the form shows the announcement, locked', async () => {
      await open();
      adminService.publishAnnouncement.mockResolvedValue({ ...ACTIVE, maintenance: OFF.maintenance });
      write("Testo dell'avviso", 'Alle 22 manutenzione');
      fireEvent.click(screen.getByRole('button', { name: 'Pubblica' }));

      await waitFor(() => expect(testo()).toHaveAttribute('readonly'));

      expect(testo()).toHaveValue('Alle 22 manutenzione');
      expect(screen.getByRole('button', { name: 'Pubblica' })).toBeDisabled();
      expect(screen.getByRole('button', { name: 'Ritira' })).toBeEnabled();
    });

    test('after withdrawing the field is empty and editable again', async () => {
      await open(ACTIVE);
      adminService.withdrawAnnouncement.mockResolvedValue({
        announcement: { ...ACTIVE.announcement, id: null, active: false, inCorso: false, stato: 'nessuno', message: '' },
        maintenance: ACTIVE.maintenance,
      });

      fireEvent.click(screen.getByRole('button', { name: 'Ritira' }));

      await waitFor(() => expect(testo()).not.toHaveAttribute('readonly'));
      expect(testo()).toHaveValue('');
      expect(screen.getByRole('button', { name: 'Pubblica' })).toBeEnabled();
      expect(screen.getByRole('button', { name: 'Ritira' })).toBeDisabled();
    });
  });

  test('the counter follows what is written and the field stops at 280 characters', async () => {
    await open();

    expect(screen.getByText('0/280')).toBeInTheDocument();
    write("Testo dell'avviso", 'ciao');

    expect(screen.getByText('4/280')).toBeInTheDocument();
    expect(screen.getByLabelText("Testo dell'avviso")).toHaveAttribute('maxLength', '280');
  });

  test('publishing sends the text and the severity, and shows what the server answers', async () => {
    await open();
    adminService.publishAnnouncement.mockResolvedValue({ ...ACTIVE, maintenance: OFF.maintenance });
    write("Testo dell'avviso", 'Alle 22 manutenzione');
    fireEvent.click(screen.getByLabelText('Importante'));

    fireEvent.click(screen.getByRole('button', { name: 'Pubblica' }));

    await waitFor(() => expect(adminService.publishAnnouncement).toHaveBeenCalledTimes(1));
    expect(adminService.publishAnnouncement).toHaveBeenCalledWith({ message: 'Alle 22 manutenzione', severity: 'importante', startsAt: undefined, endsAt: undefined });
    expect(await screen.findByText(/Avviso attivo: «Alle 22 manutenzione»/)).toBeInTheDocument();
  });

  test('the start and the end are sent as dates', async () => {
    await open();
    adminService.publishAnnouncement.mockResolvedValue(ACTIVE);
    write("Testo dell'avviso", 'Domani');
    write('Inizio (facoltativo)', '2026-12-01T10:00');
    write('Fine (facoltativa)', '2026-12-01T12:00');

    fireEvent.click(screen.getByRole('button', { name: 'Pubblica' }));

    await waitFor(() => expect(adminService.publishAnnouncement).toHaveBeenCalled());
    expect(adminService.publishAnnouncement).toHaveBeenCalledWith({
      message: 'Domani',
      severity: 'info',
      startsAt: new Date('2026-12-01T10:00').toISOString(),
      endsAt: new Date('2026-12-01T12:00').toISOString(),
    });
  });

  test('without a text nothing is sent, and the problem is in the form', async () => {
    await open();

    fireEvent.click(screen.getByRole('button', { name: 'Pubblica' }));

    expect(adminService.publishAnnouncement).not.toHaveBeenCalled();
    expect(screen.getByText("Scrivi il testo dell'avviso")).toBeInTheDocument();
  });

  test('an end that is not after the start is explained and not sent', async () => {
    await open();
    write("Testo dell'avviso", 'x');
    write('Inizio (facoltativo)', '2026-12-01T12:00');
    write('Fine (facoltativa)', '2026-12-01T10:00');

    fireEvent.click(screen.getByRole('button', { name: 'Pubblica' }));

    expect(adminService.publishAnnouncement).not.toHaveBeenCalled();
    expect(screen.getByText("La fine deve essere dopo l'inizio")).toBeInTheDocument();
  });

  test('withdrawing asks the server and shows that there is none', async () => {
    await open(ACTIVE);
    adminService.withdrawAnnouncement.mockResolvedValue({
      announcement: { ...ACTIVE.announcement, id: null, active: false, inCorso: false, stato: 'nessuno', message: '' },
      maintenance: ACTIVE.maintenance,
    });

    fireEvent.click(screen.getByRole('button', { name: 'Ritira' }));

    await waitFor(() => expect(adminService.withdrawAnnouncement).toHaveBeenCalledTimes(1));
    expect(await screen.findByText('Nessun avviso attivo')).toBeInTheDocument();
  });

  test('a message of the server is read in the form', async () => {
    await open();
    adminService.publishAnnouncement.mockRejectedValue(failure('Qualcosa non ha funzionato: riprova tra poco', 503));
    write("Testo dell'avviso", 'x');

    fireEvent.click(screen.getByRole('button', { name: 'Pubblica' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Qualcosa non ha funzionato: riprova tra poco');
  });

  test('a 403 sends the player back to the hall', async () => {
    const { store } = await open();
    adminService.publishAnnouncement.mockRejectedValue(failure('Non hai i permessi per farlo', 403));
    write("Testo dell'avviso", 'x');

    fireEvent.click(screen.getByRole('button', { name: 'Pubblica' }));

    await waitFor(() => expect(store.getState().ui.currentScreen).toBe('hall'));
  });

  test('turning the maintenance on needs the message', async () => {
    await open();

    fireEvent.click(screen.getByRole('button', { name: 'Accendi la manutenzione' }));

    expect(adminService.setMaintenance).not.toHaveBeenCalled();
    expect(screen.getByText('Scrivi il messaggio per i giocatori')).toBeInTheDocument();
  });

  test('turning the maintenance on sends the message and the expected end, and then it can be turned off', async () => {
    await open();
    adminService.setMaintenance.mockResolvedValueOnce({ ...OFF, maintenance: ACTIVE.maintenance, changed: true });
    write('Messaggio per i giocatori', 'Torno alle 22');
    write('Fine prevista (facoltativa)', '2026-12-01T22:00');

    fireEvent.click(screen.getByRole('button', { name: 'Accendi la manutenzione' }));

    await waitFor(() => expect(adminService.setMaintenance).toHaveBeenCalledTimes(1));
    expect(adminService.setMaintenance).toHaveBeenCalledWith({ active: true, message: 'Torno alle 22', endsAt: new Date('2026-12-01T22:00').toISOString() });
    expect(await screen.findByText(/Manutenzione accesa/)).toBeInTheDocument();

    adminService.setMaintenance.mockResolvedValueOnce({ ...OFF, changed: true });
    fireEvent.click(screen.getByRole('button', { name: 'Spegni la manutenzione' }));

    await waitFor(() => expect(adminService.setMaintenance).toHaveBeenCalledTimes(2));
    expect(adminService.setMaintenance).toHaveBeenLastCalledWith({ active: false });
    expect(await screen.findByText('Manutenzione spenta')).toBeInTheDocument();
  });
});
