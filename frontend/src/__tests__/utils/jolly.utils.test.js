import { anteprimaJolly, carteConJolly, statoJolly } from '../../utils/jolly.utils';

const c = (valore, seme, valoreNum) => ({ valore, seme, valoreNum });
const NUM = { Asso: 1, Due: 2, Tre: 3, Quattro: 4, Cinque: 5, Sei: 6, Sette: 7, Fante: 8, Cavallo: 9, Re: 10 };
const k = (valore, seme) => c(valore, seme, NUM[valore]);

// A small sheet: the rows have different lengths, which the functions do not care about
const sheet = (carte, coperti) => ({
  cartella: [carte],
  coperte: [carte.map((x) => coperti.includes(`${x.valore}|${x.seme}`))],
});

describe('anteprimaJolly: what the jolly turns a card into', () => {
  test('tris: two covered cards of the same value, the jolly takes that value and keeps its suit', () => {
    const { cartella, coperte } = sheet(
      [k('Sei', 'Spade'), k('Sei', 'Coppe'), k('Asso', 'Denari')],
      ['Sei|Spade', 'Sei|Coppe']
    );

    expect(anteprimaJolly(cartella, coperte, 0, 2, 'tris')).toEqual({ valore: 'Sei', seme: 'Denari' });
  });

  test('tris: not possible when the card it would become is already in the sheet', () => {
    const { cartella, coperte } = sheet(
      [k('Sei', 'Spade'), k('Sei', 'Coppe'), k('Sei', 'Denari'), k('Asso', 'Denari')],
      ['Sei|Spade', 'Sei|Coppe']
    );

    expect(anteprimaJolly(cartella, coperte, 0, 3, 'tris')).toBeNull();
  });

  test('tris: not possible with only one covered card of a value', () => {
    const { cartella, coperte } = sheet([k('Sei', 'Spade'), k('Asso', 'Denari')], ['Sei|Spade']);

    expect(anteprimaJolly(cartella, coperte, 0, 1, 'tris')).toBeNull();
  });

  test('sequenza: three of four consecutive values covered, the jolly becomes the missing one in its suit', () => {
    const { cartella, coperte } = sheet(
      [k('Due', 'Spade'), k('Tre', 'Coppe'), k('Cinque', 'Denari'), k('Re', 'Bastoni')],
      ['Due|Spade', 'Tre|Coppe', 'Cinque|Denari']
    );

    expect(anteprimaJolly(cartella, coperte, 0, 3, 'sequenza')).toEqual({ valore: 'Quattro', seme: 'Bastoni' });
  });

  test('scopa: four covered cards of one suit, the jolly keeps its value and takes the suit', () => {
    const { cartella, coperte } = sheet(
      [k('Asso', 'Spade'), k('Tre', 'Spade'), k('Cinque', 'Spade'), k('Sette', 'Spade'), k('Re', 'Coppe')],
      ['Asso|Spade', 'Tre|Spade', 'Cinque|Spade', 'Sette|Spade']
    );

    expect(anteprimaJolly(cartella, coperte, 0, 4, 'scopa')).toEqual({ valore: 'Re', seme: 'Spade' });
  });

  test('napola: a tris and a single, the single becomes a pair', () => {
    const { cartella, coperte } = sheet(
      [k('Sei', 'Spade'), k('Sei', 'Coppe'), k('Sei', 'Denari'), k('Re', 'Spade'), k('Asso', 'Bastoni')],
      ['Sei|Spade', 'Sei|Coppe', 'Sei|Denari', 'Re|Spade']
    );

    expect(anteprimaJolly(cartella, coperte, 0, 4, 'napola')).toEqual({ valore: 'Re', seme: 'Bastoni' });
  });

  test('napola: two pairs, one becomes a tris', () => {
    const { cartella, coperte } = sheet(
      [k('Sei', 'Spade'), k('Sei', 'Coppe'), k('Re', 'Spade'), k('Re', 'Coppe'), k('Asso', 'Bastoni')],
      ['Sei|Spade', 'Sei|Coppe', 'Re|Spade', 'Re|Coppe']
    );

    expect(anteprimaJolly(cartella, coperte, 0, 4, 'napola')).not.toBeNull();
  });

  test('combocard reale: the jolly is never offered for the collection that ends the game', () => {
    const { cartella, coperte } = sheet(
      [k('Due', 'Spade'), k('Tre', 'Spade'), k('Cinque', 'Spade'), k('Re', 'Coppe')],
      ['Due|Spade', 'Tre|Spade', 'Cinque|Spade']
    );

    expect(anteprimaJolly(cartella, coperte, 0, 3, 'combocard_reale')).toBeNull();
    expect(carteConJolly(cartella, coperte, 'combocard_reale')).toEqual([]);
  });

  test('another collection: not offered when the card it becomes would also end the game', () => {
    // Asso of Denari and of Coppe covered: the tris wants an Asso of Spade, and with Due, Tre, Quattro of Spade that is a Combocard Reale
    const { cartella, coperte } = sheet(
      [k('Due', 'Spade'), k('Tre', 'Spade'), k('Quattro', 'Spade'), k('Asso', 'Denari'), k('Asso', 'Coppe'), k('Re', 'Spade')],
      ['Due|Spade', 'Tre|Spade', 'Quattro|Spade', 'Asso|Denari', 'Asso|Coppe']
    );

    expect(anteprimaJolly(cartella, coperte, 0, 5, 'tris')).toBeNull();
    expect(carteConJolly(cartella, coperte, 'tris')).toEqual([]);
  });

  test('another collection: offered when the card it becomes does not end the game', () => {
    const { cartella, coperte } = sheet(
      [k('Sei', 'Spade'), k('Sei', 'Coppe'), k('Asso', 'Denari')],
      ['Sei|Spade', 'Sei|Coppe']
    );

    expect(anteprimaJolly(cartella, coperte, 0, 2, 'tris')).toEqual({ valore: 'Sei', seme: 'Denari' });
  });

  test('nothing is possible when the collection is more than one card away', () => {
    const { cartella, coperte } = sheet([k('Sei', 'Spade'), k('Asso', 'Coppe')], []);

    expect(anteprimaJolly(cartella, coperte, 0, 1, 'tris')).toBeNull();
  });
});

