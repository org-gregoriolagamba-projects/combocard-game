import { bannerEmailChiuso, chiudiBannerEmail } from '../../utils/bannerEmail';

describe('the e-mail banner a player closed', () => {
  beforeEach(() => window.sessionStorage.clear());

  test('is open until the player closes it, and then it is closed for that player only', () => {
    expect(bannerEmailChiuso('p1')).toBe(false);

    chiudiBannerEmail('p1');

    expect(bannerEmailChiuso('p1')).toBe(true);
    expect(bannerEmailChiuso('p2')).toBe(false);
  });

  test('is kept for the session of the tab, not for good', () => {
    chiudiBannerEmail('p1');

    expect(window.sessionStorage.length).toBe(1);
    expect(window.localStorage.length).toBe(0);
  });

  test('a storage that cannot be read or written means the banner stays open and nothing breaks', () => {
    const leggi = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('bloccato');
    });
    const scrivi = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('bloccato');
    });

    expect(bannerEmailChiuso('p1')).toBe(false);
    expect(() => chiudiBannerEmail('p1')).not.toThrow();

    leggi.mockRestore();
    scrivi.mockRestore();
  });
});
