/**
 * The invitations of a rematch, as the lobby tells them: how many of the invited are not in yet, and how long they have
 */

const MINUTO_MS = 60 * 1000;

/**
 * @param {Object|null} game - The game of the lobby (a rematch carries `invitati`, the ids that may join, and `scadenzaInvito`)
 * @param {number} [adesso] - Milliseconds
 * @returns {{mancano: number, entrati: number, scaduto: boolean, minuti: number|null}|null} Null for a game without invitations
 */
export function statoInvitati(game, adesso = Date.now()) {
  if (!game || !Array.isArray(game.invitati)) {
    return null;
  }

  const dentro = new Set((game.players ?? []).map((p) => p.id));
  const entrati = game.invitati.filter((id) => dentro.has(id)).length;
  // A game saved without the end of the invitation never says it is over
  const scadenza = typeof game.scadenzaInvito === "number" ? game.scadenzaInvito : null;
  const scaduto = scadenza !== null && adesso >= scadenza;

  return {
    mancano: game.invitati.length - entrati,
    entrati,
    // Who gave the rematch up: the server has taken them out of the invited, so they are not waited for
    rinunce: game.rinunce ?? 0,
    scaduto,
    minuti: scadenza === null ? null : scaduto ? 0 : Math.ceil((scadenza - adesso) / MINUTO_MS),
  };
}
