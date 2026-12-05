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
  // In the game the `gettoni` of a player are the credits the player has in it: they start from the balance when the game
  // starts, they are not only the prizes (game.controller.js: gamePlayer.gettoni = player.credits)
  test('names the collections the player obtained, in the order of the game, and the credits the player has now', () => {
    const game = finita({ players: [giocatore('anna'), giocatore('bruno', { gettoni: 450, collezioni: ['scopa', 'tris'] })] });

    expect(riepilogoFine(game, 'bruno')).toEqual({
      ottenute: ['Tris', 'Scopa'],
      ora: 450,
      reale: null,
    });
  });

  test('a player with no collection has none listed, and the credits now are the ones of the game, not a prize', () => {
    const game = finita({ players: [giocatore('bruno', { gettoni: 470 }), giocatore('anna')] });

    expect(riepilogoFine(game, 'bruno')).toMatchObject({ ottenute: [], ora: 470 });
  });

  test('who completed Combocard Reale: the player, or the names of the others', () => {
    const game = finita({ collezioni: { combocard_reale: { vinto: true, vincitore: ['anna', 'carlo'] } } });

    expect(riepilogoFine(game, 'bruno').reale).toEqual({ io: false, nomi: ['ANNA', 'CARLO'] });
    expect(riepilogoFine(game, 'anna').reale).toEqual({ io: true, nomi: ['ANNA', 'CARLO'] });
  });

  test('a game nobody closed (the others left) has no Combocard Reale, and a winner who is no longer in the list has no name', () => {
    expect(riepilogoFine(finita({ collezioni: { combocard_reale: { vinto: false } } }), 'bruno').reale).toBeNull();
    expect(riepilogoFine(finita({ collezioni: { combocard_reale: { vinto: true, vincitore: ['uscito'] } } }), 'bruno').reale).toBeNull();
  });

  test('without credits or collections in the data everything counts as none', () => {
    const game = { status: 'finished', players: [{ id: 'bruno', name: 'Bruno' }] };

    expect(riepilogoFine(game, 'bruno')).toEqual({ ottenute: [], ora: 0, reale: null });
  });

  test('a player who is not in the game (it left, or the list changed under the screen) has no summary: null, not an error', () => {
    expect(riepilogoFine(finita(), 'dario')).toBeNull();
  });
});
