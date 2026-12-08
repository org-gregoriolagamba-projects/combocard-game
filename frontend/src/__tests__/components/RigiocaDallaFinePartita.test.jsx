import React from 'react';
import PropTypes from 'prop-types';
import { screen, fireEvent, waitFor, act } from '@testing-library/react';
import '@testing-library/jest-dom';
import { useSelector } from 'react-redux';
import { GameScreen, LobbyScreen } from '../../components/game';
import { renderWithProviders, mockGameState } from '../test-utils';
import * as gameService from '../../services/gameService';
import { setGame } from '../../store/slices/gameSlice';

vi.mock('../../services/gameService');

const giocatore = (id, extra = {}) => ({
  id, name: id, gettoni: 0, gettoniSaldati: 0, collezioni: [], jollyUsato: false, regoleLette: true, ammonizioni: 0, espulso: false, ...extra,
});

// The choice of the screen of AppContent: the screen follows the state, in the same render as the game
function Schermate() {
  const schermata = useSelector((state) => state.ui.currentScreen);
  return schermata === 'lobby' ? <LobbyScreen /> : <GameScreen />;
}

// Without a boundary a render error unmounts the whole app: the black screen of the bug
class Confine extends React.Component {
  state = { errore: null };
  static getDerivedStateFromError(errore) {
    return { errore };
  }
  render() {
    return this.state.errore ? <p>SCHERMO NERO: {String(this.state.errore.message)}</p> : this.props.children;
  }
}
Confine.propTypes = { children: PropTypes.node };

const NUOVA = {
  id: 'nuova', code: 'AB-123-CD', createdBy: 'bruno', requiredCredits: 100, isPrivate: true, soundsEnabled: true,
  estrazione: 'tutti', maxPlayers: 4, settings: {}, status: 'waiting', montepremi: 0,
  collezioni: mockGameState.game.collezioni, players: [giocatore('bruno')],
};

const schermataDiFine = (extra = {}) => ({
  player: { id: 'bruno', name: 'bruno', credits: 500, regoleAccettateIl: '2026-11-03T10:00:00.000Z', role: 'player' },
  game: {
    ...mockGameState,
    currentGameId: 'vecchia',
    game: { ...mockGameState.game, id: 'vecchia', status: 'finished', requiredCredits: 100, players: [giocatore('anna'), giocatore('bruno')], carteRimaste: 0, ...extra },
    currentPlayer: { ...giocatore('bruno'), cartella: [], coperte: [] },
  },
});

describe('Rigioca: from the end screen to the lobby (the black screen)', () => {
  test('joining the proposal of somebody else goes to the lobby without breaking the end screen', async () => {
    const errori = vi.spyOn(console, 'error').mockImplementation(() => {});
    gameService.joinGame.mockResolvedValue({ success: true });
    gameService.getGame.mockResolvedValue({ ...NUOVA, players: [giocatore('anna'), giocatore('bruno')] });
    const { store } = renderWithProviders(<Confine><Schermate /></Confine>, {
      preloadedState: schermataDiFine({ rigioca: { gameId: 'nuova', creatore: { id: 'anna', name: 'anna' }, scadenza: Date.now() + 600000 } }),
    });

    fireEvent.click(screen.getAllByRole('button', { name: 'Entra nella nuova partita' })[0]);

    await waitFor(() => expect(store.getState().ui.currentScreen).toBe('lobby'));
    expect(await screen.findByRole('heading', { name: 'Lobby' })).toBeInTheDocument();
    errori.mockRestore();
    expect(screen.queryByText(/SCHERMO NERO/)).not.toBeInTheDocument();
  });

  test('asking for the rematch: the game screen survives the moment in which the state already holds the new, waiting game', async () => {
    const errori = vi.spyOn(console, 'error').mockImplementation(() => {});
    // The new game as the server sends it: waiting, nobody has drawn, and without collezioniDistribuzione (it only exists once the game starts)
    gameService.rematchGame.mockResolvedValue({ gameId: 'nuova', game: NUOVA });
    gameService.getGame.mockResolvedValue(NUOVA);
    const { store } = renderWithProviders(<Confine><Schermate /></Confine>, { preloadedState: schermataDiFine() });

    fireEvent.click(screen.getAllByRole('button', { name: /^Rigioca/ })[0]);

    await waitFor(() => expect(store.getState().ui.currentScreen).toBe('lobby'));
    expect(await screen.findByRole('heading', { name: 'Lobby' })).toBeInTheDocument();
    errori.mockRestore();
    expect(screen.queryByText(/SCHERMO NERO/)).not.toBeInTheDocument();
    // The new game and the lobby come together, in one step
    expect(store.getState().game.currentGameId).toBe('nuova');
    expect(store.getState().game.game.id).toBe('nuova');
  });

  test('the end screen survives the moment in which the player is no longer in the list of the game (the black screen of "Torna alla Hall")', async () => {
    const errori = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { store } = renderWithProviders(<Confine><Schermate /></Confine>, { preloadedState: schermataDiFine() });
    expect(screen.getAllByRole('group', { name: 'Riepilogo della partita' }).length).toBeGreaterThan(0);

    // What the old handler of playerLeft did on the own exit: it took the player out of the list while the screen was open
    act(() => {
      store.dispatch(setGame({ ...store.getState().game.game, players: [giocatore('anna')] }));
    });

    errori.mockRestore();
    expect(screen.queryByText(/SCHERMO NERO/)).not.toBeInTheDocument();
    expect(screen.getAllByText('Partita terminata').length).toBeGreaterThan(0);
  });
});
