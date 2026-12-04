/**
 * The end of a game: whether the player can play again with the others, and what the player got (for the summary).
 * The names are the ones of the screens; the words are "ottenuto", never words of winning (docs/CREDITI_DI_GIOCO.md).
 */

// In the order of the game
const COLLEZIONI = [
  ["tris", "Tris"],
  ["sequenza", "Sequenza"],
  ["scopa", "Scopa"],
  ["napola", "Napola"],
  ["combocard_reale", "Combocard Reale"],
];

/** A player of a finished game, with at least one other player to play with (a game closed by the others leaving has one) */
export function puoRigiocare(game, playerId) {
  return game?.status === "finished" && game.players.some((p) => p.id === playerId) && game.players.length >= 2;
}

/**
 * What the player got in this game
 * @param {Object} game - The finished game as the client sees it
 * @param {string} playerId
 * @param {number} [credits] - The credits the player has now
 * @returns {{ottenute: string[], crediti: number, ora: number, reale: ({io: boolean, nomi: string[]}|null)}}
 */
export function riepilogoFine(game, playerId, credits) {
  const me = game.players.find((p) => p.id === playerId);
  const mie = me.collezioni ?? [];

  // Who completed Combocard Reale, by name (a player who left the game is not in the list)
  const reale = game.collezioni?.combocard_reale;
  const nomi = reale?.vinto
    ? reale.vincitore.map((id) => game.players.find((p) => p.id === id)?.name).filter(Boolean)
    : [];

  return {
    ottenute: COLLEZIONI.filter(([tipo]) => mie.includes(tipo)).map(([, nome]) => nome),
    crediti: me.gettoni ?? 0,
    ora: credits ?? 0,
    reale: nomi.length > 0 ? { io: reale.vincitore.includes(playerId), nomi } : null,
  };
}
