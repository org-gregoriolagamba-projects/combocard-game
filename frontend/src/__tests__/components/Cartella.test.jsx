import React from 'react';
import { render, screen, fireEvent, within, act } from '@testing-library/react';
import '@testing-library/jest-dom';
import { Cartella } from '../../components/game';
import { calcolaProgresso } from '../../utils';

const carta = { valore: 'Asso', seme: 'Spade', emoji: '⚔️', valoreNum: 1 };
const griglia = [[carta]];

describe('Cartella', () => {
  describe('the seal is a bean', () => {
    const due = [[carta, { ...carta, valore: 'Due' }]];

    test('a covered card has a bean with the light and the shadow of an object, and it is tilted', () => {
      const { container } = render(<Cartella cartella={due} coperte={[[true, false]]} />);

      const fagiolo = container.querySelector('[data-fagiolo]');
      expect(fagiolo).not.toBeNull();
      expect(fagiolo.style.background).toMatch(/radial-gradient/);
      expect(fagiolo.getAttribute('style')).toMatch(/rotate: -?[0-9.]+deg/);
    });

    test('a card that is not covered has no bean', () => {
      const { container } = render(<Cartella cartella={due} coperte={[[false, false]]} />);

      expect(container.querySelector('[data-fagiolo]')).toBeNull();
    });

    test('two covered places lie at different angles', () => {
      const { container } = render(<Cartella cartella={due} coperte={[[true, true]]} />);

      const angoli = [...container.querySelectorAll('[data-fagiolo]')].map((f) => f.getAttribute('style').match(/rotate: (-?[0-9.]+)deg/)[1]);
      expect(angoli).toHaveLength(2);
      expect(angoli[0]).not.toBe(angoli[1]);
    });
  });

  test('without optional props it renders, and a click does nothing', () => {
    render(<Cartella cartella={griglia} coperte={[[false]]} />);

    fireEvent.click(screen.getByRole('button', { name: 'Asso di Spade' }));

    expect(screen.queryByText('JOLLY')).not.toBeInTheDocument();
  });

  test('in jolly mode a click without a handler uses the default and does not throw', () => {
    render(<Cartella cartella={griglia} coperte={[[false]]} jollyMode="tris" />);

    expect(() => fireEvent.click(screen.getByRole('button', { name: 'Asso di Spade' }))).not.toThrow();
  });

  test('in jolly mode a click on an uncovered card calls the handler with its place in the player grid', () => {
    const onCardClick = vi.fn();
    render(
      <Cartella cartella={griglia} coperte={[[false]]} jollyMode="tris" onCardClick={onCardClick} />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Asso di Spade' }));

    expect(onCardClick).toHaveBeenCalledWith(0, 0);
  });

  describe('laid out like a tombola sheet', () => {
    test('is a table: ten rows of values and four columns of suits', () => {
      render(<Cartella cartella={griglia} coperte={[[false]]} />);

      expect(screen.getAllByRole('columnheader').map((th) => th.textContent)).toEqual([
        'Denari', 'Coppe', 'Spade', 'Bastoni',
      ]);
      expect(screen.getAllByRole('rowheader')).toHaveLength(10);
      expect(screen.getAllByRole('rowheader')[0]).toHaveTextContent('Asso');
      expect(screen.getAllByRole('rowheader')[9]).toHaveTextContent('Re');
    });

    test('a card sits in the row of its value and the column of its suit, wherever it is in the player grid', () => {
      const re = { valore: 'Re', seme: 'Coppe', valoreNum: 10 };
      render(<Cartella cartella={[[carta, re]]} coperte={[[false, false]]} />);

      const rigaRe = screen.getByRole('rowheader', { name: /Re/ }).closest('tr');
      expect(within(rigaRe).getByRole('button', { name: 'Re di Coppe' })).toBeInTheDocument();
      const rigaAsso = screen.getByRole('rowheader', { name: /Asso/ }).closest('tr');
      expect(within(rigaAsso).getByRole('button', { name: 'Asso di Spade' })).toBeInTheDocument();
    });

    test('the places of the cards that are not in the sheet are empty and have no button', () => {
      render(<Cartella cartella={griglia} coperte={[[false]]} />);

      expect(screen.getAllByRole('button')).toHaveLength(1);
    });
  });

  describe('a card drawn that is not in the sheet', () => {
    const uscita = { valore: 'Re', seme: 'Coppe' };

    test('is named for screen readers: drawn, and not in your sheet', () => {
      render(<Cartella cartella={griglia} coperte={[[false]]} estratte={[uscita]} />);

      expect(screen.getByText('Re di Coppe: uscita, non è nella tua cartella')).toBeInTheDocument();
    });

    test('has a visible mark of its own, not only a colour', () => {
      render(<Cartella cartella={griglia} coperte={[[false]]} estratte={[uscita]} />);

      expect(screen.getByTestId('uscita-senza-te')).toBeInTheDocument();
      expect(screen.getAllByTestId('uscita-senza-te')).toHaveLength(1);
    });

    test('an empty place whose card has not come out has neither the mark nor the name', () => {
      render(<Cartella cartella={griglia} coperte={[[false]]} />);

      expect(screen.queryByTestId('uscita-senza-te')).not.toBeInTheDocument();
      expect(screen.queryByText(/non è nella tua cartella/)).not.toBeInTheDocument();
    });

    test('a card of the sheet that came out gets no such mark', () => {
      render(<Cartella cartella={griglia} coperte={[[true]]} estratte={[carta]} />);

      expect(screen.queryByTestId('uscita-senza-te')).not.toBeInTheDocument();
    });
  });

  describe('each card is a button with its name', () => {
    test('named by value and suit', () => {
      render(<Cartella cartella={griglia} coperte={[[false]]} />);

      expect(screen.getByRole('button', { name: 'Asso di Spade' })).toBeInTheDocument();
    });

    test('a covered card says so, and has no text drawn over it', () => {
      render(<Cartella cartella={griglia} coperte={[[true]]} jollyMode="tris" />);

      expect(screen.getByRole('button', { name: 'Asso di Spade, coperta' })).toBeDisabled();
      expect(screen.queryByText(/Estratta/)).not.toBeInTheDocument();
    });

    test('outside the jolly mode a card opens big, and never calls the jolly handler', () => {
      const onCardClick = vi.fn();
      render(<Cartella cartella={griglia} coperte={[[false]]} onCardClick={onCardClick} />);

      fireEvent.click(screen.getByRole('button', { name: 'Asso di Spade' }));

      expect(screen.getByRole('dialog', { name: 'Asso di Spade' })).toBeInTheDocument();
      expect(onCardClick).not.toHaveBeenCalled();
    });

    test('the big card says whether it is covered, still to come, or the jolly', () => {
      const due = [[carta, { ...carta, valore: 'Re', valoreNum: 10 }]];
      render(<Cartella cartella={due} coperte={[[false, true]]} />);

      fireEvent.click(screen.getByRole('button', { name: 'Asso di Spade' }));
      expect(screen.getByRole('dialog')).toHaveTextContent('Non ancora uscita');
      fireEvent.click(screen.getByRole('button', { name: 'Chiudi' }));

      fireEvent.click(screen.getByRole('button', { name: 'Re di Spade, coperta' }));
      expect(screen.getByRole('dialog')).toHaveTextContent('Coperta');
    });

    test('in jolly mode a short tap still chooses the card, and does not open it', () => {
      const onCardClick = vi.fn();
      render(<Cartella cartella={griglia} coperte={[[false]]} jollyMode="tris" onCardClick={onCardClick} />);

      fireEvent.click(screen.getByRole('button', { name: 'Asso di Spade' }));

      expect(onCardClick).toHaveBeenCalledWith(0, 0);
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    test('in jolly mode a long press opens the card big, and the tap that ends it does not choose it', () => {
      vi.useFakeTimers();
      const onCardClick = vi.fn();
      render(<Cartella cartella={griglia} coperte={[[false]]} jollyMode="tris" onCardClick={onCardClick} />);
      const bottone = screen.getByRole('button', { name: 'Asso di Spade' });

      fireEvent.pointerDown(bottone);
      act(() => {
        vi.advanceTimersByTime(600);
      });
      fireEvent.pointerUp(bottone);
      fireEvent.click(bottone);
      vi.useRealTimers();

      expect(screen.getByRole('dialog', { name: 'Asso di Spade' })).toBeInTheDocument();
      expect(onCardClick).not.toHaveBeenCalled();
    });

    test('in jolly mode a card that cannot be chosen stays disabled', () => {
      const due = [[carta, { ...carta, valore: 'Re', valoreNum: 10 }]];
      render(<Cartella cartella={due} coperte={[[false, false]]} jollyMode="tris" possibili={[{ row: 0, col: 1 }]} />);

      expect(screen.getByRole('button', { name: 'Asso di Spade' })).toBeDisabled();
    });

    test('in jolly mode only the uncovered cards can be activated', () => {
      const due = [[carta, { ...carta, valore: 'Re' }]];
      render(<Cartella cartella={due} coperte={[[false, true]]} jollyMode="tris" />);

      expect(screen.getByRole('button', { name: 'Asso di Spade' })).toBeEnabled();
      expect(screen.getByRole('button', { name: 'Re di Spade, coperta' })).toBeDisabled();
    });

    test('with the list of the possible cards, only those can be activated', () => {
      const due = [[carta, { ...carta, valore: 'Re', valoreNum: 10 }]];
      render(
        <Cartella cartella={due} coperte={[[false, false]]} jollyMode="tris" possibili={[{ row: 0, col: 1 }]} />,
      );

      expect(screen.getByRole('button', { name: 'Re di Spade' })).toBeEnabled();
      expect(screen.getByRole('button', { name: 'Asso di Spade' })).toBeDisabled();
    });

    test('once the jolly is used no card can be chosen: a tap opens it big', () => {
      const onCardClick = vi.fn();
      render(<Cartella cartella={griglia} coperte={[[false]]} jollyMode="tris" jollyUsato onCardClick={onCardClick} />);

      fireEvent.click(screen.getByRole('button', { name: 'Asso di Spade' }));

      expect(onCardClick).not.toHaveBeenCalled();
      expect(screen.getByRole('dialog')).toBeInTheDocument();
    });

    test('the chosen card is marked as pressed', () => {
      render(
        <Cartella
          cartella={griglia}
          coperte={[[false]]}
          jollyMode="tris"
          selected={{ row: 0, col: 0 }}
        />,
      );

      expect(screen.getByRole('button', { name: 'Asso di Spade' })).toHaveAttribute('aria-pressed', 'true');
    });
  });

  describe('the sheet carries no counts of how near a figure is (the strip "A un passo" and the collections panel say it)', () => {
    const spade = (valore, valoreNum) => ({ valore, seme: 'Spade', valoreNum });
    const sei = (seme) => ({ valore: 'Sei', seme, valoreNum: 6 });

    test('no count on the rows, the columns or the corner, however many cards are covered', () => {
      const sequenza = [spade('Asso', 1), spade('Due', 2), spade('Tre', 3), spade('Quattro', 4)];
      const { container } = render(
        <Cartella
          cartella={[sequenza, [sei('Spade'), sei('Coppe'), sei('Denari'), sei('Bastoni')]]}
          coperte={[[true, true, true, false], [true, true, true, true]]}
        />,
      );

      expect(screen.queryByText(/^SEQ |NAPOLA|REALE/)).not.toBeInTheDocument();
      expect(container.querySelector('thead')).not.toHaveTextContent(/\d\/\d/);
      expect(container.querySelector('tbody')).not.toHaveTextContent(/\d\/\d/);
      expect(screen.queryByText(/carte su \d/)).not.toBeInTheDocument();
    });
  });

  describe('every place shows the card itself', () => {
    const quattroDiSpade = { valore: 'Quattro', seme: 'Spade', emoji: '', valoreNum: 4 };
    const reDiCoppe = { valore: 'Re', seme: 'Coppe', emoji: '', valoreNum: 10 };

    test('is the small print of the real card, with the number of its row', () => {
      // Row 4 (the Quattro), column Spade: the place of the Quattro di Spade
      const { container } = render(<Cartella cartella={[[quattroDiSpade]]} coperte={[[false]]} />);
      const tessera = screen.getByRole('button', { name: 'Quattro di Spade' });

      expect(tessera.querySelector('img')).toHaveAttribute('src', '/carte-mini/spade-quattro.webp');
      expect(tessera).toHaveTextContent('4');
      // The suit art is no longer the only thing in the place: only the headers still use it
      expect(container.querySelectorAll('tbody img[src^="/semi/"]')).toHaveLength(0);
    });

    test('a figure carries the number of its row too (Re is the tenth)', () => {
      render(<Cartella cartella={[[reDiCoppe]]} coperte={[[false]]} />);
      const tessera = screen.getByRole('button', { name: 'Re di Coppe' });

      expect(tessera.querySelector('img')).toHaveAttribute('src', '/carte-mini/coppe-re.webp');
      expect(tessera).toHaveTextContent('10');
    });

    test('the number is the one printed on the row label', () => {
      render(<Cartella cartella={[[quattroDiSpade]]} coperte={[[false]]} />);
      const riga = screen.getByRole('rowheader', { name: /Quattro/ });

      expect(riga).toHaveTextContent('4');
      expect(riga).toHaveTextContent('Quattro');
    });

    test('a covered card keeps its print and shows the seal instead of the number', () => {
      render(<Cartella cartella={[[quattroDiSpade]]} coperte={[[true]]} />);
      const tessera = screen.getByRole('button', { name: 'Quattro di Spade, coperta' });

      expect(tessera.querySelector('img')).toHaveAttribute('src', '/carte-mini/spade-quattro.webp');
      expect(tessera).not.toHaveTextContent('4');
    });

    test('the print is decoration: the name of the button says the card', () => {
      render(<Cartella cartella={[[quattroDiSpade]]} coperte={[[false]]} />);
      const stampa = screen.getByRole('button', { name: 'Quattro di Spade' }).querySelector('img');

      expect(stampa).toHaveAttribute('alt', '');
      expect(stampa.closest('[aria-hidden="true"]')).not.toBeNull();
    });

    test('if the print cannot be loaded the number is still there', () => {
      render(<Cartella cartella={[[quattroDiSpade]]} coperte={[[false]]} />);
      const tessera = screen.getByRole('button', { name: 'Quattro di Spade' });

      fireEvent.error(tessera.querySelector('img'));

      expect(tessera.querySelector('img')).toBeNull();
      expect(tessera).toHaveTextContent('4');
    });
  });

  test('the jolly card is marked', () => {
    render(<Cartella cartella={griglia} coperte={[[false]]} jollyPos={{ row: 0, col: 0 }} />);

    expect(screen.getByText('JOLLY')).toBeInTheDocument();
  });

  describe('the cards that serve', () => {
    const due = [[carta, { ...carta, valore: 'Due', valoreNum: 2 }]];

    test('a card that would complete a collection has a ring, and its name says which one', () => {
      render(<Cartella cartella={due} coperte={[[false, false]]} servono={[{ row: 0, col: 1, nomi: ['Tris'] }]} />);

      const serve = screen.getByRole('button', { name: 'Due di Spade, ti serve per Tris' });
      expect(serve.className).toMatch(/ring-oro/);
      expect(screen.getByRole('button', { name: 'Asso di Spade' }).className).not.toMatch(/ring-oro/);
    });

    test('with two collections it names both', () => {
      render(<Cartella cartella={due} coperte={[[false, false]]} servono={[{ row: 0, col: 0, nomi: ['Tris', 'Scopa'] }]} />);

      expect(screen.getByRole('button', { name: 'Asso di Spade, ti serve per Tris e Scopa' })).toBeInTheDocument();
    });

    test('a card that is covered has no ring', () => {
      render(<Cartella cartella={due} coperte={[[true, false]]} servono={[{ row: 0, col: 0, nomi: ['Tris'] }]} />);

      expect(screen.getByRole('button', { name: 'Asso di Spade, coperta' }).className).not.toMatch(/ring-oro/);
    });

    test('while the card for the Jolly is chosen the rings are not shown (the gold is for the cards that can be chosen)', () => {
      render(<Cartella cartella={due} coperte={[[false, false]]} servono={[{ row: 0, col: 1, nomi: ['Tris'] }]} jollyMode="tris" />);

      expect(screen.queryByRole('button', { name: /ti serve per/ })).not.toBeInTheDocument();
    });
  });
});
