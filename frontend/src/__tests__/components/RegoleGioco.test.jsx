import React from 'react';
import { render, screen, within } from '@testing-library/react';
import '@testing-library/jest-dom';
import { RegoleGioco } from '../../components/game';

describe('RegoleGioco: the rhythm', () => {
  test('says that who creates the game chooses the rhythm, with no number (they are the server\'s and can change)', () => {
    render(<RegoleGioco />);

    const testo = screen.getByText(/sceglie il ritmo/).textContent;
    expect(testo).toMatch(/Tranquillo, Normale o Veloce/);
    expect(testo).toMatch(/Tranquillo non ci sono i cartellini/);
    expect(testo).not.toMatch(/\d/);
  });
});

describe('RegoleGioco', () => {
  test('explains the game in sections: aim, how a game goes, the sheet, collections, the jolly, the end', () => {
    render(<RegoleGioco />);

    for (const titolo of ['Lo scopo', 'Come funziona una partita', 'La cartella', 'Le collezioni', 'Il Jolly', 'Come finisce']) {
      expect(screen.getByRole('heading', { name: titolo })).toBeInTheDocument();
    }
  });

  test('says how a game goes: who draws, with a wait between the draws, and that the sheet covers by itself', () => {
    render(<RegoleGioco />);

    expect(screen.getByText(/Estrae una carta alla volta/)).toHaveTextContent("con una breve attesa tra una e l'altra");
    expect(screen.getByText(/si copre da sola con un sigillo/)).toBeInTheDocument();
    expect(screen.getByText(/formano i crediti in palio/)).toBeInTheDocument();
  });

  test('gives the rule of each collection, without the shares of the pot (they are in the panel, for this game)', () => {
    render(<RegoleGioco />);

    expect(screen.getByText(/tre carte coperte con lo stesso valore \(una riga/)).toBeInTheDocument();
    expect(screen.getByText(/Dopo il Re non si riparte dall'Asso/)).toBeInTheDocument();
    expect(document.body).not.toHaveTextContent('% dei crediti in palio');
  });

  test('says that a collection is won once, and shared when it is completed together', () => {
    render(<RegoleGioco />);

    expect(screen.getByText(/una volta sola per partita/)).toHaveTextContent('si dividono il premio');
  });

  test('says how the game ends and what happens to the credits', () => {
    render(<RegoleGioco />);

    const fine = screen.getByText(/La partita finisce quando qualcuno completa la Combocard Reale/);
    expect(fine).toHaveTextContent('si dividono in parti uguali tra tutti i giocatori');
    expect(fine).toHaveTextContent('perdi i crediti d');
  });

  test('says that the game also ends when the others have left, and who takes the prizes nobody won', () => {
    render(<RegoleGioco />);

    const fine = screen.getByText(/La partita finisce quando qualcuno completa la Combocard Reale/);
    expect(fine).toHaveTextContent('Finisce anche se tutti gli altri giocatori escono');
    expect(fine).toHaveTextContent('chi resta ottiene i premi non ancora assegnati');
  });

  test('explains the turns, the time limit and the cards of discipline', () => {
    render(<RegoleGioco />);

    expect(screen.getByText(/a turno tutti i giocatori/)).toBeInTheDocument();
    expect(screen.getByText(/cartellino giallo/)).toBeInTheDocument();
    expect(screen.getByText(/cartellino rosso/)).toBeInTheDocument();
  });

  describe('no value that can change in time is written in the rules', () => {
    test('no number of players, no seconds, no percentages', () => {
      render(<RegoleGioco />);

      const testo = document.body.textContent;
      expect(testo).not.toMatch(/Si gioca da/);
      expect(testo).not.toMatch(/\d+\s*(secondi|sec\b|minuti)/i);
      expect(testo).not.toMatch(/%/);
      // The only numbers left are the ones that are the game itself: the sheet of 25 cards, the deck of 40
      expect(testo.replace(/25 carte/g, '').replace(/da 40/g, '')).not.toMatch(/\d/);
    });
  });

  describe('the jolly, in simple words', () => {
    const sezione = () => screen.getByRole('heading', { name: 'Il Jolly' }).closest('section');

    test('is one for the whole game, and helps when only one card is missing', () => {
      render(<RegoleGioco />);

      expect(sezione()).toHaveTextContent('Il Jolly è un aiuto speciale: lo puoi usare una sola volta in tutta la partita.');
      expect(sezione()).toHaveTextContent('una sola carta');
    });

    test('says what to do, step by step', () => {
      render(<RegoleGioco />);

      const passi = within(sezione()).getAllByRole('listitem').map((li) => li.textContent);
      expect(passi.join(' ')).toMatch(/Tocca «Jolly»/);
      expect(passi.join(' ')).toMatch(/non ancora coperta/);
      expect(passi.join(' ')).toMatch(/ti dice in che carta si trasforma/);
    });

    test('says that it never ends the game: not for the Combocard Reale, and not when the new card would end it', () => {
      render(<RegoleGioco />);

      expect(sezione()).toHaveTextContent('Il Jolly non può chiudere la partita');
      expect(sezione()).toHaveTextContent('Per la Combocard Reale non si usa');
      expect(sezione()).toHaveTextContent('anche la Combocard Reale');
    });

    test('says how the card changes, without the technical words', () => {
      render(<RegoleGioco />);

      expect(sezione()).toHaveTextContent('Tris, Sequenza e Napola: cambia il numero della carta, il seme resta lo stesso.');
      expect(sezione()).toHaveTextContent('Scopa: cambia il seme, il numero resta lo stesso.');
      expect(sezione()).not.toHaveTextContent(/valore|tiene/);
    });
  });
});
