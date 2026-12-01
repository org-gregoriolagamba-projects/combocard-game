/**
 * Progress Utils Tests
 *
 * The count of a collection is the best, among the combinations that are completely on the sheet
 * (covered or not), of the cards already covered. A combination with a card that is not on the sheet
 * can never be completed, so it does not count. The jolly does not enter the count.
 */

import { calcolaProgresso } from '../../utils/progress.utils';
import { VALORI_IN_ORDINE, SEMI_IN_ORDINE } from '../../utils/mazzo.utils';

const NUM = Object.fromEntries(VALORI_IN_ORDINE.map((v, i) => [v, i + 1]));
const k = (valore, seme) => ({ valore, seme, valoreNum: NUM[valore] });
const MAZZO = SEMI_IN_ORDINE.flatMap((seme) => VALORI_IN_ORDINE.map((valore) => k(valore, seme)));
const chiave = (c) => `${c.valore}|${c.seme}`;

/**
 * A sheet of 25 different cards: `carte` first (the first `coperti` of them covered), then cards of the deck
 * that are not in `senza` (the cards that must not be on the sheet), in the order of the deck.
 */
const foglio = (carte, coperti, senza = []) => {
  const vietate = new Set([...carte, ...senza].map(chiave));
  const altre = MAZZO.filter((c) => !vietate.has(chiave(c)));
  const tutte = [...carte, ...altre].slice(0, 25);
  const cartella = [0, 1, 2, 3, 4].map((r) => tutte.slice(r * 5, r * 5 + 5).map((c) => ({ ...c })));
  const coperte = cartella.map((riga, r) => riga.map((_, c) => r * 5 + c < coperti));
  return { cartella, coperte };
};
const stessoValore = (valore) => SEMI_IN_ORDINE.map((seme) => k(valore, seme));
const tuttoIlSeme = (seme) => VALORI_IN_ORDINE.map((valore) => k(valore, seme));

