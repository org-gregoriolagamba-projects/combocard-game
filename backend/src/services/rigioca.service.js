/**
 * Rigioca: a new game with the same players and the same rules, from a game that is finished
 *
 * The first one who asks creates the new game: private and by invitation only, with the rules of the finished one,
 * and the other players who stayed until the end are invited. They confirm by joining it; the entry fee is charged at the
 * start, as always. The invitation lasts ten minutes: then nobody else gets in, and if the creator is alone the game is
 * deleted. A finished game has one rematch.
 *
 * What the new game carries: `invitati` (the ids that may join), `rigiocaDa` (the finished game) and `scadenzaInvito`
 * (when the invitation ends, in ms). The finished game carries `rigioca`: { gameId, creatore, scadenza }.
 */

import { playerRoom } from "../sockets/index.js";
import { GAME_STATUS } from "../config/constants.js";
import { deleteGameSafely, saveGameSafely } from "./persistence.service.js";

export const INVITO_MS = 10 * 60 * 1000;

// The timer of each invitation, by the id of the new game
const timers = new Map();

/**
 * May this player join this game? A game that has invited players is only for them, while the invitation lasts (who is
 * already in it keeps the right to be told so again). A game with no invitations is the usual one.
 * @param {Object} game - The game
 * @param {string} playerId - Player ID
 * @param {number} [now] - Milliseconds
 * @returns {boolean} True if the player may join
 */
export function puoEntrare(game, playerId, now = Date.now()) {
  if (!Array.isArray(game.invitati)) {
    return true;
  }
  if (game.players.some((p) => p.id === playerId)) {
    return true;
  }
  return game.invitati.includes(playerId) && now < game.scadenzaInvito;
}

/**
 * The invitations that a player has now: the waiting games that invite them and that they are not in yet
 * @param {Object} gameState - Global game state
 * @param {string} playerId - Player ID
 * @param {number} [now] - Milliseconds
 * @returns {Array} [{ gameId, daGameId, creatore, giocatori, maxPlayers, requiredCredits, scadenzaIn }]
 */
export function invitiDi(gameState, playerId, now = Date.now()) {
  return Object.values(gameState.games)
    .filter(
      (g) =>
        g.status === GAME_STATUS.WAITING &&
        Array.isArray(g.invitati) &&
        g.invitati.includes(playerId) &&
        !g.players.some((p) => p.id === playerId) &&
        now < g.scadenzaInvito,
    )
    .map((g) => ({
      gameId: g.id,
      daGameId: g.rigiocaDa,
      // Who starts the game: the first player (the creator, or who has taken their place if they left)
      creatore: g.players[0].name,
      giocatori: g.players.length,
      maxPlayers: g.maxPlayers,
      requiredCredits: g.requiredCredits,
      scadenzaIn: g.scadenzaInvito - now,
    }));
}

/**
 * The finished game forgets its rematch (the new game is gone), so it can have another one. The finished game is in memory,
 * or only in the store (after a restart), or it is gone.
 */
async function liberaPartitaFinita(gameState, game, getStore) {
  const store = getStore();
  const old = gameState.games[game.rigiocaDa] ?? (await store.findGame(game.rigiocaDa));
  if (old?.rigioca?.gameId === game.id) {
    delete old.rigioca;
    await saveGameSafely(store, old);
  }
}

/**
 * The invitation ends: the invited are told. With the creator alone the game is deleted (and the finished game can have
 * another rematch); with other players in it stays, closed to who has not joined.
 */
async function chiudiInvito(gameState, gameId, io, getStore) {
  timers.delete(gameId);
  const game = gameState.games[gameId];
  if (!game || game.status !== GAME_STATUS.WAITING || !Array.isArray(game.invitati)) {
    return;
  }

  for (const id of new Set([game.createdBy, ...game.invitati])) {
    io.to(playerRoom(id)).emit("rigiocaScaduta", { gameId });
  }

  if (game.players.length > 1) {
    return;
  }

  // Nobody joined: the game goes, and the finished game can be played again
  gameState.players[game.players[0].id].currentGameId = null;
  delete gameState.games[gameId];
  await deleteGameSafely(getStore(), gameId);
  await liberaPartitaFinita(gameState, game, getStore);
}

/**
 * The creator (the last one) leaves the new game before the invitation ended: the game is deleted by the caller, and here the
 * timer stops, the invited are told that it is cancelled (not the one who left, who knows), and the finished game is free
 * to have another rematch.
 * @param {Object} options - { gameState, game, io, getStore, leaverId }
 */
export async function annullaRigioca({ gameState, game, io, getStore, leaverId }) {
  clearTimeout(timers.get(game.id));
  timers.delete(game.id);
  for (const id of new Set([game.createdBy, ...game.invitati])) {
    if (id !== leaverId) {
      io.to(playerRoom(id)).emit("rigiocaScaduta", { gameId: game.id, motivo: "annullata" });
    }
  }
  await liberaPartitaFinita(gameState, game, getStore);
}

/**
 * Arm the timer that ends the invitation of a game (it never keeps the process alive)
 * @param {Object} game - The new game
 * @param {Object} ctx - { gameState, io, getStore }
 */
export function armaScadenzaInvito(game, { gameState, io, getStore }) {
  clearTimeout(timers.get(game.id));
  const timer = setTimeout(() => chiudiInvito(gameState, game.id, io, getStore), Math.max(0, game.scadenzaInvito - Date.now()));
  timer.unref?.();
  timers.set(game.id, timer);
}

/**
 * After a restart: the invitations that are still valid get their timer back, and the ones that ended meanwhile are closed
 * @param {Object} gameState - Global game state
 * @param {Object} io - Socket.IO instance
 * @param {Function} getStore - Returns the store
 */
export function riarmaInviti(gameState, io, getStore) {
  for (const game of Object.values(gameState.games)) {
    if (game.status !== GAME_STATUS.WAITING || !Array.isArray(game.invitati)) {
      continue;
    }
    if (Date.now() >= game.scadenzaInvito) {
      chiudiInvito(gameState, game.id, io, getStore).catch((err) => console.error(`❌ Could not close the invitation of game ${game.id}: ${err.message}`));
    } else {
      armaScadenzaInvito(game, { gameState, io, getStore });
    }
  }
}

/**
 * Stop every timer of the invitations (tests)
 */
export function fermaInviti() {
  for (const timer of timers.values()) {
    clearTimeout(timer);
  }
  timers.clear();
}
