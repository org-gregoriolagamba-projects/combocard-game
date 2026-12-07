/**
 * Game Slice
 * 
 * Redux slice for game state management.
 */

import { createSlice, createAsyncThunk } from "@reduxjs/toolkit";
import * as gameService from "../../services/gameService";
import { logout } from "./playerSlice";

// Async thunks
export const fetchLobby = createAsyncThunk(
  "game/fetchLobby",
  async (_, { rejectWithValue }) => {
    try {
      const lobbies = await gameService.getLobby();
      return lobbies;
    } catch (error) {
      return rejectWithValue(error.message);
    }
  }
);

export const createGame = createAsyncThunk(
  "game/create",
  async (options, { rejectWithValue }) => {
    try {
      const result = await gameService.createGame(options);
      return result;
    } catch (error) {
      return rejectWithValue(error.message);
    }
  }
);

// Rigioca: a new game, by invitation, from a finished one. A refusal keeps the status, because a 409 (somebody asked before) is not an error to show alone
export const startRematch = createAsyncThunk(
  "game/rematch",
  async ({ gameId }, { rejectWithValue }) => {
    try {
      return await gameService.rematchGame(gameId);
    } catch (error) {
      return rejectWithValue({ message: error.message, status: error.status });
    }
  }
);

export const joinGame = createAsyncThunk(
  "game/join",
  async ({ gameId }, { rejectWithValue }) => {
    try {
      const result = await gameService.joinGame(gameId);
      return { ...result, gameId };
    } catch (error) {
      return rejectWithValue(error.message);
    }
  }
);

// The answer names the game: the player did not know its id
export const joinGameByCode = createAsyncThunk(
  "game/joinByCode",
  async ({ code }, { rejectWithValue }) => {
    try {
      return await gameService.joinGameByCode(code);
    } catch (error) {
      return rejectWithValue(error.message);
    }
  }
);

export const startGame = createAsyncThunk(
  "game/start",
  async ({ gameId }, { rejectWithValue }) => {
    try {
      const result = await gameService.startGame(gameId);
      return result;
    } catch (error) {
      return rejectWithValue(error.message);
    }
  }
);

export const drawCard = createAsyncThunk(
  "game/draw",
  async ({ gameId }, { rejectWithValue }) => {
    try {
      const result = await gameService.drawCard(gameId);
      return result;
    } catch (error) {
      // retryAfter: the seconds the server says are left (429): the reducer starts the wait from them
      return rejectWithValue(error.message, { retryAfter: error.retryAfter });
    }
  }
);

// The creator pauses the game and takes it up again: the server answers with the pause (or null), and the event of the room
// says the same to the others
export const pausaPartita = createAsyncThunk("game/pausa", async ({ gameId }, { rejectWithValue }) => {
  try {
    return await gameService.pausaPartita(gameId);
  } catch (error) {
    return rejectWithValue(error.message);
  }
});

export const riprendiPartita = createAsyncThunk("game/riprendi", async ({ gameId }, { rejectWithValue }) => {
  try {
    return await gameService.riprendiPartita(gameId);
  } catch (error) {
    return rejectWithValue(error.message);
  }
});

export const playJolly = createAsyncThunk(
  "game/useJolly",
  async ({ gameId, row, col, tipo }, { rejectWithValue }) => {
    try {
      const result = await gameService.useJolly(gameId, { row, col, tipo });
      return { ...result, row, col };
    } catch (error) {
      return rejectWithValue(error.message);
    }
  }
);

// Declaring the jolly pauses the draws for everybody while the player chooses the card
export const declareJolly = createAsyncThunk(
  "game/declareJolly",
  async ({ gameId, tipo }, { rejectWithValue }) => {
    try {
      return await gameService.startJollyChoice(gameId, tipo);
    } catch (error) {
      return rejectWithValue(error.message);
    }
  }
);

export const releaseJolly = createAsyncThunk(
  "game/releaseJolly",
  async ({ gameId }, { rejectWithValue }) => {
    try {
      return await gameService.cancelJollyChoice(gameId);
    } catch (error) {
      return rejectWithValue(error.message);
    }
  }
);

