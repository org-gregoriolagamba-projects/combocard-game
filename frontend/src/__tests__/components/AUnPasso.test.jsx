import React from 'react';
import { render, screen, fireEvent, within } from '@testing-library/react';
import '@testing-library/jest-dom';
import { AUnPasso } from '../../components/game';
import { servono } from '../../utils/servono.utils';

const NUM = { Asso: 1, Due: 2, Tre: 3, Quattro: 4, Cinque: 5, Sei: 6, Sette: 7, Fante: 8, Cavallo: 9, Re: 10 };
const carta = (valore, seme) => ({ valore, seme, valoreNum: NUM[valore] });
// A sheet where nothing is made: every filler is its own value and suit
const vuota = () => ({
  cartella: Array.from({ length: 5 }, (_, r) => Array.from({ length: 5 }, (_, c) => ({ valore: `X${r}${c}`, seme: `S${r}${c}`, valoreNum: 0 }))),
  coperte: Array.from({ length: 5 }, () => Array(5).fill(false)),
});
// Two Asso covered and the third still to cover (the tris is one card away), and four Denari covered with the fifth still to cover (the scopa is too)
const vicina = () => {
  const { cartella, coperte } = vuota();
  [[0, 0, 'Asso', 'Coppe', true], [0, 1, 'Asso', 'Spade', true], [0, 2, 'Asso', 'Bastoni', false],
   [1, 0, 'Due', 'Denari', true], [1, 1, 'Quattro', 'Denari', true], [1, 2, 'Sei', 'Denari', true], [1, 3, 'Fante', 'Denari', true], [1, 4, 'Re', 'Denari', false],
  ].forEach(([r, c, v, s, cop]) => { cartella[r][c] = carta(v, s); coperte[r][c] = cop; });
  return { cartella, coperte };
};
const giocatore = (extra = {}) => ({ id: 'p1', jollyUsato: false, ...vicina(), ...extra });
const partita = (collezioni = {}) => ({ status: 'playing', collezioni: { tris: {}, sequenza: {}, scopa: {}, napola: {}, combocard_reale: {}, ...collezioni } });
// The screen computes the cards that serve once, from the sheet, and gives them to the strip and to the sheet
const props = (extra = {}) => {
  const currentPlayer = extra.currentPlayer === undefined ? giocatore() : extra.currentPlayer;
  const game = extra.game ?? partita();
  const ottenute = Object.keys(game.collezioni).filter((tipo) => game.collezioni[tipo]?.vinto);
  return {
    servonoPerTipo: currentPlayer ? servono(currentPlayer.cartella, currentPlayer.coperte, ottenute) : {},
    ...baseProps,
    ...extra,
    currentPlayer,
    game,
  };
};
const baseProps = {
  jollyPossibili: { tris: 1, sequenza: 0, scopa: 1, napola: 0 },
  jollyBloccatoDa: null,
  offline: false,
  onJollyMode: () => {},
};

