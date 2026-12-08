import { condividi } from '../../utils/condividi.utils';

const invito = { titolo: 'ComboCard', testo: 'Giochiamo?', url: 'https://combocard.example/' };

const conShare = (share) => Object.defineProperty(navigator, 'share', { value: share, configurable: true });
const conClipboard = (writeText) => Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });

describe('condividi', () => {
  afterEach(() => {
    delete navigator.share;
    delete navigator.clipboard;
    delete document.execCommand;
  });

  test('hands the text and the link to the sheet of the phone and says it was shared', async () => {
    const share = vi.fn().mockResolvedValue(undefined);
    conShare(share);

    await expect(condividi(invito)).resolves.toBe('condiviso');

    expect(share).toHaveBeenCalledWith({ title: 'ComboCard', text: 'Giochiamo?', url: 'https://combocard.example/' });
  });

  test('a player who closes the sheet without choosing has not failed: it says so and copies nothing', async () => {
    conShare(vi.fn().mockRejectedValue(Object.assign(new Error('closed'), { name: 'AbortError' })));
    const writeText = vi.fn();
    conClipboard(writeText);

    await expect(condividi(invito)).resolves.toBe('annullato');

    expect(writeText).not.toHaveBeenCalled();
  });

  test('where there is no sheet it copies the text and the link, and says it copied', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    conClipboard(writeText);

    await expect(condividi(invito)).resolves.toBe('copiato');

    expect(writeText).toHaveBeenCalledWith('Giochiamo?\nhttps://combocard.example/');
  });

  test('a sheet that fails for another reason falls back to copying', async () => {
    conShare(vi.fn().mockRejectedValue(new Error('not allowed')));
    const writeText = vi.fn().mockResolvedValue(undefined);
    conClipboard(writeText);

    await expect(condividi(invito)).resolves.toBe('copiato');

    expect(writeText).toHaveBeenCalled();
  });

  test('when nothing can copy either it says so', async () => {
    conClipboard(vi.fn().mockRejectedValue(new Error('no')));
    document.execCommand = vi.fn().mockReturnValue(false);

    await expect(condividi(invito)).resolves.toBe('non-copiato');
  });
});
