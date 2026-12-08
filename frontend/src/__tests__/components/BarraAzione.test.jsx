import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom';
import { BarraAzione } from '../../components/game';

const base = {
  puoEstrarre: true,
  chiEstrae: 'Anna',
  status: 'playing',
  drawCooldown: 0,
  jollyMode: null,
  onDraw: () => {},
  jollyPending: null,
  onCancelJolly: () => {},
  onConfirmJolly: () => {},
  onChangeJollyCard: () => {},
  onLeave: () => {},
};

describe('BarraAzione', () => {
  describe('the pause of the creator', () => {
    test('the creator who can pause has a button for it, with its name, next to the main action', () => {
      const onPausa = vi.fn();
      render(<BarraAzione {...base} puoPausare onPausa={onPausa} />);

      const bottone = screen.getByRole('button', { name: 'Metti in pausa la partita' });
      fireEvent.click(bottone);

      expect(onPausa).toHaveBeenCalledTimes(1);
      expect(bottone.className).toMatch(/h-\[52px\] w-\[52px\]/);
      expect(screen.getByRole('button', { name: /Estrai Carta/ })).toBeInTheDocument();
    });

    test('the buttons work without handlers (a bar that is only shown)', () => {
      const { unmount } = render(<BarraAzione {...base} puoPausare />);
      expect(() => fireEvent.click(screen.getByRole('button', { name: 'Metti in pausa la partita' }))).not.toThrow();
      unmount();

      render(<BarraAzione {...base} inPausa={{ nome: 'Anna', mia: true }} />);
      expect(() => fireEvent.click(screen.getByRole('button', { name: 'Riprendi la partita' }))).not.toThrow();
    });

    test('who cannot pause has no such button', () => {
      render(<BarraAzione {...base} />);

      expect(screen.queryByRole('button', { name: 'Metti in pausa la partita' })).not.toBeInTheDocument();
    });

    test('offline the button is off: the server is needed', () => {
      render(<BarraAzione {...base} puoPausare offline />);

      expect(screen.getByRole('button', { name: 'Metti in pausa la partita' })).toBeDisabled();
    });

    test('while the game is paused the creator has "Riprendi la partita", gold, and no draw button', () => {
      const onRiprendi = vi.fn();
      render(<BarraAzione {...base} inPausa={{ nome: 'Anna', mia: true }} onRiprendi={onRiprendi} />);

      const riprendi = screen.getByRole('button', { name: 'Riprendi la partita' });
      fireEvent.click(riprendi);

      expect(onRiprendi).toHaveBeenCalledTimes(1);
      expect(riprendi.className).toMatch(/pezzo-oro/);
      expect(screen.queryByRole('button', { name: /Estrai Carta|Estrazione in pausa/ })).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Metti in pausa la partita' })).not.toBeInTheDocument();
    });

    test('the other players cannot draw: the button says the draw is in pause, and is off', () => {
      render(<BarraAzione {...base} inPausa={{ nome: 'Anna', mia: false }} />);

      const bottone = screen.getByRole('button', { name: /Estrazione in pausa/ });
      expect(bottone).toBeDisabled();
      expect(screen.queryByRole('button', { name: 'Riprendi la partita' })).not.toBeInTheDocument();
    });

    test('a player who is not on turn sees who waits, not a draw button, and the count is stopped by the pause', () => {
      render(
        <BarraAzione
          {...base}
          puoEstrarre={false}
          chiEstrae="Bruno"
          inPausa={{ nome: 'Anna', mia: false }}
          turno={{ scadenza: Date.now() + 30_000, sospeso: true, restanteMs: 30_000 }}
        />,
      );

      expect(screen.getByRole('status')).toHaveTextContent('Estrae Bruno');
    });
  });

  describe('without a connection', () => {
    test('the draw button is off, and says why', () => {
      const onDraw = vi.fn();
      render(<BarraAzione {...base} offline onDraw={onDraw} />);

      const button = screen.getByRole('button', { name: /Sei offline: aspetta di ricollegarti/ });
      fireEvent.click(button);

      expect(button).toBeDisabled();
      expect(onDraw).not.toHaveBeenCalled();
      expect(screen.queryByRole('button', { name: /Estrai Carta/ })).not.toBeInTheDocument();
    });

    test('the confirmation of the jolly is off too', () => {
      const onConfirmJolly = vi.fn();
      render(
        <BarraAzione
          {...base}
          offline
          jollyMode="tris"
          jollyPending={{ valore: 'Due', seme: 'Spade' }}
          onConfirmJolly={onConfirmJolly}
        />,
      );

      const confirm = screen.getByRole('button', { name: /Usa Jolly/ });
      fireEvent.click(confirm);

      expect(confirm).toBeDisabled();
      expect(onConfirmJolly).not.toHaveBeenCalled();
      expect(screen.getByRole('button', { name: 'Cambia carta' })).toBeEnabled();
    });

    test('the countdown of the turn is the last data, not a clock that goes on', () => {
      render(<BarraAzione {...base} offline turno={{ scadenza: Date.now() + 30_000, sospeso: false, restanteMs: 30_000 }} />);

      expect(screen.getByTestId('conto-turno')).toHaveAttribute('data-offline', 'true');
    });

    test('a player who does not draw sees the same: the count of the turn is the last data', () => {
      render(
        <BarraAzione {...base} offline puoEstrarre={false} turno={{ scadenza: Date.now() + 30_000, sospeso: false, restanteMs: 30_000 }} />,
      );

      expect(screen.getByTestId('conto-turno')).toHaveAttribute('data-offline', 'true');
    });

    test('online nothing changes', () => {
      render(<BarraAzione {...base} />);

      expect(screen.getByRole('button', { name: /Estrai Carta/ })).toBeEnabled();
      expect(screen.queryByText(/Sei offline/)).not.toBeInTheDocument();
    });
  });

  describe('creator of the game', () => {
    test('can draw a card', () => {
      const onDraw = vi.fn();
      render(<BarraAzione {...base} onDraw={onDraw} />);

      fireEvent.click(screen.getByRole('button', { name: /Estrai Carta/ }));

      expect(onDraw).toHaveBeenCalledTimes(1);
    });

    test('during the wait it shows the seconds left and cannot draw', () => {
      const onDraw = vi.fn();
      render(<BarraAzione {...base} drawCooldown={5} onDraw={onDraw} />);

      const button = screen.getByRole('button', { name: /Attendi 5s/ });
      fireEvent.click(button);

      expect(button).toBeDisabled();
      expect(onDraw).not.toHaveBeenCalled();
    });

    test('cannot draw while the game is not in play', () => {
      render(<BarraAzione {...base} status="waiting" />);

      expect(screen.getByRole('button', { name: /Estrai Carta/ })).toBeDisabled();
    });
  });

  describe('other players', () => {
    test('see who draws instead of a disabled button', () => {
      render(<BarraAzione {...base} puoEstrarre={false} />);

      expect(screen.getByText(/Estrae Anna/)).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /Estrai Carta/ })).not.toBeInTheDocument();
    });
  });

  describe('jolly mode', () => {
    test('says which collection it is for and can be cancelled', () => {
      const onCancelJolly = vi.fn();
      render(<BarraAzione {...base} jollyMode="combocard_reale" onCancelJolly={onCancelJolly} />);

      expect(screen.getByText(/Jolly per COMBOCARD REALE/)).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: 'Annulla' }));

      expect(onCancelJolly).toHaveBeenCalledTimes(1);
    });

    test('the creator can still draw while choosing the card', () => {
      render(<BarraAzione {...base} jollyMode="tris" />);

      expect(screen.getByRole('button', { name: /Estrai Carta/ })).toBeEnabled();
    });

    test('another player sees the instruction too', () => {
      render(<BarraAzione {...base} puoEstrarre={false} jollyMode="tris" />);

      expect(screen.getByText(/Jolly per TRIS/)).toBeInTheDocument();
    });
  });

  describe('jolly confirmation', () => {
    const pending = { valore: 'Sei', seme: 'Spade' };

    test('asks about the chosen card by name instead of by coordinates', () => {
      render(<BarraAzione {...base} jollyMode="tris" jollyPending={pending} />);

      expect(screen.getByText(/Per TRIS, il Jolly cambia Sei di Spade/)).toBeInTheDocument();
      expect(screen.queryByText(/tocca una carta evidenziata/)).not.toBeInTheDocument();
    });

    test('says which card it becomes, so the rule is not a secret', () => {
      render(
        <BarraAzione
          {...base}
          jollyMode="tris"
          jollyPending={pending}
          jollyConversione={{ valore: 'Sei', seme: 'Denari' }}
        />,
      );

      expect(
        screen.getByText('Per TRIS, il Jolly cambia Sei di Spade in Sei di Denari. Usarlo?'),
      ).toBeInTheDocument();
    });

    test('while choosing it says how many cards can be turned', () => {
      render(<BarraAzione {...base} jollyMode="tris" jollyScelte={3} />);

      expect(screen.getByText(/Jolly per TRIS: tocca una carta evidenziata \(3\)/)).toBeInTheDocument();
    });

    test('"Usa Jolly" confirms', () => {
      const onConfirmJolly = vi.fn();
      render(<BarraAzione {...base} jollyMode="tris" jollyPending={pending} onConfirmJolly={onConfirmJolly} />);

      fireEvent.click(screen.getByRole('button', { name: 'Usa Jolly' }));

      expect(onConfirmJolly).toHaveBeenCalledTimes(1);
    });

    test('"Cambia carta" goes back to choosing without leaving the mode', () => {
      const onChangeJollyCard = vi.fn();
      const onCancelJolly = vi.fn();
      render(
        <BarraAzione {...base} jollyMode="tris" jollyPending={pending}
          onChangeJollyCard={onChangeJollyCard} onCancelJolly={onCancelJolly} />,
      );

      fireEvent.click(screen.getByRole('button', { name: 'Cambia carta' }));

      expect(onChangeJollyCard).toHaveBeenCalledTimes(1);
      expect(onCancelJolly).not.toHaveBeenCalled();
    });

    test('Esc while confirming goes back to choosing', () => {
      const onChangeJollyCard = vi.fn();
      const onCancelJolly = vi.fn();
      render(
        <BarraAzione {...base} jollyMode="tris" jollyPending={pending}
          onChangeJollyCard={onChangeJollyCard} onCancelJolly={onCancelJolly} />,
      );

      fireEvent.keyDown(screen.getByRole('group', { name: 'Conferma Jolly' }), { key: 'Escape' });

      expect(onChangeJollyCard).toHaveBeenCalledTimes(1);
      expect(onCancelJolly).not.toHaveBeenCalled();
    });

    test('Esc while choosing leaves the jolly mode', () => {
      const onCancelJolly = vi.fn();
      render(<BarraAzione {...base} jollyMode="tris" onCancelJolly={onCancelJolly} />);

      fireEvent.keyDown(screen.getByRole('group', { name: 'Modalità Jolly' }), { key: 'Escape' });

      expect(onCancelJolly).toHaveBeenCalledTimes(1);
    });

    test('the focus goes to the button that answers the current question', () => {
      const { rerender } = render(<BarraAzione {...base} jollyMode="tris" />);
      expect(screen.getByRole('button', { name: 'Annulla' })).toHaveFocus();

      rerender(<BarraAzione {...base} jollyMode="tris" jollyPending={pending} />);

      expect(screen.getByRole('button', { name: 'Usa Jolly' })).toHaveFocus();
    });

    test('the question is announced to screen readers', () => {
      render(<BarraAzione {...base} jollyMode="tris" jollyPending={pending} />);

      expect(screen.getByText(/Per TRIS, il Jolly cambia/)).toHaveAttribute('aria-live', 'polite');
    });
  });

  describe('while a player chooses the jolly card', () => {
    // The time left is counted from the moment of each test (not of the loading of the file): on a slow machine the seconds do not run out
    let scadenza;
    let altro;
    beforeEach(() => {
      scadenza = Date.now() + 25_000;
      altro = { nome: 'Bruno', scadenza, mia: false };
    });

    test('the creator cannot draw and is told why', () => {
      const onDraw = vi.fn();
      render(<BarraAzione {...base} pausa={altro} onDraw={onDraw} />);

      const bottone = screen.getByRole('button', { name: /Estrazione in pausa/ });
      fireEvent.click(bottone);

      expect(bottone).toBeDisabled();
      expect(onDraw).not.toHaveBeenCalled();
      expect(screen.queryByRole('button', { name: /Estrai Carta/ })).not.toBeInTheDocument();
      expect(screen.getByRole('status')).toHaveTextContent('Bruno sta scegliendo il Jolly');
    });

    test('another player is told who is choosing, and still sees who draws', () => {
      render(<BarraAzione {...base} puoEstrarre={false} pausa={altro} />);

      expect(screen.getByText(/Bruno sta scegliendo il Jolly/)).toBeInTheDocument();
      expect(screen.getByText(/Estrae Anna/)).toBeInTheDocument();
    });

    test('the seconds left are shown, and are hidden from screen readers', () => {
      render(<BarraAzione {...base} pausa={altro} />);

      const secondi = screen.getByText(/^\d+ s$/);

      expect(secondi).toHaveAttribute('aria-hidden', 'true');
      expect(Number.parseInt(secondi.textContent, 10)).toBeGreaterThan(20);
    });

    test('the player who chooses sees the time to choose, and the draw waits for them too', () => {
      render(
        <BarraAzione
          {...base}
          jollyMode="tris"
          jollyScelte={3}
          pausa={{ nome: 'Anna', scadenza, mia: true }}
        />,
      );

      expect(screen.getByText(/Le estrazioni sono ferme: hai ancora/)).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Estrazione in pausa/ })).toBeDisabled();
      // The player is not told "who is choosing": it is the player
      expect(screen.queryByRole('status')).not.toBeInTheDocument();
    });

    test('with no pause nothing about it is shown', () => {
      render(<BarraAzione {...base} pausa={null} />);

      expect(screen.queryByText(/sta scegliendo il Jolly/)).not.toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Estrai Carta/ })).toBeEnabled();
    });
  });

  describe('finished game', () => {
    test('shows what it is given for playing again, before the way back', () => {
      render(<BarraAzione {...base} status="finished" onLeave={() => {}} rigioca={<button type="button">Rigioca di prova</button>} />);

      const bottoni = screen.getAllByRole('button').map((b) => b.textContent);
      expect(bottoni.indexOf('Rigioca di prova')).toBeGreaterThanOrEqual(0);
      expect(bottoni.indexOf('Rigioca di prova')).toBeLessThan(bottoni.indexOf('Torna alla Hall'));
    });

    test('with a way to play again the Hall is the quiet button; the gold one is the rematch', () => {
      render(<BarraAzione {...base} status="finished" onLeave={() => {}} rigioca={<button type="button">Rigioca di prova</button>} />);

      const hall = screen.getByRole('button', { name: 'Torna alla Hall' });
      expect(hall.className).not.toMatch(/bg-oro/);
      expect(hall.className).toMatch(/min-h-\[52px\]/);
      expect(screen.queryByText(/per iniziare una nuova partita/)).not.toBeInTheDocument();
    });

    test('with nobody to play with the Hall is the gold button, and says why it is the way on', () => {
      render(<BarraAzione {...base} status="finished" onLeave={() => {}} />);

      expect(screen.getByRole('button', { name: 'Torna alla Hall' }).className).toMatch(/bg-oro/);
      expect(screen.getByText(/per iniziare una nuova partita/)).toBeInTheDocument();
    });

    test('the bar of the phone has the title and the buttons, the summary lives in the card of the end of the game', () => {
      render(<BarraAzione {...base} status="finished" onLeave={() => {}} rigioca={<button type="button">Rigioca di prova</button>} />);

      expect(screen.getByText('Partita terminata')).toBeInTheDocument();
      expect(screen.queryByRole('group', { name: 'Riepilogo della partita' })).not.toBeInTheDocument();
    });

    test('in the panel of the wide screens (inside the card of the end) the title is not repeated', () => {
      render(<BarraAzione {...base} variant="panel" status="finished" onLeave={() => {}} rigioca={<button type="button">Rigioca di prova</button>} />);

      expect(screen.queryByText('Partita terminata')).not.toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Rigioca di prova' })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Torna alla Hall' })).toBeInTheDocument();
    });

    test('in the panel with nobody to play with the sentence about the Hall stays, because the card has no other', () => {
      render(<BarraAzione {...base} variant="panel" status="finished" onLeave={() => {}} />);

      expect(screen.queryByText('Partita terminata')).not.toBeInTheDocument();
      expect(screen.getByText(/per iniziare una nuova partita/)).toBeInTheDocument();
    });

    test('offers the way back to the hall and nothing else', () => {
      const onLeave = vi.fn();
      render(<BarraAzione {...base} status="finished" jollyMode="tris" onLeave={onLeave} />);

      expect(screen.getByText(/Partita terminata/)).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /Estrai Carta/ })).not.toBeInTheDocument();
      expect(screen.queryByText(/Jolly per/)).not.toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: /Torna alla Hall/ }));

      expect(onLeave).toHaveBeenCalledTimes(1);
    });
  });

  describe('panel variant (wide screens)', () => {
    test('suggests using the wait to evaluate the jolly', () => {
      render(<BarraAzione {...base} variant="panel" drawCooldown={3} />);

      expect(screen.getByText(/Usa questo tempo per valutare il Jolly/)).toBeInTheDocument();
    });

    test('the bar variant does not repeat the suggestion', () => {
      render(<BarraAzione {...base} variant="bar" drawCooldown={3} />);

      expect(screen.queryByText(/Usa questo tempo/)).not.toBeInTheDocument();
    });
  });

  describe('drawing by turns', () => {
    // The time is read when the test builds its turn, not when the file is loaded: on a slow run the
    // two are seconds apart and the countdown on the screen would show less than the test expects
    const turno = (secondi, extra = {}) => ({ scadenza: Date.now() + secondi * 1000, sospeso: false, restanteMs: secondi * 1000, ...extra });

    test('everybody sees who is drawing and the time left', () => {
      render(<BarraAzione {...base} puoEstrarre={false} chiEstrae="Marta" turno={turno(54)} />);

      expect(screen.getByText(/Estrae Marta/)).toBeInTheDocument();
      expect(screen.getByTestId('conto-turno')).toHaveTextContent(/0:5[34]/);
    });

    test('the player on turn draws, with the time left beside the button', () => {
      const onDraw = vi.fn();
      render(<BarraAzione {...base} puoEstrarre chiEstrae="Anna" turno={turno(30)} onDraw={onDraw} />);

      fireEvent.click(screen.getByRole('button', { name: /Estrai Carta/ }));

      expect(onDraw).toHaveBeenCalledTimes(1);
      expect(screen.getByTestId('conto-turno')).toHaveTextContent(/0:(29|30)/);
    });

    test('the time stops while the jolly is chosen', () => {
      render(<BarraAzione {...base} puoEstrarre={false} chiEstrae="Marta" turno={turno(54, { sospeso: true, restanteMs: 41_000 })} />);

      expect(screen.getByTestId('conto-turno')).toHaveTextContent('0:41');
    });

    test('a player with a red card is told, and cannot draw', () => {
      render(<BarraAzione {...base} puoEstrarre={false} espulso chiEstrae="Marta" turno={turno(54)} />);

      expect(screen.getByText(/Cartellino rosso/)).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /Estrai Carta/ })).not.toBeInTheDocument();
      expect(screen.getByText(/Estrae Marta/)).toBeInTheDocument();
    });

    test('with no turn (the classic mode) there is no countdown', () => {
      render(<BarraAzione {...base} />);

      expect(screen.queryByTestId('conto-turno')).not.toBeInTheDocument();
    });
  });

  describe('the bar of the wait, with the total of the game', () => {
    const barWidth = (container) => container.querySelector('button span[aria-hidden="true"][style]')?.style.width;

    test('the bar is the share of the wait that is left, out of the total of the game', () => {
      const { container } = render(<BarraAzione {...base} drawCooldown={6} attesaTotale={12} />);

      expect(barWidth(container)).toBe('50%');
    });

    test('another total gives another share', () => {
      const { container } = render(<BarraAzione {...base} drawCooldown={3} attesaTotale={12} />);

      expect(barWidth(container)).toBe('25%');
    });

    test('without the total nothing breaks and the bar is empty: no total is invented', () => {
      const { container } = render(<BarraAzione {...base} drawCooldown={6} />);

      expect(barWidth(container)).toBe('0%');
      expect(screen.getByRole('button', { name: /Attendi 6s/ })).toBeDisabled();
    });
  });

  describe('the count of the jolly choice, with the time of the game', () => {
    const NOW = new Date('2026-01-01T10:00:00Z').getTime();

    beforeEach(() => vi.useFakeTimers({ now: NOW }));
    afterEach(() => vi.useRealTimers());

    test('the others see who is choosing and the seconds left, up to the time of the game', () => {
      render(<BarraAzione {...base} puoEstrarre={false} pausa={{ nome: 'Carlo', scadenza: NOW + 100_000, mia: false }} durataJolly={45} />);

      expect(screen.getByText(/Carlo sta scegliendo il Jolly/)).toHaveTextContent('Carlo sta scegliendo il Jolly: 45 s');
    });

    test('the player who chooses sees the same cap', () => {
      // the own pause is told inside the jolly mode, where the player chooses the card
      render(<BarraAzione {...base} puoEstrarre={false} jollyMode="tris" pausa={{ nome: 'Anna', scadenza: NOW + 100_000, mia: true }} durataJolly={45} />);

      expect(screen.getByText(/Le estrazioni sono ferme/)).toHaveTextContent('hai ancora 45 s per scegliere');
    });

    test('without the time of the game the count has no cap', () => {
      render(<BarraAzione {...base} puoEstrarre={false} pausa={{ nome: 'Carlo', scadenza: NOW + 100_000, mia: false }} />);

      expect(screen.getByText(/Carlo sta scegliendo il Jolly/)).toHaveTextContent('Carlo sta scegliendo il Jolly: 100 s');
    });
  });
});
