/**
 * Rigioca Slice
 *
 * The invitations to play again that the player has: read from the server (when the hall opens and every time the
 * socket connects) and kept up to date by the events `rigiocaProposta` and `rigiocaScaduta`. The server says how much
 * time is left; here it becomes the moment the invitation ends, so a screen can count it down. A failure to read never
 * throws away what was already known.
 */

import { createSlice, createAsyncThunk } from "@reduxjs/toolkit";
import * as gameService from "../../services/gameService";
import { logout } from "./playerSlice";
import { clearGame, rimuoviRigioca } from "./gameSlice";
import { addToast, setScreen } from "./uiSlice";

// An invitation as the server says it ({ …, scadenzaIn }) becomes one with the moment it ends ({ …, scade })
const conScadenza = ({ scadenzaIn, ...invito }) => ({ ...invito, scade: Date.now() + scadenzaIn });

export const fetchInviti = createAsyncThunk("rigioca/fetchInviti", async (_, { rejectWithValue }) => {
  try {
    const inviti = await gameService.getRematchInvites();
    return Array.isArray(inviti) ? inviti : [];
  } catch (error) {
    return rejectWithValue(error.message);
  }
});

const rigiocaSlice = createSlice({
  name: "rigioca",
  initialState: { inviti: [] },
  reducers: {
    // The same game twice is one invitation, with the newer data
    addInvito: (state, action) => {
      const invito = conScadenza(action.payload);
      state.inviti = [...state.inviti.filter((i) => i.gameId !== invito.gameId), invito];
    },
    removeInvito: (state, action) => {
      state.inviti = state.inviti.filter((i) => i.gameId !== action.payload);
    },
    clearInviti: (state) => {
      state.inviti = [];
    },
  },
  extraReducers: (builder) => {
    builder.addCase(fetchInviti.fulfilled, (state, action) => {
      state.inviti = action.payload.map(conScadenza);
    });
    // The invitations are of the player who logged out: the next one in the same browser must not see them
    builder.addCase(logout.fulfilled, () => ({ inviti: [] }));
    builder.addCase(logout.rejected, () => ({ inviti: [] }));
  },
});

export const { addInvito, removeInvito, clearInviti } = rigiocaSlice.actions;

/** An event `rigiocaProposta`: the invitation is kept and the player is told who proposed it (a message without data is ignored) */
export const invitoRicevuto = (payload) => (dispatch) => {
  if (!payload?.gameId) {
    return;
  }
  dispatch(addInvito(payload));
  dispatch(addToast({ message: `${payload.creatore} propone di rigiocare`, type: "info" }));
};

/**
 * An event `rigiocaScaduta` (the time is over, or the creator cancelled it): the invitation goes away, the finished game forgets
 * its rematch (the end screen offers "Rigioca" again), the creator who waits in the lobby of that game goes back to the Hall, and
 * a player who knew the invitation is told.
 */
export const invitoScaduto = (payload) => (dispatch, getState) => {
  if (!payload?.gameId) {
    return;
  }
  const { gameId, motivo } = payload;
  const noto = getState().rigioca.inviti.some((i) => i.gameId === gameId);
  dispatch(removeInvito(gameId));
  dispatch(rimuoviRigioca(gameId));

  // Nobody came in and the server deleted the game: the lobby would ask for it forever
  if (getState().game.currentGameId === gameId) {
    dispatch(clearGame());
    dispatch(setScreen("hall"));
    dispatch(addToast({ message: "Nessuno è entrato: l'invito a rigiocare è scaduto", type: "info" }));
    return;
  }
  if (noto) {
    dispatch(addToast({ message: motivo === "annullata" ? "L'invito a rigiocare non c'è più" : "L'invito a rigiocare è scaduto", type: "info" }));
  }
};

export default rigiocaSlice.reducer;
