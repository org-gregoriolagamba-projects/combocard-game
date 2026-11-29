/**
 * Mail Service Tests
 *
 * Resend is called over HTTPS with fetch: here fetch is replaced, nothing leaves the machine. An error never
 * carries the address of the recipient.
 */

import { jest } from '@jest/globals';
import { sendMail, getOutbox, clearOutbox, MailError } from '../../src/services/mail.service.js';

const ADDRESS = 'anna.rossi@example.com';
const MESSAGE = { to: ADDRESS, subject: 'Il tuo codice', text: 'Il codice è 123456' };
const RESEND = { provider: 'resend', resendApiKey: 're_key', from: 'ComboCard <no-reply@combocard.it>' };

describe('mail service', () => {
  let fetchSpy;
  let errorSpy;
  let logSpy;

  beforeEach(() => {
    clearOutbox();
    fetchSpy = jest.spyOn(globalThis, 'fetch');
    errorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
    logSpy = jest.spyOn(console, 'log').mockImplementation(() => {});
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe('resend', () => {
    test('posts the message to the API of Resend with the key', async () => {
      fetchSpy.mockResolvedValue({ ok: true, status: 200 });

      await sendMail(MESSAGE, RESEND);

      const [url, options] = fetchSpy.mock.calls[0];
      expect(url).toBe('https://api.resend.com/emails');
      expect(options.method).toBe('POST');
      expect(options.headers.Authorization).toBe('Bearer re_key');
      expect(JSON.parse(options.body)).toEqual({
        from: 'ComboCard <no-reply@combocard.it>',
        to: [ADDRESS],
        subject: 'Il tuo codice',
        text: 'Il codice è 123456',
      });
      expect(options.signal).toBeDefined();
    });

    test('an answer that is not a success is a MailError without the address', async () => {
      fetchSpy.mockResolvedValue({ ok: false, status: 422 });

      const failure = await sendMail(MESSAGE, RESEND).catch((err) => err);

      expect(failure).toBeInstanceOf(MailError);
      expect(failure.message).not.toContain(ADDRESS);
      expect(failure.message).toContain('422');
    });

    test('a timeout or a network error is a MailError without the address', async () => {
      fetchSpy.mockRejectedValue(Object.assign(new Error(`timeout while sending to ${ADDRESS}`), { name: 'TimeoutError' }));

      const failure = await sendMail(MESSAGE, RESEND).catch((err) => err);

      expect(failure).toBeInstanceOf(MailError);
      expect(failure.message).not.toContain(ADDRESS);
    });

    test('a failure does not write the address in the logs', async () => {
      fetchSpy.mockRejectedValue(new Error(`boom ${ADDRESS}`));

      await sendMail(MESSAGE, RESEND).catch(() => {});

      expect(JSON.stringify([...errorSpy.mock.calls, ...logSpy.mock.calls])).not.toContain(ADDRESS);
    });
  });

  describe('the page (HTML) of a message', () => {
    const WITH_PAGE = { ...MESSAGE, html: '<p>Il codice è <b>123456</b></p>' };

    test('goes to Resend next to the text: the same message in two versions', async () => {
      fetchSpy.mockResolvedValue({ ok: true });

      await sendMail(WITH_PAGE, RESEND);

      const body = JSON.parse(fetchSpy.mock.calls[0][1].body);
      expect(body.text).toBe(MESSAGE.text);
      expect(body.html).toBe(WITH_PAGE.html);
    });

    test('a message without a page is sent as it was: no empty html', async () => {
      fetchSpy.mockResolvedValue({ ok: true });

      await sendMail(MESSAGE, RESEND);

      expect(JSON.parse(fetchSpy.mock.calls[0][1].body)).not.toHaveProperty('html');
    });

    test('the memory transport keeps it for the tests, and the console writes only the text', async () => {
      await sendMail(WITH_PAGE, { provider: 'memory' });
      await sendMail(WITH_PAGE, { provider: 'console' });

      expect(getOutbox(ADDRESS)[0].html).toBe(WITH_PAGE.html);
      expect(logSpy.mock.calls.flat().join('\n')).toContain(MESSAGE.text);
      expect(logSpy.mock.calls.flat().join('\n')).not.toContain('<p>');
    });
  });

  describe('memory', () => {
    test('keeps the messages and gives back only the ones for that address', async () => {
      await sendMail(MESSAGE, { provider: 'memory' });
      await sendMail({ ...MESSAGE, to: 'other@example.com', subject: 'Altro' }, { provider: 'memory' });

      expect(getOutbox(ADDRESS)).toEqual([MESSAGE]);
      expect(getOutbox('nobody@example.com')).toEqual([]);
      expect(fetchSpy).not.toHaveBeenCalled();
    });

    test('clearOutbox empties it', async () => {
      await sendMail(MESSAGE, { provider: 'memory' });

      clearOutbox();

      expect(getOutbox(ADDRESS)).toEqual([]);
    });
  });

  describe('console', () => {
    test('writes the message in the console and does not send anything', async () => {
      await sendMail(MESSAGE, { provider: 'console' });

      expect(logSpy).toHaveBeenCalled();
      expect(fetchSpy).not.toHaveBeenCalled();
    });
  });

  test('without a provider nothing is sent: MailError', async () => {
    await expect(sendMail(MESSAGE, { provider: null })).rejects.toBeInstanceOf(MailError);
  });
});
