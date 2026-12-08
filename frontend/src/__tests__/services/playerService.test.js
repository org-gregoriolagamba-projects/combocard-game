import api from '../../services/api';
import * as playerService from '../../services/playerService';

vi.mock('../../services/api', () => ({ default: { post: vi.fn(), get: vi.fn() } }));

describe('playerService.acceptTerms', () => {
  test('sends the version of the texts the app shows', async () => {
    api.post.mockResolvedValue({ data: { success: true, terminiAccettatiIl: '2026-11-22T10:00:00.000Z', terminiVersione: '2026-1' } });

    const result = await playerService.acceptTerms('p1');

    expect(api.post).toHaveBeenCalledWith('/players/p1/accept-terms', { version: '2026-3' });
    expect(result).toEqual({ success: true, terminiAccettatiIl: '2026-11-22T10:00:00.000Z', terminiVersione: '2026-1' });
  });
});

describe('playerService.tutorialVisto', () => {
  test('tells the server that the player saw the tutorial, with no body', async () => {
    api.post.mockResolvedValue({ data: { success: true, tutorialVistoIl: '2026-12-08T10:00:00.000Z' } });

    const result = await playerService.tutorialVisto('p1');

    expect(api.post).toHaveBeenCalledWith('/players/p1/tutorial-seen');
    expect(result).toEqual({ success: true, tutorialVistoIl: '2026-12-08T10:00:00.000Z' });
  });
});
