/**
 * Game Controller
 * 
 * Handles HTTP requests related to games.
 */

import { asyncHandler } from "../utils/asyncHandler.js";
import { sendSuccess, sendCreated } from "../utils/response.utils.js";
import { AppError } from "../utils/AppError.js";
import { findGameByCode, generateGameCode } from "../utils/gameCode.js";
import { diversificaCartelle, generateId, generaMazzo, shuffleArray } from "../utils/card.utils.js";
import { INVITO_MS, annullaRigioca, armaScadenzaInvito, invitiDi, puoEntrare, rifiutaInvito } from "../services/rigioca.service.js";
import {
  activeGameOf,
  autoClaimCollezioni,
  buildNewGame,
  newGamePlayer,
  gameViewFor,
  verificaCollezione,
  finishGame,
  settleGamePlayer,
} from "../services/game.service.js";
import {
  trovaMiglioreConversioneJolly,
  conversioneChiudeLaPartita,
  COLLEZIONE_CHE_CHIUDE,
} from "../services/jolly.service.js";
import { assertTermsAccepted } from "../services/player.service.js";
import { assertNotInMaintenance, isMaintenance } from "../services/notices.service.js";
import {
  CREDIT_MOVEMENT,
  trackCredits,
  saveGameSafely,
  deleteGameSafely,
} from "../services/persistence.service.js";
import { SEMI_EMOJI, VALORI_NUM, GAME_STATUS } from "../config/constants.js";
import { currentSettings, settingsOfGame } from "../services/settings.service.js";
import {
  cambiaEstrattore,
  eseguiEstrazione,
  fermaTurni,
  iniziaTurni,
  riprendiTurno,
  sospendiTurno,
  usaTurni,
  verificaAttesa,
  verificaEImpostaAttesaClassica,
  verificaTurno,
} from "../services/estrazione.service.js";
import { playerRoom } from "../sockets/index.js";
import { finePausa, iniziaPausa } from "../services/pausa.service.js";
import config from "../config/index.js";
import { RITMO_PREDEFINITO, impostazioniDelRitmo } from "../config/ritmi.js";

/**
 * Notify each player of a started game, with their own view of it
 * @param {Object} io - Socket.IO instance
 * @param {Object} game - Game object
 */
function emitGameStarted(io, game) {
  for (const { id } of game.players) {
    io.to(playerRoom(id)).emit("gameStarted", { game: gameViewFor(game, id) });
  }
}

/**
 * Get lobby list (public waiting games)
 * GET /api/games/lobby
 */
export const getLobby = asyncHandler(async (req, res) => {
  const lobbies = Object.values(req.gameState.games)
    .filter((g) => g.status === GAME_STATUS.WAITING && !g.isPrivate)
    .map((g) => ({
      id: g.id,
      requiredCredits: g.requiredCredits,
      playerCount: g.players.length,
      maxPlayers: g.maxPlayers || settingsOfGame(g).maxPlayers,
      creatorName: g.players[0]?.name || "Unknown",
      ritmo: g.ritmo ?? RITMO_PREDEFINITO,
    }));

  sendSuccess(res, lobbies);
});

/**
 * Whether every player of a game still has the entry fee. Checked again when it is charged.
 * @param {Object} game - Game object
 * @param {Object} gameState - Global game state
 * @returns {boolean} True if all of them can pay
 */
function everyoneCanPay(game, gameState) {
  return game.players.every((p) => (gameState.players[p.id]?.credits ?? 0) >= game.requiredCredits);
}

/**
 * Create a new game
 * POST /api/games
 */
