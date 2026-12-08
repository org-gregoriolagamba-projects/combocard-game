/**
 * Support routes: the report of a problem
 *
 * POST /report is for a logged player, counted per player (nobody can fill the mailbox of the support), validated, and then handled.
 */

import { jest } from '@jest/globals';
import supportRouter from '../../src/routes/support.routes.js';
import { requireAuth } from '../../src/middleware/auth.middleware.js';
import { supportReportLimiter } from '../../src/middleware/rateLimiter.middleware.js';
import { sendReport } from '../../src/controllers/support.controller.js';

const route = supportRouter.stack.find((layer) => layer.route?.path === '/report' && layer.route.methods.post)?.route;

describe('support router', () => {
  test('the report is behind the login, then the limit, then the validation of the body, then the controller', () => {
    const handlers = route.stack.map((layer) => layer.handle);

    expect(handlers).toHaveLength(4);
    expect(handlers[0]).toBe(requireAuth);
    expect(handlers[1]).toBe(supportReportLimiter);
    expect(handlers[3]).toBe(sendReport);
  });

  test('the third one is the validation of the body with the schema of the report', () => {
    const validazione = route.stack[2].handle;
    const rifiutato = jest.fn();
    const accettato = jest.fn();

    validazione({ body: {} }, {}, rifiutato);
    validazione({ body: { diagnostica: 'x' } }, {}, accettato);

    expect(rifiutato.mock.calls[0][0]).toMatchObject({ statusCode: 400 });
    expect(accettato).toHaveBeenCalledWith();
  });
});
