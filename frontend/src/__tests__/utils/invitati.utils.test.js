import { statoInvitati } from '../../utils/invitati.utils';

const ora = 1_000_000;
const partita = (extra = {}) => ({
  players: [{ id: 'a' }, { id: 'b' }],
  invitati: ['b', 'c', 'd'],
  rigiocaDa: 'vecchia',
  scadenzaInvito: ora + 9 * 60 * 1000 + 20_000,
  ...extra,
});

describe('statoInvitati: how the invitations of a rematch stand, for the lobby', () => {
  test('a game that nobody was invited to has nothing to say', () => {
    expect(statoInvitati({ players: [{ id: 'a' }] }, ora)).toBeNull();
    expect(statoInvitati(null, ora)).toBeNull();
    expect(statoInvitati(partita({ invitati: undefined }), ora)).toBeNull();
  });

  test('says how many gave the rematch up (the server takes them out of the invited: they are not waited for)', () => {
    expect(statoInvitati(partita({ rinunce: 2 }), ora)).toMatchObject({ mancano: 2, rinunce: 2 });
    expect(statoInvitati(partita({ rinunce: undefined }), ora).rinunce).toBe(0);
  });

  test('counts the invited who are not in yet, and the minutes left (rounded up)', () => {
    expect(statoInvitati(partita(), ora)).toEqual({ mancano: 2, entrati: 1, rinunce: 0, scaduto: false, minuti: 10 });
  });

  test('everybody in: nobody is missing', () => {
    const s = statoInvitati(partita({ players: [{ id: 'a' }, { id: 'b' }, { id: 'c' }, { id: 'd' }] }), ora);

    expect(s).toMatchObject({ mancano: 0, entrati: 3 });
  });

  test('when the time has run out the invitation is over, and a minute left is a minute', () => {
    expect(statoInvitati(partita({ scadenzaInvito: ora - 1 }), ora)).toMatchObject({ scaduto: true, minuti: 0 });
    expect(statoInvitati(partita({ scadenzaInvito: ora + 1000 }), ora)).toMatchObject({ scaduto: false, minuti: 1 });
  });

  test('a game saved without the end of the invitation never says it is over', () => {
    expect(statoInvitati(partita({ scadenzaInvito: undefined }), ora)).toMatchObject({ scaduto: false, minuti: null });
  });

  test('a game that has no list of players yet counts nobody as in', () => {
    expect(statoInvitati({ invitati: ['b'], scadenzaInvito: ora + 60_000 }, ora)).toMatchObject({ mancano: 1, entrati: 0 });
  });
});
