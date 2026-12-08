import {
  formattaCodice,
  codiceDaUrl,
  linkInvito,
  testoInvito,
  testoInvitoApp,
  linkApp,
  chiedeInstallazione,
  salvaCodiceInvito,
  leggiCodiceInvito,
  cancellaCodiceInvito,
} from '../../utils/codicePartita';

describe('formattaCodice', () => {
  test.each([
    ['', ''],
    ['a', 'A'],
    ['ab', 'AB'],
    ['ab1', 'AB-1'],
    ['ab123', 'AB-123'],
    ['ab123c', 'AB-123-C'],
    ['ab123cd', 'AB-123-CD'],
    ['AB-123-CD', 'AB-123-CD'],
    ['  ab 123 cd ', 'AB-123-CD'],
    ['ab123cdxyz', 'AB-123-CD'],
    ['ab-12', 'AB-12'],
  ])('%j becomes %j while it is typed', (typed, shown) => {
    expect(formattaCodice(typed)).toBe(shown);
  });

  test('an id of before (36 characters) is left as it is: a link already given keeps working', () => {
    const id = 'b1f6c3a0-7e1d-4c2e-9a53-0d6f5e3c7a11';

    expect(formattaCodice(id)).toBe(id);
  });
});

describe('the code in a link', () => {
  test('is read from ?codice=, in any form, and is null when it is not a code', () => {
    expect(codiceDaUrl('?codice=ab123cd')).toBe('AB-123-CD');
    expect(codiceDaUrl('?x=1&codice=AB-123-CD')).toBe('AB-123-CD');
    expect(codiceDaUrl('?codice=hello')).toBeNull();
    expect(codiceDaUrl('?altro=AB-123-CD')).toBeNull();
    expect(codiceDaUrl('')).toBeNull();
    expect(codiceDaUrl(undefined)).toBeNull();
  });

  test('the link of an invitation points to the site with the code', () => {
    expect(linkInvito('AB-123-CD', 'https://combocard.it')).toBe('https://combocard.it/?codice=AB-123-CD');
  });

  test('the text of an invitation has the code, to be read aloud or typed', () => {
    expect(testoInvito('AB-123-CD')).toBe('Entra nella mia partita su ComboCard: AB-123-CD');
  });
});

describe('the code that is waiting for the login', () => {
  beforeEach(() => window.sessionStorage.clear());

  test('is kept, read, and forgotten', () => {
    expect(leggiCodiceInvito()).toBeNull();

    salvaCodiceInvito('AB-123-CD');
    expect(leggiCodiceInvito()).toBe('AB-123-CD');

    cancellaCodiceInvito();
    expect(leggiCodiceInvito()).toBeNull();
  });

  test('a storage that fails is not a failure: nothing is kept and nothing is read', () => {
    const broken = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    const reading = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });

    expect(() => salvaCodiceInvito('AB-123-CD')).not.toThrow();
    expect(leggiCodiceInvito()).toBeNull();
    expect(() => cancellaCodiceInvito()).not.toThrow();

    broken.mockRestore();
    reading.mockRestore();
  });
});

describe('the invitation to the app', () => {
  test('the link opens the site on "Info e contatti", where the app is installed, with nothing else added (no tracking, no name)', () => {
    expect(linkApp('https://combocard.example')).toBe('https://combocard.example/?installa=1');
  });

  test.each([
    ['?installa=1', true],
    ['?installa', true],
    ['?codice=AB-123-CD&installa=1', true],
    ['', false],
    ['?codice=AB-123-CD', false],
    [undefined, false],
  ])('the link of the invitation is recognised: %s', (ricerca, atteso) => {
    expect(chiedeInstallazione(ricerca)).toBe(atteso);
  });

  test('the text invites to download the app (not to a game) and says how: open the link and add it to the Home screen; the credits are play money; no name, no prize, no money', () => {
    const testo = testoInvitoApp();

    expect(testo).toMatch(/^Scarica ComboCard/);
    expect(testo).toMatch(/schermata Home/);
    expect(testo).not.toMatch(/partita/i);
    expect(testo).toMatch(/crediti di gioco/);
    expect(testo).toMatch(/senza valore reale/);
    expect(testo).not.toMatch(/€|euro|premi|bonus|vinci|regal/i);
  });
});
