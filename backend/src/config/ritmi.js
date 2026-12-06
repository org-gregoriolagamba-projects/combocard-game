/**
 * The rhythm of a game
 *
 * Who creates a game chooses how fast it goes: Tranquillo (for who needs time: a longer wait between the cards, two minutes to the
 * turn and no cards for the slow), Normale (what the server has: the wait of the admin and the limit of the turn of the server) or
 * Veloce. The game keeps its own values, as it does with every setting (`game.settings`), and the rhythm by name (`game.ritmo`).
 */

// A `null` is the value of the server (Normale)
export const RITMI = {
  tranquillo: { attesaSeconds: 15, turnoSeconds: 120, cartellini: false },
  normale: { attesaSeconds: null, turnoSeconds: null, cartellini: true },
  veloce: { attesaSeconds: 5, turnoSeconds: 45, cartellini: true },
};

export const NOMI_RITMI = Object.keys(RITMI);
export const RITMO_PREDEFINITO = "normale";

/**
 * The wait and the limit of the turn that a game with this rhythm plays by
 * @param {string} ritmo - tranquillo, normale or veloce
 * @param {Object} base - { drawCooldownSeconds, drawTurnSeconds }: the ones of the server today
 * @returns {{drawCooldownSeconds: number, drawTurnSeconds: number}}
 */
export function impostazioniDelRitmo(ritmo, base) {
  const { attesaSeconds, turnoSeconds } = RITMI[ritmo];
  return {
    drawCooldownSeconds: attesaSeconds ?? base.drawCooldownSeconds,
    drawTurnSeconds: turnoSeconds ?? base.drawTurnSeconds,
  };
}

/**
 * Does this game give yellow and red cards to who lets the time run out? (A game saved before the rhythm existed does.)
 * @param {Object} game - The game
 * @returns {boolean}
 */
export const conCartellini = (game) => RITMI[game.ritmo ?? RITMO_PREDEFINITO].cartellini;

/**
 * The three rhythms with the numbers of the moment, for the clients (the form of the creation does not copy them)
 * @param {Object} settings - The settings in force (the wait of the admin)
 * @param {number} turnoSeconds - The limit of the turn of the server
 * @returns {Object} { tranquillo, normale, veloce }, each { attesaSeconds, turnoSeconds, cartellini }
 */
export function ritmiPerLeImpostazioni(settings, turnoSeconds) {
  const base = { drawCooldownSeconds: settings.drawCooldownSeconds, drawTurnSeconds: turnoSeconds };
  return Object.fromEntries(
    NOMI_RITMI.map((nome) => {
      const { drawCooldownSeconds, drawTurnSeconds } = impostazioniDelRitmo(nome, base);
      return [nome, { attesaSeconds: drawCooldownSeconds, turnoSeconds: drawTurnSeconds, cartellini: RITMI[nome].cartellini }];
    }),
  );
}
