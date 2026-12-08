/**
 * The pause of the creator
 *
 * The creator stops the game (to explain the rules) and takes it up again. While it is paused no card comes out, the
 * times of the turns and the wait between the cards stand still, and the jolly is not declared. There is no limit of time,
 * but the pause ends when the creator takes it up, leaves the game, or has not been connected for five minutes (a phone that
 * died must not keep the others waiting for ever).
 *
 * `game.pausa` is `{ da, di, assenteDal }` (since when, who, and since when the creator is not connected, or null): it is saved
 * with the game and survives a restart (riarmaPause). The clients see `{ da, di }` only (gameViewFor).
 */

import { GAME_STATUS } from "../config/constants.js";
import { playerRoom } from "../sockets/index.js";
import { saveGameSafely } from "./persistence.service.js";
import { fermaPerPausa, registraContesto, riprendiDaPausa } from "./estrazione.service.js";

// How often the connection of the creator is looked at, and for how long he can be away
const CONTROLLO_MS = 15 * 1000;
const ASSENZA_MASSIMA_MS = 5 * 60 * 1000;

const controlli = new Map();

const creatoreCollegato = (io, playerId) => (io?.sockets?.adapter?.rooms?.get(playerRoom(playerId))?.size ?? 0) > 0;

function fermaControllo(gameId) {
  clearInterval(controlli.get(gameId));
  controlli.delete(gameId);
}

function avviaControllo(gameId, ctx) {
  fermaControllo(gameId);
  const intervallo = setInterval(async () => {
    const game = ctx.gameState.games[gameId];
    if (!game?.pausa || game.status !== GAME_STATUS.PLAYING) {
      fermaControllo(gameId);
      return;
    }
    if (creatoreCollegato(ctx.io, game.pausa.di)) {
      game.pausa.assenteDal = null;
      return;
    }
    game.pausa.assenteDal ??= Date.now();
    if (Date.now() - game.pausa.assenteDal >= ASSENZA_MASSIMA_MS) {
      try {
        await finePausa(game, gameId, ctx, "assente");
      } catch (err) {
        console.error(`❌ Could not end the pause of game ${gameId}: ${err.message}`);
      }
    }
  }, CONTROLLO_MS);
  // A timer never keeps the process alive
  intervallo.unref?.();
  controlli.set(gameId, intervallo);
}

/**
 * The creator pauses the game (who may, and when, is checked by the controller)
 * @param {Object} game - The game, in progress and not paused
 * @param {Object} ctx - { io, gameState, getStore }
 */
export async function iniziaPausa(game, gameId, ctx) {
  registraContesto(gameId, ctx);
  game.pausa = { da: Date.now(), di: game.players[0].id, assenteDal: null };
  fermaPerPausa(game, gameId);
  ctx.io.to(gameId).emit("partitaInPausa", { gameId, di: game.pausa.di, nome: game.players[0].name });
  avviaControllo(gameId, ctx);
  await saveGameSafely(ctx.getStore(), game);
}

/**
 * The pause is over
 * @param {string} motivo - "creatore" (he took it up), "uscito" (he left the game) or "assente" (not connected for five minutes)
 */
export async function finePausa(game, gameId, ctx, motivo) {
  if (!game.pausa) {
    return;
  }
  registraContesto(gameId, ctx);
  const { da } = game.pausa;
  game.pausa = null;
  fermaControllo(gameId);
  riprendiDaPausa(game, gameId, da);
  ctx.io.to(gameId).emit("partitaRiprende", { gameId, motivo });
  await saveGameSafely(ctx.getStore(), game);
}

/** After a restart: the games that were paused watch the creator again */
export function riarmaPause(gameState, io, getStore) {
  for (const [gameId, game] of Object.entries(gameState.games)) {
    if (game.pausa && game.status === GAME_STATUS.PLAYING) {
      registraContesto(gameId, { io, gameState, getStore });
      avviaControllo(gameId, { io, gameState, getStore });
    }
  }
}

/** Stop watching the creator of a game that is over (tests) */
export function fermaPause() {
  for (const id of controlli.keys()) {
    fermaControllo(id);
  }
}
