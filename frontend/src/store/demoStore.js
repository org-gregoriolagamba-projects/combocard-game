/**
 * The store of the practice game
 *
 * The tutorial shows the real GameScreen with a game that is made on the spot. It lives in a store of its own, with the same
 * reducers as the real one, so that nothing of the real game (or of the real player) is touched, and nothing goes to the server.
 */

import { configureStore } from "@reduxjs/toolkit";
import playerReducer from "./slices/playerSlice";
import gameReducer from "./slices/gameSlice";
import uiReducer from "./slices/uiSlice";
import settingsReducer from "./slices/settingsSlice";
import noticeReducer from "./slices/noticeSlice";
import rigiocaReducer from "./slices/rigiocaSlice";

export function creaStoreDiProva() {
  return configureStore({
    reducer: {
      player: playerReducer,
      game: gameReducer,
      ui: uiReducer,
      settings: settingsReducer,
      notices: noticeReducer,
      rigioca: rigiocaReducer,
    },
    // The game of the lesson has dates and nested copies: nothing here needs to be checked for serializing
    middleware: (getDefaultMiddleware) => getDefaultMiddleware({ serializableCheck: false, immutableCheck: false }),
  });
}

export default creaStoreDiProva;