export const createGame = asyncHandler(async (req, res) => {
  const { playerId } = req.auth;
  const { requiredCredits, isPrivate, maxPlayers, soundsEnabled, estrazione, ritmo = RITMO_PREDEFINITO } = req.body;

  const player = req.gameState.players[playerId];
  if (!player) {
    throw new AppError("Player not found", 404);
  }

  assertNotInMaintenance(req.gameState, req.auth.role);
  assertTermsAccepted(player);

  if (activeGameOf(req.gameState, playerId)) {
    throw new AppError("You are already in another game", 400);
  }

  const settings = currentSettings(req.gameState);
  if (maxPlayers !== undefined && (maxPlayers < settings.minPlayers || maxPlayers > settings.maxPlayers)) {
    throw new AppError(`maxPlayers must be from ${settings.minPlayers} to ${settings.maxPlayers}`, 400);
  }

  const credits = requiredCredits ?? settings.requiredCredits;
  if (player.credits < credits) {
    throw new AppError("Insufficient credits", 400);
  }

  const gameId = generateId();
  // The code the players say to each other: different from the one of every game that exists
  const code = generateGameCode(new Set(Object.values(req.gameState.games).map((g) => g.code).filter(Boolean)));

  req.gameState.games[gameId] = buildNewGame({
    id: gameId,
    code,
    createdBy: playerId,
    requiredCredits: credits,
    isPrivate: isPrivate || false,
    soundsEnabled: soundsEnabled ?? true,
    estrazione: estrazione ?? "creatore",
    ritmo,
    maxPlayers: maxPlayers ?? settings.maxPlayers,
    // The game plays by its own copy: the wait and the limit of the turn are the ones of its rhythm
    settings: { ...settings, ...impostazioniDelRitmo(ritmo, { drawCooldownSeconds: settings.drawCooldownSeconds, drawTurnSeconds: config.drawTurnSeconds }) },
  });

  await saveGameSafely(req.store, req.gameState.games[gameId]);

  sendCreated(res, {
    gameId,
    game: gameViewFor(req.gameState.games[gameId], playerId),
  }, "Game created successfully");
});

/**
 * Rigioca: a new game with the same players and the same rules, from a game that is finished. The one who asks creates
 * it (private, by invitation) and enters it; the others who stayed until the end are invited. One rematch for each game.
 * POST /api/games/:gameId/rematch
 */
export const rematchGame = asyncHandler(async (req, res) => {
  const { gameId } = req.params;
  const { playerId } = req.auth;

  // Finished games are not reloaded into memory after a restart
  const old = (Object.hasOwn(req.gameState.games, gameId) ? req.gameState.games[gameId] : null)
    ?? await req.store.findGame(gameId);
  if (!old) {
    throw new AppError("Game not found", 404);
  }
  if (old.status !== GAME_STATUS.FINISHED) {
    throw new AppError("The game is not finished", 400);
  }
  // Who stayed until the end: who left while it was in progress is in `usciti`, not here
  if (!old.players.some((p) => p.id === playerId)) {
    throw new AppError("You were not in this game", 403);
  }
  if (old.rigioca) {
    throw Object.assign(new AppError("A rematch of this game already exists", 409), { gameId: old.rigioca.gameId });
  }

  const player = req.gameState.players[playerId];
  if (!player) {
    throw new AppError("Player not found", 404);
  }
  const invitati = old.players.map((p) => p.id).filter((id) => id !== playerId && req.gameState.players[id]);
  if (invitati.length === 0) {
    throw new AppError("There is nobody to invite", 409);
  }

  assertNotInMaintenance(req.gameState, req.auth.role);
  assertTermsAccepted(player);
  if (activeGameOf(req.gameState, playerId)) {
    throw new AppError("You are already in another game", 400);
  }
  if (player.credits < old.requiredCredits) {
    throw new AppError("Insufficient credits", 400);
  }

  const newId = generateId();
  const code = generateGameCode(new Set(Object.values(req.gameState.games).map((g) => g.code).filter(Boolean)));
  const nuova = buildNewGame({
    id: newId,
    code,
    createdBy: playerId,
    requiredCredits: old.requiredCredits,
    // Always by invitation: the rematch never shows in the public list of the hall
    isPrivate: true,
    soundsEnabled: old.soundsEnabled ?? true,
    estrazione: old.estrazione ?? "creatore",
    ritmo: old.ritmo ?? RITMO_PREDEFINITO,
    // The seats are the ones who reached the end of the finished game (who asks and the invited), not the table it was created with
    maxPlayers: invitati.length + 1,
    // The rules of the finished game, not what the admin may have changed since
    settings: settingsOfGame(old),
  });
  const scadenza = Date.now() + INVITO_MS;
  Object.assign(nuova, { invitati, rigiocaDa: old.id, scadenzaInvito: scadenza });
  const gamePlayer = newGamePlayer(player, playerId);
  nuova.players.push(gamePlayer);
  player.currentGameId = newId;
  // Marked before any wait: a second request at the same time finds it and is refused
  old.rigioca = { gameId: newId, creatore: { id: playerId, name: player.name }, scadenza };
  req.gameState.games[newId] = nuova;

  await saveGameSafely(req.store, nuova);
  await saveGameSafely(req.store, old);

  req.io.in(playerRoom(playerId)).socketsJoin(newId);
  for (const id of invitati) {
    req.io.to(playerRoom(id)).emit("rigiocaProposta", {
      gameId: newId,
      daGameId: old.id,
      creatore: player.name,
      requiredCredits: nuova.requiredCredits,
      maxPlayers: nuova.maxPlayers,
      scadenzaIn: INVITO_MS,
    });
  }
  armaScadenzaInvito(nuova, { gameState: req.gameState, io: req.io, getStore: () => req.store });

  sendCreated(res, { gameId: newId, game: gameViewFor(nuova, playerId) }, "Rematch created");
});

