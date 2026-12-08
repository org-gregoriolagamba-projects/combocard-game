/**
 * Validation Schema and Middleware Tests
 */

import { jest } from '@jest/globals';
import { validate } from '../../src/middleware/validation.middleware.js';
import {
  registerSchema,
  setEmailSchema,
  verifyEmailSchema,
  forgotPasswordSchema,
  supportReportSchema,
  resetPasswordSchema,
  acceptTermsSchema,
  adminAnnouncementSchema,
  adminMaintenanceSchema,
  loginSchema,
  takeCreditsSchema,
  createGameSchema,
  claimCollectionSchema,
  useJollySchema,
  startJollySchema,
  adminAdjustCreditsSchema,
  adminAuditQuerySchema,
  adminCancelGameSchema,
  adminUserActionSchema,
  changePasswordSchema,
  deleteAccountSchema,
  adminListGamesQuerySchema,
  adminListUsersQuerySchema,
  adminUpdateUserSchema,
  adminUpdateSettingsSchema,
} from '../../src/validation/schemas.js';

const isValid = (schema, body) => !schema.validate(body).error;

describe('registerSchema', () => {
  const password = 'long enough';
  const email = 'anna@example.com';
  const terms = { acceptTerms: true, termsVersion: '2026-2', confirmAdult: true };

  test('trims the username', () => {
    expect(registerSchema.validate({ username: '  Anna ', password, email, ...terms }).value.username).toBe('Anna');
  });

  test.each(['Anna', 'Maria Rossi', 'anna_99', 'José.M-1', '日本語'])('accepts the username %j', (username) => {
    expect(isValid(registerSchema, { username, password, email, ...terms })).toBe(true);
  });

  test('needs an e-mail, trims it and turns it into lower case', () => {
    const body = { username: 'Anna', password, ...terms };
    expect(isValid(registerSchema, body)).toBe(false);
    expect(registerSchema.validate({ ...body, email: '  Anna.Rossi@Example.COM ' }).value.email).toBe('anna.rossi@example.com');
  });

  test.each(['anna', 'anna@', '@example.com', 'anna@example', 'anna rossi@example.com', 'anna@example..com', 5, '', `${'a'.repeat(250)}@example.com`])(
    'rejects the e-mail %j',
    (bad) => {
      expect(isValid(registerSchema, { username: 'Anna', password, email: bad, ...terms })).toBe(false);
    },
  );

  test.each([
    ['without confirmAdult', { username: 'Anna', password, email, acceptTerms: true, termsVersion: '2026-2' }],
    ['with confirmAdult false', { username: 'Anna', password, email, acceptTerms: true, termsVersion: '2026-2', confirmAdult: false }],
    ['with confirmAdult as text', { username: 'Anna', password, email, acceptTerms: true, termsVersion: '2026-2', confirmAdult: 'true' }],
  ])('rejects a registration %s: the player must declare to be an adult', (_label, body) => {
    expect(isValid(registerSchema, body)).toBe(false);
  });

  test.each([
    ['without acceptTerms', { username: 'Anna', password, email, termsVersion: '2026-2' }],
    ['with acceptTerms false', { username: 'Anna', password, email, acceptTerms: false, termsVersion: '2026-2' }],
    ['with a termsVersion that is not the current one', { username: 'Anna', password, email, acceptTerms: true, termsVersion: '2025-1' }],
    ['without termsVersion', { username: 'Anna', password, email, acceptTerms: true }],
  ])('rejects a registration %s', (_label, body) => {
    expect(isValid(registerSchema, body)).toBe(false);
  });

  test.each([
    [{ password }],
    [{ username: 'ab', password }],
    [{ username: '   ', password }],
    [{ username: 5, password }],
    [{ username: 'x'.repeat(31), password }],
    [{ username: '<script>', password }],
    [{ username: '-anna', password }],
    [{ username: 'Anna' }],
    [{ username: 'Anna', password: 'short' }],
    [{ username: 'Anna', password: 'x'.repeat(129) }],
    [{ username: 'Anna', password: 12345678 }],
  ])('rejects %j', (body) => {
    expect(isValid(registerSchema, body)).toBe(false);
  });
});

