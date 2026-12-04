/**
 * Redux Store Configuration
 * 
 * Configures the Redux store with slices and middleware.
 */

import { configureStore } from "@reduxjs/toolkit";
import playerReducer from "./slices/playerSlice";
import gameReducer from "./slices/gameSlice";
import uiReducer from "./slices/uiSlice";
import settingsReducer from "./slices/settingsSlice";
import noticeReducer from "./slices/noticeSlice";
import rigiocaReducer from "./slices/rigiocaSlice";

export const store = configureStore({
  reducer: {
    player: playerReducer,
    game: gameReducer,
    ui: uiReducer,
    settings: settingsReducer,
    notices: noticeReducer,
    rigioca: rigiocaReducer,
  },
  middleware: (getDefaultMiddleware) =>
    getDefaultMiddleware({
      serializableCheck: {
        // Ignore these action types
        ignoredActions: ["game/setGame"],
      },
    }),
  devTools: import.meta.env.DEV,
});

export default store;
