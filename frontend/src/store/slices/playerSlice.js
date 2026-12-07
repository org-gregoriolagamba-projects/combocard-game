/**
 * Player Slice
 * 
 * Redux slice for player state management.
 */

import { createSlice, createAsyncThunk } from "@reduxjs/toolkit";
import * as authService from "../../services/authService";
import * as playerService from "../../services/playerService";
import { refusalByField } from "../../utils/errors.utils";

// A refusal that the form shows under its fields is not also the message of the form: the fields go in the meta
// (the form shows each one under its field), and `underFields` tells the reducer not to keep the message
const refusalMeta = (error) => {
  const { found, unknown } = refusalByField(error.fields, error.message);
  return { fields: error.fields, underFields: Object.keys(found).length > 0 && !unknown };
};

// Async thunks
export const registerAccount = createAsyncThunk(
  "player/register",
  async ({ username, password, email }, { rejectWithValue }) => {
    try {
      return await authService.register(username, password, email);
    } catch (error) {
      return rejectWithValue(error.message, refusalMeta(error));
    }
  }
);

export const changePassword = createAsyncThunk(
  "player/changePassword",
  async ({ currentPassword, newPassword }, { rejectWithValue }) => {
    try {
      return await authService.changePassword(currentPassword, newPassword);
    } catch (error) {
      return rejectWithValue(error.message);
    }
  }
);

export const login = createAsyncThunk(
  "player/login",
  async ({ username, password }, { rejectWithValue }) => {
    try {
      return await authService.login(username, password);
    } catch (error) {
      return rejectWithValue(error.message, refusalMeta(error));
    }
  }
);

// Called at page load: the refresh cookie brings back the session, if there is one
export const restoreSession = createAsyncThunk(
  "player/restoreSession",
  async () => authService.restoreSession()
);

// The three thunks of the e-mail reject with { message, status, retryAfter, reason }: a dialog needs to know how long
// to wait and why (a code left a moment ago, or too many codes to the address)
const rejectionOf = (error) => ({
  message: error.message,
  status: error.status,
  retryAfter: error.retryAfter,
  reason: error.reason,
});

export const setEmail = createAsyncThunk("player/setEmail", async ({ email, password }, { rejectWithValue }) => {
  try {
    return await authService.setEmail(email, password);
  } catch (error) {
    return rejectWithValue(rejectionOf(error));
  }
});

export const requestEmailCode = createAsyncThunk("player/requestEmailCode", async (_, { rejectWithValue }) => {
  try {
    return await authService.requestEmailCode();
  } catch (error) {
    return rejectWithValue(rejectionOf(error));
  }
});

export const verifyEmail = createAsyncThunk("player/verifyEmail", async (code, { rejectWithValue }) => {
  try {
    return await authService.verifyEmail(code);
  } catch (error) {
    return rejectWithValue(rejectionOf(error));
  }
});

export const logout = createAsyncThunk(
  "player/logout",
  async () => authService.logout()
);

export const fetchPlayer = createAsyncThunk(
  "player/fetch",
  async (playerId, { rejectWithValue }) => {
    try {
      const player = await playerService.getPlayer(playerId);
      return player;
    } catch (error) {
      return rejectWithValue(error.message);
    }
  }
);

export const acceptRules = createAsyncThunk(
  "player/acceptRules",
  async (playerId, { rejectWithValue }) => {
    try {
      return await playerService.acceptRules(playerId);
    } catch (error) {
      return rejectWithValue(error.message);
    }
  }
);

// The tutorial was seen (finished or skipped): the server remembers it. A failure is silent: it is offered again at the next access
export const segnaTutorialVisto = createAsyncThunk(
  "player/tutorialVisto",
  async (playerId, { rejectWithValue }) => {
    try {
      return await playerService.tutorialVisto(playerId);
    } catch (error) {
      return rejectWithValue(error.message);
    }
  }
);

export const acceptTerms = createAsyncThunk(
  "player/acceptTerms",
  async (playerId, { rejectWithValue }) => {
    try {
      return await playerService.acceptTerms(playerId);
    } catch (error) {
      return rejectWithValue(error.message);
    }
  }
);

export const takeCredits = createAsyncThunk(
  "player/takeCredits",
  async ({ playerId, amount }, { rejectWithValue }) => {
    try {
      const result = await playerService.takeCredits(playerId, amount);
      return result;
    } catch (error) {
      return rejectWithValue(error.message);
    }
  }
);

const initialState = {
  id: null,
  name: "",
  credits: 0,
  currentGameId: null,
  // When the player confirmed that they read the rules; null until then (the game asks for it)
  regoleAccettateIl: null,
  // The server says the player has not accepted the current terms of use: the app asks first
  terminiDaAccettare: false,
  isLoading: false,
  error: null,
  // False until the first check for an existing session has finished
  sessionChecked: false,
  // 'player' or 'admin': it decides only what the screens show, the server decides what is allowed
  role: "player",
  // An admin reset the password: until the player chooses their own, the server accepts nothing else
  mustChangePassword: false,
  // The address of the player and whether it is verified: { address, verified }, or null if they have none
  email: null,
};

// What is kept of the e-mail the server sends: not the flag that says whether a code left with that request
const toEmailState = (email) => (email ? { address: email.address, verified: Boolean(email.verified) } : null);