describe('setEmailSchema', () => {
  test('needs the e-mail and the password, and trims and lowers the e-mail', () => {
    expect(setEmailSchema.validate({ email: ' New@Example.com ', password: 'x' }).value).toEqual({ email: 'new@example.com', password: 'x' });
    expect(isValid(setEmailSchema, { email: 'new@example.com' })).toBe(false);
    expect(isValid(setEmailSchema, { password: 'x' })).toBe(false);
    expect(isValid(setEmailSchema, { email: 'not an address', password: 'x' })).toBe(false);
  });
});

describe('verifyEmailSchema', () => {
  test.each(['123456', '000000', '012345'])('accepts the code %j', (code) => {
    expect(isValid(verifyEmailSchema, { code })).toBe(true);
  });

  test.each(['12345', '1234567', '12345a', ' 123456', '123 456', '', 123456, null])('rejects the code %j', (code) => {
    expect(isValid(verifyEmailSchema, { code })).toBe(false);
  });

  test('needs the code', () => {
    expect(isValid(verifyEmailSchema, {})).toBe(false);
  });

  test('the message of a malformed code does not repeat what was typed', () => {
    const { error } = verifyEmailSchema.validate({ code: '12 3456' });

    expect(error.message).not.toContain('12 3456');
    expect(error.message).toMatch(/6 digits/);
  });
});

describe('forgotPasswordSchema', () => {
  test('needs an e-mail, trims it and turns it into lower case', () => {
    expect(forgotPasswordSchema.validate({ email: ' Anna@Example.COM ' }).value).toEqual({ email: 'anna@example.com' });
    expect(isValid(forgotPasswordSchema, {})).toBe(false);
    expect(isValid(forgotPasswordSchema, { email: 'not an address' })).toBe(false);
  });

  test('does not take anything else', () => {
    expect(forgotPasswordSchema.validate({ email: 'a@example.com', playerId: 'p1' }, { stripUnknown: true }).value).toEqual({ email: 'a@example.com' });
  });
});

describe('resetPasswordSchema', () => {
  const valid = { email: 'anna@example.com', code: '123456', newPassword: 'long enough' };

  test('accepts the address, the 6 digits and a password of 8 to 128 characters', () => {
    expect(isValid(resetPasswordSchema, valid)).toBe(true);
    expect(isValid(resetPasswordSchema, { ...valid, newPassword: 'x'.repeat(128) })).toBe(true);
  });

  test.each([
    ['without the address', { code: '123456', newPassword: 'long enough' }],
    ['with a wrong address', { ...valid, email: 'anna' }],
    ['without the code', { email: valid.email, newPassword: 'long enough' }],
    ['with a code of 5 digits', { ...valid, code: '12345' }],
    ['with a code that is not digits', { ...valid, code: 'abcdef' }],
    ['without the password', { email: valid.email, code: '123456' }],
    ['with a password that is too short', { ...valid, newPassword: 'short' }],
    ['with a password that is too long', { ...valid, newPassword: 'x'.repeat(129) }],
  ])('rejects a request %s', (_label, body) => {
    expect(isValid(resetPasswordSchema, body)).toBe(false);
  });

  test('the message of a bad code or password does not repeat what was typed', () => {
    const { error } = resetPasswordSchema.validate({ ...valid, code: '12 3456' }, { abortEarly: false });

    expect(error.message).not.toContain('12 3456');
  });
});

