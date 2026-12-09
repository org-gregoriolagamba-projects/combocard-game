/**
 * Game Service
 * 
 * API calls related to game management.
 */

import api from "./api";

/**
 * Get lobby list
 * @returns {Promise} Array of waiting games
 */
export const getLobby = async () => {
  const response = await api.get("/games/lobby");
  return response.data;
};

/**
 * Create a new game
 * @param {Object} options - Game options
 * @returns {Promise} Game data
 */
export const createGame = async ({ requiredCredits, isPrivate, maxPlayers, soundsEnabled, estrazione, ritmo }) => {
  const response = await api.post("/games", {
    requiredCredits,
    isPrivate,
    maxPlayers,
    soundsEnabled,
    estrazione,
    ritmo,
  });
  return response.data;
};

/**
 * Get game by ID
 * @param {string} gameId - Game ID
 * @returns {Promise} Game data
 */
export const getGame = async (gameId) => {
  const response = await api.get(`/games/${gameId}`);
  return response.data;
};

/**
 * Join a game
 * @param {string} gameId - Game ID
 * @returns {Promise} Join result
 */
export const joinGame = async (gameId) => {
  const response = await api.post(`/games/${gameId}/join`);
  return response.data;
};

/**
 * Rigioca: a new game, by invitation, with the same players and rules, from a finished game
 * @param {string} gameId - ID of the finished game
 * @returns {Promise} { gameId, game } of the new game
 */
export const rematchGame = async (gameId) => {
  const response = await api.post(`/games/${gameId}/rematch`);
  return response.data;
};

/**
 * Give a rematch up: the invited player says it does not want to play again (the new game has a seat less)
 * @param {string} gameId - The id of the new game (the one the invitation is for)
 * @returns {Promise} { success, partita } where `partita` is "attende", "pieno" (it starts) or "chiusa" (nobody is left)
 */
export const declineRematch = async (gameId) => {
  const response = await api.post(`/games/${gameId}/rematch/decline`);
  return response.data;
};

/**
 * The invitations to a rematch that the player has now
 * @returns {Promise} [{ gameId, daGameId, creatore, giocatori, maxPlayers, requiredCredits, scadenzaIn }]
 */
export const getRematchInvites = async () => {
  const response = await api.get("/games/rematch-invites");
  return response.data;
};

/**
 * Join a game with its short code (AB-123-CD) or with its id
 * @param {string} code - The code
 * @returns {Promise} Join result, with the id of the game
 */
export const joinGameByCode = async (code) => {
  const response = await api.post("/games/join-by-code", { code });
  return response.data;
};

/**
 * Start a game
 * @param {string} gameId - Game ID
 * @returns {Promise} Start result
 */
export const startGame = async (gameId) => {
  const response = await api.post(`/games/${gameId}/start`);
  return response.data;
};

/**
 * Draw a card
 * @param {string} gameId - Game ID
 * @returns {Promise} Drawn card
 */
export const drawCard = async (gameId) => {
  const response = await api.post(`/games/${gameId}/draw`);
  return response.data;
};

/**
 * The creator pauses the game
 * @param {string} gameId - Game ID
 * @returns {Promise} The pause: { pausa: { da, di } }
 */
export const pausaPartita = async (gameId) => {
  const response = await api.post(`/games/${gameId}/pause`);
  return response.data;
};

/**
 * The creator takes the game up again
 * @param {string} gameId - Game ID
 * @returns {Promise} { pausa: null }
 */
export const riprendiPartita = async (gameId) => {
  const response = await api.post(`/games/${gameId}/resume`);
  return response.data;
};

/**
 * Use the jolly on a card of the grid
 * @param {string} gameId - Game ID
 * @param {Object} choice - Position of the card and collection to complete
 * @returns {Promise} Result, with the card the jolly became
 */
export const useJolly = async (gameId, { row, col, tipo }) => {
  const response = await api.post(`/games/${gameId}/jolly`, {
    row,
    col,
    tipo,
  });
  return response.data;
};

/**
 * Declare the jolly for a collection: the draws are paused while the player chooses the card
 * @param {string} gameId - Game ID
 * @param {string} tipo - Collection the jolly is meant for
 * @returns {Promise} The pause that has started, with the time it runs out
 */
export const startJollyChoice = async (gameId, tipo) => {
  const response = await api.post(`/games/${gameId}/jolly/start`, { tipo });
  return response.data;
};

/**
 * Give the jolly choice up: the draws can go on
 * @param {string} gameId - Game ID
 * @returns {Promise} Result
 */
export const cancelJollyChoice = async (gameId) => {
  const response = await api.post(`/games/${gameId}/jolly/cancel`);
  return response.data;
};

/**
 * Leave a game
 * @param {string} gameId - Game ID
 * @returns {Promise} Leave result
 */
export const leaveGame = async (gameId) => {
  const response = await api.post(`/games/${gameId}/leave`);
  return response.data;
};
