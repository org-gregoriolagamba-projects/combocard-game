import React from 'react';
import { screen, fireEvent, act, within } from '@testing-library/react';
import '@testing-library/jest-dom';
import { AdminScreen } from '../../../components/admin';
import { renderWithProviders } from '../../test-utils';
import * as adminService from '../../../services/adminService';
import { adminState, anna, carlo, pageOf } from './fixtures';

vi.mock('../../../services/adminService');

const OFF = {
  announcement: { version: 0, active: false, inCorso: false, message: '', severity: 'info', startsAt: null, endsAt: null, updatedAt: null, updatedBy: null },
  maintenance: { active: false, message: '', endsAt: null, updatedAt: null, updatedBy: null },
};
const ACTIVE = {
  ...OFF,
  announcement: { version: 2, active: true, inCorso: true, message: 'Alle 22 manutenzione', severity: 'importante', startsAt: null, endsAt: '2026-11-20T10:30:00.000Z', updatedAt: '2026-11-20T10:30:00.000Z', updatedBy: 'p3' },
};

// Only the interval is faked: the promises of the mocked services run as usual
const passa = async (ms) => {
  await act(async () => {
    vi.advanceTimersByTime(ms);
  });
};
const visibilita = (stato) => {
  Object.defineProperty(document, 'visibilityState', { value: stato, configurable: true });
  act(() => {
    document.dispatchEvent(new Event('visibilitychange'));
  });
};

describe('AdminScreen: the data follows what changes, without a reload', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true });
    adminService.listAudit.mockResolvedValue(pageOf([]));
    adminService.listGames.mockResolvedValue(pageOf([]));
    adminService.getNotices.mockResolvedValue(OFF);
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  describe('the users', () => {
    test('the credits that another user took show up after a few seconds, with no reload', async () => {
      adminService.listUsers.mockResolvedValue(pageOf([anna, carlo]));
      renderWithProviders(<AdminScreen />, { preloadedState: adminState() });
      const lista = await screen.findByRole('list', { name: 'Utenti' });
      expect(within(lista).getAllByRole('listitem')[0]).toHaveTextContent('100 crediti');

      adminService.listUsers.mockResolvedValue(pageOf([{ ...anna, credits: 250 }, carlo]));
      await passa(10_000);

      expect(await screen.findByText(/250 crediti/)).toBeInTheDocument();
      expect(within(screen.getByRole('list', { name: 'Utenti' })).getAllByRole('listitem')[0]).not.toHaveTextContent('100 crediti');
    });

    test('a new e-mail or name shows up too', async () => {
      adminService.listUsers.mockResolvedValue(pageOf([anna]));
      renderWithProviders(<AdminScreen />, { preloadedState: adminState() });
      await screen.findByRole('list', { name: 'Utenti' });

      adminService.listUsers.mockResolvedValue(pageOf([{ ...anna, username: 'Anna Maria' }]));
      await passa(10_000);

      expect(await screen.findByText('Anna Maria')).toBeInTheDocument();
    });

    test('it reads again with the same search and the same page', async () => {
      adminService.listUsers.mockResolvedValue(pageOf([anna]));
      renderWithProviders(<AdminScreen />, { preloadedState: adminState() });
      await screen.findByRole('list', { name: 'Utenti' });
      fireEvent.change(screen.getByLabelText(/Cerca/i), { target: { value: 'ann' } });
      fireEvent.click(screen.getByRole('button', { name: /^Cerca/ }));
      await screen.findByRole('list', { name: 'Utenti' });
      adminService.listUsers.mockClear();

      await passa(10_000);

      expect(adminService.listUsers).toHaveBeenCalledWith(expect.objectContaining({ q: 'ann', page: 1 }));
    });

    test('a failed re-reading is silent: the list stays and there is no alert', async () => {
      adminService.listUsers.mockResolvedValue(pageOf([anna]));
      renderWithProviders(<AdminScreen />, { preloadedState: adminState() });
      await screen.findByRole('list', { name: 'Utenti' });

      adminService.listUsers.mockRejectedValue(new Error('Impossibile contattare il server'));
      await passa(10_000);

      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
      expect(screen.getByRole('list', { name: 'Utenti' })).toBeInTheDocument();
    });

    test('it does not read while the page is hidden', async () => {
      adminService.listUsers.mockResolvedValue(pageOf([anna]));
      renderWithProviders(<AdminScreen />, { preloadedState: adminState() });
      await screen.findByRole('list', { name: 'Utenti' });
      adminService.listUsers.mockClear();

      visibilita('hidden');
      await passa(40_000);

      expect(adminService.listUsers).not.toHaveBeenCalled();
    });
  });

  describe('the announcement', () => {
    test('when it expires while the tab is open, the tab shows that there is none', async () => {
      adminService.listUsers.mockResolvedValue(pageOf([anna]));
      adminService.getNotices.mockResolvedValue(ACTIVE);
      renderWithProviders(<AdminScreen />, { preloadedState: adminState() });
      fireEvent.click(await screen.findByRole('tab', { name: 'Avvisi' }));
      expect(await screen.findByText(/Avviso attivo/)).toBeInTheDocument();

      // The window has ended: the stored flag is still on (it does not follow the clock), the players see nothing
      adminService.getNotices.mockResolvedValue({ ...ACTIVE, announcement: { ...ACTIVE.announcement, inCorso: false } });
      await passa(10_000);

      expect(await screen.findByText('Nessun avviso attivo')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Ritira' })).toBeDisabled();
    });

    test('what the admin is writing is not lost by the re-reading', async () => {
      adminService.listUsers.mockResolvedValue(pageOf([anna]));
      renderWithProviders(<AdminScreen />, { preloadedState: adminState() });
      fireEvent.click(await screen.findByRole('tab', { name: 'Avvisi' }));
      const testo = await screen.findByLabelText("Testo dell'avviso");
      fireEvent.change(testo, { target: { value: 'Una bozza non ancora pubblicata' } });

      await passa(10_000);
      await screen.findByText('Nessun avviso attivo');

      expect(screen.getByLabelText("Testo dell'avviso")).toHaveValue('Una bozza non ancora pubblicata');
    });
  });
});
