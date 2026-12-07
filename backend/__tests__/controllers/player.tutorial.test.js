/**
 * The tutorial seen
 *
 * The first time a player sees (or skips) the tutorial it is saved with the player; seeing it again changes nothing. The
 * players of before the feature have not seen it, so they get it at the next access in the hall.
 */

import { jest } from '@jest/globals';
import { tutorialVisto, getPlayer } from '../../src/controllers/player.controller.js';
import { registerPlayer, markTutorialSeen } from '../../src/services/player.service.js';
import { createMemoryStore } from '../../src/db/store.js';

describe('tutorial-seen', () => {
  let gameState;
  let store;
  let anna;
  let errorSpy;

  const call = (handler, playerId) =>
    new Promise((resolve, reject) => {
      const res = {
        status: () => res,
        json: (payload) => {
          resolve(JSON.parse(JSON.stringify(payload.data)));
          return res;
        },
      };
      handler({ params: { playerId }, body: {}, gameState, store, auth: { playerId, role: 'player' } }, res, reject);
    });

  beforeEach(() => {
    jest.useFakeTimers({ now: new Date('2026-12-08T10:00:00Z') });
    gameState = { games: {}, players: {} };
    anna = registerPlayer(gameState, 'Anna');
    store = { ...createMemoryStore(), recordTutorialSeen: jest.fn().mockResolvedValue(undefined) };
    errorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    errorSpy.mockRestore();
    jest.useRealTimers();
  });

  test('a new player has not seen it', async () => {
    const view = await call(getPlayer, anna.id);

    expect(view.tutorialVistoIl).toBeNull();
  });

  test('the first time it is saved with the date, and the player carries it', async () => {
    const result = await call(tutorialVisto, anna.id);

    expect(result).toEqual({ success: true, tutorialVistoIl: '2026-12-08T10:00:00.000Z' });
    expect(store.recordTutorialSeen).toHaveBeenCalledWith(anna.id, '2026-12-08T10:00:00.000Z');
    expect((await call(getPlayer, anna.id)).tutorialVistoIl).toBe('2026-12-08T10:00:00.000Z');
  });

  test('seeing it again changes nothing and saves nothing: only the first time counts', async () => {
    await call(tutorialVisto, anna.id);
    jest.setSystemTime(new Date('2026-12-09T10:00:00Z'));

    const result = await call(tutorialVisto, anna.id);

    expect(result.tutorialVistoIl).toBe('2026-12-08T10:00:00.000Z');
    expect(store.recordTutorialSeen).toHaveBeenCalledTimes(1);
  });

  test('if the saving fails the player has not seen it yet, and the answer is 503', async () => {
    store.recordTutorialSeen.mockRejectedValue(new Error('db'));

    await expect(call(tutorialVisto, anna.id)).rejects.toMatchObject({ statusCode: 503 });

    expect(gameState.players[anna.id].tutorialVistoIl).toBeNull();
  });

  test('an unknown player is a 404', async () => {
    await expect(call(tutorialVisto, 'nessuno')).rejects.toMatchObject({ statusCode: 404 });
  });

  test('the service keeps the first date when it is asked twice (the controller does not even call it again)', () => {
    markTutorialSeen(gameState, anna.id);
    jest.setSystemTime(new Date('2026-12-09T10:00:00Z'));

    const player = markTutorialSeen(gameState, anna.id);

    expect(player.tutorialVistoIl).toBe('2026-12-08T10:00:00.000Z');
  });
});
