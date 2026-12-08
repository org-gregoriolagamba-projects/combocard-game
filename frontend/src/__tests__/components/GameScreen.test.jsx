import React from 'react';
import { screen, fireEvent, waitFor, within, act } from '@testing-library/react';
import '@testing-library/jest-dom';
import { GameScreen } from '../../components/game';
import { renderWithProviders, mockGameState } from '../test-utils';
import * as gameService from '../../services/gameService';
import { setConnessione } from '../../store/slices/uiSlice';

vi.mock('../../services/gameService');

// A real sheet: 25 different cards (all Spade, all Coppe, Asso to Cinque of Denari).
// Sei di Spade and Sei di Coppe are covered, so a tris is one card away and the jolly can make
// Sei di Denari out of any Denari that is still uncovered.
const VALORI = ['Asso', 'Due', 'Tre', 'Quattro', 'Cinque', 'Sei', 'Sette', 'Fante', 'Cavallo', 'Re'];
const mazzo = ['Spade', 'Coppe', 'Denari', 'Bastoni'].flatMap((seme) =>
  VALORI.map((valore, i) => ({ valore, seme, emoji: '', valoreNum: i + 1 })),
);
const venticinque = mazzo.slice(0, 25);
const cartella = Array.from({ length: 5 }, (_, r) => venticinque.slice(r * 5, r * 5 + 5));
const coperte = Array.from({ length: 5 }, (_, r) =>
  Array.from({ length: 5 }, (_, c) => {
    const x = cartella[r][c];
    return x.valore === 'Sei' && (x.seme === 'Spade' || x.seme === 'Coppe');
  }),
);

const stateFor = (playerId, overrides = {}) => {
  const anna = { ...mockGameState.game.players[0], id: 'anna', name: 'Anna', gettoni: 80 };
  const carlo = { ...anna, id: 'carlo', name: 'Carlo', gettoni: 50 };
  const me = playerId === 'anna' ? anna : carlo;

  return {
    player: { id: playerId, name: me.name },
    game: {
      ...mockGameState,
      game: { ...mockGameState.game, players: [anna, carlo], carteRimaste: 36 },
      currentPlayer: { ...me, cartella, coperte },
      ...overrides,
    },
  };
};

