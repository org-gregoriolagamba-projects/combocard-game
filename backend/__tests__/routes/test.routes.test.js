/**
 * Test Routes Tests
 *
 * The outbox of the end-to-end tests exists only when the mail is kept in memory: with any other provider the
 * route is not even mounted, so a real server never shows a code to anyone.
 */

import { jest } from '@jest/globals';
import testRouter, { mountTestRoutes } from '../../src/routes/test.routes.js';
import { clearOutbox, sendMail } from '../../src/services/mail.service.js';

const outboxHandler = testRouter.stack.find((layer) => layer.route?.path === '/outbox' && layer.route.methods.get).route.stack[0].handle;

const call = (query) =>
  new Promise((resolve, reject) => {
    const res = {
      status(code) {
        res.code = code;
        return res;
      },
      json: (payload) => resolve({ code: res.code ?? 200, payload }),
    };
    outboxHandler({ query }, res, reject);
  });

describe('GET /api/test/outbox', () => {
  beforeEach(() => clearOutbox());

  test('gives the subject and the text of the messages sent to the address, and only those', async () => {
    await sendMail({ to: 'a@example.com', subject: 'Uno', text: 'Codice 123456' }, { provider: 'memory' });
    await sendMail({ to: 'b@example.com', subject: 'Due', text: 'Altro' }, { provider: 'memory' });

    const { code, payload } = await call({ to: 'a@example.com' });

    expect(code).toBe(200);
    expect(payload).toEqual({ messages: [{ subject: 'Uno', text: 'Codice 123456' }] });
  });

  test('gives the page (HTML) too, when the message has one', async () => {
    await sendMail({ to: 'a@example.com', subject: 'Uno', text: 'Codice 123456', html: '<p>123456</p>' }, { provider: 'memory' });

    const { payload } = await call({ to: 'a@example.com' });

    expect(payload.messages).toEqual([{ subject: 'Uno', text: 'Codice 123456', html: '<p>123456</p>' }]);
  });

  test('without an address it is a 400', async () => {
    await expect(call({})).rejects.toMatchObject({ statusCode: 400 });
  });
});

describe('mountTestRoutes', () => {
  test.each(['console', 'resend', null])('does not mount the route with the provider %s', (provider) => {
    const app = { use: jest.fn() };

    mountTestRoutes(app, provider);

    expect(app.use).not.toHaveBeenCalled();
  });

  test('mounts it under /api/test with the memory provider', () => {
    const app = { use: jest.fn() };

    mountTestRoutes(app, 'memory');

    expect(app.use).toHaveBeenCalledWith('/api/test', testRouter);
  });
});