describe('adminAnnouncementSchema', () => {
  const valid = { message: 'Alle 22 manutenzione', severity: 'info' };

  test('accepts a message with a severity, with and without a window', () => {
    expect(isValid(adminAnnouncementSchema, valid)).toBe(true);
    expect(isValid(adminAnnouncementSchema, { ...valid, severity: 'importante', startsAt: '2026-12-01T10:00:00Z', endsAt: '2026-12-01T12:00:00Z' })).toBe(true);
    expect(isValid(adminAnnouncementSchema, { ...valid, endsAt: '2026-12-01T12:00:00Z' })).toBe(true);
    expect(isValid(adminAnnouncementSchema, { ...valid, startsAt: '2026-12-01T10:00:00Z' })).toBe(true);
  });

  test('trims the message: it is text', () => {
    expect(adminAnnouncementSchema.validate({ ...valid, message: '  ciao  ' }).value.message).toBe('ciao');
  });

  test('keeps the markup as it is, it is never interpreted', () => {
    expect(adminAnnouncementSchema.validate({ ...valid, message: '<b>x</b>' }).value.message).toBe('<b>x</b>');
  });

  test.each([
    ['no message', { severity: 'info' }],
    ['an empty message', { message: '   ', severity: 'info' }],
    ['a message of 281 characters', { message: 'x'.repeat(281), severity: 'info' }],
    ['no severity', { message: 'ciao' }],
    ['a severity that does not exist', { message: 'ciao', severity: 'x' }],
    ['an end before the start', { message: 'ciao', severity: 'info', startsAt: '2026-12-01T12:00:00Z', endsAt: '2026-12-01T10:00:00Z' }],
    ['an end equal to the start', { message: 'ciao', severity: 'info', startsAt: '2026-12-01T12:00:00Z', endsAt: '2026-12-01T12:00:00Z' }],
    ['a date that is not a date', { message: 'ciao', severity: 'info', startsAt: 'domani' }],
  ])('rejects %s', (_label, body) => {
    expect(isValid(adminAnnouncementSchema, body)).toBe(false);
  });

  test('accepts a message of exactly 280 characters', () => {
    expect(isValid(adminAnnouncementSchema, { message: 'x'.repeat(280), severity: 'info' })).toBe(true);
  });
});

describe('adminMaintenanceSchema', () => {
  test('accepts off, and on with a message', () => {
    expect(isValid(adminMaintenanceSchema, { active: false })).toBe(true);
    expect(isValid(adminMaintenanceSchema, { active: true, message: 'Torno presto' })).toBe(true);
    expect(isValid(adminMaintenanceSchema, { active: true, message: 'Torno presto', endsAt: '2026-12-01T22:00:00Z' })).toBe(true);
  });

  test.each([
    ['on without a message', { active: true }],
    ['on with an empty message', { active: true, message: '  ' }],
    ['active as a string', { active: 'true', message: 'x' }],
    ['no active', { message: 'x' }],
    ['a message of 281 characters', { active: true, message: 'x'.repeat(281) }],
    ['an end that is not a date', { active: true, message: 'x', endsAt: 'dopo cena' }],
  ])('rejects %s', (_label, body) => {
    expect(isValid(adminMaintenanceSchema, body)).toBe(false);
  });
});

describe('acceptTermsSchema', () => {
  test('accepts a version', () => {
    expect(isValid(acceptTermsSchema, { version: '2026-2' })).toBe(true);
  });

  test.each([[{}], [{ version: 5 }], [{ version: '' }], [{ version: 'x'.repeat(33) }]])('rejects %j', (body) => {
    expect(isValid(acceptTermsSchema, body)).toBe(false);
  });
});

describe('loginSchema', () => {
  test('does not apply the password rules of the registration', () => {
    expect(isValid(loginSchema, { username: 'a', password: 'x' })).toBe(true);
  });

  test.each([[{}], [{ username: 'Anna' }], [{ password: 'x' }], [{ username: 'Anna', password: 'x'.repeat(129) }]])(
    'rejects %j',
    (body) => {
      expect(isValid(loginSchema, body)).toBe(false);
    },
  );
});

describe('takeCreditsSchema', () => {
  test('accepts a positive integer', () => {
    expect(isValid(takeCreditsSchema, { amount: 100 })).toBe(true);
  });

  test.each([[{}], [{ amount: 0 }], [{ amount: -5 }], [{ amount: 1.5 }], [{ amount: '5' }]])('rejects %j', (body) => {
    expect(isValid(takeCreditsSchema, body)).toBe(false);
  });
});

describe('createGameSchema', () => {
  test('accepts what the frontend sends, inside the absolute limits (the current ones are checked by the controller)', () => {
    expect(isValid(createGameSchema, { requiredCredits: 1, isPrivate: false, maxPlayers: 10 })).toBe(true);
  });

  test('has no required field', () => {
    expect(isValid(createGameSchema, {})).toBe(true);
  });

  test('the rhythm is one of the three, or absent', () => {
    for (const ritmo of ['tranquillo', 'normale', 'veloce']) {
      expect(isValid(createGameSchema, { ritmo })).toBe(true);
    }
    expect(isValid(createGameSchema, { ritmo: 'lentissimo' })).toBe(false);
    expect(isValid(createGameSchema, { ritmo: 5 })).toBe(false);
  });

  test('removes a player sent in the body', () => {
    const { value } = createGameSchema.validate({ playerId: 'p1' }, { stripUnknown: true });
    expect(value).toEqual({});
  });

  test.each([
    [{ requiredCredits: -1 }],
    [{ requiredCredits: 0 }],
    [{ requiredCredits: 10001 }],
    [{ maxPlayers: 21 }],
    [{ requiredCredits: '100' }],
    [{ requiredCredits: 1.5 }],
    [{ maxPlayers: 1 }],
    [{ isPrivate: 'true' }],
  ])('rejects %j', (body) => {
    expect(isValid(createGameSchema, body)).toBe(false);
  });
});