const applyPlayer = (
  state,
  player,
  role = player.role,
  mustChangePassword = player.mustChangePassword === true,
  email = player.email,
) => {
  state.email = toEmailState(email);
  state.role = role ?? "player";
  state.mustChangePassword = mustChangePassword;
  state.id = player.id;
  state.name = player.name;
  state.credits = player.credits;
  state.currentGameId = player.currentGameId;
  state.regoleAccettateIl = player.regoleAccettateIl ?? null;
  // When the player saw the tutorial; null if never; undefined if the server does not say (an old one): then it is never shown by itself
  state.tutorialVistoIl = player.tutorialVistoIl;
  state.terminiDaAccettare = player.terminiDaAccettare === true;
};

const noSession = { ...initialState, sessionChecked: true };

const playerSlice = createSlice({
  name: "player",
  initialState,
  reducers: {
    setPlayer: (state, action) => {
      return { ...state, ...action.payload };
    },
    updateCredits: (state, action) => {
      state.credits = action.payload;
    },
    setCurrentGameId: (state, action) => {
      state.currentGameId = action.payload;
    },
    setRole: (state, action) => {
      state.role = action.payload;
    },
    clearPlayer: () => noSession,
    clearError: (state) => {
      state.error = null;
    },
  },
  extraReducers: (builder) => {
    builder
      // Register and login
      .addCase(registerAccount.pending, (state) => {
        state.isLoading = true;
        state.error = null;
      })
      .addCase(registerAccount.fulfilled, (state, action) => {
        state.isLoading = false;
        applyPlayer(state, action.payload.player, action.payload.role, action.payload.mustChangePassword === true, action.payload.email);
      })
      .addCase(registerAccount.rejected, (state, action) => {
        state.isLoading = false;
        state.error = action.meta?.underFields ? null : action.payload;
      })
      .addCase(login.pending, (state) => {
        state.isLoading = true;
        state.error = null;
      })
      .addCase(login.fulfilled, (state, action) => {
        state.isLoading = false;
        applyPlayer(state, action.payload.player, action.payload.role, action.payload.mustChangePassword === true, action.payload.email);
      })
      // The new password: the session that comes back is the one of the player, free to play
      .addCase(changePassword.fulfilled, (state, action) => {
        applyPlayer(state, action.payload.player, action.payload.role, false, action.payload.email);
      })
      // The e-mail: the server answers with the state of the address after each step
      .addCase(setEmail.fulfilled, (state, action) => {
        state.email = toEmailState(action.payload);
      })
      .addCase(requestEmailCode.fulfilled, (state, action) => {
        state.email = toEmailState(action.payload);
      })
      .addCase(verifyEmail.fulfilled, (state, action) => {
        state.email = toEmailState(action.payload);
      })
      .addCase(login.rejected, (state, action) => {
        state.isLoading = false;
        state.error = action.meta?.underFields ? null : action.payload;
      })
      // Restore session
      .addCase(restoreSession.fulfilled, (state, action) => {
        state.sessionChecked = true;
        if (action.payload) {
          applyPlayer(state, action.payload);
        }
      })
      .addCase(restoreSession.rejected, (state) => {
        state.sessionChecked = true;
      })
      // Logout: even if the server cannot be reached, this device forgets the player
      .addCase(logout.fulfilled, () => noSession)
      .addCase(logout.rejected, () => noSession)
      // Fetch player
      .addCase(fetchPlayer.pending, (state) => {
        state.isLoading = true;
      })
      .addCase(fetchPlayer.fulfilled, (state, action) => {
        state.isLoading = false;
        state.id = action.payload.id;
        state.name = action.payload.name;
        state.credits = action.payload.credits;
        state.currentGameId = action.payload.currentGameId;
        state.regoleAccettateIl = action.payload.regoleAccettateIl ?? null;
      })
      .addCase(fetchPlayer.rejected, (state, action) => {
        state.isLoading = false;
        state.error = action.payload;
      })
      // The tutorial seen
      .addCase(segnaTutorialVisto.fulfilled, (state, action) => {
        state.tutorialVistoIl = action.payload.tutorialVistoIl;
      })
      // Rules confirmation
      .addCase(acceptRules.pending, (state) => {
        state.isLoading = true;
        state.error = null;
      })
      .addCase(acceptRules.fulfilled, (state, action) => {
        state.isLoading = false;
        state.regoleAccettateIl = action.payload.regoleAccettateIl;
      })
      .addCase(acceptRules.rejected, (state, action) => {
        state.isLoading = false;
        state.error = action.payload;
      })
      // Acceptance of the terms of use
      .addCase(acceptTerms.pending, (state) => {
        state.isLoading = true;
        state.error = null;
      })
      .addCase(acceptTerms.fulfilled, (state) => {
        state.isLoading = false;
        state.terminiDaAccettare = false;
      })
      .addCase(acceptTerms.rejected, (state, action) => {
        state.isLoading = false;
        state.error = action.payload;
      })
      // Take credits
      .addCase(takeCredits.pending, (state) => {
        state.isLoading = true;
      })
      .addCase(takeCredits.fulfilled, (state, action) => {
        state.isLoading = false;
        state.credits = action.payload.credits;
      })
      .addCase(takeCredits.rejected, (state, action) => {
        state.isLoading = false;
        state.error = action.payload;
      });
  },
});

export const { setPlayer, updateCredits, setCurrentGameId, setRole, clearPlayer, clearError } = playerSlice.actions;
export default playerSlice.reducer;
