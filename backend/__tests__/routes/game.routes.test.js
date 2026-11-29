/**
 * Game routes: the way in with a code
 *
 * POST /join-by-code is behind the login (like every game route), limited on the wrong codes by player and by
 * address, and validated, and it is declared where the id routes cannot take it for a game.
 */

import gameRouter from '../../src/routes/game.routes.js';
import { requireAuth } from '../../src/middleware/auth.middleware.js';
import { joinCodeLimiters } from '../../src/middleware/rateLimiter.middleware.js';

const routeOf = (path, method) =>
  gameRouter.stack.find((layer) => layer.route?.path === path && layer.route.methods[method])?.route;

describe('game router', () => {
  test('the login comes first for every route', () => {
    expect(gameRouter.stack[0].handle).toBe(requireAuth);
  });

  test('/join-by-code is limited by player and by address, validated, and then handled', () => {
    const handlers = routeOf('/join-by-code', 'post').stack.map((layer) => layer.handle);

    for (const limiter of joinCodeLimiters) {
      expect(handlers).toContain(limiter);
    }
    expect(handlers.length).toBe(joinCodeLimiters.length + 2); // the limits, the validation, the handler
    expect(handlers.indexOf(joinCodeLimiters[0])).toBeLessThan(handlers.length - 2);
  });

  test('the id routes do not take the code route for a game', () => {
    const paths = gameRouter.stack.filter((layer) => layer.route).map((layer) => layer.route.path);

    expect(paths.indexOf('/join-by-code')).toBeLessThan(paths.indexOf('/:gameId/join'));
  });
});
