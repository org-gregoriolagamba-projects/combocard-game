/**
 * The rhythm of a game on the API: Tranquillo, Normale or Veloce, chosen when it is created
 *
 * The game keeps its own wait between the cards and its own limit of the turn; the settings tell the three rhythms with the
 * numbers of the moment; a rhythm that does not exist is refused. The behaviour of the timers is tested on the controllers.
 * @tags @api @games
 */

import { test, expect } from '@playwright/test';
import { registerPlayer } from '../helpers/auth.js';

const API_URL = process.env.E2E_API_URL || 'http://localhost:3001';

const nuovaPartita = async (request, name, data) => {
  const player = await registerPlayer(request, API_URL, `${name}${Date.now()}`);
  await request.post(`${API_URL}/api/players/${player.id}/take-credits`, { headers: player.headers, data: { amount: 500 } });
  const response = await request.post(`${API_URL}/api/games`, { headers: player.headers, data: { requiredCredits: 100, maxPlayers: 3, estrazione: 'tutti', ...data } });
  return { player, response };
};

test.describe('The rhythm of a game @games', () => {
  test('the settings tell the three rhythms', async ({ request }) => {
    const player = await registerPlayer(request, API_URL, `RitSet${Date.now()}`);

    const response = await request.get(`${API_URL}/api/settings`, { headers: player.headers });

    expect(response.status()).toBe(200);
    const { ritmi, values } = (await response.json()).data;
    expect(ritmi.tranquillo).toEqual({ attesaSeconds: 15, turnoSeconds: 120, cartellini: false });
    expect(ritmi.veloce).toEqual({ attesaSeconds: 5, turnoSeconds: 45, cartellini: true });
    expect(ritmi.normale).toMatchObject({ attesaSeconds: values.drawCooldownSeconds, cartellini: true });
  });

  test('a game made with no choice is Normale', async ({ request }) => {
    const { player, response } = await nuovaPartita(request, 'RitNorm', {});

    expect(response.status()).toBe(201);
    const { gameId, game } = (await response.json()).data;
    expect(game.ritmo).toBe('normale');
    expect(game.cartellini).toBe(true);
    const letta = await request.get(`${API_URL}/api/games/${gameId}`, { headers: player.headers });
    const corpo = (await letta.json()).data;
    expect((corpo.game ?? corpo).ritmo).toBe('normale');
  });

  test('Tranquillo: its own wait and limit, and no cards; the game is in the list of the hall with its rhythm', async ({ request }) => {
    const { player, response } = await nuovaPartita(request, 'RitTran', { ritmo: 'tranquillo', isPrivate: false });

    expect(response.status()).toBe(201);
    const { gameId, game } = (await response.json()).data;
    expect(game).toMatchObject({ ritmo: 'tranquillo', cartellini: false, settings: { drawCooldownSeconds: 15, drawTurnSeconds: 120 } });
    const lobby = await request.get(`${API_URL}/api/games/lobby`, { headers: player.headers });
    expect((await lobby.json()).data.find((l) => l.id === gameId)).toMatchObject({ ritmo: 'tranquillo' });
  });

  test('Veloce: 5 seconds of wait and 45 of limit', async ({ request }) => {
    const { response } = await nuovaPartita(request, 'RitVel', { ritmo: 'veloce' });

    expect(response.status()).toBe(201);
    expect((await response.json()).data.game.settings).toMatchObject({ drawCooldownSeconds: 5, drawTurnSeconds: 45 });
  });

  test('a rhythm that does not exist is refused', async ({ request }) => {
    const { response } = await nuovaPartita(request, 'RitErr', { ritmo: 'lentissimo' });

    expect(response.status()).toBe(400);
  });
});
