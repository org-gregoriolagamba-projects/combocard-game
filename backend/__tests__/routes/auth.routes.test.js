/**
 * Auth Routes Tests
 *
 * The routes that change or delete an account are validated, limited like the login, and behind the
 * login: the one with a temporary password is the only one that lets that account in.
 */

import authRouter from '../../src/routes/auth.routes.js';
import { requireAuth, requireAuthToChangePassword } from '../../src/middleware/auth.middleware.js';
import { emailLimiter, emailVerifyLimiter, loginLimiter, strictLimiter } from '../../src/middleware/rateLimiter.middleware.js';

const routeOf = (path, method) =>
  authRouter.stack.find((layer) => layer.route?.path === path && layer.route.methods[method])?.route;

describe('auth router', () => {
  test('the deletion of the account is behind requireAuth, which refuses an account with a temporary password', () => {
    const handlers = routeOf('/account', 'delete').stack.map((layer) => layer.handle);

    expect(handlers).toContain(requireAuth);
    expect(handlers).not.toContain(requireAuthToChangePassword);
    expect(handlers.length).toBeGreaterThanOrEqual(4); // limiter, login, validation, handler
  });

  test.each([
    ['/email', 'put', emailLimiter],
    ['/email/code', 'post', emailLimiter],
    ['/email/verify', 'post', emailVerifyLimiter],
  ])('%s (%s) is behind the login, limited by player, and not open to a temporary password', (path, method, limiter) => {
    const handlers = routeOf(path, method).stack.map((layer) => layer.handle);

    expect(handlers).toContain(requireAuth);
    expect(handlers).toContain(limiter);
    expect(handlers).not.toContain(requireAuthToChangePassword);
    // the login comes first: the limit needs to know the player
    expect(handlers.indexOf(requireAuth)).toBeLessThan(handlers.indexOf(limiter));
  });

  test.each([
    ['/password/forgot', 'post', strictLimiter],
    ['/password/reset', 'post', loginLimiter],
  ])('%s is open without a login (the player has forgotten the password), limited and validated', (path, method, limiter) => {
    const handlers = routeOf(path, method).stack.map((layer) => layer.handle);

    expect(handlers).toContain(limiter);
    expect(handlers).not.toContain(requireAuth);
    expect(handlers).not.toContain(requireAuthToChangePassword);
    expect(handlers.length).toBeGreaterThanOrEqual(3); // limit, validation, handler
  });

  test('the routes with a body validate it', () => {
    for (const [path, method] of [['/email', 'put'], ['/email/verify', 'post']]) {
      expect(routeOf(path, method).stack.length).toBeGreaterThanOrEqual(4); // login, limit, validation, handler
    }
  });

  test('only the change of the password lets in an account that must change it', () => {
    const lettingIn = authRouter.stack
      .filter((layer) => layer.route?.stack.some((s) => s.handle === requireAuthToChangePassword))
      .map((layer) => layer.route.path);

    expect(lettingIn).toEqual(['/password']);
  });
});
