import { puoRigiocare, riepilogoFine } from '../../utils/finePartita.utils';

const giocatore = (id, extra = {}) => ({ id, name: id.toUpperCase(), gettoni: 0, collezioni: [], ...extra });
const finita = (extra = {}) => ({
  status: 'finished',
  players: [giocatore('anna'), giocatore('bruno'), giocatore('carlo')],
  collezioni: {},
  ...extra,
});

describe('puoRigiocare', () => {
  test('a player of a finished game with at least one other player can play again', () => {
    expect(puoRigiocare(finita(), 'bruno')).toBe(true);
  });

  test('not while the game is in progress, not for who was not in it, not alone', () => {
    expect(puoRigiocare(finita({ status: 'playing' }), 'bruno')).toBe(false);
    expect(puoRigiocare(finita(), 'dario')).toBe(false);
    expect(puoRigiocare(finita({ players: [giocatore('bruno')] }), 'bruno')).toBe(false);
  });

  test('no game, no rematch', () => {
    expect(puoRigiocare(null, 'bruno')).toBe(false);
    expect(puoRigiocare(undefined, 'bruno')).toBe(false);
  });
});

describe('riepilogoFine', () => {
  test('names the collections the player obtained, in the order of the game, and the credits obtained', () => {
    const game = finita({ players: [giocatore('anna'), giocatore('bruno', { gettoni: 150, collezioni: ['scopa', 'tris'] })] });

    expect(riepilogoFine(game, 'bruno', 450)).toEqual({
      ottenute: ['Tris', 'Scopa'],
      crediti: 150,
      ora: 450,
      reale: null,
    });
  });

  test('a player with no collection has none listed, and the credits that came from the prizes nobody had obtained still count', () => {
    const game = finita({ players: [giocatore('bruno', { gettoni: 40 }), giocatore('anna')] });

    expect(riepilogoFine(game, 'bruno', 300)).toMatchObject({ ottenute: [], crediti: 40, ora: 300 });
  });

  test('who completed Combocard Reale: the player, or the names of the others', () => {
    const game = finita({ collezioni: { combocard_reale: { vinto: true, vincitore: ['anna', 'carlo'] } } });

    expect(riepilogoFine(game, 'bruno', 0).reale).toEqual({ io: false, nomi: ['ANNA', 'CARLO'] });
    expect(riepilogoFine(game, 'anna', 0).reale).toEqual({ io: true, nomi: ['ANNA', 'CARLO'] });
  });

  test('a game nobody closed (the others left) has no Combocard Reale, and a winner who is no longer in the list has no name', () => {
    expect(riepilogoFine(finita({ collezioni: { combocard_reale: { vinto: false } } }), 'bruno', 0).reale).toBeNull();
    expect(riepilogoFine(finita({ collezioni: { combocard_reale: { vinto: true, vincitore: ['uscito'] } } }), 'bruno', 0).reale).toBeNull();
  });

  test('without credits or collections in the data everything counts as none', () => {
    const game = { status: 'finished', players: [{ id: 'bruno', name: 'Bruno' }] };

    expect(riepilogoFine(game, 'bruno', undefined)).toEqual({ ottenute: [], crediti: 0, ora: 0, reale: null });
  });
});
