/**
 * Rigioca on the API: what can be checked without finishing a game (which needs the whole deck drawn)
 *
 * The rematch is only for a game that is finished, and its players; the invitations of a player are those of the
 * games that invite them. The rest (the new game, the invitation, the timer) is tested on the controllers.
 * @tags @api @games
 */

import { test, expect } from '@playwright/test';
import { registerPlayer } from '../helpers/auth.js';

const API_URL = process.env.E2E_API_URL || 'http://localhost:3001';

async function startedGame(request) {
  const anna = await registerPlayer(request, API_URL, `RigAnna${Date.now()}`);
  const bruno = await registerPlayer(request, API_URL, `RigBruno${Date.now()}`);
  for (const p of [anna, bruno]) {
    await request.post(`${API_URL}/api/players/${p.id}/take-credits`, { headers: p.headers, data: { amount: 500 } });
  }
  const created = await request.post(`${API_URL}/api/games`, { headers: anna.headers, data: { requiredCredits: 100, maxPlayers: 3 } });
  const { gameId } = (await created.json()).data;
  for (const p of [anna, bruno]) {
    await request.post(`${API_URL}/api/games/${gameId}/join`, { headers: p.headers });
  }
  await request.post(`${API_URL}/api/games/${gameId}/start`, { headers: anna.headers });
  return { anna, bruno, gameId };
}

test.describe('Rigioca @games', () => {
  test('a player with no invitation gets an empty list', async ({ request }) => {
    const { bruno } = await startedGame(request);

    const response = await request.get(`${API_URL}/api/games/rematch-invites`, { headers: bruno.headers });

    expect(response.status()).toBe(200);
    expect((await response.json()).data).toEqual([]);
  });

  test('a game that is still in progress has no rematch', async ({ request }) => {
    const { anna, gameId } = await startedGame(request);

    const response = await request.post(`${API_URL}/api/games/${gameId}/rematch`, { headers: anna.headers });

    expect(response.status()).toBe(400);
  });

  test('a game that does not exist has no rematch', async ({ request }) => {
    const anna = await registerPlayer(request, API_URL, `RigNessuna${Date.now()}`);

    const response = await request.post(`${API_URL}/api/games/inesistente/rematch`, { headers: anna.headers });

    expect(response.status()).toBe(404);
  });

  test('giving up the invitation of a game that is not a rematch, or that does not exist, is "not found"', async ({ request }) => {
    const { bruno, gameId } = await startedGame(request);

    const usuale = await request.post(`${API_URL}/api/games/${gameId}/rematch/decline`, { headers: bruno.headers });
    const inesistente = await request.post(`${API_URL}/api/games/inesistente/rematch/decline`, { headers: bruno.headers });

    expect(usuale.status()).toBe(404);
    expect(inesistente.status()).toBe(404);
  });

  test('with two players, when one leaves the game ends and there is nobody to invite: no rematch', async ({ request }) => {
    const { anna, bruno, gameId } = await startedGame(request);
    await request.post(`${API_URL}/api/games/${gameId}/leave`, { headers: bruno.headers });

    const response = await request.post(`${API_URL}/api/games/${gameId}/rematch`, { headers: anna.headers });

    expect(response.status()).toBe(409);
  });
});
