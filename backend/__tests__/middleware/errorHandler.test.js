/**
 * Error handler: the seconds to wait
 *
 * An error that carries `retryAfter` (a request that came too soon) tells the client in the body and in
 * the Retry-After header.
 */

import { errorHandler } from '../../src/middleware/errorHandler.js';
import { AppError } from '../../src/utils/AppError.js';

const respond = (err) => {
  const res = {
    headers: {},
    set: (name, value) => {
      res.headers[name] = value;
      return res;
    },
    status: (code) => {
      res.code = code;
      return res;
    },
    json: (body) => {
      res.body = body;
      return res;
    },
  };
  errorHandler(err, {}, res, () => {});
  return res;
};

describe('errorHandler', () => {
  test('an error with retryAfter sends it in the body and in the Retry-After header', () => {
    const res = respond(Object.assign(new AppError('Wait 5 seconds before drawing', 429), { retryAfter: 5 }));

    expect(res.code).toBe(429);
    expect(res.headers['Retry-After']).toBe('5');
    expect(res.body).toMatchObject({ message: 'Wait 5 seconds before drawing', retryAfter: 5 });
  });

  test('an error without it sends neither', () => {
    const res = respond(new AppError('Game not found', 404));

    expect(res.headers['Retry-After']).toBeUndefined();
    expect(res.body).not.toHaveProperty('retryAfter');
  });

  test('an error with a code sends it in the body', () => {
    const res = respond(Object.assign(new AppError('You must accept the terms of use first', 403), { code: 'TERMS_REQUIRED' }));

    expect(res.code).toBe(403);
    expect(res.body).toMatchObject({ message: 'You must accept the terms of use first', code: 'TERMS_REQUIRED' });
  });

  test('an error with fields sends them in the body, and one without has none', () => {
    const withFields = new AppError('"email" must be a valid email', 400);
    withFields.fields = [{ field: 'email', type: 'string.email' }];

    expect(respond(withFields).body.fields).toEqual([{ field: 'email', type: 'string.email' }]);
    expect(respond(new AppError('Not found', 404)).body).not.toHaveProperty('fields');
  });

  test('an error without a code has none in the body', () => {
    expect(respond(new AppError('Game not found', 404)).body).not.toHaveProperty('code');
  });
});
