/**
 * Mail Configuration Tests
 *
 * The provider of the mail is chosen with MAIL_PROVIDER. A server in production does not start with a
 * provider that would lose the messages (console) or show the codes to anyone (memory) by mistake.
 */

import { loadMailConfig, assertMailConfig } from '../../src/config/mail.js';

const RESEND = { MAIL_PROVIDER: 'resend', RESEND_API_KEY: 're_key', MAIL_FROM: 'ComboCard <no-reply@combocard.it>' };

describe('SUPPORT_EMAIL: where the reports of a problem go', () => {
  test('is read, and by default there is none: the reports are off', () => {
    expect(loadMailConfig({ SUPPORT_EMAIL: 'support@combocard.it' }, 'development').supportEmail).toBe('support@combocard.it');
    expect(loadMailConfig({}, 'development').supportEmail).toBe('');
    expect(loadMailConfig({}, 'production').supportEmail).toBe('');
  });

  test('is not needed to start, in production either; but if it is set it must be an address', () => {
    expect(() => assertMailConfig(loadMailConfig({ ...RESEND }, 'production'), 'production')).not.toThrow();
    expect(() => assertMailConfig(loadMailConfig({ ...RESEND, SUPPORT_EMAIL: 'support@combocard.it' }, 'production'), 'production')).not.toThrow();
    for (const sbagliato of ['support', 'support@', '@combocard.it', 'a b@combocard.it', 'support@combocard.it, altro@x.it']) {
      expect(() => assertMailConfig(loadMailConfig({ SUPPORT_EMAIL: sbagliato }, 'development'), 'development')).toThrow(/SUPPORT_EMAIL/);
    }
  });
});

describe('loadMailConfig', () => {
  test('outside production the defaults are the console, 10 minutes, 5 tries and 60 seconds', () => {
    expect(loadMailConfig({}, 'development')).toMatchObject({
      provider: 'console',
      codeTtlMinutes: 10,
      codeMaxAttempts: 5,
      codeResendSeconds: 60,
      codeMaxPerAddress: 3,
    });
  });

  test('in production there is no default provider', () => {
    expect(loadMailConfig({}, 'production').provider).toBeNull();
  });

  test('reads the values of the environment', () => {
    expect(
      loadMailConfig({ ...RESEND, EMAIL_CODE_TTL_MINUTES: '15', EMAIL_CODE_MAX_ATTEMPTS: '3', EMAIL_CODE_RESEND_SECONDS: '90' }, 'production'),
    ).toMatchObject({
      provider: 'resend',
      resendApiKey: 're_key',
      from: 'ComboCard <no-reply@combocard.it>',
      codeTtlMinutes: 15,
      codeMaxAttempts: 3,
      codeResendSeconds: 90,
    });
  });
});

describe('assertMailConfig', () => {
  const check = (env, nodeEnv = 'production') => () => assertMailConfig(loadMailConfig(env, nodeEnv), nodeEnv);

  test('production without MAIL_PROVIDER does not start', () => {
    expect(check({})).toThrow(/MAIL_PROVIDER/);
  });

  test('resend needs the key and the sender', () => {
    expect(check(RESEND)).not.toThrow();
    expect(check({ ...RESEND, RESEND_API_KEY: '' })).toThrow(/RESEND_API_KEY/);
    expect(check({ ...RESEND, MAIL_FROM: '' })).toThrow(/MAIL_FROM/);
  });

  test('the console in production needs MAIL_ALLOW_CONSOLE=true', () => {
    expect(check({ MAIL_PROVIDER: 'console' })).toThrow(/MAIL_ALLOW_CONSOLE/);
    expect(check({ MAIL_PROVIDER: 'console', MAIL_ALLOW_CONSOLE: 'true' })).not.toThrow();
  });

  test('the memory in production needs MAIL_ALLOW_MEMORY=true', () => {
    expect(check({ MAIL_PROVIDER: 'memory' })).toThrow(/MAIL_ALLOW_MEMORY/);
    expect(check({ MAIL_PROVIDER: 'memory', MAIL_ALLOW_MEMORY: 'true' })).not.toThrow();
  });

  test('a provider that does not exist is refused everywhere', () => {
    expect(check({ MAIL_PROVIDER: 'carrier-pigeon' }, 'development')).toThrow(/MAIL_PROVIDER/);
    expect(check({ MAIL_PROVIDER: 'carrier-pigeon' })).toThrow(/MAIL_PROVIDER/);
  });

  test('outside production the console, the memory and resend are all fine', () => {
    expect(check({}, 'development')).not.toThrow();
    expect(check({ MAIL_PROVIDER: 'memory' }, 'test')).not.toThrow();
  });
});