export const leaveGame = createAsyncThunk(
  "game/leave",
  async ({ gameId }, { rejectWithValue }) => {
    try {
      const result = await gameService.leaveGame(gameId);
      return result;
    } catch (error) {
      return rejectWithValue(error.message);
    }
  }
);

const initialState = {
  // Current game
  currentGameId: null,
  game: null,
  currentPlayer: null,
  
  // Card state
  ultimaCartaEstratta: null,
  
  // Jolly state
  jollyMode: null,
  
  // Lobby
  lobbies: [],
  // When the list of the hall was last refreshed: a refresh that fails leaves it, so the screen can say the list is old
  lobbyAggiornataIl: null,
  
  // Loading/Error
  isLoading: false,
  error: null,
  
  // Draw cooldown
  drawCooldown: 0,
};

// The turn of the draws comes with the times left; the moment it arrives lets the screen count them down
const conRicevuto = (game) =>
  game?.turno ? { ...game, turno: { ...game.turno, ricevutoA: Date.now() } } : game;

// Entering another game: nothing of the one before stays (the last card and the Jolly would show on the new one)
const dimenticaLaPrecedente = (state) => {
  state.ultimaCartaEstratta = null;
  state.jollyMode = null;
};

const gameSlice = createSlice({
  name: "game",
  initialState,
  reducers: {
    setGame: (state, action) => {
      state.game = conRicevuto(action.payload);
    },
    // A new turn of the draws (the event of the server)
    setTurno: (state, action) => {
      if (state.game) {
        state.game.turno = { ...action.payload, ricevutoA: Date.now() };
      }
    },
    setCurrentPlayer: (state, action) => {
      state.currentPlayer = action.payload;
    },
    resumeGame: (state, action) => {
      const { game, currentPlayer } = action.payload;
      state.currentGameId = game.id;
      state.game = conRicevuto(game);
      state.currentPlayer = currentPlayer;
    },
    setUltimaCartaEstratta: (state, action) => {
      state.ultimaCartaEstratta = action.payload;
    },
    setJollyMode: (state, action) => {
      state.jollyMode = action.payload;
    },
    // Who is choosing the jolly card now, or null. The server sends it with the game too.
    setJollyInCorso: (state, action) => {
      if (state.game) {
        state.game.jollyInCorso = action.payload;
      }
    },
    // The pause ends. With a player, only if it is that player's pause: an old message
    // must not end the pause of someone else.
    clearJollyInCorso: (state, action) => {
      const playerId = action.payload;
      if (state.game && (!playerId || state.game.jollyInCorso?.playerId === playerId)) {
        state.game.jollyInCorso = null;
      }
    },
    // The pause of the creator ({ da, di }), or null when the game goes on
    setPausa: (state, action) => {
      if (state.game) {
        state.game.pausa = action.payload;
      }
    },
    setDrawCooldown: (state, action) => {
      state.drawCooldown = action.payload;
    },
    decrementDrawCooldown: (state) => {
      if (state.drawCooldown > 0) {
        state.drawCooldown -= 1;
      }
    },
    updatePlayerCards: (state, action) => {
      const { row, col, covered } = action.payload;
      if (state.currentPlayer && state.currentPlayer.coperte) {
        state.currentPlayer.coperte[row][col] = covered;
      }
    },
    updatePlayerGettoni: (state, action) => {
      if (state.currentPlayer) {
        state.currentPlayer.gettoni = action.payload;
      }
    },
    // The new game of a rematch is gone (the invitation ended or was cancelled): the finished game forgets it, and the end
    // screen offers "Rigioca" again
    rimuoviRigioca: (state, action) => {
      if (state.game?.rigioca?.gameId === action.payload) {
        delete state.game.rigioca;
      }
    },
    clearGame: (state) => {
      state.currentGameId = null;
      state.game = null;
      state.currentPlayer = null;
      state.ultimaCartaEstratta = null;
      state.jollyMode = null;
      state.drawCooldown = 0;
    },
    clearError: (state) => {
      state.error = null;
    },
  },
  extraReducers: (builder) => {
    builder
      // The next player in the same browser starts with no game (logout also fails when the session is already gone)
      .addCase(logout.fulfilled, () => initialState)
      .addCase(logout.rejected, () => initialState)
      // Fetch lobby
      .addCase(fetchLobby.pending, (state) => {
        state.isLoading = true;
      })
      .addCase(fetchLobby.fulfilled, (state, action) => {
        state.isLoading = false;
        state.lobbies = action.payload;
        state.lobbyAggiornataIl = Date.now();
      })
      .addCase(fetchLobby.rejected, (state, action) => {
        state.isLoading = false;
        state.error = action.payload;
      })
      // The pause of the creator
      .addCase(pausaPartita.fulfilled, (state, action) => {
        if (state.game) {
          state.game.pausa = action.payload?.pausa ?? null;
        }
      })
      .addCase(riprendiPartita.fulfilled, (state) => {
        if (state.game) {
          state.game.pausa = null;
        }
      })
      // Create game
      .addCase(createGame.pending, (state) => {
        state.isLoading = true;
      })
      .addCase(createGame.fulfilled, (state, action) => {
        state.isLoading = false;
        dimenticaLaPrecedente(state);
        state.currentGameId = action.payload.gameId;
        state.game = conRicevuto(action.payload.game);
      })
      .addCase(createGame.rejected, (state, action) => {
        state.isLoading = false;
        state.error = action.payload;
      })
      // Rigioca: the player is in the new game, as after creating one
      .addCase(startRematch.fulfilled, (state, action) => {
        dimenticaLaPrecedente(state);
        state.currentGameId = action.payload.gameId;
        state.game = conRicevuto(action.payload.game);
      })
      // Join game
      .addCase(joinGame.pending, (state) => {
        state.isLoading = true;
      })
      // The game that is read after joining replaces it: until then there is none, not the old one
      .addCase(joinGameByCode.fulfilled, (state, action) => {
        dimenticaLaPrecedente(state);
        state.game = null;
        state.currentGameId = action.payload.gameId;
      })
      .addCase(joinGame.fulfilled, (state, action) => {
        state.isLoading = false;
        dimenticaLaPrecedente(state);
        state.game = null;
        state.currentGameId = action.payload.gameId;
        state.currentPlayer = action.payload.player;
      })
      .addCase(joinGame.rejected, (state, action) => {
        state.isLoading = false;
        state.error = action.payload;
      })
      // Start game
      .addCase(startGame.fulfilled, (state, action) => {
        state.game = conRicevuto(action.payload.game);
      })
      // Draw card
      .addCase(drawCard.fulfilled, (state, action) => {
        state.ultimaCartaEstratta = action.payload.carta;
        // The wait of the game (its own copy of the settings); without it no wait is invented, the server answers 429
        state.drawCooldown = state.game?.settings?.drawCooldownSeconds ?? 0;
      })
      // Too soon (429): the wait starts again from the seconds the server says are left
      .addCase(drawCard.rejected, (state, action) => {
        const seconds = action.meta?.retryAfter;
        if (seconds > 0) {
          state.drawCooldown = seconds;
        }
      })
      // Declare the jolly: the answer carries the pause that has started
      .addCase(declareJolly.fulfilled, (state, action) => {
        if (state.game && action.payload?.jollyInCorso) {
          state.game.jollyInCorso = action.payload.jollyInCorso;
        }
      })
      // The jolly is used: the pause is over
      .addCase(playJolly.fulfilled, (state) => {
        if (state.game) {
          state.game.jollyInCorso = null;
        }
      })
      // Leave game
      .addCase(leaveGame.fulfilled, (state) => {
        state.currentGameId = null;
        state.game = null;
        state.currentPlayer = null;
        state.ultimaCartaEstratta = null;
        state.jollyMode = null;
      });
  },
});

export const {
  setGame,
  setTurno,
  setCurrentPlayer,
  resumeGame,
  setUltimaCartaEstratta,
  setJollyMode,
  setJollyInCorso,
  clearJollyInCorso,
  setPausa,
  setDrawCooldown,
  decrementDrawCooldown,
  updatePlayerCards,
  updatePlayerGettoni,
  clearGame,
  rimuoviRigioca,
  clearError,
} = gameSlice.actions;

export default gameSlice.reducer;
