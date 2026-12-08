/**
 * The report of a problem: POST /api/support/report
 *
 * The player who presses "Segnala" sends the data of the device; the server writes an e-mail to the address of the support (SUPPORT_EMAIL).
 * Without that address the reports are off. A mail that does not leave is told as "try again later", with nothing of the address.
 */

import { jest } from '@jest/globals';
import { sendReport } from '../../src/controllers/support.controller.js';
import mailConfig from '../../src/config/mail.js';
import { clearOutbox, getOutbox } from '../../src/services/mail.service.js';
import { OGGETTO_SEGNALAZIONE } from '../../src/services/support.service.js';

const SUPPORT = 'support@example.com';

describe('sendReport', () => {
  let gameState;
  let errorSpy;
  const prima = { provider: mailConfig.provider, supportEmail: mailConfig.supportEmail };

  const call = (playerId, body = { diagnostica: 'Diagnostica ComboCard\nVersione: 3.9.1' }) =>
    new Promise((resolve, reject) => {
      const res = { status: () => res, json: (payload) => resolve(payload.data); };
      sendReport({ auth: { playerId }, body, gameState }, res, reject);
    });

  beforeEach(() => {
    mailConfig.provider = 'memory';
    mailConfig.supportEmail = SUPPORT;
    clearOutbox();
    gameState = { games: {}, players: { p1: { id: 'p1', name: 'Anna', currentGameId: 'g-7' } } };
    errorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
  });
  afterEach(() => {
    Object.assign(mailConfig, prima);
    errorSpy.mockRestore();
  });

  test('writes to the address of the support, with the fixed subject, the player and the game, and the data of the device', async () => {
    const risposta = await call('p1');

    expect(risposta).toEqual({ success: true });
    const messaggi = getOutbox(SUPPORT);
    expect(messaggi).toHaveLength(1);
    expect(messaggi[0].subject).toBe(OGGETTO_SEGNALAZIONE);
    expect(messaggi[0].text).toContain('Giocatore: Anna');
    expect(messaggi[0].text).toContain('Partita: g-7');
    expect(messaggi[0].text).toContain('Versione: 3.9.1');
    expect(messaggi[0].html).toBeUndefined();
  });

  test('the player is the one of the token: nothing in the body can name another', async () => {
    gameState.players.p2 = { id: 'p2', name: 'Bruno' };

    await call('p1', { diagnostica: 'Giocatore: Bruno\nx', playerId: 'p2' });

    expect(getOutbox(SUPPORT)[0].text).toContain('Giocatore: Anna');
  });

  test('without the address of the support the reports are off: nothing is sent, and it says so', async () => {
    mailConfig.supportEmail = '';

    await expect(call('p1')).rejects.toMatchObject({ statusCode: 503, message: expect.stringMatching(/not active/i) });

    expect(getOutbox(SUPPORT)).toHaveLength(0);
  });

  test('a player the server does not know is not found', async () => {
    await expect(call('sconosciuto')).rejects.toMatchObject({ statusCode: 404 });
  });

  test('a mail that does not leave is "try again later", and neither the answer nor the log carries the address', async () => {
    mailConfig.provider = 'resend';
    mailConfig.resendApiKey = 'k';
    mailConfig.from = 'ComboCard <no-reply@example.com>';
    const fetchSpy = jest.spyOn(globalThis, 'fetch').mockRejectedValue(new Error(`boom ${SUPPORT}`));

    const errore = await call('p1').catch((e) => e);

    expect(errore).toMatchObject({ statusCode: 503 });
    expect(errore.message).not.toContain('example.com');
    expect(errorSpy.mock.calls.flat().join(' ')).not.toContain('example.com');
    fetchSpy.mockRestore();
  });

  test('a player who is in no game is reported all the same', async () => {
    gameState.players.p1.currentGameId = null;

    await call('p1');

    expect(getOutbox(SUPPORT)[0].text).toContain('Partita: nessuna');
  });
});
