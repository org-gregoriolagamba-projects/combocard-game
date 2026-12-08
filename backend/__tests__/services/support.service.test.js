import { componiSegnalazione, MAX_DIAGNOSTICA, OGGETTO_SEGNALAZIONE } from '../../src/services/support.service.js';

const quando = new Date('2026-12-09T08:00:00Z');
const giocatore = { id: 'p1', name: 'Anna' };

describe('support service: the e-mail of a report', () => {
  test('the subject is fixed and the text says who sent it, from which game, when, and the data of the device', () => {
    const { subject, text } = componiSegnalazione({ player: giocatore, gameId: 'g-7', diagnostica: 'Diagnostica ComboCard\nVersione: 3.9.1', ora: quando });

    expect(subject).toBe(OGGETTO_SEGNALAZIONE);
    expect(text).toContain('Giocatore: Anna');
    expect(text).toContain('Partita: g-7');
    expect(text).toContain('Ricevuta: 2026-12-09T08:00:00.000Z');
    expect(text).toContain('Diagnostica ComboCard\nVersione: 3.9.1');
  });

  test('a player who is in no game: "nessuna"', () => {
    expect(componiSegnalazione({ player: giocatore, gameId: null, diagnostica: 'x', ora: quando }).text).toContain('Partita: nessuna');
  });

  test('what the app sends never goes into the subject, whatever it says (no header can be added)', () => {
    const cattivo = 'ok\r\nBcc: altro@example.com\r\nSubject: altro';

    const { subject, text } = componiSegnalazione({ player: giocatore, gameId: null, diagnostica: cattivo, ora: quando });

    expect(subject).toBe(OGGETTO_SEGNALAZIONE);
    expect(subject).not.toMatch(/[\r\n]/);
    // In the body it is only text: the carriage returns are gone, so it is lines of the text and nothing else
    expect(text).not.toContain('\r');
  });

  test('the control characters are taken out of the data of the device (the lines stay)', () => {
    const { text } = componiSegnalazione({ player: giocatore, gameId: null, diagnostica: 'riga 1\u0000\u0007\nriga 2\u001b[31m', ora: quando });

    expect(text).toContain('riga 1\nriga 2[31m');
    expect(text).not.toMatch(/[\u0000-\u0008\u000b-\u001f]/);
  });

  test('the name of the player is cleaned too', () => {
    const { text } = componiSegnalazione({ player: { id: 'p1', name: 'Anna\r\nBcc: x' }, gameId: null, diagnostica: 'x', ora: quando });

    expect(text).toContain('Giocatore: AnnaBcc: x');
  });

  test('a text longer than the limit is cut: the e-mail is never bigger than that', () => {
    const { text } = componiSegnalazione({ player: giocatore, gameId: null, diagnostica: 'a'.repeat(MAX_DIAGNOSTICA + 500), ora: quando });

    expect(text.split('\n').at(-1)).toHaveLength(MAX_DIAGNOSTICA);
  });

  test('the limit is 4000 characters', () => {
    expect(MAX_DIAGNOSTICA).toBe(4000);
  });
});
