import React from 'react';
import { screen, fireEvent, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import RigiocaPulsante from '../../components/game/RigiocaPulsante';
import { renderWithProviders } from '../test-utils';
import * as gameService from '../../services/gameService';

vi.mock('../../services/gameService');

const finita = (extra = {}) => ({
  id: 'g1',
  status: 'finished',
  requiredCredits: 150,
  players: [{ id: 'anna', name: 'Anna' }, { id: 'bruno', name: 'Bruno' }, { id: 'carlo', name: 'Carlo' }],
  ...extra,
});
const stato = (game, { id = 'bruno', credits = 500, inviti = [] } = {}) => ({
  player: { id, name: 'Bruno', credits },
  game: { currentGameId: 'g1', game, currentPlayer: null },
  rigioca: { inviti },
});
const render = (game, opzioni) => renderWithProviders(<RigiocaPulsante game={game} />, { preloadedState: stato(game, opzioni) });

describe('RigiocaPulsante: "Rigioca" at the end of a game', () => {
  test('a player of a finished game sees "Rigioca"', () => {
    render(finita());

    expect(screen.getByRole('button', { name: 'Rigioca con gli stessi' })).toBeEnabled();
  });

  test('the three ways to go on are the gold button: the main action at the end of a game', () => {
    const { unmount } = render(finita());
    expect(screen.getByRole('button', { name: 'Rigioca con gli stessi' }).className).toMatch(/bg-oro/);
    unmount();

    const proposta = { rigioca: { gameId: 'g2', creatore: { id: 'anna', name: 'Anna' }, scadenza: Date.now() + 600000 } };
    const altrui = render(finita(proposta));
    expect(screen.getByRole('button', { name: 'Entra nella nuova partita' }).className).toMatch(/bg-oro/);
    altrui.unmount();

    render(finita({ rigioca: { gameId: 'g2', creatore: { id: 'bruno', name: 'Bruno' }, scadenza: Date.now() + 600000 } }));
    expect(screen.getByRole('button', { name: 'Vai alla nuova partita' }).className).toMatch(/bg-oro/);
  });

  test('nothing while the game is in progress, for who was not in it, or with nobody to play with', () => {
    const { container, unmount } = render(finita({ status: 'playing' }));
    expect(container).toBeEmptyDOMElement();
    unmount();

    const estraneo = render(finita(), { id: 'dario' });
    expect(estraneo.container).toBeEmptyDOMElement();
    estraneo.unmount();

    // A game that ended because the others left has one player
    const solo = render(finita({ players: [{ id: 'bruno', name: 'Bruno' }] }));
    expect(solo.container).toBeEmptyDOMElement();
  });

  test('"Rigioca" asks for the new game and opens its lobby', async () => {
    gameService.rematchGame.mockResolvedValue({ gameId: 'g2', game: { id: 'g2', status: 'waiting', players: [{ id: 'bruno' }] } });
    const { store } = render(finita());

    fireEvent.click(screen.getByRole('button', { name: 'Rigioca con gli stessi' }));

    await waitFor(() => expect(store.getState().ui.currentScreen).toBe('lobby'));
    expect(gameService.rematchGame).toHaveBeenCalledWith('g1');
    expect(store.getState().game.currentGameId).toBe('g2');
    expect(store.getState().game.game).toMatchObject({ id: 'g2' });
  });

  test('while the request is on its way the button is off, so a double tap asks once', async () => {
    gameService.rematchGame.mockResolvedValue({ gameId: 'g2', game: { id: 'g2', status: 'waiting', players: [] } });
    render(finita());
    const bottone = screen.getByRole('button', { name: 'Rigioca con gli stessi' });

    fireEvent.click(bottone);

    expect(screen.getByRole('button', { name: 'Rigioca con gli stessi' })).toBeDisabled();
    fireEvent.click(bottone);
    await waitFor(() => expect(gameService.rematchGame).toHaveBeenCalledTimes(1));
  });

  test('without the credits for the fee it is off and says how many are needed', () => {
    render(finita(), { credits: 100 });

    expect(screen.getByRole('button', { name: 'Rigioca con gli stessi' })).toBeDisabled();
    expect(screen.getByText(/Servono 150 crediti per rigiocare/)).toBeInTheDocument();
  });

  test('if the server refuses, the reason is told and the button stays', async () => {
    gameService.rematchGame.mockRejectedValue(new Error('Sei già in un\'altra partita: lasciala prima'));
    const { store } = render(finita());

    fireEvent.click(screen.getByRole('button', { name: 'Rigioca con gli stessi' }));

    await waitFor(() => expect(store.getState().ui.toasts.map((t) => t.message)).toContain('Sei già in un\'altra partita: lasciala prima'));
    expect(screen.getByRole('button', { name: 'Rigioca con gli stessi' })).toBeEnabled();
    expect(store.getState().ui.currentScreen).not.toBe('lobby');
  });

  test('somebody asked before: the game says it, and the player can join it', async () => {
    gameService.joinGame.mockResolvedValue({ success: true });
    gameService.getGame.mockResolvedValue({ id: 'g2', status: 'waiting', players: [] });
    const game = finita({ rigioca: { gameId: 'g2', creatore: { id: 'anna', name: 'Anna' }, scadenza: Date.now() + 600000 } });
    const { store } = render(game);

    expect(screen.queryByRole('button', { name: 'Rigioca con gli stessi' })).not.toBeInTheDocument();
    expect(screen.getByText(/Anna ha proposto di rigiocare/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Entra nella nuova partita' }));

    await waitFor(() => expect(store.getState().ui.currentScreen).toBe('lobby'));
    expect(gameService.joinGame).toHaveBeenCalledWith('g2');
  });

  test('if joining the proposal fails the reason is told and the proposal stays', async () => {
    gameService.joinGame.mockRejectedValue(new Error('La partita non esiste'));
    const game = finita({ rigioca: { gameId: 'g2', creatore: { id: 'anna', name: 'Anna' }, scadenza: Date.now() + 600000 } });
    const { store } = render(game);

    fireEvent.click(screen.getByRole('button', { name: 'Entra nella nuova partita' }));

    await waitFor(() => expect(store.getState().ui.toasts.map((t) => t.message)).toContain('La partita non esiste'));
    expect(screen.getByRole('button', { name: 'Entra nella nuova partita' })).toBeEnabled();
  });

  test('if the way to the new lobby fails for who proposed it, the reason is told', async () => {
    gameService.getGame.mockRejectedValue(new Error('Impossibile contattare il server'));
    const game = finita({ rigioca: { gameId: 'g2', creatore: { id: 'bruno', name: 'Bruno' }, scadenza: Date.now() + 600000 } });
    const { store } = render(game);

    fireEvent.click(screen.getByRole('button', { name: 'Vai alla nuova partita' }));

    await waitFor(() => expect(store.getState().ui.toasts.map((t) => t.message)).toContain('Impossibile contattare il server'));
    expect(store.getState().ui.currentScreen).not.toBe('lobby');
  });

  test('the invitation that arrived by event counts as well, even if the game does not know it yet', () => {
    const inviti = [{ gameId: 'g2', daGameId: 'g1', creatore: 'Carlo', requiredCredits: 150, scade: Date.now() + 600000 }];
    render(finita(), { inviti });

    expect(screen.queryByRole('button', { name: 'Rigioca con gli stessi' })).not.toBeInTheDocument();
    expect(screen.getByText(/Carlo ha proposto di rigiocare/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Entra nella nuova partita' })).toBeEnabled();
  });

  test('an invitation for another game does not change this one', () => {
    const inviti = [{ gameId: 'g9', daGameId: 'altra', creatore: 'Dario', requiredCredits: 150, scade: Date.now() + 600000 }];
    render(finita(), { inviti });

    expect(screen.getByRole('button', { name: 'Rigioca con gli stessi' })).toBeInTheDocument();
  });

  test('without the credits the player cannot join the proposal either', () => {
    const game = finita({ rigioca: { gameId: 'g2', creatore: { id: 'anna', name: 'Anna' }, scadenza: Date.now() + 600000 } });
    render(game, { credits: 100 });

    expect(screen.getByRole('button', { name: 'Entra nella nuova partita' })).toBeDisabled();
    expect(screen.getByText(/Servono 150 crediti per rigiocare/)).toBeInTheDocument();
  });

  test('who proposed it goes back to the lobby of the new game with "Vai alla nuova partita"', async () => {
    gameService.getGame.mockResolvedValue({ id: 'g2', status: 'waiting', players: [{ id: 'bruno' }] });
    const game = finita({ rigioca: { gameId: 'g2', creatore: { id: 'bruno', name: 'Bruno' }, scadenza: Date.now() + 600000 } });
    const { store } = render(game);

    expect(screen.getByText(/Hai proposto di rigiocare/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Vai alla nuova partita' }));

    await waitFor(() => expect(store.getState().ui.currentScreen).toBe('lobby'));
    expect(gameService.joinGame).not.toHaveBeenCalled();
    expect(store.getState().game.game).toMatchObject({ id: 'g2' });
  });

  test('if the game refuses because a rematch already exists, the game is read again to show it', async () => {
    const errore = Object.assign(new Error('Qualcuno ha già proposto di rigiocare'), { status: 409 });
    gameService.rematchGame.mockRejectedValue(errore);
    gameService.getGame.mockResolvedValue(finita({ rigioca: { gameId: 'g2', creatore: { id: 'anna', name: 'Anna' }, scadenza: Date.now() + 600000 } }));
    const { store } = render(finita());

    fireEvent.click(screen.getByRole('button', { name: 'Rigioca con gli stessi' }));

    await waitFor(() => expect(gameService.getGame).toHaveBeenCalledWith('g1'));
    await waitFor(() => expect(store.getState().game.game.rigioca).toMatchObject({ gameId: 'g2' }));
    expect(store.getState().ui.toasts.map((t) => t.message)).toContain('Qualcuno ha già proposto di rigiocare');
  });

  test('if the new game is gone when the player enters it, the end screen forgets the proposal and offers "Rigioca" again', async () => {
    gameService.joinGame.mockRejectedValue(new Error('Partita non trovata: controlla il codice'));
    const proposta = { rigioca: { gameId: 'g2', creatore: { id: 'anna', name: 'Anna' }, scadenza: Date.now() + 600000 } };
    const { store } = render(finita(proposta), { inviti: [{ gameId: 'g2', daGameId: 'g1', creatore: 'Anna', requiredCredits: 150, scade: Date.now() + 600000 }] });

    fireEvent.click(screen.getByRole('button', { name: 'Entra nella nuova partita' }));

    await waitFor(() => expect(store.getState().game.game.rigioca).toBeUndefined());
    expect(store.getState().rigioca.inviti).toEqual([]);
    expect(store.getState().ui.toasts.map((t) => t.message)).toEqual(["L'invito a rigiocare non c'è più"]);
  });
});