/**
 * Give up a rematch: the invited player says it does not want to play again. They are out of the invited and the game has a seat
 * less; if the ones left are all in, it starts; if nobody is left, it goes. The game of anything else, or without the player
 * invited, or over, is "not found" as for who joins.
 * POST /api/games/:gameId/rematch/decline
 */
export const declineRematch = asyncHandler(async (req, res) => {
  const { gameId } = req.params;
  const { playerId } = req.auth;
  const game = Object.hasOwn(req.gameState.games, gameId) ? req.gameState.games[gameId] : null;
  const player = req.gameState.players[playerId];
  if (
    !game ||
    !player ||
    game.status !== GAME_STATUS.WAITING ||
    !Array.isArray(game.invitati) ||
    !game.invitati.includes(playerId) ||
    Date.now() >= game.scadenzaInvito
  ) {
    throw new AppError("Game not found", 404);
  }
  if (game.players.some((p) => p.id === playerId)) {
    throw new AppError("You are already in this game", 409);
  }

  const esito = await rifiutaInvito({ gameState: req.gameState, game, player, io: req.io, getStore: () => req.store });

  sendSuccess(res, { success: true, partita: esito });
  // Respond BEFORE auto-start, as for who joins
  if (esito === "pieno") {
    setTimeout(() => autoStartGame(game, gameId, req.io, req.gameState, req.store), 100);
  }
});

/**
 * The invitations to a rematch that the player has now
 * GET /api/games/rematch-invites
 */
export const getRematchInvites = asyncHandler(async (req, res) => {
  sendSuccess(res, invitiDi(req.gameState, req.auth.playerId));
});

/**
 * Get game by ID
 * GET /api/games/:gameId
 */
export const getGame = asyncHandler(async (req, res) => {
  // Finished games are not reloaded into memory after a restart
  const { gameId } = req.params;
  const game = (Object.hasOwn(req.gameState.games, gameId) ? req.gameState.games[gameId] : null)
    ?? await req.store.findGame(gameId);
  if (!game) {
    throw new AppError("Game not found", 404);
  }

  const { playerId } = req.auth;
  if (game.createdBy !== playerId && !game.players.some((p) => p.id === playerId)) {
    throw new AppError("You are not part of this game", 403);
  }

  sendSuccess(res, gameViewFor(game, playerId));
});

/**
 * Join a game
 * POST /api/games/:gameId/join
 */
export const joinGame = asyncHandler(async (req, res) => {
  const { gameId } = req.params;
  const { playerId } = req.auth;

  const game = req.gameState.games[gameId];
  // A game of a rematch is only for who is invited: for the others it does not exist
  if (!game || !puoEntrare(game, playerId)) {
    throw new AppError("Game not found", 404);
  }

  const player = req.gameState.players[playerId];

  // Who is already in the game gets the same answer again when it started by itself (a retry
  // after the last seat was taken). Nobody else gets in after the start: the entry fees are
  // charged at the start and the prizes fixed, so a late player would share them for free.
  const existingPlayer = game.players.find((p) => p.id === playerId);
  if (existingPlayer && game.status === GAME_STATUS.PLAYING) {
    return sendSuccess(res, { success: true, gameId, player: existingPlayer, autoStarted: true });
  }

  if (game.status !== GAME_STATUS.WAITING) {
    throw new AppError("Game already started", 400);
  }

  if (existingPlayer) {
    throw new AppError("Already in game", 400);
  }

  // Who is already in the game is not interrupted (the answers above); a new player waits for the end
  // of the maintenance, if there is one, and accepts the terms first
  assertNotInMaintenance(req.gameState, req.auth.role);
  assertTermsAccepted(player);

  if (activeGameOf(req.gameState, playerId)) {
    throw new AppError("You are already in another game", 400);
  }

  if (game.players.length >= game.maxPlayers) {
    throw new AppError(`Game full (max ${game.maxPlayers} players)`, 400);
  }

  if (player.credits < game.requiredCredits) {
    throw new AppError("Insufficient credits", 400);
  }

  const gamePlayer = newGamePlayer(player, playerId);

  game.players.push(gamePlayer);
  player.currentGameId = gameId;

  await saveGameSafely(req.store, game);

  req.io.to(gameId).emit("playerJoined", { player: { id: playerId, name: player.name } });
  req.io.in(playerRoom(playerId)).socketsJoin(gameId);

  // Respond BEFORE auto-start to avoid race condition
  const willAutoStart = game.players.length === game.maxPlayers;
  sendSuccess(res, { success: true, gameId, player: gamePlayer, willAutoStart });

  // Auto-start AFTER responding
  if (willAutoStart) {
    setTimeout(() => autoStartGame(game, gameId, req.io, req.gameState, req.store), 100);
  }
});

