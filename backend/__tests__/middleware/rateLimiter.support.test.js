/**
 * Limit of the reports of a problem
 *
 * Each report is an e-mail to the support, so a player can send only a few an hour. In the test environment the limiter skips itself
 * (as the others do); here it runs on a real server, once skipping and once as it does in production.
 */

import express from 'express';
import { supportReportLimiter } from '../../src/middleware/rateLimiter.middleware.js';
import config from '../../src/config/index.js';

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
  const prima = { nodeEnv: config.nodeEnv, rateLimitDisabled: config.rateLimitDisabled };
  afterEach(() => Object.assign(config, prima));

  const seiInvii = async () => {
    const { invia, chiudi } = await conServer(supportReportLimiter);
    const stati = [];
    for (let i = 0; i < 4; i++) stati.push(await invia('p1'));
    const altro = await invia('p2');
    await chiudi();
    return { stati, altro };
  };

  test('in the test environment it skips itself, like the other limiters', async () => {
    const { stati } = await seiInvii();

    expect(stati).toEqual([200, 200, 200, 200]);
  });

  test('in production with the limits switched off (RATE_LIMIT_DISABLED) it does not count', async () => {
    config.nodeEnv = 'production';
    config.rateLimitDisabled = true;

    const { stati } = await seiInvii();

    expect(stati).toEqual([200, 200, 200, 200]);
  });

  test('in production it counts: three an hour for each player, the fourth is refused, another player is not affected', async () => {
    config.nodeEnv = 'production';
    config.rateLimitDisabled = false;

    const { stati, altro } = await seiInvii();

    expect(stati).toEqual([200, 200, 200, 429]);
    expect(altro).toBe(200);
  });
});
