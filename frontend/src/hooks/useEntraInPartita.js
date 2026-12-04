/**
 * useEntraInPartita
 *
 * Opens the lobby of a game: the player enters it (`entra`, a join by id or by code that resolves to { gameId }), the
 * game is read, put in the state, and the lobby is shown. The hall, the invitations to play again and the end screen
 * all enter a game this way.
 */

import { useCallback } from "react";
import { useDispatch } from "react-redux";
import { gameService } from "../services";
import { setGame } from "../store/slices/gameSlice";
import { setScreen } from "../store/slices/uiSlice";

/**
 * @returns {Function} async (entra) => error message, or null when it worked
 */
export function useEntraInPartita() {
  const dispatch = useDispatch();

  return useCallback(
    async (entra) => {
      try {
        const { gameId } = await entra();
        const gameData = await gameService.getGame(gameId);
        dispatch(setGame(gameData));
        dispatch(setScreen("lobby"));
        return null;
      } catch (error) {
        // A refusal of a thunk is the message itself, a failed call is an Error
        return String(error?.message ?? error);
      }
    },
    [dispatch]
  );
}