/**
 * Join a game with its short code (or with the id of before)
 * POST /api/games/join-by-code
 *
 * Every code that points to no game is the same answer, whatever is wrong with it: the failed attempts
 * are counted by the limiter of the route, and nothing says how close a guess was.
 */
export const joinGameByCode = asyncHandler(async (req, res, next) => {
  const game = findGameByCode(req.gameState.games, req.body?.code);
  if (!game) {
    throw new AppError("Game not found", 404);
  }
  req.params = { ...req.params, gameId: game.id };
  return joinGame(req, res, next);
});

/**
 * Start a game
 * POST /api/games/:gameId/start
 */
export const startGame = asyncHandler(async (req, res) => {
  const game = req.gameState.games[req.params.gameId];
  if (!game) {
    throw new AppError("Game not found", 404);
  }

  if (req.auth.playerId !== game.players[0]?.id) {
    throw new AppError("Only the game creator can start the game", 403);
  }

  // A game that has not started waits for the end of the maintenance
  assertNotInMaintenance(req.gameState, req.auth.role);

  // Starting twice would charge the entry fee twice
  if (game.status !== GAME_STATUS.WAITING) {
    throw new AppError("Game already started", 400);
  }

  const { minPlayers } = settingsOfGame(game);
  if (game.players.length < minPlayers) {
    throw new AppError(`At least ${minPlayers} players required`, 400);
  }

  // Everyone must know how the game works before it starts
  if (!everyoneReadTheRules(game, req.gameState)) {
    throw new AppError("Waiting for all players to confirm they read the rules", 409);
  }

  // The fee is charged only if everyone still has it: nobody's balance goes below zero
  if (!everyoneCanPay(game, req.gameState)) {
    throw new AppError("A player does not have enough credits to start", 400);
  }

  const creditMovements = trackCredits(req.gameState, game);

  // Subtract credits and form prize pool
  let montepremi = 0;
  for (const gamePlayer of game.players) {
    const player = req.gameState.players[gamePlayer.id];
    if (player) {
      player.credits -= game.requiredCredits;
      gamePlayer.gettoni = player.credits;
      gamePlayer.gettoniSaldati = player.credits;
      montepremi += game.requiredCredits;
    }
  }

  // The sheets of the players are made different where it matters, in a random order of the players, now that the players are known
  diversificaCartelle(game.players);

  game.status = GAME_STATUS.PLAYING;
  game.mazzo = shuffleArray(generaMazzo());
  game.montepremi = montepremi;

  game.collezioniDistribuzione = {
    tris: Math.floor(montepremi * config.prizeDistribution.tris),
    sequenza: Math.floor(montepremi * config.prizeDistribution.sequenza),
    scopa: Math.floor(montepremi * config.prizeDistribution.scopa),
    napola: Math.floor(montepremi * config.prizeDistribution.napola),
    combocard_reale: Math.floor(montepremi * config.prizeDistribution.combocard_reale),
  };

  iniziaTurni(game, game.id, { io: req.io, gameState: req.gameState, getStore: () => req.store });

  await saveGameSafely(req.store, game, creditMovements(CREDIT_MOVEMENT.GAME_ENTRY));

  emitGameStarted(req.io, game);

  sendSuccess(res, { success: true, game: gameViewFor(game, req.auth.playerId) });
});

/**
 * The player who is choosing the card for the jolly, or null. A choice that has run out of time
 * is ended here, so the game never stays paused if the player has gone away.
 */
function activeJollyHold(game, gameId, io) {
  const hold = game.jollyInCorso;
  if (!hold) {
    return null;
  }

  if (hold.scadenza <= Date.now()) {
    endJollyHold(game, gameId, io);
    return null;
  }

  return hold;
}

function endJollyHold(game, gameId, io) {
  const hold = game.jollyInCorso;
  game.jollyInCorso = null;
  if (hold) {
    io.to(gameId).emit("jollyAnnullato", { playerId: hold.playerId });
  }
  riprendiTurno(game, gameId);
}