describe('calcolaProgresso', () => {
  test('should return zeros for null player', () => {
    const result = calcolaProgresso(null, 'tris');

    expect(result.count).toBe(0);
    expect(result.total).toBe(0);
    expect(result.status).toBe('far');
  });

  describe('tris', () => {
    test('two covered of a value with the third on the sheet make 2 of 3, and it is near', () => {
      const player = foglio([k('Asso', 'Spade'), k('Asso', 'Coppe'), k('Asso', 'Denari')], 2);

      const result = calcolaProgresso(player, 'tris');

      expect(result.total).toBe(3);
      expect(result.count).toBe(2);
      expect(result.status).toBe('near');
    });

    test('two covered of a value that has no third card on the sheet cannot be completed: 0 of 3', () => {
      const player = foglio([k('Asso', 'Spade'), k('Asso', 'Coppe')], 2, [k('Asso', 'Denari'), k('Asso', 'Bastoni')]);

      expect(calcolaProgresso(player, 'tris').count).toBe(0);
    });
  });

  describe('sequenza', () => {
    test('three consecutive values make 3 of 4 when the fourth is on the sheet', () => {
      const player = foglio([k('Asso', 'Spade'), k('Due', 'Coppe'), k('Tre', 'Denari'), k('Quattro', 'Bastoni')], 3);

      const result = calcolaProgresso(player, 'sequenza');

      expect(result.total).toBe(4);
      expect(result.count).toBe(3);
    });

    test('a gap counts when the missing value is on the sheet: Asso, Due, Quattro with a Tre make 3 of 4', () => {
      const player = foglio([k('Asso', 'Spade'), k('Due', 'Coppe'), k('Quattro', 'Denari'), k('Tre', 'Bastoni')], 3);

      expect(calcolaProgresso(player, 'sequenza').count).toBe(3);
    });

    test('a window with a value that is nowhere on the sheet is not counted', () => {
      // No Tre of any suit on the sheet: Asso, Due, Quattro cannot become a sequence of Asso..Quattro
      const player = foglio([k('Asso', 'Spade'), k('Due', 'Coppe'), k('Quattro', 'Denari')], 3, stessoValore('Tre'));

      expect(calcolaProgresso(player, 'sequenza').count).toBeLessThan(3);
    });

    test('two values far apart make 1 of 4, not more', () => {
      const player = foglio([k('Asso', 'Spade'), k('Cavallo', 'Coppe')], 2);

      expect(calcolaProgresso(player, 'sequenza').count).toBe(1);
    });
  });

  describe('scopa', () => {
    test('three covered of a suit with five or more of it on the sheet make 3 of 5', () => {
      const player = foglio(
        [k('Asso', 'Spade'), k('Due', 'Spade'), k('Tre', 'Spade'), k('Quattro', 'Coppe'), k('Sei', 'Spade'), k('Sette', 'Spade')],
        4
      );

      const result = calcolaProgresso(player, 'scopa');

      expect(result.total).toBe(5);
      expect(result.count).toBe(3);
    });

    test('a suit with fewer than five cards on the sheet cannot be completed: 0 of 5', () => {
      // Exactly four Spade on the sheet, all covered
      const spade = [k('Asso', 'Spade'), k('Due', 'Spade'), k('Tre', 'Spade'), k('Sei', 'Spade')];
      const player = foglio(spade, 4, tuttoIlSeme('Spade'));

      expect(calcolaProgresso(player, 'scopa').count).toBe(0);
    });
  });

  describe('napola', () => {
    test('a tris and a pair covered make 5 of 5', () => {
      const player = foglio(
        [k('Asso', 'Spade'), k('Asso', 'Coppe'), k('Asso', 'Denari'), k('Due', 'Spade'), k('Due', 'Coppe')],
        5
      );

      const result = calcolaProgresso(player, 'napola');

      expect(result.total).toBe(5);
      expect(result.count).toBe(5);
    });

    test('a tris covered and no other pair covered make 3 of 5, the pair can come from a value on the sheet', () => {
      const player = foglio([k('Asso', 'Spade'), k('Asso', 'Coppe'), k('Asso', 'Denari')], 3);

      expect(calcolaProgresso(player, 'napola').count).toBe(3);
    });

    test('two covered of a value that has no third card on the sheet can only be the pair: 2 of 5', () => {
      const player = foglio([k('Asso', 'Spade'), k('Asso', 'Coppe')], 2, [k('Asso', 'Denari'), k('Asso', 'Bastoni')]);

      expect(calcolaProgresso(player, 'napola').count).toBe(2);
    });
  });

  describe('combocard_reale', () => {
    test('three consecutive of one suit with the fourth on the sheet make 3 of 4, and it is near', () => {
      const player = foglio([k('Asso', 'Spade'), k('Due', 'Spade'), k('Tre', 'Spade'), k('Quattro', 'Spade')], 3);

      const result = calcolaProgresso(player, 'combocard_reale');

      expect(result.total).toBe(4);
      expect(result.count).toBe(3);
      expect(result.status).toBe('near');
    });

    test('the case seen in a game: Due, Tre, Quattro of Spade covered with neither the Asso nor the Cinque of Spade on the sheet make 0 of 4', () => {
      const player = foglio(
        [k('Due', 'Spade'), k('Tre', 'Spade'), k('Quattro', 'Spade')],
        3,
        [k('Asso', 'Spade'), k('Cinque', 'Spade')]
      );

      const result = calcolaProgresso(player, 'combocard_reale');

      expect(result.count).toBe(0);
      expect(result.total - result.count).not.toBe(1);
    });

    test('the same three with only the Cinque of Spade on the sheet make 3 of 4', () => {
      const player = foglio(
        [k('Due', 'Spade'), k('Tre', 'Spade'), k('Quattro', 'Spade'), k('Cinque', 'Spade')],
        3,
        [k('Asso', 'Spade')]
      );

      expect(calcolaProgresso(player, 'combocard_reale').count).toBe(3);
    });

    test('a gap in one suit counts when the missing card is on the sheet: Asso, Due, Quattro and the Tre of Spade make 3 of 4', () => {
      const player = foglio([k('Asso', 'Spade'), k('Due', 'Spade'), k('Quattro', 'Spade'), k('Tre', 'Spade')], 3);

      expect(calcolaProgresso(player, 'combocard_reale').count).toBe(3);
    });

    test('values in mixed suits do not add up: Asso, Due, Quattro of three suits make at most 1 of 4', () => {
      const player = foglio([k('Asso', 'Spade'), k('Due', 'Coppe'), k('Quattro', 'Denari')], 3);

      expect(calcolaProgresso(player, 'combocard_reale').count).toBeLessThanOrEqual(1);
    });
  });
});
