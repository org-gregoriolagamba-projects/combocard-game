import { NOMI_RITMO, descrizioneRitmo, durata } from '../../utils/ritmo.utils';

describe('the rhythm of a game, in words', () => {
  test('the names', () => {
    expect(NOMI_RITMO).toEqual({ tranquillo: 'Tranquillo', normale: 'Normale', veloce: 'Veloce' });
  });

  test('a time is said in seconds, or in minutes when it is whole minutes', () => {
    expect(durata(8)).toBe('8 secondi');
    expect(durata(45)).toBe('45 secondi');
    expect(durata(60)).toBe('1 minuto');
    expect(durata(120)).toBe('2 minuti');
    expect(durata(90)).toBe('90 secondi');
    expect(durata(1)).toBe('1 secondo');
  });

  test('with the turns: the wait, the limit of the turn and the cards', () => {
    expect(descrizioneRitmo({ attesaSeconds: 15, turnoSeconds: 120, cartellini: false }, { conTurni: true })).toBe(
      'una carta ogni 15 secondi, turno di 2 minuti, senza cartellini',
    );
    expect(descrizioneRitmo({ attesaSeconds: 8, turnoSeconds: 60, cartellini: true }, { conTurni: true })).toBe(
      'una carta ogni 8 secondi, turno di 1 minuto, con i cartellini',
    );
  });

  test('when only the creator draws there is no turn and no card: only the wait', () => {
    expect(descrizioneRitmo({ attesaSeconds: 5, turnoSeconds: 45, cartellini: true }, { conTurni: false })).toBe('una carta ogni 5 secondi');
  });
});