/**
 * Draw a card
 * POST /api/games/:gameId/draw
 */
export const drawCard = asyncHandler(async (req, res) => {
  const { gameId } = req.params;
  const game = req.gameState.games[gameId];
  
  if (!game) {
    throw new AppError("Game not found", 404);
  }

  if (game.status !== GAME_STATUS.PLAYING) {
    throw new AppError("Game not in playing state", 400);
  }

  if (game.mazzo.length === 0) {
    throw new AppError("Deck exhausted", 400);
  }

  if (game.pausa) {
    throw new AppError("The game is paused: wait for the creator to take it up", 409);
  }

  // By turns the player on turn draws; in the classic mode the creator does
  if (usaTurni(game)) {
    verificaTurno(game, req.auth.playerId);
  } else if (req.auth.playerId !== game.players[0]?.id) {
    throw new AppError("Only the game creator can draw cards", 403);
  }

  if (activeJollyHold(game, gameId, req.io)) {
    throw new AppError("A player is choosing the jolly: wait a few seconds", 409);
  }

  if (usaTurni(game)) {
    verificaAttesa(game);
  } else {
    verificaEImpostaAttesaClassica(game);
  }

  const cartaEstratta = await eseguiEstrazione(game, gameId, {
    io: req.io,
    gameState: req.gameState,
    getStore: () => req.store,
  });

  sendSuccess(res, { carta: cartaEstratta });
});

/**
 * The creator pauses the game
 * POST /api/games/:gameId/pause
 */
export const pausaPartita = asyncHandler(async (req, res) => {
  const { gameId } = req.params;
  const game = req.gameState.games[gameId];

  if (!game) {
    throw new AppError("Game not found", 404);
  }
  if (req.auth.playerId !== game.players[0]?.id) {
    throw new AppError("Only the game creator can pause the game", 403);
  }
  if (game.status !== GAME_STATUS.PLAYING) {
    throw new AppError("Game not in playing state", 400);
  }
  if (game.pausa) {
    throw new AppError("The game is already paused", 409);
  }
  if (activeJollyHold(game, gameId, req.io)) {
    throw new AppError("A player is choosing the jolly: wait a few seconds", 409);
  }

  await iniziaPausa(game, gameId, { io: req.io, gameState: req.gameState, getStore: () => req.store });

  sendSuccess(res, { pausa: { da: game.pausa.da, di: game.pausa.di } });
});

/**
 * The creator takes the game up again
 * POST /api/games/:gameId/resume
 */
export const riprendiPartita = asyncHandler(async (req, res) => {
  const { gameId } = req.params;
  const game = req.gameState.games[gameId];

  if (!game) {
    throw new AppError("Game not found", 404);
  }
  if (req.auth.playerId !== game.players[0]?.id) {
    throw new AppError("Only the game creator can take the game up", 403);
  }
  if (!game.pausa) {
    throw new AppError("The game is not paused", 409);
  }

  await finePausa(game, gameId, { io: req.io, gameState: req.gameState, getStore: () => req.store }, "creatore");

  sendSuccess(res, { pausa: null });
});

/**
 * Claim a collection
 * POST /api/games/:gameId/claim
 */
export const claimCollection = asyncHandler(async (req, res) => {
  const { gameId } = req.params;
  const { playerId } = req.auth;
  const { tipo } = req.body;

  const game = req.gameState.games[gameId];
  if (!game) {
    throw new AppError("Game not found", 404);
  }

  const player = game.players.find((p) => p.id === playerId);
  if (!player) {
    throw new AppError("Player not found", 404);
  }

  if (game.collezioni[tipo].vinto) {
    throw new AppError("Collection already won", 400);
  }

  const completata = verificaCollezione(player.cartella, player.coperte, tipo);

  if (!completata) {
    throw new AppError("Collection not complete", 400);
  }

  const creditMovements = trackCredits(req.gameState, game);
  const premio = game.collezioniDistribuzione[tipo];

  game.collezioni[tipo].vinto = true;
  game.collezioni[tipo].vincitore = playerId;
  player.collezioni.push(tipo);
  player.gettoni += premio;

  if (player.jollyPos && player.jollyUsato) {
    player.jollyUsedFor = tipo;
  }

  req.io.to(gameId).emit("collezioneVinta", {
    tipo,
    vincitore: { id: playerId, name: player.name },
    vincitori: [{ id: playerId, name: player.name }],
    ammontare: premio,
    divided: false,
  });

  req.io.to(gameId).emit("gettoniAggiornati", {
    playerId,
    gettoni: player.gettoni,
  });

  if (tipo === "combocard_reale") {
    finishGame(game, gameId, req.io, req.gameState);
  }

  await saveGameSafely(req.store, game, creditMovements(CREDIT_MOVEMENT.GAME_PAYOUT));

  sendSuccess(res, { success: true, premio });
});

