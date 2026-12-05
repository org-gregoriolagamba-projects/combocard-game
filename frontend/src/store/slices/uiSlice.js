/**
 * UI Slice
 * 
 * Redux slice for UI state management (toasts, modals, etc).
 */

import { createSlice } from "@reduxjs/toolkit";
import { startRematch } from "./gameSlice";
import { logout } from "./playerSlice";

const initialState = {
  // Toast notifications
  toasts: [],

  // Collection just won by the player
  vittoriaRecente: null,
  
  // Screen navigation
  currentScreen: "home", // home, hall, lobby, game, admin, informativa, termini

  // The screen to go back to from the privacy notice or the terms of use
  legalReturn: null,
  
  // Modals
  modals: {
    cassa: false,
    creaPartita: false,
    joinPrivate: false,
  },
  
  // Loading states
  isLoading: false,

  // The connection of the game: ok, riprovo (lost, trying again) or persa (more than 30 seconds); `dal` is the
  // moment the problem began (it lets the screen wait a moment before showing it, and the return say how long)
  connessione: { stato: "ok", tentativo: 0, dal: null },
};

let toastId = 0;

const uiSlice = createSlice({
  name: "ui",
  initialState,
  reducers: {
    addToast: (state, action) => {
      const { message, type = "info", duration = 3000 } = action.payload;
      state.toasts.push({
        id: ++toastId,
        message,
        type,
        duration,
      });
    },
    removeToast: (state, action) => {
      state.toasts = state.toasts.filter((toast) => toast.id !== action.payload);
    },
    clearToasts: (state) => {
      state.toasts = [];
    },
    setScreen: (state, action) => {
      state.currentScreen = action.payload;
    },
    // The privacy notice and the terms of use: public, they open from the footer, the registration
    // and the acceptance, and "Indietro" goes back to where the player was
    showLegal: (state, action) => {
      if (state.currentScreen !== "informativa" && state.currentScreen !== "termini") {
        state.legalReturn = state.currentScreen;
      }
      state.currentScreen = action.payload;
    },
    closeLegal: (state) => {
      state.currentScreen = state.legalReturn ?? "home";
      state.legalReturn = null;
    },
    setConnessione: {
      reducer: (state, action) => {
        const { stato, tentativo, ora } = action.payload;
        const dal = stato === "ok" ? null : state.connessione.dal ?? ora;
        state.connessione = { stato, tentativo, dal };
      },
      // The moment is added here: a reducer does not read the clock
      prepare: ({ stato, tentativo = 0 }) => ({ payload: { stato, tentativo, ora: Date.now() } }),
    },
    openModal: (state, action) => {
      state.modals[action.payload] = true;
    },
    closeModal: (state, action) => {
      state.modals[action.payload] = false;
    },
    // The collection the player has just won: the sheet lights its places for a moment
    setVittoriaRecente: (state, action) => {
      state.vittoriaRecente = action.payload;
    },
    clearVittoriaRecente: (state) => {
      state.vittoriaRecente = null;
    },
    setLoading: (state, action) => {
      state.isLoading = action.payload;
    },
  },
  extraReducers: (builder) => {
    // Rigioca: the new game and its lobby come in the same step. If the game were set first, the end screen (still on
    // screen) would be drawn with a game that is only waiting (it has no collezioniDistribuzione yet) and would break:
    // the black screen
    builder.addCase(startRematch.fulfilled, (state) => {
      state.currentScreen = "lobby";
    });
    // Whoever logs out, from whatever screen (the Hall, the rules, the terms, the change of password), goes to the login.
    // Left on another screen, with no player, the Hall shows "Benvenuto, !" and asks the server for lobbies again and again (401)
    builder.addCase(logout.fulfilled, (state) => {
      state.currentScreen = "home";
    });
    builder.addCase(logout.rejected, (state) => {
      state.currentScreen = "home";
    });
  },
});

// Helper action creators
export const showSuccess = (message) => addToast({ message, type: "success" });
export const showError = (message) => addToast({ message, type: "error" });
export const showInfo = (message) => addToast({ message, type: "info" });
export const showWarning = (message) => addToast({ message, type: "warning" });

export const {
  setConnessione,
  addToast,
  removeToast,
  clearToasts,
  setScreen,
  showLegal,
  closeLegal,
  openModal,
  closeModal,
  setLoading,
  setVittoriaRecente,
  clearVittoriaRecente,
} = uiSlice.actions;

export default uiSlice.reducer;
