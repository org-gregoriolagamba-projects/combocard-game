import React from 'react';
import { screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import RiepilogoFine from '../../components/game/RiepilogoFine';
import { renderWithProviders } from '../test-utils';

const giocatore = (id, extra = {}) => ({ id, name: id.charAt(0).toUpperCase() + id.slice(1), gettoni: 0, collezioni: [], ...extra });
const render = (game, { id = 'bruno' } = {}) =>
  renderWithProviders(<RiepilogoFine game={game} />, { preloadedState: { player: { id, name: 'Bruno' } } });

const base = (players, extra = {}) => ({ id: 'g1', status: 'finished', players, collezioni: {}, ...extra });

// `gettoni` are the credits a player has in the game (they start from the balance), not the prizes
describe('RiepilogoFine: what the player got, at the end of a game', () => {
  test('says the collections obtained and the credits the player has now', () => {
    render(base([giocatore('bruno', { gettoni: 450, collezioni: ['tris', 'scopa'] }), giocatore('anna')]));

    const riepilogo = screen.getByRole('group', { name: 'Riepilogo della partita' });
    expect(riepilogo).toHaveTextContent('Hai ottenuto Tris e Scopa.');
    expect(riepilogo).toHaveTextContent('Ora hai 450 crediti.');
  });

  test('the credits the player has now come with their pile of lentils', () => {
    const { container } = render(base([giocatore('bruno', { gettoni: 450 }), giocatore('anna')]));

    expect(container.querySelector('[data-livelli]')).toHaveAttribute('data-livelli', '3');
  });

  test('never says the credits "obtained": the credits of the game are the balance, not the prizes (the 470 of the critique)', () => {
    render(base([giocatore('bruno', { gettoni: 470 }), giocatore('anna')]));

    const riepilogo = screen.getByRole('group');
    expect(riepilogo).toHaveTextContent('Non hai ottenuto collezioni.');
    expect(riepilogo).toHaveTextContent('Ora hai 470 crediti.');
    expect(riepilogo.textContent).not.toMatch(/Crediti ottenuti/i);
  });

  test('the collections line is the one that stands out; who completed Combocard Reale is told in the ink of the obtained, bold only for the player', () => {
    const game = base([giocatore('bruno', { gettoni: 450, collezioni: ['tris', 'combocard_reale'] }), giocatore('anna')], {
      collezioni: { combocard_reale: { vinto: true, vincitore: ['bruno'] } },
    });
    const { unmount } = render(game);
    expect(screen.getByText('Hai ottenuto Tris e Combocard Reale.').className).toMatch(/text-base/);
    expect(screen.getByText(/l\u2019hai completata tu/).className).toMatch(/font-bold/);
    expect(screen.getByText(/l\u2019hai completata tu/).className).toMatch(/text-bastoni/);
    unmount();

    const altrui = base([giocatore('bruno'), giocatore('anna', { collezioni: ['combocard_reale'] })], {
      collezioni: { combocard_reale: { vinto: true, vincitore: ['anna'] } },
    });
    render(altrui);
    expect(screen.getByText(/Combocard Reale: Anna/).className).not.toMatch(/font-bold/);
  });

  test('three collections are a list with commas and "e" before the last', () => {
    render(base([giocatore('bruno', { gettoni: 10, collezioni: ['tris', 'sequenza', 'napola'] }), giocatore('anna')]));

    expect(screen.getByRole('group')).toHaveTextContent('Hai ottenuto Tris, Sequenza e Napola.');
  });

  test('says who completed Combocard Reale: someone else, or the player', () => {
    const game = base([giocatore('bruno'), giocatore('anna', { collezioni: ['combocard_reale'] })], {
      collezioni: { combocard_reale: { vinto: true, vincitore: ['anna'] } },
    });
    const { unmount } = render(game);
    expect(screen.getByRole('group')).toHaveTextContent('Combocard Reale: Anna.');
    unmount();

    render(game, { id: 'anna' });
    expect(screen.getByRole('group')).toHaveTextContent('Combocard Reale: l\u2019hai completata tu.');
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

  test('shows nothing, and does not break, if the player is no longer in the list of the game', () => {
    const { container } = render(base([giocatore('anna'), giocatore('carlo')]));

    expect(container).toBeEmptyDOMElement();
  });
});