describe('GameScreen', () => {
  describe('drawing by turns', () => {
    beforeEach(() => window.localStorage.setItem('combocard.guida-letta', '1'));
    afterAll(() => window.localStorage.clear());

    const withTurn = (playerId, turno, estrazione = 'tutti') => {
      const base = stateFor(playerId);
      return {
        ...base,
        game: {
          ...base.game,
          game: { ...base.game.game, estrazione, turno: turno && { attesaIn: 0, scadenzaIn: 40_000, sospeso: false, ricevutoA: Date.now(), ...turno } },
        },
      };
    };

    test('the player on turn draws, and sees the time left', () => {
      renderWithProviders(<GameScreen />, { preloadedState: withTurn('carlo', { playerId: 'carlo' }) });

      expect(screen.getAllByRole('button', { name: /Estrai Carta/ })[0]).toBeEnabled();
      expect(screen.getAllByTestId('conto-turno')[0]).toHaveTextContent(/0:(39|40)/);
    });

    test('without a connection the draw is off with the reason, the count is the last data and nothing is sent', () => {
      const { store } = renderWithProviders(<GameScreen />, { preloadedState: withTurn('carlo', { playerId: 'carlo' }) });

      act(() => {
        store.dispatch(setConnessione({ stato: 'riprovo', tentativo: 2 }));
      });

      const button = screen.getAllByRole('button', { name: /Sei offline: aspetta di ricollegarti/ })[0];
      expect(button).toBeDisabled();
      fireEvent.click(button);
      expect(gameService.drawCard).not.toHaveBeenCalled();
      expect(screen.getAllByTestId('conto-turno')[0]).toHaveAttribute('data-offline', 'true');

      act(() => {
        store.dispatch(setConnessione({ stato: 'ok' }));
      });

      expect(screen.getAllByRole('button', { name: /Estrai Carta/ })[0]).toBeEnabled();
      expect(screen.getAllByTestId('conto-turno')[0]).toHaveAttribute('data-offline', 'false');
    });

    test('the creator who is not on turn does not draw: he sees who does', () => {
      // anna is the first player of the game, so she is the creator
      renderWithProviders(<GameScreen />, { preloadedState: withTurn('anna', { playerId: 'carlo' }) });

      expect(screen.queryByRole('button', { name: /Estrai Carta/ })).not.toBeInTheDocument();
      expect(screen.getAllByText(/Estrae Carlo/)[0]).toBeInTheDocument();
    });

    test('a player with a red card never gets the button, even on turn', () => {
      const base = withTurn('carlo', { playerId: 'carlo' });
      base.game.game.players = base.game.game.players.map((p) => (p.id === 'carlo' ? { ...p, espulso: true, ammonizioni: 2 } : p));
      renderWithProviders(<GameScreen />, { preloadedState: base });

      expect(screen.queryByRole('button', { name: /Estrai Carta/ })).not.toBeInTheDocument();
      expect(screen.getAllByText(/Cartellino rosso/)[0]).toBeInTheDocument();
    });

    test('in the classic mode the creator draws and nobody else does', () => {
      renderWithProviders(<GameScreen />, { preloadedState: withTurn('anna', null, 'creatore') });

      expect(screen.getAllByRole('button', { name: /Estrai Carta/ })[0]).toBeEnabled();
      expect(screen.queryByTestId('conto-turno')).not.toBeInTheDocument();
    });

    test('the draw waits for the wait the server asked', () => {
      renderWithProviders(<GameScreen />, { preloadedState: withTurn('carlo', { playerId: 'carlo', attesaIn: 5_000 }) });

      expect(screen.getAllByRole('button', { name: /Attendi [45]s/ })[0]).toBeDisabled();
    });
  });

  describe('the sound button', () => {
    beforeEach(() => window.localStorage.clear());
    afterAll(() => window.localStorage.clear());

    const withSounds = (soundsEnabled) => {
      const base = stateFor('carlo');
      return { ...base, game: { ...base.game, game: { ...base.game.game, soundsEnabled } } };
    };

    test('a game with sounds has a button to turn them off for oneself, and back on', () => {
      renderWithProviders(<GameScreen />, { preloadedState: withSounds(true) });

      fireEvent.click(screen.getByRole('button', { name: 'Disattiva i suoni' }));
      expect(window.localStorage.getItem('combocard.audio-muto')).toBe('1');

      fireEvent.click(screen.getByRole('button', { name: 'Attiva i suoni' }));
      expect(window.localStorage.getItem('combocard.audio-muto')).toBeNull();
    });

    test('a game made before the choice existed has sounds too', () => {
      const base = stateFor('carlo');
      renderWithProviders(<GameScreen />, { preloadedState: base });

      expect(screen.getByRole('button', { name: 'Disattiva i suoni' })).toBeInTheDocument();
    });

    test('a game without sounds has no button', () => {
      renderWithProviders(<GameScreen />, { preloadedState: withSounds(false) });

      expect(screen.queryByRole('button', { name: /i suoni/ })).not.toBeInTheDocument();
    });

    test('the button remembers a muted player', () => {
      window.localStorage.setItem('combocard.audio-muto', '1');
      renderWithProviders(<GameScreen />, { preloadedState: withSounds(true) });

      expect(screen.getByRole('button', { name: 'Attiva i suoni' })).toBeInTheDocument();
    });
  });

  describe('the guide for a first game', () => {
    beforeEach(() => window.localStorage.clear());
    afterAll(() => window.localStorage.clear());

    test('tells in three lines what happens by itself, until the player has read it', () => {
      renderWithProviders(<GameScreen />, { preloadedState: stateFor('carlo') });

      const guida = screen.getByRole('region', { name: 'Come si gioca' });
      expect(guida).toHaveTextContent('si copre da sola');
      expect(guida).toHaveTextContent('la collezione si ottiene da sola');
      expect(guida).toHaveTextContent('manca una sola carta');
    });

    test('"Ho capito" closes it, and the device remembers', () => {
      const { unmount } = renderWithProviders(<GameScreen />, { preloadedState: stateFor('carlo') });

      fireEvent.click(screen.getByRole('button', { name: 'Ho capito' }));
      expect(screen.queryByRole('region', { name: 'Come si gioca' })).not.toBeInTheDocument();
      unmount();

      renderWithProviders(<GameScreen />, { preloadedState: stateFor('carlo') });
      expect(screen.queryByRole('region', { name: 'Come si gioca' })).not.toBeInTheDocument();
    });

    test('is not shown to a player who has already won a collection', () => {
      const state = stateFor('carlo');
      state.game.currentPlayer.collezioni = ['tris'];
      renderWithProviders(<GameScreen />, { preloadedState: state });

      expect(screen.queryByRole('region', { name: 'Come si gioca' })).not.toBeInTheDocument();
    });
  });

  test('the creator draws from the action bar', () => {
    renderWithProviders(<GameScreen />, { preloadedState: stateFor('anna') });

    expect(screen.getAllByRole('button', { name: /Estrai Carta/ }).length).toBeGreaterThan(0);
  });

  test('another player is told who draws, and has no draw button', () => {
    renderWithProviders(<GameScreen />, { preloadedState: stateFor('carlo') });

    expect(screen.getAllByText(/Estrae Anna/).length).toBeGreaterThan(0);
    expect(screen.queryByRole('button', { name: /Estrai Carta/ })).not.toBeInTheDocument();
  });

  test('the number of cards left is shown once', () => {
    renderWithProviders(<GameScreen />, { preloadedState: stateFor('anna') });

    expect(screen.getAllByText('36 carte rimaste')).toHaveLength(1);
  });

  test('the header keeps the pot, the own tokens and the way out', () => {
    renderWithProviders(<GameScreen />, { preloadedState: stateFor('carlo') });

    expect(screen.getByText('Crediti in palio')).toBeInTheDocument();
    expect(screen.getByText('I tuoi crediti')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Lascia la partita' })).toBeInTheDocument();
  });

  test('every collection shows its progress and prize', () => {
    renderWithProviders(<GameScreen />, { preloadedState: stateFor('carlo') });

    for (const tipo of ['tris', 'sequenza', 'scopa', 'napola', 'combocard_reale']) {
      expect(screen.getByTestId(`collezione-${tipo}`)).toHaveTextContent(/Premio \d+/);
    }
  });

  test('the jolly is offered only where one card is missing, and says so where it is not', () => {
    renderWithProviders(<GameScreen />, { preloadedState: stateFor('carlo') });

    // The Jolly is offered at the top of the game, where one card is missing, and nowhere else
    expect(screen.getByRole('button', { name: /^Jolly per TRIS/ })).toBeEnabled();
    expect(screen.queryByTestId('a-un-passo-scopa')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Jolly per SCOPA/ })).not.toBeInTheDocument();
    // The Combocard Reale ends the game: the jolly has no button there
    expect(screen.queryByRole('button', { name: /Jolly per COMBOCARD REALE/ })).not.toBeInTheDocument();
    // And the panel of the collections has no Jolly button at all
    expect(within(screen.getByTestId('collezione-tris')).queryByRole('button')).not.toBeInTheDocument();
  });

  describe('as the lesson of the tutorial (demo)', () => {
    beforeEach(() => window.localStorage.clear());

    test('the guide of the first game is shown on its own when the player never read it', () => {
      renderWithProviders(<GameScreen />, { preloadedState: stateFor('carlo') });

      expect(screen.getByRole('region', { name: 'Come si gioca' })).toBeInTheDocument();
    });

    test('in the tutorial there is no second guide: the lesson is the guide, and nothing is written in the storage of the device', () => {
      renderWithProviders(<GameScreen demo />, { preloadedState: stateFor('carlo') });

      expect(screen.queryByRole('region', { name: 'Come si gioca' })).not.toBeInTheDocument();
      expect(window.localStorage.getItem('combocard.guida-letta')).toBeNull();
    });
  });

  describe('the pause of the creator', () => {
    beforeEach(() => window.localStorage.setItem('combocard.guida-letta', '1'));
    afterAll(() => window.localStorage.clear());

    const inPausa = (id) => {
      const s = stateFor(id);
      s.game.game.pausa = { da: Date.now() - 5000, di: 'anna' };
      return s;
    };

    test('the creator has the button, and a click pauses the game through the server', async () => {
      gameService.pausaPartita.mockResolvedValue({ pausa: { da: Date.now(), di: 'anna' } });
      renderWithProviders(<GameScreen />, { preloadedState: stateFor('anna') });

      fireEvent.click(screen.getAllByRole('button', { name: 'Metti in pausa la partita' })[0]);

      await waitFor(() => expect(gameService.pausaPartita).toHaveBeenCalledWith(expect.any(String)));
      expect((await screen.findAllByRole('button', { name: 'Riprendi la partita' })).length).toBeGreaterThan(0);
    });

    test('another player has no button to pause', () => {
      renderWithProviders(<GameScreen />, { preloadedState: stateFor('carlo') });

      expect(screen.queryByRole('button', { name: 'Metti in pausa la partita' })).not.toBeInTheDocument();
    });

    test('while it is paused everybody reads who paused it, and what stands still', () => {
      renderWithProviders(<GameScreen />, { preloadedState: inPausa('carlo') });

      const avviso = screen.getByTestId('partita-in-pausa');
      expect(avviso).toHaveTextContent('Partita in pausa');
      expect(avviso).toHaveTextContent('Anna');
      expect(avviso).toHaveTextContent('non escono carte');
      expect(avviso).toHaveAttribute('role', 'status');
    });

    test('there is no notice when the game is not paused', () => {
      renderWithProviders(<GameScreen />, { preloadedState: stateFor('carlo') });

      expect(screen.queryByTestId('partita-in-pausa')).not.toBeInTheDocument();
    });

    test('the creator takes the game up with "Riprendi la partita"', async () => {
      gameService.riprendiPartita.mockResolvedValue({ pausa: null });
      renderWithProviders(<GameScreen />, { preloadedState: inPausa('anna') });

      fireEvent.click(screen.getAllByRole('button', { name: 'Riprendi la partita' })[0]);

      await waitFor(() => expect(gameService.riprendiPartita).toHaveBeenCalledWith(expect.any(String)));
      await waitFor(() => expect(screen.queryByTestId('partita-in-pausa')).not.toBeInTheDocument());
    });

    test('the others cannot take it up', () => {
      renderWithProviders(<GameScreen />, { preloadedState: inPausa('carlo') });

      expect(screen.queryByRole('button', { name: 'Riprendi la partita' })).not.toBeInTheDocument();
    });

    test('if the server refuses to pause, the player is told in words', async () => {
      gameService.pausaPartita.mockRejectedValue(new Error('Un giocatore sta scegliendo il Jolly: aspetta qualche secondo'));
      const { store } = renderWithProviders(<GameScreen />, { preloadedState: stateFor('anna') });

      fireEvent.click(screen.getAllByRole('button', { name: 'Metti in pausa la partita' })[0]);

      await waitFor(() =>
        expect(store.getState().ui.toasts.map((x) => x.message)).toContain('Un giocatore sta scegliendo il Jolly: aspetta qualche secondo'),
      );
    });

    test('a refusal with no words still tells the player that it did not work', async () => {
      gameService.pausaPartita.mockRejectedValue(new Error(''));
      const { store } = renderWithProviders(<GameScreen />, { preloadedState: stateFor('anna') });

      fireEvent.click(screen.getAllByRole('button', { name: 'Metti in pausa la partita' })[0]);

      await waitFor(() => expect(store.getState().ui.toasts.map((x) => x.message)).toContain('Non riesco a mettere in pausa la partita'));
    });

    test('the same when taking it up fails with no words', async () => {
      gameService.riprendiPartita.mockRejectedValue(new Error(''));
      const { store } = renderWithProviders(<GameScreen />, { preloadedState: inPausa('anna') });

      fireEvent.click(screen.getAllByRole('button', { name: 'Riprendi la partita' })[0]);

      await waitFor(() => expect(store.getState().ui.toasts.map((x) => x.message)).toContain('Non riesco a riprendere la partita'));
    });

    test('the wait between two cards (classic mode) stands still during the pause: the client does not count it down', () => {
      vi.useFakeTimers();
      try {
        const s = inPausa('anna');
        s.game.drawCooldown = 6;
        const { store } = renderWithProviders(<GameScreen />, { preloadedState: s });

        act(() => vi.advanceTimersByTime(3100));

        expect(store.getState().game.drawCooldown).toBe(6);
      } finally {
        vi.useRealTimers();
      }
    });

    test('at the end of the game there is nothing to pause, and no notice', () => {
      const s = inPausa('anna');
      s.game.game.status = 'finished';
      renderWithProviders(<GameScreen />, { preloadedState: s });

      expect(screen.queryByRole('button', { name: 'Metti in pausa la partita' })).not.toBeInTheDocument();
      expect(screen.queryByTestId('partita-in-pausa')).not.toBeInTheDocument();
    });
  });

  describe('the top of the game on a small phone', () => {
    // The usual sheet makes the tris only with the Jolly (no Sei di Denari on it). Here the sixth card is the one the tris lacks:
    // two Sei covered and the third one on the sheet, still to cover
    const conCartaChePuoServire = (id) => {
      const state = stateFor(id);
      const cartellaNuova = state.game.currentPlayer.cartella.map((riga) => riga.map((x) => ({ ...x })));
      const posto = cartellaNuova.flat().findIndex((x) => x.valore === 'Cinque' && x.seme === 'Denari');
      cartellaNuova[Math.floor(posto / 5)][posto % 5] = { valore: 'Sei', seme: 'Denari', emoji: '', valoreNum: 6 };
      state.game.currentPlayer = { ...state.game.currentPlayer, cartella: cartellaNuova };
      return state;
    };

    test('under the header there is the strip "A un passo": the tris is completed by the Jolly, which is to hand', () => {
      renderWithProviders(<GameScreen />, { preloadedState: stateFor('carlo') });

      const striscia = screen.getByRole('region', { name: 'A un passo' });
      expect(within(striscia).getByTestId('a-un-passo-tris')).toHaveTextContent('col Jolly');
      expect(within(striscia).getByRole('button', { name: 'Jolly per TRIS' })).toBeEnabled();
      // No card of the sheet makes it: nothing is named and nothing has a ring
      expect(screen.queryByText(/Ti servono:/)).not.toBeInTheDocument();
    });

    test('when a card of the sheet completes the tris the strip names it and says "ne manca 1"; the same card has the ring on the sheet', () => {
      renderWithProviders(<GameScreen />, { preloadedState: conCartaChePuoServire('carlo') });

      expect(screen.getByTestId('a-un-passo-tris')).toHaveTextContent('ne manca 1');
      expect(screen.getByText(/Ti servono:/)).toHaveTextContent('Sei di Denari');
      expect(screen.getByRole('button', { name: 'Sei di Denari, ti serve per Tris' }).className).toMatch(/ring-oro/);
    });

    test('the button of the strip starts the Jolly for that collection, and the rings go away (the gold is for the cards that can be chosen)', () => {
      // Four Spade covered: any other Spade completes the scopa (rings); the tris is still only for the Jolly
      const state = stateFor('carlo');
      state.game.currentPlayer = { ...state.game.currentPlayer, coperte: state.game.currentPlayer.coperte.map((riga, r) => riga.map((v, c) => v || (r === 0 && c < 3))) };
      renderWithProviders(<GameScreen />, { preloadedState: state });
      expect(screen.getAllByRole('button', { name: /ti serve per Scopa/ }).length).toBeGreaterThan(0);

      fireEvent.click(screen.getByRole('button', { name: 'Jolly per TRIS' }));

      expect(screen.getAllByRole('group', { name: /Jolly/ }).length).toBeGreaterThan(0);
      expect(screen.queryByRole('button', { name: /ti serve per/ })).not.toBeInTheDocument();
    });

    test('at the end of the game the strip and the rings are gone', () => {
      const state = conCartaChePuoServire('carlo');
      state.game.game.status = 'finished';
      renderWithProviders(<GameScreen />, { preloadedState: state });

      expect(screen.queryByRole('region', { name: 'A un passo' })).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /ti serve per/ })).not.toBeInTheDocument();
    });

    test('a collection that somebody obtained is not in the strip, nor does it give a ring', () => {
      const state = conCartaChePuoServire('carlo');
      state.game.game.collezioni = { ...state.game.game.collezioni, tris: { vinto: true, vincitore: ['anna'] } };
      renderWithProviders(<GameScreen />, { preloadedState: state });

      expect(screen.queryByTestId('a-un-passo-tris')).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Sei di Denari, ti serve per Tris' })).not.toBeInTheDocument();
    });

    test('the title of the sheet stays for who reads the screen, but it takes no room (the sound button is not in its row any more)', () => {
      renderWithProviders(<GameScreen />, { preloadedState: stateFor('carlo') });

      const titolo = screen.getByRole('heading', { name: 'La tua cartella' });
      expect(titolo.className).toMatch(/sr-only/);
      // The sound button is on the row of the legend, under the sheet
      const suoni = screen.getByRole('button', { name: /i suoni/ });
      expect(suoni.parentElement).toHaveTextContent('Posto vuoto');
      expect(suoni.parentElement).not.toContainElement(titolo);
    });

    test('the header says the pot and the credits in two columns, with their full names for who reads the screen', () => {
      renderWithProviders(<GameScreen />, { preloadedState: stateFor('carlo') });

      const palio = screen.getByText('Crediti in palio');
      const tuoi = screen.getByText('I tuoi crediti');
      expect(palio.className).toMatch(/sr-only/);
      expect(tuoi.className).toMatch(/sr-only/);
      // Short words on the screen
      expect(screen.getByText('In palio')).toBeInTheDocument();
      expect(screen.getByText('Tuoi')).toBeInTheDocument();
    });

    test('the header sticks under the banner of the connection, not behind it', () => {
      const { container } = renderWithProviders(<GameScreen />, { preloadedState: stateFor('carlo') });

      expect(container.querySelector('header').className).toContain('top-[var(--banda-h,0px)]');
    });

    test('in the header the pot and the credits are piles of lentils, as high as their amounts', () => {
      const state = stateFor('carlo');
      state.game.game.montepremi = 450;
      state.game.currentPlayer = { ...state.game.currentPlayer, gettoni: 60 };
      const { container } = renderWithProviders(<GameScreen />, { preloadedState: state });

      const pile = [...container.querySelectorAll('header dl [data-livelli]')].map((p) => p.getAttribute('data-livelli'));
      expect(pile).toEqual(['3', '1']);
    });

    test('with no card drawn yet the header has the pile and the words, and no second empty place beside it', () => {
      const { container } = renderWithProviders(<GameScreen />, { preloadedState: stateFor('carlo') });

      // The pile of the deck is the only one outside the pot and the credits
      const fuoriDaDl = [...container.querySelectorAll('header [data-livelli]')].filter((p) => !p.closest('dl'));
      expect(fuoriDaDl).toHaveLength(1);
      expect(container.querySelectorAll('header [data-livelli]')).toHaveLength(3);
      expect(container.querySelectorAll('header [class*="border-dashed"]')).toHaveLength(0);
    });

    test('a game that does not say how many cards are left shows 0 in the header', () => {
      const state = stateFor('carlo');
      delete state.game.game.carteRimaste;
      renderWithProviders(<GameScreen />, { preloadedState: state });

      expect(screen.getByText(/0 carte rimaste/)).toBeInTheDocument();
    });

    test('the header has the pile of the deck, as thick as the cards left, and the card drawn lies tilted', () => {
      const state = stateFor('carlo', { ultimaCartaEstratta: { valore: 'Re', seme: 'Coppe', emoji: '' } });
      state.game.game.carteRimaste = 25;
      const { container } = renderWithProviders(<GameScreen />, { preloadedState: state });

      const mazzo = container.querySelector('header [data-livelli]');
      expect(mazzo).toHaveAttribute('data-livelli', '3');
      const inclinata = container.querySelector('header [data-carta-uscita]');
      expect(inclinata.className).toMatch(/-rotate-/);
    });

    test('the header says the card on one line and how many are left under it', () => {
      const state = stateFor('carlo', { ultimaCartaEstratta: { valore: 'Re', seme: 'Coppe', emoji: '🏆' } });
      renderWithProviders(<GameScreen />, { preloadedState: state });

      const carta = screen.getByText('di Coppe').parentElement;
      expect(carta).toHaveTextContent('Re di Coppe');
      const rimaste = screen.getByText(/carte rimaste/);
      // The words are for who reads the screen: the number is on the pile
      expect(rimaste.className).toMatch(/sr-only/);
      expect(carta.compareDocumentPosition(rimaste) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    });
  });

  test('the collections cannot be claimed by hand: the server wins them by itself', () => {
    renderWithProviders(<GameScreen />, { preloadedState: stateFor('carlo') });

    expect(screen.queryByRole('button', { name: /^🎯 TRIS$/ })).not.toBeInTheDocument();
    expect(gameService.claimCollection).toBeUndefined();
  });

  describe('leaving the game', () => {
    const leave = () => fireEvent.click(screen.getByRole('button', { name: 'Lascia la partita' }));

    beforeEach(() => {
      vi.spyOn(window, 'confirm').mockReturnValue(true);
      gameService.leaveGame.mockResolvedValue({ success: true });
    });

    test('while the game is in progress asks in a dialog that names the consequence', () => {
      renderWithProviders(<GameScreen />, { preloadedState: stateFor('carlo') });

      leave();

      const dialog = screen.getByRole('dialog', { name: 'Uscire dalla partita?' });
      expect(dialog).toHaveTextContent('perdi');
      expect(dialog).toHaveTextContent('non potrai rientrare');
      expect(window.confirm).not.toHaveBeenCalled();
      expect(gameService.leaveGame).not.toHaveBeenCalled();
    });

    test('says how many credits are lost: the entry fee of this game, which is already paid', () => {
      const state = stateFor('carlo');
      state.game.game = { ...state.game.game, requiredCredits: 150 };
      renderWithProviders(<GameScreen />, { preloadedState: state });

      leave();

      expect(screen.getByRole('dialog', { name: 'Uscire dalla partita?' })).toHaveTextContent(
        'perdi i 150 crediti che hai pagato per partecipare e non potrai rientrare',
      );
    });

    test('with two players left it says that leaving ends the game and gives the other the prizes nobody won', () => {
      renderWithProviders(<GameScreen />, { preloadedState: stateFor('carlo') });

      leave();

      expect(screen.getByRole('dialog')).toHaveTextContent(
        'Siete rimasti in due: se esci, la partita finisce e l\'altro giocatore ottiene tutti i premi non ancora assegnati.',
      );
    });

    test('with more players left it does not say so: the game goes on without the one who leaves', () => {
      const state = stateFor('carlo');
      state.game.game.players = [...state.game.game.players, { ...state.game.game.players[0], id: 'dario', name: 'Dario' }];
      renderWithProviders(<GameScreen />, { preloadedState: state });

      leave();

      expect(screen.getByRole('dialog')).not.toHaveTextContent('Siete rimasti in due');
    });

    test('says that the collections already obtained stay in the statistics, only if there are some', () => {
      const una = stateFor('carlo');
      una.game.currentPlayer = { ...una.game.currentPlayer, collezioni: ['tris'] };
      const { unmount } = renderWithProviders(<GameScreen />, { preloadedState: una });
      leave();
      expect(screen.getByRole('dialog')).toHaveTextContent('La collezione che hai già ottenuto resta nelle tue statistiche.');
      unmount();

      const due = stateFor('carlo');
      due.game.currentPlayer = { ...due.game.currentPlayer, collezioni: ['tris', 'scopa'] };
      const second = renderWithProviders(<GameScreen />, { preloadedState: due });
      leave();
      expect(screen.getByRole('dialog')).toHaveTextContent('Le 2 collezioni che hai già ottenuto restano nelle tue statistiche.');
      second.unmount();

      renderWithProviders(<GameScreen />, { preloadedState: stateFor('carlo') });
      leave();
      expect(screen.getByRole('dialog')).not.toHaveTextContent('nelle tue statistiche');
    });

    test('says what stays: the balance of the player is kept', () => {
      const state = stateFor('carlo');
      state.game.currentPlayer = { ...state.game.currentPlayer, gettoni: 30 };
      renderWithProviders(<GameScreen />, { preloadedState: state });

      leave();

      expect(screen.getByRole('dialog')).toHaveTextContent('I tuoi 30 crediti restano tuoi: vengono salvati');
    });

    test('with no credits left it says so, and does not promise a number', () => {
      const state = stateFor('carlo');
      state.game.currentPlayer = { ...state.game.currentPlayer, gettoni: 0 };
      renderWithProviders(<GameScreen />, { preloadedState: state });

      leave();

      expect(screen.getByRole('dialog')).toHaveTextContent('Non ti restano crediti da salvare');
      expect(screen.getByRole('dialog')).not.toHaveTextContent('restano tuoi');
    });

    test('a credit is said in the singular when it is one', () => {
      const state = stateFor('carlo');
      state.game.game = { ...state.game.game, requiredCredits: 1 };
      state.game.currentPlayer = { ...state.game.currentPlayer, gettoni: 1 };
      renderWithProviders(<GameScreen />, { preloadedState: state });

      leave();

      expect(screen.getByRole('dialog')).toHaveTextContent('perdi il credito che hai pagato');
      expect(screen.getByRole('dialog')).toHaveTextContent('Il tuo credito resta tuo: viene salvato');
    });

    test('"Resta in partita" closes the dialog and stays', () => {
      renderWithProviders(<GameScreen />, { preloadedState: stateFor('carlo') });
      leave();

      fireEvent.click(screen.getByRole('button', { name: 'Resta in partita' }));

      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(gameService.leaveGame).not.toHaveBeenCalled();
    });

    test('"Esci dalla partita" leaves it', async () => {
      renderWithProviders(<GameScreen />, { preloadedState: stateFor('carlo') });
      leave();

      fireEvent.click(screen.getByRole('button', { name: 'Esci dalla partita' }));

      await waitFor(() => expect(gameService.leaveGame).toHaveBeenCalledWith('game-456'));
    });

    test('Esc does not leave the game', () => {
      renderWithProviders(<GameScreen />, { preloadedState: stateFor('carlo') });
      leave();

      fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });

      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(gameService.leaveGame).not.toHaveBeenCalled();
    });

    test('once the game is finished it leaves without asking', async () => {
      const state = stateFor('carlo');
      state.game.game.status = 'finished';
      renderWithProviders(<GameScreen />, { preloadedState: state });

      fireEvent.click(screen.getAllByRole('button', { name: 'Torna alla Hall' })[0]);

      await waitFor(() => expect(gameService.leaveGame).toHaveBeenCalledWith('game-456'));
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
  });

  test('players and rules start collapsed on a narrow screen and open on demand', () => {
    renderWithProviders(<GameScreen />, { preloadedState: stateFor('carlo') });

    expect(screen.getByText('Carlo (Tu)')).not.toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: /Giocatori \(2\)/ }));

    expect(screen.getByText('Carlo (Tu)')).toBeVisible();
    expect(screen.getByText(/Il Jolly è un aiuto speciale/)).not.toBeVisible();
  });

  test('a finished game shows the way back instead of the draw button', () => {
    const state = stateFor('anna');
    state.game.game.status = 'finished';
    renderWithProviders(<GameScreen />, { preloadedState: state });

    expect(screen.getAllByText(/Partita terminata/).length).toBeGreaterThan(0);
    expect(screen.queryByRole('button', { name: /Estrai Carta/ })).not.toBeInTheDocument();
  });

  test('a finished game offers "Rigioca" to who stayed until the end', () => {
    const state = stateFor('anna');
    state.game.game.status = 'finished';
    state.game.game.requiredCredits = 100;
    state.player.credits = 500;
    renderWithProviders(<GameScreen />, { preloadedState: state });

    expect(screen.getAllByRole('button', { name: 'Rigioca con gli stessi' }).length).toBeGreaterThan(0);
  });

  test('a finished game shows the summary above the buttons, and the gold one is the rematch', () => {
    const state = stateFor('anna');
    state.game.game.status = 'finished';
    state.game.game.requiredCredits = 100;
    state.player.credits = 500;
    renderWithProviders(<GameScreen />, { preloadedState: state });

    expect(screen.getAllByRole('group', { name: 'Riepilogo della partita' }).length).toBeGreaterThan(0);
    expect(screen.getAllByRole('button', { name: 'Torna alla Hall' })[0].className).not.toMatch(/bg-oro/);
  });

  test('a finished game has a card of its own on top, with the title, the summary and (on wide screens) the buttons', () => {
    const state = stateFor('anna');
    state.game.game.status = 'finished';
    state.game.game.requiredCredits = 100;
    renderWithProviders(<GameScreen />, { preloadedState: state });

    const scheda = screen.getByRole('region', { name: 'Partita terminata' });
    expect(within(scheda).getByRole('heading', { name: 'Partita terminata' })).toBeInTheDocument();
    expect(within(scheda).getByRole('group', { name: 'Riepilogo della partita' })).toBeInTheDocument();
    expect(within(scheda).getByRole('button', { name: 'Rigioca con gli stessi' })).toBeInTheDocument();
    expect(within(scheda).getByRole('button', { name: 'Torna alla Hall' })).toBeInTheDocument();
    // The summary is only in the card, not again in the bar
    expect(screen.getAllByRole('group', { name: 'Riepilogo della partita' })).toHaveLength(1);
  });

  test('a game in progress has no card of the end', () => {
    renderWithProviders(<GameScreen />, { preloadedState: stateFor('anna') });

    expect(screen.queryByRole('region', { name: 'Partita terminata' })).not.toBeInTheDocument();
  });

  test('a finished game with nobody to play with has no rematch, and the Hall is the gold button', () => {
    const state = stateFor('anna');
    state.game.game.status = 'finished';
    state.game.game.players = [state.game.game.players[0]];
    renderWithProviders(<GameScreen />, { preloadedState: state });

    expect(screen.queryByRole('button', { name: 'Rigioca con gli stessi' })).not.toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Torna alla Hall' })[0].className).toMatch(/bg-oro/);
  });

  test('with the player but not the game yet (it was just entered, the game is being read) it shows the loading, not a shell with old data', () => {
    const state = stateFor('anna');
    state.game.game = null;
    renderWithProviders(<GameScreen />, { preloadedState: state });

    expect(screen.getByText('Caricamento...')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Estrai Carta/ })).not.toBeInTheDocument();
  });

  test('a game in progress does not offer it', () => {
    renderWithProviders(<GameScreen />, { preloadedState: stateFor('anna') });

    expect(screen.queryByRole('button', { name: 'Rigioca con gli stessi' })).not.toBeInTheDocument();
  });

  describe('last drawn card', () => {
    test('is the real card of the deck, with its value and suit in words', () => {
      const state = stateFor('carlo', { ultimaCartaEstratta: { valore: 'Re', seme: 'Coppe', emoji: '🏆' } });
      renderWithProviders(<GameScreen />, { preloadedState: state });

      expect(screen.getByRole('img', { name: 'Re di Coppe' })).toHaveAttribute('src', '/carte/coppe-re.webp');
      const header = screen.getByRole('banner');
      expect(within(header).getByText('Re')).toBeInTheDocument();
      expect(within(header).getByText('di Coppe')).toBeInTheDocument();
    });

    test('says so when nothing has been drawn yet', () => {
      renderWithProviders(<GameScreen />, { preloadedState: stateFor('carlo') });

      expect(screen.getByText('Nessuna carta')).toBeInTheDocument();
    });
  });

  describe('history of the drawn cards', () => {
    test('is a closed section that lists, once opened, what has come out, the latest first', () => {
      const state = stateFor('carlo');
      state.game.game = {
        ...state.game.game,
        carteEstratte: [
          { valore: 'Asso', seme: 'Denari' },
          { valore: 'Re', seme: 'Coppe' },
        ],
      };
      renderWithProviders(<GameScreen />, { preloadedState: state });

      const toggle = screen.getByRole('button', { name: /Carte uscite/ });
      expect(toggle).toHaveTextContent('2 su 40');

      fireEvent.click(toggle);

      const pannello = document.getElementById(toggle.getAttribute('aria-controls'));
      const nomi = within(pannello).getAllByRole('listitem').map((li) => li.textContent);
      expect(nomi).toEqual(['Re di Coppe', 'Asso di Denari']);
    });
  });

  describe('the draws are paused while a player chooses the jolly', () => {
    const hold = (playerId, name, secondi = 20) => ({
      playerId,
      name,
      tipo: 'tris',
      scadenza: Date.now() + secondi * 1000,
    });
    const withHold = (me, jollyInCorso, overrides) => {
      const state = stateFor(me, overrides);
      state.game.game = { ...state.game.game, jollyInCorso };
      return state;
    };
    const startJolly = () => fireEvent.click(screen.getByRole('button', { name: /^Jolly per TRIS/ }));

    beforeEach(() => {
      Element.prototype.scrollIntoView = vi.fn();
    });

    afterEach(() => {
      delete Element.prototype.scrollIntoView;
      vi.useRealTimers();
    });

    test('declaring the jolly tells the server for which collection, and the pause is shown', async () => {
      gameService.startJollyChoice.mockResolvedValue({ success: true, jollyInCorso: hold('carlo', 'Carlo') });
      const { store } = renderWithProviders(<GameScreen />, { preloadedState: stateFor('carlo') });

      startJolly();

      await waitFor(() => expect(gameService.startJollyChoice).toHaveBeenCalledWith('game-456', 'tris'));
      await waitFor(() => expect(store.getState().game.game.jollyInCorso).toMatchObject({ playerId: 'carlo' }));
      expect(screen.getAllByText(/Le estrazioni sono ferme: hai ancora/).length).toBeGreaterThan(0);
    });

    test('the mode opens at once, without waiting for the server', () => {
      gameService.startJollyChoice.mockReturnValue(new Promise(() => {}));
      const { store } = renderWithProviders(<GameScreen />, { preloadedState: stateFor('carlo') });

      startJolly();

      expect(store.getState().game.jollyMode).toBe('tris');
    });

    test('if the server refuses, the mode closes and the reason is shown', async () => {
      gameService.startJollyChoice.mockRejectedValue(new Error('Un altro giocatore sta scegliendo il Jolly: aspetta qualche secondo'));
      const { store } = renderWithProviders(<GameScreen />, { preloadedState: stateFor('carlo') });

      startJolly();

      await waitFor(() => expect(store.getState().game.jollyMode).toBeNull());
      expect(store.getState().ui.toasts.map((t) => t.message)).toContain(
        'Un altro giocatore sta scegliendo il Jolly: aspetta qualche secondo',
      );
    });

    test('while another player chooses, the creator cannot draw and the jolly waits', () => {
      renderWithProviders(<GameScreen />, { preloadedState: withHold('anna', hold('carlo', 'Carlo')) });

      expect(screen.queryByRole('button', { name: /Estrai Carta/ })).not.toBeInTheDocument();
      for (const bottone of screen.getAllByRole('button', { name: /Estrazione in pausa/ })) {
        expect(bottone).toBeDisabled();
      }
      expect(screen.getAllByText(/Carlo sta scegliendo il Jolly/).length).toBeGreaterThan(0);
      // While somebody else chooses, no Jolly can be started from the strip
      expect(screen.queryByRole('button', { name: /^Jolly per / })).not.toBeInTheDocument();
    });

    test('the other players are told who is choosing', () => {
      renderWithProviders(<GameScreen />, { preloadedState: withHold('carlo', hold('anna', 'Anna')) });

      expect(screen.getAllByText(/Anna sta scegliendo il Jolly/).length).toBeGreaterThan(0);
      expect(screen.getAllByText(/Estrae Anna/).length).toBeGreaterThan(0);
    });

    test('when the time runs out the draws go on, with no action from anybody', () => {
      vi.useFakeTimers();
      const { store } = renderWithProviders(<GameScreen />, {
        preloadedState: withHold('anna', hold('carlo', 'Carlo', 3)),
      });
      expect(screen.queryByRole('button', { name: /Estrai Carta/ })).not.toBeInTheDocument();

      act(() => {
        vi.advanceTimersByTime(3100);
      });

      expect(store.getState().game.game.jollyInCorso).toBeNull();
      expect(screen.getAllByRole('button', { name: /Estrai Carta/ }).length).toBeGreaterThan(0);
    });

    test('when the own time runs out the mode closes and the player is told', () => {
      vi.useFakeTimers();
      const { store } = renderWithProviders(<GameScreen />, {
        preloadedState: withHold('carlo', hold('carlo', 'Carlo', 2), { jollyMode: 'tris' }),
      });

      act(() => {
        vi.advanceTimersByTime(2100);
      });

      expect(store.getState().game.jollyMode).toBeNull();
      expect(store.getState().game.game.jollyInCorso).toBeNull();
      expect(store.getState().ui.toasts.map((t) => t.message).join(' ')).toMatch(/Tempo scaduto/);
    });

    test('after a reload the own pause is still running and the mode comes back with it', () => {
      const { store } = renderWithProviders(<GameScreen />, {
        preloadedState: withHold('carlo', hold('carlo', 'Carlo')),
      });

      expect(store.getState().game.jollyMode).toBe('tris');
      expect(screen.getAllByText(/Jolly per TRIS: tocca una carta evidenziata/).length).toBeGreaterThan(0);
    });

    test('"Annulla" tells the server at once, so the draws can go on', () => {
      gameService.cancelJollyChoice.mockResolvedValue({ success: true });
      const { store } = renderWithProviders(<GameScreen />, {
        preloadedState: withHold('carlo', hold('carlo', 'Carlo'), { jollyMode: 'tris' }),
      });

      fireEvent.click(screen.getAllByRole('button', { name: 'Annulla' })[0]);

      expect(gameService.cancelJollyChoice).toHaveBeenCalledWith('game-456');
      expect(store.getState().game.jollyMode).toBeNull();
      expect(store.getState().game.game.jollyInCorso).toBeNull();
      // The mode does not come back from the pause that was just given up
      expect(screen.queryByRole('group', { name: 'Modalità Jolly' })).not.toBeInTheDocument();
    });

    test('using the jolly does not cancel: the server ends the pause by itself', async () => {
      gameService.useJolly.mockResolvedValue({ convertedTo: { valore: 'Sei', seme: 'Denari' } });
      const { store } = renderWithProviders(<GameScreen />, {
        preloadedState: withHold('carlo', hold('carlo', 'Carlo'), { jollyMode: 'tris' }),
      });

      fireEvent.click(screen.getByRole('button', { name: 'Asso di Denari' }));
      fireEvent.click(screen.getAllByRole('button', { name: 'Usa Jolly' })[0]);

      await waitFor(() => expect(store.getState().game.game.jollyInCorso).toBeNull());
      expect(gameService.cancelJollyChoice).not.toHaveBeenCalled();
      expect(store.getState().game.jollyMode).toBeNull();
    });

    test('a finished game shows no pause', () => {
      const stato = withHold('anna', hold('carlo', 'Carlo'));
      stato.game.game.status = 'finished';
      renderWithProviders(<GameScreen />, { preloadedState: stato });

      expect(screen.queryByText(/sta scegliendo il Jolly/)).not.toBeInTheDocument();
    });
  });

  describe('guided jolly', () => {
    const startJolly = () => fireEvent.click(screen.getByRole('button', { name: /^Jolly per TRIS/ }));
    const firstCard = () => screen.getByRole('button', { name: 'Asso di Denari' });
    const confirmGroup = () => screen.getAllByRole('group', { name: 'Conferma Jolly' })[0];

    beforeEach(() => {
      Element.prototype.scrollIntoView = vi.fn();
      vi.spyOn(window, 'confirm').mockReturnValue(true);
    });

    afterEach(() => {
      delete Element.prototype.scrollIntoView;
    });

    test('choosing a collection takes the player to the grid and explains what to do', () => {
      renderWithProviders(<GameScreen />, { preloadedState: stateFor('carlo') });

      startJolly();

      expect(Element.prototype.scrollIntoView).toHaveBeenCalledTimes(1);
      expect(screen.getAllByText(/Jolly per TRIS: tocca una carta evidenziata/).length).toBeGreaterThan(0);
    });

    test('before choosing a collection a card cannot be chosen for the jolly: a tap opens it big', () => {
      renderWithProviders(<GameScreen />, { preloadedState: stateFor('carlo') });

      expect(firstCard()).not.toHaveAttribute('aria-pressed');
      fireEvent.click(firstCard());
      expect(screen.getByRole('dialog')).toBeInTheDocument();
    });

    test('a covered card cannot be chosen', () => {
      renderWithProviders(<GameScreen />, { preloadedState: stateFor('carlo') });

      startJolly();

      expect(screen.getByRole('button', { name: 'Sei di Spade, coperta' })).toBeDisabled();
    });

    test('a card that cannot complete the collection is not active', () => {
      renderWithProviders(<GameScreen />, { preloadedState: stateFor('carlo') });

      startJolly();

      // Sei di Spade is already in the sheet, so an Asso di Spade cannot become one
      expect(screen.getByRole('button', { name: 'Asso di Spade' })).toBeDisabled();
      expect(firstCard()).toBeEnabled();
    });

    test('tapping a card asks for confirmation in the bar, never with the browser dialog', () => {
      renderWithProviders(<GameScreen />, { preloadedState: stateFor('carlo') });
      startJolly();

      fireEvent.click(firstCard());

      expect(
        screen.getAllByText('Per TRIS, il Jolly cambia Asso di Denari in Sei di Denari. Usarlo?').length,
      ).toBeGreaterThan(0);
      expect(firstCard()).toHaveAttribute('aria-pressed', 'true');
      expect(window.confirm).not.toHaveBeenCalled();
      expect(gameService.useJolly).not.toHaveBeenCalled();
    });

    test('confirming uses the jolly on that card and leaves the mode', async () => {
      gameService.useJolly.mockResolvedValue({ convertedTo: { valore: 'Re', seme: 'Spade' } });
      const { store } = renderWithProviders(<GameScreen />, { preloadedState: stateFor('carlo') });
      startJolly();
      fireEvent.click(firstCard());

      fireEvent.click(within(confirmGroup()).getByRole('button', { name: 'Usa Jolly' }));

      await waitFor(() => expect(store.getState().game.jollyMode).toBeNull());
      expect(gameService.useJolly).toHaveBeenCalledWith('game-456', { row: 4, col: 0, tipo: 'tris' });
      expect(store.getState().ui.toasts.map((t) => t.message).join(' ')).toMatch(/Jolly usato.*Re di Spade/);
    });

    test('if the jolly cannot be used the mode stays on, so another card can be tried', async () => {
      // The API client translates the server's English: here the answer is already in Italian
      gameService.useJolly.mockRejectedValue(new Error("Il Jolly non può completare questa collezione con quella carta. Scegli un'altra carta o un'altra collezione."));
      const { store } = renderWithProviders(<GameScreen />, { preloadedState: stateFor('carlo') });
      startJolly();
      fireEvent.click(firstCard());

      fireEvent.click(within(confirmGroup()).getByRole('button', { name: 'Usa Jolly' }));

      await waitFor(() => expect(store.getState().ui.toasts.some((t) => t.type === 'error')).toBe(true));
      const error = store.getState().ui.toasts.find((t) => t.type === 'error').message;
      expect(error).toBe("Il Jolly non può completare questa collezione con quella carta. Scegli un'altra carta o un'altra collezione.");
      expect(store.getState().game.jollyMode).toBe('tris');
      expect(screen.queryAllByRole('group', { name: 'Conferma Jolly' })).toHaveLength(0);
      expect(screen.getAllByText(/tocca una carta evidenziata/).length).toBeGreaterThan(0);
    });

    test('"Cambia carta" goes back to choosing without using the jolly', () => {
      const { store } = renderWithProviders(<GameScreen />, { preloadedState: stateFor('carlo') });
      startJolly();
      fireEvent.click(firstCard());

      fireEvent.click(within(confirmGroup()).getByRole('button', { name: 'Cambia carta' }));

      expect(gameService.useJolly).not.toHaveBeenCalled();
      expect(store.getState().game.jollyMode).toBe('tris');
      expect(firstCard()).toHaveAttribute('aria-pressed', 'false');
    });

    test('"Annulla" leaves the jolly mode', () => {
      const { store } = renderWithProviders(<GameScreen />, { preloadedState: stateFor('carlo') });
      startJolly();

      fireEvent.click(screen.getAllByRole('button', { name: 'Annulla' })[0]);

      expect(store.getState().game.jollyMode).toBeNull();
      expect(firstCard()).not.toHaveAttribute('aria-pressed');
    });

    test('activating the mode no longer repeats its instruction in a notice', () => {
      const { store } = renderWithProviders(<GameScreen />, { preloadedState: stateFor('carlo') });

      startJolly();

      expect(store.getState().ui.toasts).toHaveLength(0);
    });
  });

  describe('the wait between draws in the classic mode, from the settings of the game', () => {
    beforeEach(() => window.localStorage.setItem('combocard.guida-letta', '1'));
    afterAll(() => window.localStorage.clear());

    const classic = (drawCooldown, settings) => {
      const base = stateFor('anna');
      return {
        ...base,
        game: {
          ...base.game,
          drawCooldown,
          game: { ...base.game.game, estrazione: 'creatore', settings },
        },
      };
    };

    test('the bar of the wait is the share of the total of the game', () => {
      const { container } = renderWithProviders(<GameScreen />, { preloadedState: classic(6, { drawCooldownSeconds: 12 }) });

      const bars = [...container.querySelectorAll('button span[aria-hidden="true"][style]')].map((el) => el.style.width);
      expect(bars.length).toBeGreaterThan(0);
      expect(bars.every((width) => width === '50%')).toBe(true);
    });

    test('a 429 starts the wait from the seconds left, and the message of the error is shown', async () => {
      const tooSoon = Object.assign(new Error("Attendi 3 secondi prima di estrarre un'altra carta"), { status: 429, retryAfter: 3 });
      gameService.drawCard.mockRejectedValue(tooSoon);
      const { store } = renderWithProviders(<GameScreen />, { preloadedState: classic(0, { drawCooldownSeconds: 8 }) });

      fireEvent.click(screen.getAllByRole('button', { name: /Estrai Carta/ })[0]);

      await waitFor(() => expect(store.getState().game.drawCooldown).toBe(3));
      expect(store.getState().ui.toasts.at(-1).message).toBe("Attendi 3 secondi prima di estrarre un'altra carta");
      expect(screen.getAllByRole('button', { name: /Attendi [23]s/ })[0]).toBeDisabled();
    });
  });

  describe('the time to choose the jolly card, from the settings of the game', () => {
    beforeEach(() => {
      window.localStorage.setItem('combocard.guida-letta', '1');
      vi.useFakeTimers();
    });
    afterEach(() => {
      vi.useRealTimers();
      window.localStorage.clear();
    });

    // A pause that the clock says lasts 100 seconds: only the time of the game can end it earlier
    const withLongPause = (settings) => {
      const state = stateFor('anna');
      state.game.game = {
        ...state.game.game,
        settings,
        jollyInCorso: { playerId: 'carlo', name: 'Carlo', tipo: 'tris', scadenza: Date.now() + 100_000 },
      };
      return state;
    };

    test('the screen closes the pause when the time of the game is over, not before', () => {
      const { store } = renderWithProviders(<GameScreen />, { preloadedState: withLongPause({ jollyHoldSeconds: 45 }) });

      act(() => {
        vi.advanceTimersByTime(44_900);
      });
      expect(store.getState().game.game.jollyInCorso).not.toBeNull();

      act(() => {
        vi.advanceTimersByTime(200);
      });
      expect(store.getState().game.game.jollyInCorso).toBeNull();
    });

    test('without the time of the game the screen does not cut the pause: the moment of the server decides', () => {
      const { store } = renderWithProviders(<GameScreen />, { preloadedState: withLongPause(undefined) });

      act(() => {
        vi.advanceTimersByTime(60_000);
      });

      expect(store.getState().game.game.jollyInCorso).not.toBeNull();
    });
  });
});