/**
 * Declare the jolly for a collection: the draws are paused until the jolly is used,
 * cancelled, the player leaves, or the time runs out.
 * POST /api/games/:gameId/jolly/start
 */
export const startJollyChoice = asyncHandler(async (req, res) => {
  const { gameId } = req.params;
  const { playerId } = req.auth;
  const { tipo } = req.body;

  const game = req.gameState.games[gameId];
  if (!game) {
    throw new AppError("Game not found", 404);
  }

  const player = game.players.find((p) => p.id === playerId);
  if (!player) {
    throw new AppError("Player not found", 404);
  }

  if (game.status !== GAME_STATUS.PLAYING) {
    throw new AppError("Game not in playing state", 400);
  }

  if (game.pausa) {
    throw new AppError("The game is paused: the jolly waits for the creator to take it up", 409);
  }

  if (player.jollyUsato) {
    throw new AppError("Jolly already used", 400);
  }

  if (tipo === COLLEZIONE_CHE_CHIUDE) {
    throw new AppError("The jolly cannot be used for the collection that ends the game", 400);
  }

  if (game.collezioni[tipo].vinto) {
    throw new AppError("Collection already won", 400);
  }

  const hold = activeJollyHold(game, gameId, req.io);
  if (hold && hold.playerId !== playerId) {
    throw new AppError("Another player is choosing the jolly", 409);
  }

  // Declaring again during the own choice changes nothing: the time is not renewed
  if (hold) {
    sendSuccess(res, { success: true, jollyInCorso: hold });
    return;
  }

  const { jollyMaxDeclarations, jollyHoldSeconds } = settingsOfGame(game);
  if ((player.jollyDichiarazioni ?? 0) >= jollyMaxDeclarations) {
    throw new AppError("Too many jolly declarations in this game", 429);
  }
  player.jollyDichiarazioni = (player.jollyDichiarazioni ?? 0) + 1;

  game.jollyInCorso = {
    playerId,
    name: player.name,
    tipo,
    scadenza: Date.now() + jollyHoldSeconds * 1000,
  };

  req.io.to(gameId).emit("jollyInCorso", game.jollyInCorso);
  // The time limit of the player on turn stops while the card is chosen
  sospendiTurno(game, gameId, game.jollyInCorso.scadenza);

  sendSuccess(res, { success: true, jollyInCorso: game.jollyInCorso });
});

/**
 * Give the jolly choice up: the draws can go on
 * POST /api/games/:gameId/jolly/cancel
 */
export const cancelJollyChoice = asyncHandler(async (req, res) => {
  const { gameId } = req.params;
  const { playerId } = req.auth;

  const game = req.gameState.games[gameId];
  if (!game) {
    throw new AppError("Game not found", 404);
  }

  if (!game.players.some((p) => p.id === playerId)) {
    throw new AppError("Player not found", 404);
  }

  const hold = activeJollyHold(game, gameId, req.io);
  if (hold) {
    if (hold.playerId !== playerId) {
      throw new AppError("Only the player who is choosing can cancel", 403);
    }
    endJollyHold(game, gameId, req.io);
  }

  sendSuccess(res, { success: true });
});

/**
 * Use jolly card
 * POST /api/games/:gameId/jolly
 */
