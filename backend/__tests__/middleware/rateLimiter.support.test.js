/**
 * Limit of the reports of a problem
 *
 * Each report is an e-mail to the support, so a player can send only a few an hour. In the test environment the limiter skips itself
 * (as the others do); here it runs on a real server, once skipping and once as it does in production.
 */

import express from 'express';
import rateLimit from 'express-rate-limit';
import { supportReportLimiter, emailLimitKey } from '../../src/middleware/rateLimiter.middleware.js';

const conServer = async (middleware) => {
  const app = express();
  // The player of the request: what the login would have put there
  app.use((req, res, next) => {
    req.auth = { playerId: req.get('x-player') };
    next();
  });
  app.post('/report', middleware, (req, res) => res.json({ ok: true }));
  let server;
  await new Promise((resolve) => { server = app.listen(0, '127.0.0.1', resolve); });
  const invia = (player) => fetch(`http://127.0.0.1:${server.address().port}/report`, { method: 'POST', headers: { 'x-player': player } }).then((r) => r.status);
  const chiudi = async () => {
    server.closeAllConnections();
    await new Promise((resolve) => { server.close(resolve); });
  };
  return { invia, chiudi };
};

describe('supportReportLimiter', () => {
  test('in the test environment it skips itself, like the other limiters', async () => {
    const { invia, chiudi } = await conServer(supportReportLimiter);

    const stati = [];
    for (let i = 0; i < 6; i++) stati.push(await invia('p1'));
    await chiudi();

    expect(stati.every((s) => s === 200)).toBe(true);
  });

  test('as in production: three an hour for each player, the fourth is refused, another player is not affected', async () => {
    // The same limiter, without the skip of the tests: its settings are the ones of the real one
    const { invia, chiudi } = await conServer(
      rateLimit({ windowMs: 60 * 60 * 1000, limit: 3, keyGenerator: emailLimitKey, message: { status: 'error', message: 'Too many reports, please try again later.' } }),
    );

    const stati = [];
    for (let i = 0; i < 4; i++) stati.push(await invia('p1'));
    const altro = await invia('p2');
    await chiudi();

    expect(stati).toEqual([200, 200, 200, 429]);
    expect(altro).toBe(200);
  });
});