describe('anteprimaJolly: never the card the jolly already is', () => {
  test('sequenza: the uncovered Quattro of Spade cannot become the Quattro of Spade', () => {
    const { cartella, coperte } = sheet(
      [k('Due', 'Spade'), k('Tre', 'Coppe'), k('Cinque', 'Denari'), k('Quattro', 'Spade')],
      ['Due|Spade', 'Tre|Coppe', 'Cinque|Denari']
    );

    expect(anteprimaJolly(cartella, coperte, 0, 3, 'sequenza')).toBeNull();
  });

  test('tris: the Sei of Denari cannot become the Sei of Denari', () => {
    const { cartella, coperte } = sheet(
      [k('Sei', 'Spade'), k('Sei', 'Coppe'), k('Sei', 'Denari')],
      ['Sei|Spade', 'Sei|Coppe']
    );

    expect(anteprimaJolly(cartella, coperte, 0, 2, 'tris')).toBeNull();
  });

  test('scopa: a card of the suit with four covered cannot become itself', () => {
    const { cartella, coperte } = sheet(
      [k('Asso', 'Spade'), k('Due', 'Spade'), k('Tre', 'Spade'), k('Quattro', 'Spade'), k('Cinque', 'Spade')],
      ['Asso|Spade', 'Due|Spade', 'Tre|Spade', 'Quattro|Spade']
    );

    expect(anteprimaJolly(cartella, coperte, 0, 4, 'scopa')).toBeNull();
  });

  test('carteConJolly does not offer such a card', () => {
    const { cartella, coperte } = sheet(
      [k('Due', 'Spade'), k('Tre', 'Coppe'), k('Cinque', 'Denari'), k('Quattro', 'Spade')],
      ['Due|Spade', 'Tre|Coppe', 'Cinque|Denari']
    );

    expect(carteConJolly(cartella, coperte, 'sequenza')).toEqual([]);
  });
});

describe('carteConJolly: which uncovered cards could be turned', () => {
  test('lists each uncovered card with what it would become, and never a covered one', () => {
    const { cartella, coperte } = sheet(
      [k('Sei', 'Spade'), k('Sei', 'Coppe'), k('Asso', 'Denari'), k('Re', 'Bastoni')],
      ['Sei|Spade', 'Sei|Coppe']
    );

    const risultato = carteConJolly(cartella, coperte, 'tris');

    expect(risultato.map((x) => [x.row, x.col])).toEqual([[0, 2], [0, 3]]);
    expect(risultato[0].conversione).toEqual({ valore: 'Sei', seme: 'Denari' });
  });

  test('is empty when the collection is too far', () => {
    const { cartella, coperte } = sheet([k('Sei', 'Spade'), k('Asso', 'Coppe')], []);

    expect(carteConJolly(cartella, coperte, 'tris')).toEqual([]);
  });
});

describe('statoJolly: what the Jolly can do on a collection', () => {
  const base = {
    tipo: 'tris',
    ottenuta: false,
    currentPlayer: { jollyUsato: false },
    isGameFinished: false,
    offline: false,
    jollyBloccatoDa: null,
    jollyPossibili: { tris: 1 },
  };

  test('where it can work: "ok"', () => {
    expect(statoJolly(base)).toBe('ok');
  });

  test('there is no Jolly at all (null) once it is used, on a collection that is obtained, at the end of the game, and on the one that ends the game', () => {
    expect(statoJolly({ ...base, currentPlayer: { jollyUsato: true } })).toBeNull();
    expect(statoJolly({ ...base, ottenuta: true })).toBeNull();
    expect(statoJolly({ ...base, isGameFinished: true })).toBeNull();
    expect(statoJolly({ ...base, tipo: 'combocard_reale' })).toBeNull();
  });

  test('it waits, and says why: no connection, somebody else is choosing, or more than one card is missing', () => {
    expect(statoJolly({ ...base, offline: true })).toBe('offline');
    expect(statoJolly({ ...base, jollyBloccatoDa: 'Anna' })).toBe('bloccato');
    expect(statoJolly({ ...base, jollyPossibili: { tris: 0 } })).toBe('nonSubito');
  });

  test('offline comes before the others, and somebody choosing before the cards that are missing', () => {
    expect(statoJolly({ ...base, offline: true, jollyBloccatoDa: 'Anna', jollyPossibili: { tris: 0 } })).toBe('offline');
    expect(statoJolly({ ...base, jollyBloccatoDa: 'Anna', jollyPossibili: { tris: 0 } })).toBe('bloccato');
  });

  test('without the list of what is possible nothing is held back for the cards that are missing', () => {
    expect(statoJolly({ ...base, jollyPossibili: null })).toBe('ok');
  });

  test('a player that is not there yet has no Jolly', () => {
    expect(statoJolly({ ...base, currentPlayer: null })).toBeNull();
  });
});
