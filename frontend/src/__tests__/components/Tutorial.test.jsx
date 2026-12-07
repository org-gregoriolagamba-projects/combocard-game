import React from 'react';
import { screen, fireEvent, within, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import { Tutorial } from '../../components/tutorial';
import { renderWithProviders } from '../test-utils';
import * as gameService from '../../services/gameService';
import * as playerService from '../../services/playerService';

vi.mock('../../services/gameService');
vi.mock('../../services/playerService');

// Going through the steps draws the whole real screen of the game at each one: with the suite running in parallel it can take a while
vi.setConfig({ testTimeout: 30000 });

const apri = (props = {}) => {
  const onFine = vi.fn();
  const vista = renderWithProviders(<Tutorial nome="Anna" onFine={onFine} {...props} />);
  // The real screen of the game is inert and hidden from the readers of the screen: it is looked at, not used
  const schermo = () => vista.container.querySelector('[data-schermo-di-prova]');
  const avanti = () => screen.getByRole('button', { name: /Avanti|Inizia a giocare/ });
  return { ...vista, onFine, schermo, avanti };
};

const vai = (avanti, passi) => {
  for (let i = 0; i < passi; i++) fireEvent.click(avanti());
};

describe('Tutorial: the practice game on the real screen', () => {
  test('is a dialog with the title of the step and how far it is', () => {
    apri();

    const dialogo = screen.getByRole('dialog', { name: 'Questa è la tua cartella' });
    expect(dialogo).toHaveAttribute('aria-modal', 'true');
    expect(within(dialogo).getByText('Passo 1 di 9')).toBeInTheDocument();
    expect(within(dialogo).getByText(/ricevi 25 carte/)).toBeInTheDocument();
  });

  test('shows the real GameScreen with a real sheet of 25 cards, the header and the bar of the game', () => {
    const { schermo } = apri();

    const radice = schermo();
    expect(radice.querySelector('table')).not.toBeNull();
    expect(radice.querySelectorAll('table td button')).toHaveLength(25);
    expect(radice.querySelector('header')).not.toBeNull();
    expect(radice.querySelector('[data-testid="barra-azione"]')).not.toBeNull();
    // The name of the player is the real one
    expect(within(radice).getAllByText(/Anna/).length).toBeGreaterThan(0);
  });

  test('the screen of the lesson is only to look at: inert, hidden from the readers, and no click on it does anything', () => {
    const { schermo } = apri();

    const radice = schermo();
    expect(radice).toHaveAttribute('inert');
    expect(radice).toHaveAttribute('aria-hidden', 'true');
    fireEvent.click(radice.querySelector('table td button'));
    fireEvent.click(within(radice).getAllByRole('button', { hidden: true }).find((b) => /Estrai Carta/.test(b.textContent)));

    expect(gameService.drawCard).not.toHaveBeenCalled();
    expect(gameService.startJollyChoice).not.toHaveBeenCalled();
  });

  test('"Avanti" goes to the next step, and a card is drawn on the screen: the sealed card is there', () => {
    const { schermo, avanti } = apri();
    expect(schermo().querySelector('button[aria-label="Cinque di Coppe, coperta"]')).toBeNull();

    fireEvent.click(avanti());

    expect(screen.getByRole('dialog', { name: 'Esce una carta' })).toBeInTheDocument();
    expect(screen.getByText('Passo 2 di 9')).toBeInTheDocument();
    expect(schermo().querySelector('button[aria-label="Cinque di Coppe, coperta"]')).not.toBeNull();
    expect(within(schermo().querySelector('header')).getByText(/Cinque/)).toBeInTheDocument();
  });

  test('"A un passo": the strip of the real screen says what is missing and the card has its ring', () => {
    const { schermo, avanti } = apri();

    vai(avanti, 2);

    expect(screen.getByRole('dialog', { name: 'A un passo' })).toBeInTheDocument();
    expect(within(schermo()).getByText(/Ti servono:/)).toHaveTextContent('Cinque di Spade');
    expect(schermo().querySelector('button[aria-label="Cinque di Spade, ti serve per Tris"]').className).toMatch(/ring-oro/);
  });

  test('the ring has a step of its own: the card that is missing is lit alone, so the card of the lesson does not cover it', async () => {
    const { container, avanti } = apri();

    vai(avanti, 3);

    expect(screen.getByRole('dialog', { name: 'La carta che ti serve' })).toBeInTheDocument();
    await waitFor(() => expect(container.querySelectorAll('[data-buco]')).toHaveLength(1));
  });

  test('the collection is obtained by itself: the real screen says who has it and the credits go up', () => {
    const { schermo, avanti } = apri();
    expect(within(schermo().querySelector('header')).getByText('400')).toBeInTheDocument();

    vai(avanti, 4);

    expect(screen.getByRole('dialog', { name: 'La collezione si ottiene da sola' })).toBeInTheDocument();
    expect(within(schermo().querySelector('header')).getByText('420')).toBeInTheDocument();
    expect(within(schermo()).getByTestId('collezione-tris')).toHaveTextContent('Ottenuta da Anna');
  });

  test('the Jolly steps: the pill of the strip, then the mode with the bar of the real screen, then the card changed', () => {
    const { schermo, avanti } = apri();

    vai(avanti, 5);
    expect(within(schermo()).getByTestId('a-un-passo-sequenza')).toBeInTheDocument();

    fireEvent.click(avanti());
    expect(screen.getByRole('dialog', { name: 'Scegli la carta' })).toBeInTheDocument();
    expect(within(schermo()).getAllByText(/Jolly per SEQUENZA: tocca una carta evidenziata/).length).toBeGreaterThan(0);

    fireEvent.click(avanti());
    expect(schermo().querySelector('button[aria-label^="Tre di Spade"]')).not.toBeNull();
    expect(within(schermo()).getByTestId('collezione-sequenza')).toHaveTextContent('Ottenuta da Anna');
    expect(within(schermo()).getAllByText(/Jolly usato/).length).toBeGreaterThan(0);
  });

  test('"Indietro" goes back and the screen goes back with it', () => {
    const { schermo, avanti } = apri();
    vai(avanti, 3);

    fireEvent.click(screen.getByRole('button', { name: 'Indietro' }));
    fireEvent.click(screen.getByRole('button', { name: 'Indietro' }));
    fireEvent.click(screen.getByRole('button', { name: 'Indietro' }));

    expect(screen.getByText('Passo 1 di 9')).toBeInTheDocument();
    expect(schermo().querySelector('button[aria-label="Cinque di Coppe, coperta"]')).toBeNull();
    expect(within(schermo().querySelector('header')).getByText('400')).toBeInTheDocument();
  });

  test('at the first step there is nothing to go back to', () => {
    apri();

    expect(screen.getByRole('button', { name: 'Indietro' })).toBeDisabled();
  });

  test('the last step says "Inizia a giocare", has no "Salta", and ends the lesson as done', () => {
    const { avanti, onFine } = apri();

    vai(avanti, 8);

    expect(screen.getByText('Passo 9 di 9')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Salta/ })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Inizia a giocare' }));
    expect(onFine).toHaveBeenCalledWith({ completato: true });
  });

  test('"Salta il tutorial" ends it from any step, as not done', () => {
    const { avanti, onFine } = apri();
    vai(avanti, 2);

    fireEvent.click(screen.getByRole('button', { name: 'Salta il tutorial' }));

    expect(onFine).toHaveBeenCalledWith({ completato: false });
  });

  test('the key Esc skips it', () => {
    const { onFine } = apri();

    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });

    expect(onFine).toHaveBeenCalledWith({ completato: false });
  });

  test('the focus starts on "Avanti" and the tab key stays inside the dialog', () => {
    const { avanti } = apri();
    expect(avanti()).toHaveFocus();

    const salta = screen.getByRole('button', { name: 'Salta il tutorial' });
    salta.focus();
    fireEvent.keyDown(salta, { key: 'Tab' });
    expect(screen.getByRole('button', { name: 'Indietro' })).not.toHaveFocus();
    expect(document.activeElement.closest('[role="dialog"]')).not.toBeNull();

    const indietro = screen.getByRole('button', { name: 'Indietro' });
    indietro.focus();
    fireEvent.keyDown(indietro, { key: 'Tab', shiftKey: true });
    expect(document.activeElement.closest('[role="dialog"]')).not.toBeNull();
  });

  test('every step lights up its parts of the real screen (one hole of the dark for each)', async () => {
    const { container, avanti } = apri();
    expect(container.querySelectorAll('[data-buco]')).toHaveLength(1);

    fireEvent.click(avanti());

    // The card that was drawn is on the screen a moment after the step: then its seal is lit with the header
    await waitFor(() => expect(container.querySelectorAll('[data-buco]')).toHaveLength(2));
  });

  test('the page behind does not scroll while the lesson is open, and gets back its scroll when it ends', () => {
    const { unmount } = apri();
    expect(document.body.style.overflow).toBe('hidden');

    unmount();

    expect(document.body.style.overflow).not.toBe('hidden');
  });

  test('nothing is asked of the server and nothing of the real game is touched', () => {
    const { avanti } = apri();

    vai(avanti, 8);

    for (const nome of Object.keys(gameService)) {
      expect(gameService[nome]).not.toHaveBeenCalled();
    }
    for (const nome of Object.keys(playerService)) {
      expect(playerService[nome]).not.toHaveBeenCalled();
    }
  });

  test('the words are the ones of the game: no money, no winning', () => {
    const { avanti } = apri();
    const testi = [];
    for (let i = 0; i < 9; i++) {
      testi.push(screen.getByRole('dialog').textContent);
      if (i < 8) fireEvent.click(avanti());
    }

    expect(testi.join(' ')).not.toMatch(/vint[oaie]|vinc|montepremi|€|euro|soldi|premio in denaro/i);
    expect(testi.join(' ')).toMatch(/non hanno valore reale/);
  });
});
