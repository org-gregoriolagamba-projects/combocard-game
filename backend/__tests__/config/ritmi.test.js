/**
 * The rhythm of a game: Tranquillo, Normale or Veloce, chosen by who creates it
 */

import { RITMI, RITMO_PREDEFINITO, NOMI_RITMI, impostazioniDelRitmo, conCartellini, ritmiPerLeImpostazioni } from '../../src/config/ritmi.js';

describe('the rhythms', () => {
  const base = { drawCooldownSeconds: 8, drawTurnSeconds: 60 };

  test('there are three, and the usual one is Normale', () => {
    expect(NOMI_RITMI).toEqual(['tranquillo', 'normale', 'veloce']);
    expect(RITMO_PREDEFINITO).toBe('normale');
  });

  test('Tranquillo waits 15 seconds, gives 2 minutes to the turn and has no cards; Veloce waits 5 and gives 45 seconds', () => {
    expect(RITMI.tranquillo).toEqual({ attesaSeconds: 15, turnoSeconds: 120, cartellini: false });
    expect(RITMI.veloce).toEqual({ attesaSeconds: 5, turnoSeconds: 45, cartellini: true });
  });

  test('Normale is what the server has today: the wait of the admin and the limit of the turn of the server', () => {
    expect(impostazioniDelRitmo('normale', base)).toEqual({ drawCooldownSeconds: 8, drawTurnSeconds: 60 });
    expect(impostazioniDelRitmo('normale', { drawCooldownSeconds: 12, drawTurnSeconds: 90 })).toEqual({ drawCooldownSeconds: 12, drawTurnSeconds: 90 });
  });

  test('the other two have their own values, whatever the admin chose', () => {
    expect(impostazioniDelRitmo('tranquillo', base)).toEqual({ drawCooldownSeconds: 15, drawTurnSeconds: 120 });
    expect(impostazioniDelRitmo('veloce', { drawCooldownSeconds: 20, drawTurnSeconds: 60 })).toEqual({ drawCooldownSeconds: 5, drawTurnSeconds: 45 });
  });

  test('a game without a rhythm (saved before it existed) is Normale, with the cards', () => {
    expect(conCartellini({})).toBe(true);
    expect(conCartellini({ ritmo: 'normale' })).toBe(true);
    expect(conCartellini({ ritmo: 'veloce' })).toBe(true);
    expect(conCartellini({ ritmo: 'tranquillo' })).toBe(false);
  });

  test('what the clients are told: the three rhythms with the numbers of the moment, so the form does not copy them', () => {
    expect(ritmiPerLeImpostazioni({ drawCooldownSeconds: 10 }, 60)).toEqual({
      tranquillo: { attesaSeconds: 15, turnoSeconds: 120, cartellini: false },
      normale: { attesaSeconds: 10, turnoSeconds: 60, cartellini: true },
      veloce: { attesaSeconds: 5, turnoSeconds: 45, cartellini: true },
    });
  });
});
