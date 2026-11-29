import React from 'react';
import { render, screen, within } from '@testing-library/react';
import '@testing-library/jest-dom';
import { RegoleEssenziali } from '../../components/game';

describe('RegoleEssenziali', () => {
  test('gives the essential of the game in six short points', () => {
    render(<RegoleEssenziali />);

    expect(screen.getByRole('heading', { name: "L'essenziale" })).toBeInTheDocument();
    expect(screen.getAllByRole('listitem')).toHaveLength(6);
  });

  test('says the five collections that give the credits in palio, and that the Combocard Reale ends the game', () => {
    render(<RegoleEssenziali />);

    const text = screen.getByRole('list').textContent;
    for (const nome of ['Tris', 'Sequenza', 'Scopa', 'Napola', 'Combocard Reale']) {
      expect(text).toContain(nome);
    }
    expect(text).toMatch(/Combocard Reale chiude la partita/);
    expect(text).toMatch(/crediti in palio/);
  });

  test('puts the loss of the entry credits in evidence: it is the rule that costs the most', () => {
    render(<RegoleEssenziali />);

    const item = within(screen.getByRole('list')).getByText(/perdi i crediti d'ingresso/, { selector: 'strong' }).closest('li');
    expect(item).toBeInTheDocument();
    expect(item.textContent).toMatch(/Se esci prima della fine/);
  });

  test('uses the words of the rule of the credits: crediti in palio, ottenere; never money or betting words', () => {
    render(<RegoleEssenziali />);

    const text = document.body.textContent;
    expect(text).not.toMatch(/montepremi|vinc|puntat|scommess|prelievo|incasso|€|euro/i);
  });
});