describe('claimCollectionSchema', () => {
  test.each(['tris', 'sequenza', 'scopa', 'napola', 'combocard_reale'])('accepts %s', (tipo) => {
    expect(isValid(claimCollectionSchema, { tipo })).toBe(true);
  });

  test.each(['xxx', '__proto__', 'constructor', ''])('rejects tipo %j', (tipo) => {
    expect(isValid(claimCollectionSchema, { tipo })).toBe(false);
  });
});

describe('useJollySchema', () => {
  const base = { tipo: 'tris', row: 0, col: 4 };

  test('accepts a position inside the grid', () => {
    expect(isValid(useJollySchema, base)).toBe(true);
  });

  test.each([
    [{ row: 5 }],
    [{ col: -1 }],
    [{ row: 1.5 }],
    [{ row: '0' }],
    [{ tipo: 'xxx' }],
  ])('rejects %j', (override) => {
    expect(isValid(useJollySchema, { ...base, ...override })).toBe(false);
  });
});

describe('startJollySchema', () => {
  test('accepts a collection type', () => {
    expect(isValid(startJollySchema, { tipo: 'napola' })).toBe(true);
  });

  test.each([[{}], [{ tipo: 'xxx' }], [{ tipo: 3 }]])('rejects %j', (body) => {
    expect(isValid(startJollySchema, body)).toBe(false);
  });
});

describe('validate middleware', () => {
  test('replaces the body with the validated value, without unknown fields', () => {
    const req = { body: { username: ' Anna ', password: 'long enough', email: ' Anna@Example.com ', acceptTerms: true, termsVersion: '2026-2', confirmAdult: true, admin: true } };
    const next = jest.fn();

    validate(registerSchema)(req, {}, next);

    expect(req.body).toEqual({ username: 'Anna', password: 'long enough', email: 'anna@example.com', acceptTerms: true, termsVersion: '2026-2', confirmAdult: true });
    expect(next).toHaveBeenCalledWith();
  });

  test('passes a 400 error to next for an invalid body', () => {
    const next = jest.fn();

    validate(takeCreditsSchema)({ body: { amount: 'x' } }, {}, next);

    expect(next.mock.calls[0][0]).toMatchObject({ statusCode: 400 });
  });
});

