/**
 * Player routes: the tutorial seen
 *
 * POST /:playerId/tutorial-seen is for the logged player and for nobody else (the player comes from the token and the id of
 * the path must be the same), takes no body, and is handled by the controller.
 */

import playerRouter from '../../src/routes/player.routes.js';
import { requireAuth, requireSelf } from '../../src/middleware/auth.middleware.js';
import { tutorialVisto } from '../../src/controllers/player.controller.js';

const routeOf = (path, method) =>
  playerRouter.stack.find((layer) => layer.route?.path === path && layer.route.methods[method])?.route;

describe('player router: the tutorial seen', () => {
  test('is behind the login and the check that the player is oneself, and then handled', () => {
    const handlers = routeOf('/:playerId/tutorial-seen', 'post').stack.map((layer) => layer.handle);

    expect(handlers).toHaveLength(3);
    expect(handlers.slice(0, 2)).toEqual([requireAuth, requireSelf]);
    expect(handlers[2]).toBeInstanceOf(Function);
    // The controller wraps tutorialVisto in the error handler: what is registered is that same export
    expect(handlers[2]).toBe(tutorialVisto);
  });

  test('takes no body, so no schema validates one', () => {
    const nomi = routeOf('/:playerId/tutorial-seen', 'post').stack.map((layer) => layer.name);

    expect(nomi).not.toContain('validator');
  });
});
