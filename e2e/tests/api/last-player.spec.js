/**
 * The last player left in a game
 *
 * When the other players leave a game in progress, the one who stays wins all the prizes that nobody had won, and the
 * game ends. The leaver loses the entry fee.
 * @tags @api @games
 */

import { test, expect } from '@playwright/test';
import { registerPlayer } from '../helpers/auth.js';

const API_URL = process.env.E2E_API_URL || 'http://localhost:3001';
const FEE = 100;

async function startedGame(request, names) {
  const players = [];
  for (const name of names) {
    const player = await registerPlayer(request, API_URL, `${name}${Date.now()}`);
    await request.post(`${API_URL}/api/players/${player.id}/take-credits`, { headers: player.headers, data: { amount: 1000 } });
    players.push(player);
  }
  const created = await request.post(`${API_URL}/api/games`, { headers: players[0].headers, data: { requiredCredits: FEE, maxPlayers: 5 } });
  const { gameId } = (await created.json()).data;
  for (const player of players) {
    await request.post(`${API_URL}/api/games/${gameId}/join`, { headers: player.headers });
  }
  const started = await request.post(`${API_URL}/api/games/${gameId}/start`, { headers: players[0].headers });
  expect(started.ok()).toBe(true);
  return { players, gameId };
}

const credits = async (request, player) =>
  (await (await request.get(`${API_URL}/api/players/${player.id}`, { headers: player.headers })).json()).data.credits;
const gameOf = async (request, player, gameId) =>
  (await (await request.get(`${API_URL}/api/games/${gameId}`, { headers: player.headers })).json()).data;

test.describe('The last player left in a game @games', () => {
  test('with two players, when one leaves the game ends and the other takes the whole pot', async ({ request }) => {
    const { players: [anna, bruno], gameId } = await startedGame(request, ['LastAnna', 'LastBruno']);
    const pot = FEE * 2;
    const annaBefore = await credits(request, anna);

    const left = await request.post(`${API_URL}/api/games/${gameId}/leave`, { headers: bruno.headers });
    expect(left.ok()).toBe(true);

    expect((await gameOf(request, anna, gameId)).status).toBe('finished');
    expect(await credits(request, anna)).toBe(annaBefore + pot);
    // Bruno paid the fee and takes nothing
    expect(await credits(request, bruno)).toBe(1000 - FEE);
  });

  test('with three players the game goes on until only one is left', async ({ request }) => {
    const { players: [anna, bruno, carlo], gameId } = await startedGame(request, ['TreAnna', 'TreBruno', 'TreCarlo']);

    await request.post(`${API_URL}/api/games/${gameId}/leave`, { headers: carlo.headers });
    expect((await gameOf(request, anna, gameId)).status).toBe('playing');

    await request.post(`${API_URL}/api/games/${gameId}/leave`, { headers: bruno.headers });
    expect((await gameOf(request, anna, gameId)).status).toBe('finished');
  });
});