describe('admin schemas', () => {
  describe('adminListUsersQuerySchema', () => {
    test('takes the defaults, and reads numbers from the text of a query string', () => {
      expect(adminListUsersQuerySchema.validate({}).value).toEqual({ page: 1, limit: 20 });
      expect(adminListUsersQuerySchema.validate({ page: '3', limit: '50', q: ' an ', role: 'admin' }).value)
        .toEqual({ page: 3, limit: 50, q: 'an', role: 'admin' });
    });

    test.each([
      ['a page of zero', { page: '0' }],
      ['a limit over 100', { limit: '101' }],
      ['a role that does not exist', { role: 'root' }],
      ['a page that is not a number', { page: 'x' }],
      ['a search longer than 30 characters', { q: 'a'.repeat(31) }],
    ])('rejects %s', (_name, query) => {
      expect(adminListUsersQuerySchema.validate(query).error).toBeDefined();
    });
  });

  describe('adminUpdateUserSchema', () => {
    test('takes a username or a role, one at a time', () => {
      expect(adminUpdateUserSchema.validate({ username: ' Anna Rossi ' }).value).toEqual({ username: 'Anna Rossi' });
      expect(adminUpdateUserSchema.validate({ role: 'admin' }).value).toEqual({ role: 'admin' });
    });

    test.each([
      ['nothing', {}],
      ['both at once', { username: 'Anna', role: 'admin' }],
      ['a role that does not exist', { role: 'root' }],
      ['a username that is too short', { username: 'ab' }],
      ['a username with forbidden characters', { username: 'anna<script>' }],
    ])('rejects %s', (_name, body) => {
      expect(adminUpdateUserSchema.validate(body).error).toBeDefined();
    });

    test('drops what it does not know, so nothing else can be changed', () => {
      expect(adminUpdateUserSchema.validate({ role: 'admin', credits: 99999 }, { stripUnknown: true }).value)
        .toEqual({ role: 'admin' });
    });
  });

  describe('adminAdjustCreditsSchema', () => {
    test('takes an amount with its sign and a reason', () => {
      expect(adminAdjustCreditsSchema.validate({ amount: -40, reason: ' correzione ' }).value)
        .toEqual({ amount: -40, reason: 'correzione' });
    });

    test.each([
      ['no reason', { amount: 10 }],
      ['an empty reason', { amount: 10, reason: '   ' }],
      ['a reason that is too long', { amount: 10, reason: 'x'.repeat(201) }],
      ['an amount of zero', { amount: 0, reason: 'x' }],
      ['an amount that is not a whole number', { amount: 1.5, reason: 'x' }],
      ['an amount as text', { amount: '10', reason: 'x' }],
      ['an amount over one million', { amount: 1000001, reason: 'x' }],
      ['an amount under minus one million', { amount: -1000001, reason: 'x' }],
    ])('rejects %s', (_name, body) => {
      expect(adminAdjustCreditsSchema.validate(body).error).toBeDefined();
    });
  });

  describe('adminAuditQuerySchema', () => {
    test('takes the defaults and a target', () => {
      expect(adminAuditQuerySchema.validate({}).value).toEqual({ page: 1, limit: 20 });
      expect(adminAuditQuerySchema.validate({ targetId: 'abc', page: '2' }).value).toEqual({ targetId: 'abc', page: 2, limit: 20 });
    });

    test('rejects a limit over 100', () => {
      expect(adminAuditQuerySchema.validate({ limit: '500' }).error).toBeDefined();
    });
  });
  describe('adminListGamesQuerySchema', () => {
    test('takes the defaults, a status and the page', () => {
      expect(adminListGamesQuerySchema.validate({}).value).toEqual({ page: 1, limit: 20 });
      expect(adminListGamesQuerySchema.validate({ status: 'playing', page: '2' }).value).toEqual({ status: 'playing', page: 2, limit: 20 });
    });

    test.each([['finished'], ['cancelled'], ['x']])('rejects the status %s', (status) => {
      expect(adminListGamesQuerySchema.validate({ status }).error).toBeDefined();
    });
  });

  describe('adminCancelGameSchema', () => {
    test('takes a reason, trimmed', () => {
      expect(adminCancelGameSchema.validate({ reason: ' bloccata ' }).value).toEqual({ reason: 'bloccata' });
    });

    test.each([
      ['no reason', {}],
      ['an empty reason', { reason: '  ' }],
      ['a reason that is too long', { reason: 'x'.repeat(201) }],
    ])('rejects %s', (_name, body) => {
      expect(adminCancelGameSchema.validate(body).error).toBeDefined();
    });
  });

  describe('adminUserActionSchema', () => {
    test('takes a reason, trimmed', () => {
      expect(adminUserActionSchema.validate({ reason: ' abuso ' }).value).toEqual({ reason: 'abuso' });
    });

    test.each([
      ['no reason', {}],
      ['an empty reason', { reason: '  ' }],
      ['a reason that is too long', { reason: 'x'.repeat(201) }],
      ['a field that is not allowed', { reason: 'x', playerId: 'p2' }],
    ])('rejects %s', (_name, body) => {
      expect(adminUserActionSchema.validate(body).error).toBeDefined();
    });
  });

  describe('changePasswordSchema', () => {
    test('takes the current and the new password', () => {
      expect(isValid(changePasswordSchema, { currentPassword: 'temporary-1', newPassword: 'long enough' })).toBe(true);
    });

    test.each([
      ['no current password', { newPassword: 'long enough' }],
      ['no new password', { currentPassword: 'x' }],
      ['a new password that is too short', { currentPassword: 'x', newPassword: 'short' }],
      ['a new password that is too long', { currentPassword: 'x', newPassword: 'x'.repeat(129) }],
      ['a field that is not allowed', { currentPassword: 'x', newPassword: 'long enough', playerId: 'p2' }],
    ])('rejects %s', (_name, body) => {
      expect(changePasswordSchema.validate(body).error).toBeDefined();
    });
  });

  describe('deleteAccountSchema', () => {
    test('takes the password', () => {
      expect(isValid(deleteAccountSchema, { password: 'whatever it is' })).toBe(true);
    });

    test.each([
      ['no password', {}],
      ['a password that is too long', { password: 'x'.repeat(129) }],
      ['a field that is not allowed', { password: 'x', playerId: 'p2' }],
    ])('rejects %s', (_name, body) => {
      expect(deleteAccountSchema.validate(body).error).toBeDefined();
    });
  });
});