export const useJolly = asyncHandler(async (req, res) => {
  const { gameId } = req.params;
  const { playerId } = req.auth;
  const { row, col, tipo } = req.body;

  const game = req.gameState.games[gameId];
  if (!game) {
    throw new AppError("Game not found", 404);
  }

  const player = game.players.find((p) => p.id === playerId);
  if (!player) {
    throw new AppError("Player not found", 404);
  }

  if (game.status !== GAME_STATUS.PLAYING) {
    throw new AppError("Game not in playing state", 400);
  }

  if (game.pausa) {
    throw new AppError("The game is paused: the jolly waits for the creator to take it up", 409);
  }

  const hold = activeJollyHold(game, gameId, req.io);
  if (hold && hold.playerId !== playerId) {
    throw new AppError("Another player is choosing the jolly", 409);
  }

  if (player.jollyUsato) {
    throw new AppError("Jolly already used", 400);
  }

  if (!tipo) {
    throw new AppError("Collection type not specified", 400);
  }

  if (tipo === COLLEZIONE_CHE_CHIUDE) {
    throw new AppError("The jolly cannot be used for the collection that ends the game", 400);
  }

  if (game.collezioni[tipo].vinto) {
    throw new AppError("Collection already won", 400);
  }

  if (player.coperte[row]?.[col]) {
    throw new AppError("The jolly cannot be used on a card that is already covered", 400);
  }

  const creditMovements = trackCredits(req.gameState, game);

  const jollyPosTemp = { row, col };
  const conversione = trovaMiglioreConversioneJolly(
    player.cartella,
    player.coperte,
    jollyPosTemp,
    tipo,
  );

  if (!conversione) {
    throw new AppError(
      "Jolly cannot complete this collection or card already exists in grid",
      400,
    );
  }

  if (conversioneChiudeLaPartita(player.cartella, player.coperte, jollyPosTemp, conversione)) {
    throw new AppError("The jolly cannot be used here: the card it becomes would end the game", 400);
  }

  player.cartella[row][col] = {
    valore: conversione.valore,
    seme: conversione.seme,
    emoji: SEMI_EMOJI[conversione.seme],
    valoreNum: VALORI_NUM[conversione.valore],
    wasJolly: true,
  };

  player.jollyUsato = true;
  player.jollyPos = { row, col };
  // The choice is over: the draws can go on (clients learn it from "jollyUsato")
  if (game.jollyInCorso?.playerId === playerId) {
    game.jollyInCorso = null;
    riprendiTurno(game, gameId);
  }
  if (!player.coperte[row]) {
    player.coperte[row] = [];
  }
  player.coperte[row][col] = true;

  req.io.to(gameId).emit("jollyUsato", { playerId, tipo });
  req.io.to(playerRoom(playerId)).emit("cardCovered", { playerId, row, col });

  // Auto-claim after using jolly
  autoClaimCollezioni(game, gameId, req.io, req.gameState);

  await saveGameSafely(req.store, game, creditMovements(CREDIT_MOVEMENT.GAME_PAYOUT));

  sendSuccess(res, {
    success: true,
    convertedTo: conversione,
    newCard: player.cartella[row][col],
  });
});

/**
 * Leave a game
 * POST /api/games/:gameId/leave
 */
export const leaveGame = asyncHandler(async (req, res) => {
  const { gameId } = req.params;
  const { playerId } = req.auth;

  const game = req.gameState.games[gameId];
  const player = req.gameState.players[playerId];

  if (game && player) {
    const creditMovements = trackCredits(req.gameState, game);
    const gamePlayer = game.players.find((p) => p.id === playerId);

    if (gamePlayer && game.status === GAME_STATUS.PLAYING) {
      settleGamePlayer(gamePlayer, player);
      // Out of the game, but not out of its record: who they were and the collections already won, for the statistics
      (game.usciti ??= []).push({
        id: gamePlayer.id,
        name: gamePlayer.name,
        collezioni: [...(gamePlayer.collezioni ?? [])],
        uscitoIl: new Date().toISOString(),
      });
    }

    if (game.jollyInCorso?.playerId === playerId) {
      endJollyHold(game, gameId, req.io);
    }

    // The creator who leaves ends his own pause: the game goes on with who is left (the turn is given back below)
    const eraCreatore = game.players[0]?.id === playerId;
    const eraDiTurno = game.turno?.playerId === playerId;
    // A finished game is the record of who played it and what they won (the statistics read the collections from
    // it): the player gets out of the game, but not out of its record
    if (game.status !== GAME_STATUS.FINISHED) {
      game.players = game.players.filter((p) => p.id !== playerId);
    }
    player.currentGameId = null;
    // The turn does not stay with someone who is no longer in the game
    if (eraDiTurno) {
      cambiaEstrattore(game, gameId, { io: req.io, gameState: req.gameState, getStore: () => req.store });
    }
    if (eraCreatore && game.pausa && game.status === GAME_STATUS.PLAYING) {
      await finePausa(game, gameId, { io: req.io, gameState: req.gameState, getStore: () => req.store }, "uscito");
    }

    req.io.to(gameId).emit("playerLeft", { playerId, playerName: player.name });
    req.io.in(playerRoom(playerId)).socketsLeave(gameId);

    // One player left in a game in progress: the others have gone, so the game ends and the one who stays wins all the
    // prizes that nobody had won (finishGame shares them among the players of the game, and there is one)
    if (game.status === GAME_STATUS.PLAYING && game.players.length === 1) {
      if (game.jollyInCorso) {
        endJollyHold(game, gameId, req.io);
      }
      fermaTurni(gameId);
      finishGame(game, gameId, req.io, req.gameState, { motivo: "abbandono" });
    }

    // Delete game if waiting and no players left
    if (game.status === GAME_STATUS.WAITING && game.players.length === 0) {
      delete req.gameState.games[gameId];
      await deleteGameSafely(req.store, gameId);
      // A new game of a rematch that its creator leaves alone: the invited are told, and the finished game is free again
      if (Array.isArray(game.invitati)) {
        await annullaRigioca({ gameState: req.gameState, game, io: req.io, getStore: () => req.store, leaverId: playerId });
      }
    } else {
      await saveGameSafely(req.store, game, creditMovements(CREDIT_MOVEMENT.GAME_PAYOUT));
    }
  }

  sendSuccess(res, { success: true });
});

