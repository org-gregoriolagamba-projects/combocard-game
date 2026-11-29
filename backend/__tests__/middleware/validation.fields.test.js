/**
 * Validation: which field is wrong
 *
 * A refused body answers 400 with the `message` of always and a `fields` list: one { field, type } for each
 * field that failed (`type` is the rule that was broken, such as string.email), so that a form can show
 * the problem under the right field. The messages of Joi are not repeated in the list.
 */

import express from 'express';
import { validate } from '../../src/middleware/validation.middleware.js';
import { errorHandler } from '../../src/middleware/errorHandler.js';
import { registerSchema, loginSchema } from '../../src/validation/schemas.js';
import { TERMS_VERSION } from '../../src/config/legale.js';

describe('validate: the fields that failed', () => {
  let server;
  let base;

  beforeAll(async () => {
    const app = express();
    app.use(express.json());
    app.post('/register', validate(registerSchema), (req, res) => res.json({ ok: true }));
    app.post('/login', validate(loginSchema), (req, res) => res.json({ ok: true }));
    app.use(errorHandler);
    await new Promise((resolve) => {
      server = app.listen(0, '127.0.0.1', resolve);
    });
    base = `http://127.0.0.1:${server.address().port}`;
  });

  afterAll(() => new Promise((resolve) => server.close(resolve)));

  const post = async (path, body) => {
    const response = await fetch(`${base}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    return { status: response.status, body: await response.json() };
  };

  const valid = {
    username: 'Anna',
    password: 'password123',
    email: 'anna@example.com',
    confirmAdult: true,
    acceptTerms: true,
    termsVersion: TERMS_VERSION,
  };

  test('an e-mail that the server refuses is named, with the rule that failed', async () => {
    const { status, body } = await post('/register', { ...valid, email: 'prova@example.test' });

    expect(status).toBe(400);
    expect(body.fields).toEqual([{ field: 'email', type: 'string.email' }]);
    expect(body.message).toContain('"email" must be a valid email');
  });

  test('every field that failed is listed, not only the first', async () => {
    const { body } = await post('/register', { ...valid, username: 'A', password: 'short', email: 'nope' });

    expect(body.fields).toEqual(
      expect.arrayContaining([
        { field: 'username', type: 'string.min' },
        { field: 'password', type: 'string.min' },
        { field: 'email', type: 'string.email' },
      ]),
    );
    expect(body.fields).toHaveLength(3);
  });

  test('a missing field and a username with symbols are told apart by the type', async () => {
    const missing = await post('/register', { ...valid, email: undefined });
    const symbols = await post('/register', { ...valid, username: 'Anna!!' });

    expect(missing.body.fields).toEqual([{ field: 'email', type: 'any.required' }]);
    expect(symbols.body.fields).toEqual([{ field: 'username', type: 'string.pattern.base' }]);
  });

  test('the declarations that are not made name their field', async () => {
    const { body } = await post('/register', { ...valid, confirmAdult: false, acceptTerms: false });

    expect(body.fields).toEqual(
      expect.arrayContaining([
        { field: 'confirmAdult', type: 'any.only' },
        { field: 'acceptTerms', type: 'any.only' },
      ]),
    );
  });

  test('the list has no message of Joi and no value that was sent', async () => {
    const { body } = await post('/register', { ...valid, password: 'x', email: 'secret-address' });

    for (const entry of body.fields) {
      expect(Object.keys(entry).sort()).toEqual(['field', 'type']);
    }
    expect(JSON.stringify(body.fields)).not.toContain('secret-address');
  });

  test('a valid body passes, and a login with an empty field names it', async () => {
    expect((await post('/register', valid)).status).toBe(200);

    const { status, body } = await post('/login', { username: '', password: 'x' });
    expect(status).toBe(400);
    expect(body.fields).toEqual([{ field: 'username', type: 'string.empty' }]);
  });
});
