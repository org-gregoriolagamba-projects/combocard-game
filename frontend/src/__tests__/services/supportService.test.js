import api from '../../services/api';
import { inviaSegnalazione } from '../../services/supportService';

vi.mock('../../services/api', () => ({ default: { post: vi.fn() } }));

describe('supportService', () => {
  beforeEach(() => {
    api.post.mockReset();
  });

  test('inviaSegnalazione sends the text of the diagnostics, and only that (the player is the one of the token)', async () => {
    api.post.mockResolvedValue({ data: { success: true } });

    const risposta = await inviaSegnalazione('Diagnostica ComboCard');

    expect(api.post).toHaveBeenCalledWith('/support/report', { diagnostica: 'Diagnostica ComboCard' });
    expect(risposta).toEqual({ success: true });
  });

  test('a refusal of the server reaches who asked', async () => {
    api.post.mockImplementation(async () => {
      throw new Error('Report not sent, please try again later');
    });

    await expect(inviaSegnalazione('x')).rejects.toThrow('try again later');
  });
});
