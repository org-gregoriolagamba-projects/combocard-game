/**
 * Limits of the e-mail routes
 *
 * They count by player, so that a player behind a shared address (a school, a café) does not use up the
 * requests of the others; without a token they count by address.
 */

import { emailLimitKey } from '../../src/middleware/rateLimiter.middleware.js';

describe('emailLimitKey', () => {
  test('is the player when there is a token', () => {
    expect(emailLimitKey({ auth: { playerId: 'p1' }, ip: '203.0.113.5' })).toBe('player:p1');
  });

  test('is the address when there is no token', () => {
    expect(emailLimitKey({ ip: '203.0.113.5' })).toContain('203.0.113.5');
  });

  test('two players behind the same address have two keys', () => {
    const a = emailLimitKey({ auth: { playerId: 'p1' }, ip: '203.0.113.5' });
    const b = emailLimitKey({ auth: { playerId: 'p2' }, ip: '203.0.113.5' });
    expect(a).not.toBe(b);
  });
});
