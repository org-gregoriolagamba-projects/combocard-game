import React from 'react';
import { screen, fireEvent, waitFor, within } from '@testing-library/react';
import '@testing-library/jest-dom';
import { StoricoScreen } from '../../components/game';
import { renderWithProviders } from '../test-utils';
import * as meService from '../../services/meService';

vi.mock('../../services/meService');

const stato = () => ({ player: { id: 'p1', name: 'Anna', credits: 500 }, ui: { currentScreen: 'storico', toasts: [] } });

const movimento = (n, extra = {}) => ({
  id: n,
  tipo: 'game_entry',
  importo: -100,
  saldoDopo: 400,
  data: '2026-03-05T10:30:00.000Z',
  partita: { id: 'g1', creatore: 'Bruno' },
  ...extra,
});

const pagina = (items, total = items.length) => ({ disponibile: true, items, total, page: 1, limit: 20 });

const statistiche = {
  partiteGiocate: 12,
  partiteConCollezione: 5,
  partiteVinte: 2,
  collezioniVinte: { tris: 3, sequenza: 1, scopa: 2, napola: 0, combocard_reale: 2 },
  creditiSpesi: 1200,
  creditiVinti: 1500,
  saldoNetto: 300,
  incassoMassimo: 420,
};

describe('StoricoScreen', () => {
  beforeEach(() => {
    meService.getMovements.mockReset();
    meService.getStats.mockReset();
    meService.getMovements.mockResolvedValue(pagina([movimento(1)]));
    meService.getStats.mockResolvedValue({ disponibile: true, statistiche });
  });

  test('has the two sections, and opens on the movements', async () => {
    renderWithProviders(<StoricoScreen />, { preloadedState: stato() });

    expect(screen.getByRole('heading', { name: 'Storico e statistiche' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Movimenti' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tab', { name: 'Statistiche' })).toHaveAttribute('aria-selected', 'false');
    await screen.findByRole('list', { name: 'Movimenti' });
  });

  test('goes back to the hall', () => {
    const { store } = renderWithProviders(<StoricoScreen />, { preloadedState: stato() });

    fireEvent.click(screen.getByRole('button', { name: /Torna alla hall/ }));

    expect(store.getState().ui.currentScreen).toBe('hall');
  });

  describe('the movements', () => {
    test('each one says what it is, the game, the amount with its sign, and the balance after', async () => {
      meService.getMovements.mockResolvedValue(pagina([
        movimento(1, { tipo: 'game_payout', importo: 150, saldoDopo: 550 }),
        movimento(2),
        movimento(3, { tipo: 'credits_taken', importo: 500, saldoDopo: 500, partita: null }),
      ]));
      renderWithProviders(<StoricoScreen />, { preloadedState: stato() });

      const righe = within(await screen.findByRole('list', { name: 'Movimenti' })).getAllByRole('listitem');

      expect(righe[0]).toHaveTextContent('Premio');
      expect(righe[0]).toHaveTextContent('Partita di Bruno');
      expect(righe[0]).toHaveTextContent('+150');
      expect(righe[0]).toHaveTextContent('Saldo 550');
      expect(righe[1]).toHaveTextContent("Quota d'ingresso");
      expect(righe[1]).toHaveTextContent('−100');
      expect(righe[2]).toHaveTextContent('Crediti presi');
      expect(righe[2]).not.toHaveTextContent('Partita');
    });

    test.each([
      ['initial', 'Crediti iniziali'],
      ['credits_taken', 'Crediti presi'],
      ['game_entry', "Quota d'ingresso"],
      ['game_payout', 'Premio'],
      ['game_refund', 'Rimborso'],
      ['admin_adjustment', "Rettifica dell'amministrazione"],
      ['account_closed', 'Account chiuso'],
    ])('the type %s is %s', async (tipo, testo) => {
      meService.getMovements.mockResolvedValue(pagina([movimento(1, { tipo, partita: null })]));
      renderWithProviders(<StoricoScreen />, { preloadedState: stato() });

      expect(await screen.findByText(testo, { selector: 'p, span' })).toBeInTheDocument();
    });

    test('shows the date and time of each one', async () => {
      renderWithProviders(<StoricoScreen />, { preloadedState: stato() });

      const ora = await screen.findByText(/2026/);
      expect(ora.tagName).toBe('TIME');
      expect(ora).toHaveAttribute('dateTime', '2026-03-05T10:30:00.000Z');
    });

    test('says so when there is nothing yet', async () => {
      meService.getMovements.mockResolvedValue(pagina([]));
      renderWithProviders(<StoricoScreen />, { preloadedState: stato() });

      expect(await screen.findByText('Nessun movimento')).toBeInTheDocument();
    });

    test('without the database it says that the history is not available', async () => {
      meService.getMovements.mockResolvedValue({ disponibile: false });
      renderWithProviders(<StoricoScreen />, { preloadedState: stato() });

      expect(await screen.findByText(/disponibile solo quando il server usa il database/)).toBeInTheDocument();
      expect(screen.queryByRole('list', { name: 'Movimenti' })).not.toBeInTheDocument();
      expect(screen.queryByLabelText('Tipo')).not.toBeInTheDocument();
    });

    test('a failure is shown and can be tried again', async () => {
      meService.getMovements.mockRejectedValueOnce(new Error('Errore di rete'));
      renderWithProviders(<StoricoScreen />, { preloadedState: stato() });

      expect(await screen.findByRole('alert')).toHaveTextContent('Errore di rete');
      fireEvent.click(screen.getByRole('button', { name: 'Riprova' }));

      await screen.findByRole('list', { name: 'Movimenti' });
      expect(meService.getMovements).toHaveBeenCalledTimes(2);
    });

    test('is paged', async () => {
      meService.getMovements.mockResolvedValue(pagina([movimento(1)], 45));
      renderWithProviders(<StoricoScreen />, { preloadedState: stato() });
      await screen.findByText('Pagina 1 di 3');

      fireEvent.click(screen.getByRole('button', { name: 'Pagina successiva' }));

      await waitFor(() => expect(meService.getMovements).toHaveBeenLastCalledWith(expect.objectContaining({ page: 2 })));
    });

    test('can be filtered by type, from the first page', async () => {
      meService.getMovements.mockResolvedValue(pagina([movimento(1)], 45));
      renderWithProviders(<StoricoScreen />, { preloadedState: stato() });
      await screen.findByText('Pagina 1 di 3');
      fireEvent.click(screen.getByRole('button', { name: 'Pagina successiva' }));
      await screen.findByText('Pagina 2 di 3');

      fireEvent.change(screen.getByLabelText('Tipo'), { target: { value: 'game_payout' } });

      await waitFor(() => expect(meService.getMovements).toHaveBeenLastCalledWith(expect.objectContaining({ type: 'game_payout', page: 1 })));
    });

    test('can be filtered by period: the whole first and last day', async () => {
      renderWithProviders(<StoricoScreen />, { preloadedState: stato() });
      await screen.findByRole('list', { name: 'Movimenti' });

      fireEvent.change(screen.getByLabelText('Dal'), { target: { value: '2026-03-01' } });
      fireEvent.change(screen.getByLabelText('Al'), { target: { value: '2026-03-31' } });

      await waitFor(() => {
        const ultima = meService.getMovements.mock.calls.at(-1)[0];
        expect(new Date(ultima.from).getTime()).toBe(new Date('2026-03-01T00:00:00').getTime());
        expect(new Date(ultima.to).getTime()).toBe(new Date('2026-03-31T23:59:59.999').getTime());
      });
    });
  });

  describe('the dates of the filter can be cleared', () => {
    test('there is nothing to clear until a date is chosen', async () => {
      renderWithProviders(<StoricoScreen />, { preloadedState: stato() });
      await screen.findByRole('list', { name: 'Movimenti' });

      expect(screen.queryByRole('button', { name: 'Azzera le date' })).not.toBeInTheDocument();
    });

    test('"Azzera le date" empties both dates, goes back to the first page and asks again without them', async () => {
      meService.getMovements.mockResolvedValue(pagina([movimento(1)], 45));
      renderWithProviders(<StoricoScreen />, { preloadedState: stato() });
      await screen.findByText('Pagina 1 di 3');
      fireEvent.change(screen.getByLabelText('Dal'), { target: { value: '2026-03-01' } });
      fireEvent.change(screen.getByLabelText('Al'), { target: { value: '2026-03-31' } });
      await screen.findByText('Pagina 1 di 3');
      fireEvent.click(screen.getByRole('button', { name: 'Pagina successiva' }));
      await screen.findByText('Pagina 2 di 3');

      fireEvent.click(screen.getByRole('button', { name: 'Azzera le date' }));

      expect(screen.getByLabelText('Dal')).toHaveValue('');
      expect(screen.getByLabelText('Al')).toHaveValue('');
      await waitFor(() => {
        const ultima = meService.getMovements.mock.calls.at(-1)[0];
        expect(ultima.from).toBeUndefined();
        expect(ultima.to).toBeUndefined();
        expect(ultima.page).toBe(1);
      });
      expect(screen.queryByRole('button', { name: 'Azzera le date' })).not.toBeInTheDocument();
      expect(screen.getByLabelText('Dal')).toHaveFocus();
    });

    test('a single date can be cleared too: with only "Al" chosen the button is there', async () => {
      renderWithProviders(<StoricoScreen />, { preloadedState: stato() });
      await screen.findByRole('list', { name: 'Movimenti' });

      fireEvent.change(screen.getByLabelText('Al'), { target: { value: '2026-03-31' } });

      expect(screen.getByRole('button', { name: 'Azzera le date' })).toBeInTheDocument();
    });
  });

  describe('the dates written by keyboard (a desktop browser gives the values of the year as it is typed)', () => {
    const scrivi = (campo, valori) => valori.forEach((value) => fireEvent.change(campo, { target: { value } }));
    const apri = async () => {
      renderWithProviders(<StoricoScreen />, { preloadedState: stato() });
      await screen.findByRole('list', { name: 'Movimenti' });
    };

    test('the end date typed digit by digit never asks the server for a date before the start', async () => {
      await apri();
      fireEvent.change(screen.getByLabelText('Dal'), { target: { value: '2026-03-01' } });
      await waitFor(() => expect(meService.getMovements).toHaveBeenLastCalledWith(expect.objectContaining({ from: expect.any(String) })));

      scrivi(screen.getByLabelText('Al'), ['0002-03-31', '0020-03-31', '0202-03-31', '2026-03-31']);

      await waitFor(() => {
        const ultima = meService.getMovements.mock.calls.at(-1)[0];
        expect(new Date(ultima.to).getTime()).toBe(new Date('2026-03-31T23:59:59.999').getTime());
      });
      for (const [filtri] of meService.getMovements.mock.calls) {
        if (filtri.from && filtri.to) {
          expect(new Date(filtri.to).getTime()).toBeGreaterThanOrEqual(new Date(filtri.from).getTime());
        }
      }
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    });

    test('the field shows what is typed, even before the year is complete', async () => {
      await apri();

      scrivi(screen.getByLabelText('Al'), ['0202-03-31']);

      expect(screen.getByLabelText('Al')).toHaveValue('0202-03-31');
    });

    test('an end date before the start is said on screen and is not sent to the server', async () => {
      await apri();
      fireEvent.change(screen.getByLabelText('Dal'), { target: { value: '2026-03-10' } });
      await waitFor(() => expect(meService.getMovements).toHaveBeenLastCalledWith(expect.objectContaining({ from: expect.any(String) })));
      const chiamate = meService.getMovements.mock.calls.length;

      fireEvent.change(screen.getByLabelText('Al'), { target: { value: '2026-03-01' } });

      expect(screen.getByText(/La data «Al» è prima della data «Dal»/)).toBeInTheDocument();
      expect(meService.getMovements.mock.calls.length).toBe(chiamate);
      fireEvent.change(screen.getByLabelText('Al'), { target: { value: '2026-03-20' } });
      expect(screen.queryByText(/La data «Al» è prima della data «Dal»/)).not.toBeInTheDocument();
    });

    test('the fields stop the year at four digits and the dates at each other', async () => {
      await apri();

      expect(screen.getByLabelText('Dal')).toHaveAttribute('min', '2000-01-01');
      expect(screen.getByLabelText('Dal')).toHaveAttribute('max', '2099-12-31');
      expect(screen.getByLabelText('Al')).toHaveAttribute('max', '2099-12-31');

      fireEvent.change(screen.getByLabelText('Dal'), { target: { value: '2026-03-10' } });
      fireEvent.change(screen.getByLabelText('Al'), { target: { value: '2026-03-20' } });

      expect(screen.getByLabelText('Dal')).toHaveAttribute('max', '2026-03-20');
      expect(screen.getByLabelText('Al')).toHaveAttribute('min', '2026-03-10');
    });
  });

  describe('the statistics', () => {
    const apri = async () => {
      renderWithProviders(<StoricoScreen />, { preloadedState: stato() });
      fireEvent.click(screen.getByRole('tab', { name: 'Statistiche' }));
    };

    test('show the games, the collections, the credits and the best prize', async () => {
      await apri();

      const pannello = await screen.findByRole('tabpanel');
      await within(pannello).findByText('Partite giocate');
      expect(pannello).toHaveTextContent(/Partite giocate\s*12/);
      expect(pannello).toHaveTextContent(/Partite con almeno una collezione\s*5/);
      expect(pannello).toHaveTextContent(/Combocard Reale ottenute\s*2/);
      expect(pannello).toHaveTextContent(/Tris\s*3/);
      expect(pannello).toHaveTextContent(/Scopa\s*2/);
      expect(pannello).toHaveTextContent(/Napola\s*0/);
      expect(pannello).toHaveTextContent(/Crediti spesi\s*1200/);
      expect(pannello).toHaveTextContent(/Crediti ottenuti\s*1500/);
      expect(pannello).toHaveTextContent(/Bilancio\s*\+300/);
      expect(pannello).toHaveTextContent(/Più crediti ottenuti in una partita\s*420/);
    });

    test('a negative balance is written with its sign', async () => {
      meService.getStats.mockResolvedValue({ disponibile: true, statistiche: { ...statistiche, saldoNetto: -70 } });
      await apri();

      expect(await screen.findByText(/−70/)).toBeInTheDocument();
    });

    test('without the database it says that the statistics are not available', async () => {
      meService.getStats.mockResolvedValue({ disponibile: false });
      await apri();

      expect(await screen.findByText(/disponibili solo quando il server usa il database/)).toBeInTheDocument();
    });

    test('a failure is shown and can be tried again', async () => {
      meService.getStats.mockRejectedValueOnce(new Error('Errore di rete'));
      await apri();

      expect(await screen.findByRole('alert')).toHaveTextContent('Errore di rete');
      fireEvent.click(screen.getByRole('button', { name: 'Riprova' }));

      await screen.findByText('Partite giocate');
    });
  });
});
