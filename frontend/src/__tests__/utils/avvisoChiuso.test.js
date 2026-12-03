import { idChiuso, chiudiAvviso } from '../../utils/avvisoChiuso';

describe('the announcement the player closed', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    window.localStorage.clear();
  });

  test('nothing closed yet: 0', () => {
    expect(idChiuso()).toBe(0);
  });

  test('closing remembers the id of the announcement', () => {
    chiudiAvviso(3);

    expect(idChiuso()).toBe(3);
  });

  test('what is stored and is not a number counts as nothing closed', () => {
    window.localStorage.setItem('combocard.avviso-chiuso', 'abc');

    expect(idChiuso()).toBe(0);
  });

  test('without the storage nothing breaks: reading gives 0 and closing does not throw', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('blocked'); });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('blocked'); });

    expect(idChiuso()).toBe(0);
    expect(() => chiudiAvviso(3)).not.toThrow();
  });
});
