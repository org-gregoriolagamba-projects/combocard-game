import api from '../../services/api';
import { createGame, rematchGame, getRematchInvites } from '../../services/gameService';

vi.mock('../../services/api', () => ({ default: { get: vi.fn(), post: vi.fn() } }));

describe('gameService: createGame', () => {
  beforeEach(() => api.post.mockReset());

  test('sends what the creator chose, the rhythm included', async () => {
    api.post.mockResolvedValue({ data: { gameId: 'g1' } });

    await createGame({ requiredCredits: 100, isPrivate: false, maxPlayers: 4, soundsEnabled: true, estrazione: 'tutti', ritmo: 'tranquillo' });

    expect(api.post).toHaveBeenCalledWith('/games', {
      requiredCredits: 100,
      isPrivate: false,
      maxPlayers: 4,
      soundsEnabled: true,
      estrazione: 'tutti',
      ritmo: 'tranquillo',
    });
  });
});

describe('gameService: Rigioca', () => {
  beforeEach(() => {
    api.get.mockReset();
    api.post.mockReset();
  });

  test('rematchGame asks the server for a new game from a finished one, and gives the answer', async () => {
    api.post.mockResolvedValue({ data: { gameId: 'nuova', game: { id: 'nuova' } } });

    const result = await rematchGame('vecchia');

    expect(api.post).toHaveBeenCalledWith('/games/vecchia/rematch');
    expect(result).toEqual({ gameId: 'nuova', game: { id: 'nuova' } });
  });

  test('getRematchInvites reads the invitations of the player', async () => {
    api.get.mockResolvedValue({ data: [{ gameId: 'nuova', creatore: 'Anna', scadenzaIn: 600000 }] });

    const result = await getRematchInvites();

    expect(api.get).toHaveBeenCalledWith('/games/rematch-invites');
    expect(result).toEqual([{ gameId: 'nuova', creatore: 'Anna', scadenzaIn: 600000 }]);
  });
});
