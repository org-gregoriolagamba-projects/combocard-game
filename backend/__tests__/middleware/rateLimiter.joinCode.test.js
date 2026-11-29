/**
 * The limit on the guesses of a game code
 *
 * The short code has 456 million combinations: it is not a secret that cannot be guessed, so the route that
 * takes it counts the failed attempts, by player and by address, and refuses after ten in a quarter of an hour.
 * The attempts that succeed do not count: whoever is sent a code does not use up their tries by getting in.
 */

import express from 'express';
import { rateLimit } from 'express-rate-limit';
import { joinCodeLimiters, JOIN_CODE_LIMIT, JOIN_CODE_WINDOW_MS } from '../../src/middleware/rateLimiter.middleware.js';

describe('joinCodeLimiters', () => {
  test('are two (by player and by address), of ten failed attempts in 15 minutes', () => {
    expect(joinCodeLimiters).toHaveLength(2);
    expect(JOIN_CODE_LIMIT).toBe(10);
    expect(JOIN_CODE_WINDOW_MS).toBe(15 * 60 * 1000);
  });
});

// The same limiter, without the shortcut of the test environment, on a real server
describe('the limit on a real request', () => {
  let server;
  let base;

  beforeAll(async () => {
    const limiter = rateLimit({
      windowMs: JOIN_CODE_WINDOW_MS,
      limit: JOIN_CODE_LIMIT,
      skipSuccessfulRequests: true,
      message: { message: 'Too many wrong codes, please try again later.' },
      standardHeaders: true,
      legacyHeaders: false,
    });
    const app = express();
    app.use(express.json());
    app.post('/join', limiter, (req, res) => (req.body.code === 'GOOD' ? res.json({ ok: true }) : res.status(404).json({ message: 'Game not found' })));
    await new Promise((resolve) => {
      server = app.listen(0, '127.0.0.1', resolve);
    });
    base = `http://127.0.0.1:${server.address().port}`;
  });

  afterAll(() => new Promise((resolve) => server.close(resolve)));

  const post = (code) =>
    fetch(`${base}/join`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code }) });

  test('ten wrong codes are answered, the eleventh is refused with 429, and the right ones do not count', async () => {
    for (let i = 0; i < 5; i += 1) {
      expect((await post('GOOD')).status).toBe(200);
    }
    for (let i = 0; i < 10; i += 1) {
      expect((await post(`BAD${i}`)).status).toBe(404);
    }

    expect((await post('BAD-LAST')).status).toBe(429);
  });
});
