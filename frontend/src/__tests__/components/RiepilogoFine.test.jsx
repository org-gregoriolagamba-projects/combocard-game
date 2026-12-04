import React from 'react';
import { screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import RiepilogoFine from '../../components/game/RiepilogoFine';
import { renderWithProviders } from '../test-utils';

const giocatore = (id, extra = {}) => ({ id, name: id.charAt(0).toUpperCase() + id.slice(1), gettoni: 0, collezioni: [], ...extra });
const render = (game, { id = 'bruno', credits = 450 } = {}) =>
  renderWithProviders(<RiepilogoFine game={game} />, { preloadedState: { player: { id, name: 'Bruno', credits } } });

const base = (players, extra = {}) => ({ id: 'g1', status: 'finished', players, collezioni: {}, ...extra });

describe('RiepilogoFine: what the player got, at the end of a game', () => {
  test('says the collections obtained, the credits obtained and the credits now', () => {
    render(base([giocatore('bruno', { gettoni: 150, collezioni: ['tris', 'scopa'] }), giocatore('anna')]));

    const riepilogo = screen.getByRole('group', { name: 'Riepilogo della partita' });
    expect(riepilogo).toHaveTextContent('Hai ottenuto Tris e Scopa.');
    expect(riepilogo).toHaveTextContent('Crediti ottenuti: 150. Ora ne hai 450.');
  });

  test('three collections are a list with commas and "e" before the last', () => {
    render(base([giocatore('bruno', { gettoni: 10, collezioni: ['tris', 'sequenza', 'napola'] }), giocatore('anna')]));

    expect(screen.getByRole('group')).toHaveTextContent('Hai ottenuto Tris, Sequenza e Napola.');
  });

  test('with no collection and no credits it says so, and gives the credits now', () => {
    render(base([giocatore('bruno'), giocatore('anna')]), { credits: 320 });

    const riepilogo = screen.getByRole('group');
    expect(riepilogo).toHaveTextContent('Non hai ottenuto collezioni.');
    expect(riepilogo).toHaveTextContent('Ora hai 320 crediti.');
    expect(riepilogo).not.toHaveTextContent('Crediti ottenuti');
  });

  test('credits that came from the prizes nobody had obtained are told even with no collection', () => {
    render(base([giocatore('bruno', { gettoni: 40 }), giocatore('anna')]));

    expect(screen.getByRole('group')).toHaveTextContent('Crediti ottenuti: 40. Ora ne hai 450.');
  });

  test('says who completed Combocard Reale: someone else, or the player', () => {
    const game = base([giocatore('bruno'), giocatore('anna', { collezioni: ['combocard_reale'] })], {
      collezioni: { combocard_reale: { vinto: true, vincitore: ['anna'] } },
    });
    const { unmount } = render(game);
    expect(screen.getByRole('group')).toHaveTextContent('Combocard Reale: Anna.');
    unmount();

    render(game, { id: 'anna' });
    expect(screen.getByRole('group')).toHaveTextContent('Combocard Reale: l’hai completata tu.');
  });

  test('without a Combocard Reale (the others left) there is no line for it', () => {
    render(base([giocatore('bruno', { gettoni: 100 })], { collezioni: { combocard_reale: { vinto: false } } }));

    expect(screen.getByRole('group')).not.toHaveTextContent('Combocard Reale');
  });

  test('no word of winning or of money: the credits are play money', () => {
    render(base([giocatore('bruno', { gettoni: 150, collezioni: ['tris'] }), giocatore('anna', { collezioni: ['combocard_reale'] })], {
      collezioni: { combocard_reale: { vinto: true, vincitore: ['anna'] } },
    }));

    expect(screen.getByRole('group').textContent).not.toMatch(/vint|vince|montepremi|premio in denaro|%|€|euro/i);
  });
});
