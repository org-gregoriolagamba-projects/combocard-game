import api, { refreshSession, setAccessToken } from '../../services/api';
import * as authService from '../../services/authService';

vi.mock('../../services/api', () => ({
  default: { post: vi.fn() },
  refreshSession: vi.fn(),
  setAccessToken: vi.fn(),
}));

const player = { id: 'p1', name: 'Anna', credits: 10, currentGameId: null };

describe('authService: the role of whoever is logged in', () => {
  test('login and register give back the session as the server sent it, role included', async () => {
    api.post.mockResolvedValue({ data: { accessToken: 't', player, role: 'admin' } });

    await expect(authService.login('Anna', 'pw')).resolves.toEqual({ accessToken: 't', player, role: 'admin' });
    await expect(authService.register('Anna', 'pw')).resolves.toMatchObject({ role: 'admin' });
    expect(setAccessToken).toHaveBeenCalledWith('t');
  });

  test('register sends the acceptance of the terms, with the version of the texts the app shows', async () => {
    api.post.mockResolvedValue({ data: { accessToken: 't', player, role: 'player' } });

    await authService.register('Anna', 'password1', 'anna@example.com');

    expect(api.post).toHaveBeenCalledWith('/auth/register', {
      username: 'Anna',
      password: 'password1',
      email: 'anna@example.com',
      confirmAdult: true,
      acceptTerms: true,
      termsVersion: '2026-2',
    });
  });

  test('restoreSession brings the e-mail of the session, or null', async () => {
    refreshSession.mockResolvedValue({ accessToken: 't', player, role: 'player', email: { address: 'anna@example.com', verified: true } });
    await expect(authService.restoreSession()).resolves.toMatchObject({ email: { address: 'anna@example.com', verified: true } });

    refreshSession.mockResolvedValue({ accessToken: 't', player, role: 'player' });
    await expect(authService.restoreSession()).resolves.toMatchObject({ email: null });
  });

  test('restoreSession gives the player with the role in it', async () => {
    refreshSession.mockResolvedValue({ accessToken: 't', player, role: 'admin' });

    await expect(authService.restoreSession()).resolves.toEqual({ ...player, role: 'admin', mustChangePassword: false, email: null });
  });

  test('a session without a role is a player', async () => {
    refreshSession.mockResolvedValue({ accessToken: 't', player });

    await expect(authService.restoreSession()).resolves.toMatchObject({ role: 'player' });
  });

  test('restoreSession says when the password must be changed', async () => {
    refreshSession.mockResolvedValue({ accessToken: 't', player, role: 'player', mustChangePassword: true });

    await expect(authService.restoreSession()).resolves.toMatchObject({ mustChangePassword: true });
  });

  test('changePassword sends both passwords, keeps the new token and gives the new session', async () => {
    api.post.mockResolvedValue({ data: { accessToken: 't2', player, role: 'player', mustChangePassword: false } });

    await expect(authService.changePassword('temporary', 'my new password')).resolves.toMatchObject({ accessToken: 't2' });

    expect(api.post).toHaveBeenCalledWith('/auth/password', { currentPassword: 'temporary', newPassword: 'my new password' });
    expect(setAccessToken).toHaveBeenCalledWith('t2');
  });

  test('deleteAccount sends the password with the delete and forgets the token', async () => {
    api.delete = vi.fn().mockResolvedValue({ data: { playerId: 'p1', credits: 0 } });

    await expect(authService.deleteAccount('la mia password')).resolves.toEqual({ playerId: 'p1', credits: 0 });

    expect(api.delete).toHaveBeenCalledWith('/auth/account', { password: 'la mia password' });
    expect(setAccessToken).toHaveBeenLastCalledWith(null);
  });

  test('without a session there is nobody', async () => {
    refreshSession.mockResolvedValue(null);

    await expect(authService.restoreSession()).resolves.toBeNull();
  });
});

describe('authService: the e-mail', () => {
  const email = { address: 'anna@example.com', verified: false, codeSent: true };

  test('setEmail sends the address and the password, and gives the e-mail back', async () => {
    api.put = vi.fn().mockResolvedValue({ data: { email } });

    await expect(authService.setEmail('anna@example.com', 'pw')).resolves.toEqual(email);

    expect(api.put).toHaveBeenCalledWith('/auth/email', { email: 'anna@example.com', password: 'pw' });
  });

  test('requestEmailCode asks for another code and gives the e-mail back', async () => {
    api.post.mockResolvedValue({ data: { email } });

    await expect(authService.requestEmailCode()).resolves.toEqual(email);

    expect(api.post).toHaveBeenCalledWith('/auth/email/code');
  });

  test('verifyEmail sends the code and gives the e-mail back', async () => {
    api.post.mockResolvedValue({ data: { email: { address: 'anna@example.com', verified: true } } });

    await expect(authService.verifyEmail('123456')).resolves.toEqual({ address: 'anna@example.com', verified: true });

    expect(api.post).toHaveBeenCalledWith('/auth/email/verify', { code: '123456' });
  });
});

describe('authService: the recovery of the password', () => {
  test('forgotPassword sends the address to ask for the code', async () => {
    api.post.mockResolvedValue({ status: 'success' });

    await authService.forgotPassword('anna@example.com');

    expect(api.post).toHaveBeenCalledWith('/auth/password/forgot', { email: 'anna@example.com' });
  });

  test('resetPassword sends the address, the code and the new password, and keeps no token', async () => {
    api.post.mockResolvedValue({ data: { recovered: true } });
    setAccessToken.mockClear();

    await expect(authService.resetPassword({ email: 'anna@example.com', code: '123456', newPassword: 'long enough' })).resolves.toBeUndefined();

    expect(api.post).toHaveBeenCalledWith('/auth/password/reset', { email: 'anna@example.com', code: '123456', newPassword: 'long enough' });
    // Nobody is logged in by a recovery: the sessions are over and the player logs in with the new password
    expect(setAccessToken).not.toHaveBeenCalled();
  });
});