describe('adminUpdateSettingsSchema', () => {
  const body = (overrides = {}) => ({ values: { drawCooldownSeconds: 12 }, reason: 'più tempo', ...overrides });

  test('accepts some keys with a reason, and all six at once', () => {
    expect(isValid(adminUpdateSettingsSchema, body())).toBe(true);
    expect(isValid(adminUpdateSettingsSchema, body({
      values: { minPlayers: 2, maxPlayers: 20, requiredCredits: 10000, jollyHoldSeconds: 10, jollyMaxDeclarations: 1, drawCooldownSeconds: 30 },
    }))).toBe(true);
  });

  test.each([
    ['no values', { values: undefined }],
    ['empty values', { values: {} }],
    ['an unknown key', { values: { cheat: 1 } }],
    ['a string, not converted', { values: { requiredCredits: '150' } }],
    ['a decimal', { values: { requiredCredits: 150.5 } }],
    ['a value below the interval', { values: { drawCooldownSeconds: 2 } }],
    ['a value above the interval', { values: { drawCooldownSeconds: 31 } }],
    ['no reason', { reason: undefined }],
    ['an empty reason', { reason: '   ' }],
    ['a reason that is too long', { reason: 'x'.repeat(201) }],
  ])('refuses %s', (_name, overrides) => {
    expect(isValid(adminUpdateSettingsSchema, body(overrides))).toBe(false);
  });

  test('an unknown key next to a valid one is refused by the middleware, not dropped in silence', () => {
    // The middleware strips unknown fields: here a typo would otherwise vanish while the rest is changed
    const next = jest.fn();
    const req = { body: { values: { drawCooldownSecond: 12, minPlayers: 3 }, reason: 'x' } };

    validate(adminUpdateSettingsSchema)(req, {}, next);

    expect(next.mock.calls[0][0]).toMatchObject({ statusCode: 400, message: expect.stringContaining('drawCooldownSecond') });
  });

  test('the message of a value outside its interval names the key', () => {
    const { error } = adminUpdateSettingsSchema.validate(body({ values: { drawCooldownSeconds: 31 } }));

    expect(error.message).toContain('drawCooldownSeconds');
  });
});

describe('joinByCodeSchema', () => {
  let schema;
  beforeAll(async () => {
    ({ joinByCodeSchema: schema } = await import('../../src/validation/schemas.js'));
  });

  test('takes a code of text, trimmed, and refuses a missing one or one that is not text', () => {
    expect(schema.validate({ code: ' AB-123-CD ' }).value).toEqual({ code: 'AB-123-CD' });
    expect(schema.validate({}).error).toBeDefined();
    expect(schema.validate({ code: { $ne: 1 } }).error).toBeDefined();
    expect(schema.validate({ code: 12345 }).error).toBeDefined();
    expect(schema.validate({ code: 'x'.repeat(65) }).error).toBeDefined();
  });
});

describe('supportReportSchema', () => {
  test('takes the text of the diagnostics, trimmed', () => {
    expect(supportReportSchema.validate({ diagnostica: '  Diagnostica ComboCard  ' }).value).toEqual({ diagnostica: 'Diagnostica ComboCard' });
  });

  test.each([[{}], [{ diagnostica: '' }], [{ diagnostica: '   ' }], [{ diagnostica: 5 }], [{ diagnostica: 'a'.repeat(4001) }]])('refuses %j', (body) => {
    expect(isValid(supportReportSchema, body)).toBe(false);
  });

  test('accepts the longest text', () => {
    expect(isValid(supportReportSchema, { diagnostica: 'a'.repeat(4000) })).toBe(true);
  });
});