describe('AUnPasso: the collections that are near, at the top of the game', () => {
  test('a pill only for the collections that are a step away (one card, or only the Jolly): the far ones are in the collections panel', () => {
    render(<AUnPasso {...props()} />);

    const striscia = screen.getByRole('region', { name: 'A un passo' });
    expect(within(striscia).getAllByRole('listitem').map((li) => li.dataset.testid)).toEqual(['a-un-passo-tris', 'a-un-passo-scopa']);
    for (const tipo of ['sequenza', 'napola', 'combocard_reale']) {
      expect(screen.queryByTestId(`a-un-passo-${tipo}`)).not.toBeInTheDocument();
    }
  });

  test('the ones that are one card away say so, with a gold edge', () => {
    render(<AUnPasso {...props()} />);

    const tris = screen.getByTestId('a-un-passo-tris');
    expect(tris).toHaveTextContent('ne manca 1');
    // The edge is on the pill itself, the first thing in the item
    expect(tris.firstElementChild.className).toMatch(/border-oro/);
  });

  test('when nothing is a step away it says so in one line, with no pills', () => {
    render(<AUnPasso {...props({ currentPlayer: giocatore({ ...vuota() }), jollyPossibili: { tris: 0, sequenza: 0, scopa: 0, napola: 0 } })} />);

    expect(screen.getByRole('region', { name: 'A un passo' })).toHaveTextContent('Nessuna collezione a un passo');
    expect(screen.queryByRole('listitem')).not.toBeInTheDocument();
    expect(screen.queryByText(/Ti servono:/)).not.toBeInTheDocument();
  });

  test('a collection that only the Jolly can complete (no card of the sheet does) says "col Jolly", has the gold edge and the Jolly button', () => {
    const onJollyMode = vi.fn();
    render(<AUnPasso {...props({ currentPlayer: giocatore({ ...vuota() }), onJollyMode })} />);

    const tris = screen.getByTestId('a-un-passo-tris');
    expect(tris).toHaveTextContent('col Jolly');
    expect(tris).not.toHaveTextContent('ne manca 1');
    expect(tris.firstElementChild.className).toMatch(/border-oro/);
    fireEvent.click(screen.getByRole('button', { name: 'Jolly per TRIS' }));
    expect(onJollyMode).toHaveBeenCalledWith('tris');
  });

  test('without a handler for the Jolly, touching the button does nothing and does not break', () => {
    const senza = props();
    delete senza.onJollyMode;
    render(<AUnPasso {...senza} />);

    expect(() => fireEvent.click(screen.getByRole('button', { name: /Jolly per TRIS/ }))).not.toThrow();
  });

  test('with no player, or at the end of the game, it shows nothing', () => {
    const { container, rerender } = render(<AUnPasso {...props({ currentPlayer: null })} />);
    expect(container).toBeEmptyDOMElement();

    rerender(<AUnPasso {...props({ isGameFinished: true })} />);
    expect(container).toBeEmptyDOMElement();
  });

  test('a collection that somebody obtained is not there', () => {
    render(<AUnPasso {...props({ game: partita({ tris: { vinto: true } }) })} />);

    expect(screen.queryByTestId('a-un-passo-tris')).not.toBeInTheDocument();
    expect(screen.getByTestId('a-un-passo-scopa')).toBeInTheDocument();
  });

  test('a collection that is one card away and where the Jolly can work is a button of 44 px: it starts the Jolly for that collection', () => {
    const onJollyMode = vi.fn();
    render(<AUnPasso {...props({ onJollyMode })} />);

    const bottone = screen.getByRole('button', { name: 'Jolly per TRIS: ne manca 1' });
    expect(bottone.className).toMatch(/min-h-\[44px\]/);
    fireEvent.click(bottone);

    expect(onJollyMode).toHaveBeenCalledWith('tris');
  });

  test('the pill is not a button when the Jolly cannot be used: used already, offline, somebody else choosing, or it is the one that ends the game', () => {
    for (const extra of [
      { currentPlayer: giocatore({ jollyUsato: true }) },
      { offline: true },
      { jollyBloccatoDa: 'Anna' },
    ]) {
      const { unmount } = render(<AUnPasso {...props(extra)} />);
      expect(screen.queryByRole('button')).not.toBeInTheDocument();
      expect(screen.getByTestId('a-un-passo-tris')).toHaveTextContent('ne manca 1');
      unmount();
    }
  });

  test('says which cards serve, by name (two at most, then how many more), and only the cards of the collections that are one card away', () => {
    render(<AUnPasso {...props()} />);

    expect(screen.getByText(/Ti servono:/)).toHaveTextContent('Ti servono: Asso di Bastoni · Re di Denari');
  });

  test('with three cards it names two and says how many more', () => {
    const { cartella, coperte } = vuota();
    [[0, 0, 'Asso', 'Coppe', true], [0, 1, 'Asso', 'Spade', true], [0, 2, 'Asso', 'Bastoni', false],
     [1, 0, 'Due', 'Denari', true], [1, 1, 'Quattro', 'Denari', true], [1, 2, 'Sei', 'Denari', true], [1, 3, 'Fante', 'Denari', true], [1, 4, 'Re', 'Denari', false], [2, 0, 'Cavallo', 'Denari', false],
    ].forEach(([r, c, v, s, cop]) => { cartella[r][c] = carta(v, s); coperte[r][c] = cop; });
    render(<AUnPasso {...props({ currentPlayer: { id: 'p1', jollyUsato: false, cartella, coperte } })} />);

    expect(screen.getByText(/Ti servono:/)).toHaveTextContent('Ti servono: Asso di Bastoni · Re di Denari e altre 1');
  });

  test('with many cards that serve (a sequenza with four ways) it says two and how many more', () => {
    const { cartella, coperte } = vuota();
    // A sequenza one card away with four ways to make it: 1-2-3-x
    [[0, 0, 'Asso', 'Denari', true], [0, 1, 'Due', 'Coppe', true], [0, 2, 'Tre', 'Spade', true],
     [1, 0, 'Quattro', 'Denari', false], [1, 1, 'Quattro', 'Coppe', false], [1, 2, 'Quattro', 'Spade', false], [1, 3, 'Quattro', 'Bastoni', false],
    ].forEach(([r, c, v, s, cop]) => { cartella[r][c] = carta(v, s); coperte[r][c] = cop; });
    render(<AUnPasso {...props({ currentPlayer: { id: 'p1', jollyUsato: false, cartella, coperte } })} />);

    expect(screen.getByText(/Ti servono:/)).toHaveTextContent('Ti servono: Quattro di Denari · Quattro di Coppe e altre 2');
  });

  test('at the end of the game, and with no player, nothing is shown', () => {
    const { container, rerender } = render(<AUnPasso {...props({ isGameFinished: true })} />);
    expect(container).toBeEmptyDOMElement();

    rerender(<AUnPasso {...props({ currentPlayer: null })} />);
    expect(container).toBeEmptyDOMElement();
  });

  test('it scrolls sideways inside its own box: the page never does', () => {
    render(<AUnPasso {...props()} />);

    expect(screen.getByRole('list').className).toMatch(/overflow-x-auto/);
  });

  test('no word of winning, of money or of a prize', () => {
    render(<AUnPasso {...props()} />);

    expect(screen.getByRole('region', { name: 'A un passo' }).textContent).not.toMatch(/vint|vince|montepremi|premio|%|€|euro/i);
  });
});
