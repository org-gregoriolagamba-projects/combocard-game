import React from 'react';
import { screen, fireEvent, within, waitFor, act } from '@testing-library/react';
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
    expect(within(dialogo).getByText('Passo 1 di 10')).toBeInTheDocument();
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
    expect(screen.getByText('Passo 2 di 10')).toBeInTheDocument();
    expect(schermo().querySelector('button[aria-label="Cinque di Coppe, coperta"]')).not.toBeNull();
    expect(within(schermo().querySelector('header')).getByText(/Cinque/)).toBeInTheDocument();
  });

  test('"A un passo": the strip of the real screen says what is missing and the card has its ring', () => {
    const { schermo, avanti } = apri();

    vai(avanti, 3);

    expect(screen.getByRole('dialog', { name: 'A un passo' })).toBeInTheDocument();
    expect(within(schermo()).getByText(/Ti servono:/)).toHaveTextContent('Cinque di Spade');
    expect(schermo().querySelector('button[aria-label="Cinque di Spade, ti serve per Tris"]').className).toMatch(/ring-oro/);
  });

  test('the ring has a step of its own: the card that is missing is lit alone, so the card of the lesson does not cover it', async () => {
    const { container, avanti } = apri();

    vai(avanti, 4);

    expect(screen.getByRole('dialog', { name: 'La carta che ti serve' })).toBeInTheDocument();
    await waitFor(() => expect(container.querySelectorAll('[data-buco]')).toHaveLength(1));
  });

  test('the collection is obtained by itself: the real screen says who has it and the credits go up', () => {
    const { schermo, avanti } = apri();
    expect(within(schermo().querySelector('header')).getByText('400')).toBeInTheDocument();

    vai(avanti, 5);

    expect(screen.getByRole('dialog', { name: 'La collezione si ottiene da sola' })).toBeInTheDocument();
    expect(within(schermo().querySelector('header')).getByText('420')).toBeInTheDocument();
    expect(within(schermo()).getByTestId('collezione-tris')).toHaveTextContent('Ottenuta da Anna');
  });

  test('the Jolly steps: the pill of the strip, then the mode with the bar of the real screen, then the card changed', () => {
    const { schermo, avanti } = apri();

    vai(avanti, 6);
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

    expect(screen.getByText('Passo 1 di 10')).toBeInTheDocument();
    expect(schermo().querySelector('button[aria-label="Cinque di Coppe, coperta"]')).toBeNull();
    expect(within(schermo().querySelector('header')).getByText('400')).toBeInTheDocument();
  });

  test('at the first step there is nothing to go back to', () => {
    apri();

    expect(screen.getByRole('button', { name: 'Indietro' })).toBeDisabled();
  });

  test('the last step says "Inizia a giocare", has no "Salta", and ends the lesson as done', () => {
    const { avanti, onFine } = apri();

    vai(avanti, 9);

    expect(screen.getByText('Passo 10 di 10')).toBeInTheDocument();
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

  test('the focus starts on "Avanti"', () => {
    const { avanti } = apri();

    expect(avanti()).toHaveFocus();
  });

  test('the tab key stays on the bubble of the lesson: from the last button it goes to the first, and back with Shift', () => {
    const { avanti } = apri();
    const salta = screen.getByRole('button', { name: 'Salta il tutorial' });

    // At the first step "Indietro" is off: the buttons are "Avanti" and "Salta"
    salta.focus();
    fireEvent.keyDown(salta, { key: 'Tab' });
    expect(avanti()).toHaveFocus();

    fireEvent.keyDown(avanti(), { key: 'Tab', shiftKey: true });
    expect(salta).toHaveFocus();
  });

  test('inside the bubble the tab key goes on as usual, and the other keys do nothing', () => {
    const { avanti, onFine } = apri();
    const salta = screen.getByRole('button', { name: 'Salta il tutorial' });

    // Tab on "Avanti" and Shift+Tab on "Salta" are the usual way through the bubble: nothing is moved by hand
    avanti().focus();
    fireEvent.keyDown(avanti(), { key: 'Tab' });
    expect(avanti()).toHaveFocus();
    salta.focus();
    fireEvent.keyDown(salta, { key: 'Tab', shiftKey: true });
    expect(salta).toHaveFocus();
    fireEvent.keyDown(avanti(), { key: 'a' });

    expect(onFine).not.toHaveBeenCalled();
  });

  test('at the last step there is no "Salta": the key Tab goes from "Indietro" back to "Dettagli", the last button', () => {
    const { avanti } = apri();
    vai(avanti, 9);

    const indietro = screen.getByRole('button', { name: 'Indietro' });
    indietro.focus();
    fireEvent.keyDown(indietro, { key: 'Tab', shiftKey: true });

    expect(screen.getByRole('button', { name: /Dettagli/ })).toHaveFocus();
    expect(screen.queryByRole('button', { name: 'Salta il tutorial' })).toBeNull();
  });

  const conDesktop = (si) => {
    const originale = window.matchMedia;
    window.matchMedia = (query) => ({ matches: si, media: query, addEventListener: vi.fn(), removeEventListener: vi.fn() });
    return () => {
      window.matchMedia = originale;
    };
  };
  const conRettangolo = (rettangolo) => {
    const originale = Element.prototype.getBoundingClientRect;
    Element.prototype.getBoundingClientRect = () => rettangolo;
    return () => {
      Element.prototype.getBoundingClientRect = originale;
    };
  };
  const fumetto = () => screen.getByRole('dialog').querySelector('[data-fumetto]');
  // jsdom has no layout: the bubble gets the height it has on a phone
  const conAltezza = (altezza) => {
    const originale = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetHeight');
    Object.defineProperty(HTMLElement.prototype, 'offsetHeight', { configurable: true, get: () => altezza });
    return () => Object.defineProperty(HTMLElement.prototype, 'offsetHeight', originale);
  };

  test('on a phone the bubble goes under what is lit when it is high on the screen, with the arrow up', async () => {
    const ripristina = conRettangolo({ top: 100, bottom: 150, left: 40, right: 140, width: 100, height: 50, x: 40, y: 100 });
    try {
      apri();

      await waitFor(() => expect(fumetto()).toHaveAttribute('data-lato', 'sotto'));
      expect(fumetto().querySelector('[data-freccia="sopra"]')).not.toBeNull();
    } finally {
      ripristina();
    }
  });

  test('on a phone the bubble goes over what is lit when it is low on the screen, with the arrow down', async () => {
    const ripristina = conRettangolo({ top: 700, bottom: 750, left: 40, right: 140, width: 100, height: 50, x: 40, y: 700 });
    const ripristinaAltezza = conAltezza(150);
    try {
      apri();

      await waitFor(() => expect(fumetto()).toHaveAttribute('data-lato', 'sopra'));
      expect(fumetto().querySelector('[data-freccia="sotto"]')).not.toBeNull();
    } finally {
      ripristinaAltezza();
      ripristina();
    }
  });

  test('on a desktop the bubble goes beside what is lit, with the arrow toward it', async () => {
    const ripristinaMedia = conDesktop(true);
    const ripristina = conRettangolo({ top: 300, bottom: 350, left: 100, right: 200, width: 100, height: 50, x: 100, y: 300 });
    try {
      apri();

      await waitFor(() => expect(fumetto()).toHaveAttribute('data-lato', 'destra'));
      expect(fumetto().querySelector('[data-freccia="sinistra"]')).not.toBeNull();
    } finally {
      ripristina();
      ripristinaMedia();
    }
  });

  test('on a desktop what is lit at the right edge has the bubble on its left, with the arrow toward it', async () => {
    const ripristinaMedia = conDesktop(true);
    const ripristina = conRettangolo({ top: 300, bottom: 350, left: 850, right: 950, width: 100, height: 50, x: 850, y: 300 });
    const ripristinaAltezza = conAltezza(150);
    try {
      apri();

      await waitFor(() => expect(fumetto()).toHaveAttribute('data-lato', 'sinistra'));
      expect(fumetto().querySelector('[data-freccia="destra"]')).not.toBeNull();
    } finally {
      ripristinaAltezza();
      ripristina();
      ripristinaMedia();
    }
  });

  test('no scene of the drawn card on the screen of the lesson, going forward or back: the sheet is never covered or animated', async () => {
    const { container, avanti, schermo } = apri();

    vai(avanti, 1);
    await waitFor(() => expect(container.querySelectorAll('[data-buco]')).toHaveLength(2));
    expect(screen.queryByTestId('rivelazione-carta')).toBeNull();

    vai(avanti, 2);
    fireEvent.click(screen.getByRole('button', { name: 'Indietro' }));
    fireEvent.click(screen.getByRole('button', { name: 'Indietro' }));
    expect(screen.queryByTestId('rivelazione-carta')).toBeNull();
    // The little movements of the real screen (the new seal, the drawn card, the credits) are off in the lesson
    expect(schermo().className).toMatch(/animate-sigillo\]:animate-none/);
    expect(schermo().className).toMatch(/animate-estrai\]:animate-none/);
  });

  test('a step with details has "Dettagli": it opens the long explanations in the bubble, and the next step has it closed again', () => {
    const { avanti } = apri();
    expect(screen.queryByRole('button', { name: /Dettagli/ })).toBeNull();

    vai(avanti, 2);
    const dettagli = screen.getByRole('button', { name: /Dettagli/ });
    expect(dettagli).toHaveAttribute('aria-expanded', 'false');
    expect(within(fumetto()).queryByText(/cartellino giallo/)).toBeNull();

    fireEvent.click(dettagli);

    expect(dettagli).toHaveAttribute('aria-expanded', 'true');
    expect(within(fumetto()).getByText(/cartellino giallo/)).toBeInTheDocument();
    expect(within(fumetto()).getByText(/Tranquillo/)).toBeInTheDocument();

    fireEvent.click(dettagli);
    expect(within(fumetto()).queryByText(/cartellino giallo/)).toBeNull();

    fireEvent.click(dettagli);
    fireEvent.click(avanti());
    expect(screen.queryByRole('button', { name: /Dettagli/ })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Indietro' }));
    expect(screen.getByRole('button', { name: /Dettagli/ })).toHaveAttribute('aria-expanded', 'false');
  });

  test('the details are in the bubble that is told to the readers of the screen, and the key Tab goes through "Dettagli" too', () => {
    const { avanti } = apri();
    vai(avanti, 2);
    const dettagli = screen.getByRole('button', { name: /Dettagli/ });

    expect(dettagli).toHaveAttribute('aria-controls');
    fireEvent.click(dettagli);
    expect(document.getElementById(dettagli.getAttribute('aria-controls'))).toHaveTextContent(/ultimi 5 secondi/);
    const salta = screen.getByRole('button', { name: 'Salta il tutorial' });
    salta.focus();
    fireEvent.keyDown(salta, { key: 'Tab' });
    expect(screen.getByRole('button', { name: 'Indietro' })).toHaveFocus();
  });

  test('the bubble is placed again when the details open (it is taller)', async () => {
    const ripristina = conRettangolo({ top: 300, bottom: 350, left: 100, right: 200, width: 100, height: 50, x: 100, y: 300 });
    let altezza = 150;
    const originale = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetHeight');
    Object.defineProperty(HTMLElement.prototype, 'offsetHeight', { configurable: true, get: () => altezza });
    try {
      const { avanti } = apri();
      vai(avanti, 2);
      await waitFor(() => expect(fumetto()).toHaveAttribute('data-lato', 'sotto'));
      const prima = fumetto().style.top;

      altezza = 400;
      fireEvent.click(screen.getByRole('button', { name: /Dettagli/ }));

      // Taller, it does not fit under what is lit any more: it goes over it
      await waitFor(() => expect(fumetto().style.top).not.toBe(prima));
    } finally {
      Object.defineProperty(HTMLElement.prototype, 'offsetHeight', originale);
      ripristina();
    }
  });

  test('the bar of a phone and the panel of a desktop are the same place for the lesson: the one that is shown is lit', async () => {
    const rettangolo = Element.prototype.getBoundingClientRect;
    const visibilita = Element.prototype.checkVisibility;
    // On a wide screen the fixed bar is hidden (display: none) and the panel beside the sheet is shown
    Element.prototype.checkVisibility = function () {
      return !this.matches('[data-testid="barra-azione"]');
    };
    Element.prototype.getBoundingClientRect = function () {
      return this.matches('[data-testid="azione-pannello"]')
        ? { top: 500, bottom: 560, left: 40, right: 400, width: 360, height: 60, x: 40, y: 500 }
        : { top: 0, bottom: 0, left: 0, right: 0, width: 0, height: 0, x: 0, y: 0 };
    };
    try {
      const { container, avanti } = apri();
      vai(avanti, 2);

      await waitFor(() => expect(container.querySelector('[data-buco]')).toHaveAttribute('x', '34'));
      expect(container.querySelector('[data-buco]')).toHaveAttribute('y', '494');
    } finally {
      Element.prototype.getBoundingClientRect = rettangolo;
      Element.prototype.checkVisibility = visibilita;
    }
  });

  test('the bubble is small: the progress, the title, a short text and the three buttons', () => {
    apri();

    const testo = fumetto().querySelector('p[aria-live]');
    expect(testo.textContent.length).toBeLessThanOrEqual(230);
    expect(within(fumetto()).getAllByRole('button').map((b) => b.textContent)).toEqual(['Indietro', 'Avanti', 'Salta']);
  });

  test('on a desktop a step that explains more than one thing numbers them: on the lit parts and in the bubble', async () => {
    const ripristinaMedia = conDesktop(true);
    try {
      const { container, avanti } = apri();
      vai(avanti, 1);

      await waitFor(() => expect(container.querySelectorAll('[data-pin]')).toHaveLength(2));
      const punti = within(fumetto()).getAllByRole('listitem');
      expect(punti).toHaveLength(2);
      expect(punti[0]).toHaveTextContent(/ultima carta uscita/);
      expect([...container.querySelectorAll('[data-pin]')].map((p) => p.textContent)).toEqual(['1', '2']);
    } finally {
      ripristinaMedia();
    }
  });

  test('on a phone the same step has a short text and no numbers on the screen', async () => {
    const { container, avanti } = apri();
    vai(avanti, 1);

    await waitFor(() => expect(container.querySelectorAll('[data-buco]')).toHaveLength(2));
    expect(container.querySelectorAll('[data-pin]')).toHaveLength(0);
    expect(within(fumetto()).queryAllByRole('listitem')).toHaveLength(0);
    expect(within(fumetto()).getByText(/Esce una carta alla volta/)).toBeInTheDocument();
  });

  test('a window made wide places the bubble again: the numbers come on the screen', async () => {
    let cambia;
    const lista = {
      matches: false,
      media: '',
      addEventListener: (_evento, fn) => {
        cambia = fn;
      },
      removeEventListener: vi.fn(),
    };
    const originale = window.matchMedia;
    window.matchMedia = () => lista;
    try {
      const { container, avanti } = apri();
      vai(avanti, 1);
      await waitFor(() => expect(container.querySelectorAll('[data-buco]')).toHaveLength(2));
      expect(container.querySelectorAll('[data-pin]')).toHaveLength(0);

      lista.matches = true;
      act(() => cambia());

      expect(container.querySelectorAll('[data-pin]')).toHaveLength(2);
    } finally {
      window.matchMedia = originale;
    }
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

    vai(avanti, 9);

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
    for (let i = 0; i < 10; i++) {
      testi.push(screen.getByRole('dialog').textContent);
      if (i < 9) fireEvent.click(avanti());
    }

    expect(testi.join(' ')).not.toMatch(/vint[oaie]|vinc|montepremi|€|euro|soldi|premio in denaro/i);
    expect(testi.join(' ')).toMatch(/non hanno valore reale/);
  });
});
