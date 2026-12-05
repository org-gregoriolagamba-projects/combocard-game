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
 * What the player got in this game: the collections, the credits the player has now, who completed Combocard Reale.
 * The `gettoni` of a player are the credits the player has in the game, the same number as "I tuoi crediti" in the game
 * header: they start from the balance when the game starts (game.controller.js), so they are NOT the prizes obtained and
 * the summary never calls them so. The client has no way to tell the gain: it would have to come from the server.
 * @param {Object} game - The finished game as the client sees it
 * @param {string} playerId
 * @returns {{ottenute: string[], ora: number, reale: ({io: boolean, nomi: string[]}|null)}|null} null if the player is not in
 *   the list of the game (they left, or the list changed under the screen): there is no summary of someone who is not there,
 *   and the screen must not break (a render error empties the whole app)
 */
export function riepilogoFine(game, playerId) {
  const me = game.players.find((p) => p.id === playerId);
  if (!me) {
    return null;
  }
  const mie = me.collezioni ?? [];

  // Who completed Combocard Reale, by name (a player who left the game is not in the list)
  const reale = game.collezioni?.combocard_reale;
  const nomi = reale?.vinto
    ? reale.vincitore.map((id) => game.players.find((p) => p.id === id)?.name).filter(Boolean)
    : [];

  return {
    ottenute: COLLEZIONI.filter(([tipo]) => mie.includes(tipo)).map(([, nome]) => nome),
    ora: me.gettoni ?? 0,
    reale: nomi.length > 0 ? { io: reale.vincitore.includes(playerId), nomi } : null,
  };
}
