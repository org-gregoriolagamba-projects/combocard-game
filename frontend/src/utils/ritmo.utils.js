/**
 * The rhythm of a game, in words
 *
 * Who creates a game chooses how fast it goes (Tranquillo, Normale, Veloce); the numbers come from the server
 * (`GET /api/settings`, and the settings of the game itself), the words are here.
 */

export const NOMI_RITMO = { tranquillo: "Tranquillo", normale: "Normale", veloce: "Veloce" };

/**
 * A time in words: whole minutes as minutes, the rest as seconds
 * @param {number} secondi
 * @returns {string} "8 secondi", "1 minuto", "2 minuti"
 */
export function durata(secondi) {
  if (secondi >= 60 && secondi % 60 === 0) {
    const minuti = secondi / 60;
    return minuti === 1 ? "1 minuto" : `${minuti} minuti`;
  }
  return secondi === 1 ? "1 secondo" : `${secondi} secondi`;
}

/**
 * What a rhythm means for the game
 * @param {{attesaSeconds: number, turnoSeconds: number, cartellini: boolean}} ritmo
 * @param {{conTurni: boolean}} options - With the turns (everybody draws in turn) the limit and the cards count; when only the creator draws, there is only the wait
 * @returns {string} "una carta ogni 15 secondi, turno di 2 minuti, senza cartellini"
 */
export function descrizioneRitmo({ attesaSeconds, turnoSeconds, cartellini }, { conTurni }) {
  const attesa = `una carta ogni ${durata(attesaSeconds)}`;
  if (!conTurni) {
    return attesa;
  }
  return `${attesa}, turno di ${durata(turnoSeconds)}, ${cartellini ? "con i cartellini" : "senza cartellini"}`;
}