/**
 * Every player of the game has confirmed that they read the rules
 */
function everyoneReadTheRules(game, gameState) {
  return game.players.every((p) => Boolean(gameState.players[p.id]?.regoleAccettateIl));
}

/**
 * A player confirmed the rules: the game they are in learns it, and a full game that
 * was waiting only for the rules starts.
 */
export function applyRulesConfirmation(gameState, io, store, player) {
  const game = gameState.games[player.currentGameId];
  const gamePlayer = game?.players.find((p) => p.id === player.id);
  if (!gamePlayer) {
    return;
  }

  gamePlayer.regoleLette = true;
  io.to(game.id).emit("regoleConfermate", { playerId: player.id });

  if (game.status === GAME_STATUS.WAITING && game.players.length === game.maxPlayers) {
    setTimeout(() => autoStartGame(game, game.id, io, gameState, store), 100);
  }
}

/**
 * The maintenance is over: the games that were full and waiting start, as if the last player had just joined
 * @param {Object} gameState - Global game state
 * @param {Object} io - Socket.IO server
 * @param {Object} store - Persistence store
 */
export function resumeWaitingGames(gameState, io, store) {
  for (const game of Object.values(gameState.games)) {
    if (game.status === GAME_STATUS.WAITING && game.players.length === game.maxPlayers) {
      setTimeout(() => autoStartGame(game, game.id, io, gameState, store), 100);
    }
  }
}

/**
 * Helper function to auto-start a game when max players reached
 */
async function autoStartGame(game, gameId, io, gameState, store) {
  // The creator may have started the game in the meantime
  if (game.status !== GAME_STATUS.WAITING) {
    return;
  }

  // In maintenance nothing new starts: the game waits, and resumeWaitingGames starts it when it ends
  if (isMaintenance(gameState)) {
    return;
  }

  // The game waits for the players who have not confirmed the rules: it starts when the last one does
  if (!everyoneReadTheRules(game, gameState)) {
    return;
  }

  // The game waits, and charges nobody, if someone no longer has the fee
  if (!everyoneCanPay(game, gameState)) {
    console.warn(`⚠️ Game ${gameId} not started: a player does not have enough credits`);
    return;
  }

  const creditMovements = trackCredits(gameState, game);

  let montepremi = 0;
  for (const gamePlayer of game.players) {
    const player = gameState.players[gamePlayer.id];
    if (player) {
      player.credits -= game.requiredCredits;
      gamePlayer.gettoni = player.credits;
      gamePlayer.gettoniSaldati = player.credits;
      montepremi += game.requiredCredits;
    }
  }

  // The sheets of the players are made different where it matters, in a random order of the players, now that the players are known
  diversificaCartelle(game.players);

  game.status = GAME_STATUS.PLAYING;
  game.mazzo = shuffleArray(generaMazzo());
  game.montepremi = montepremi;

  game.collezioniDistribuzione = {
    tris: Math.floor(montepremi * config.prizeDistribution.tris),
    sequenza: Math.floor(montepremi * config.prizeDistribution.sequenza),
    scopa: Math.floor(montepremi * config.prizeDistribution.scopa),
    napola: Math.floor(montepremi * config.prizeDistribution.napola),
    combocard_reale: Math.floor(montepremi * config.prizeDistribution.combocard_reale),
  };

  iniziaTurni(game, gameId, { io, gameState, getStore: () => store });

  await saveGameSafely(store, game, creditMovements(CREDIT_MOVEMENT.GAME_ENTRY));

  emitGameStarted(io, game);
}
