/**
 * Player Slice Tests
 */

import playerReducer, {
  setPlayer,
  clearPlayer,
  clearError,
  setRole,
} from '../../store/slices/playerSlice';

describe('playerSlice', () => {
  // Updated to match the actual initialState in playerSlice.js
  const initialState = {
    id: null,
    name: '',
    credits: 0,
    currentGameId: null,
    isLoading: false,
    error: null,
    sessionChecked: false,
    regoleAccettateIl: null,
    terminiDaAccettare: false,
    role: 'player',
    mustChangePassword: false,
    email: null,
  };

  test('should return initial state', () => {
    expect(playerReducer(undefined, { type: 'unknown' })).toEqual(initialState);
  });

  describe('the rules confirmation', () => {
    const player = { id: 'p1', name: 'Anna', credits: 0, currentGameId: null };

    test('a player who never confirmed has no date, one who did has it', () => {
      const nuovo = playerReducer(initialState, { type: 'player/login/fulfilled', payload: { player: { ...player, regoleAccettateIl: null } } });
      const vecchio = playerReducer(initialState, { type: 'player/login/fulfilled', payload: { player: { ...player, regoleAccettateIl: '2026-11-03T10:00:00.000Z' } } });

      expect(nuovo.regoleAccettateIl).toBeNull();
      expect(vecchio.regoleAccettateIl).toBe('2026-11-03T10:00:00.000Z');
    });

    test('the date is restored with the session', () => {
      const state = playerReducer(initialState, { type: 'player/restoreSession/fulfilled', payload: { ...player, regoleAccettateIl: '2026-11-03T10:00:00.000Z' } });

      expect(state.regoleAccettateIl).toBe('2026-11-03T10:00:00.000Z');
    });

    test('confirming stores the date', () => {
      const state = playerReducer({ ...initialState, id: 'p1' }, { type: 'player/acceptRules/fulfilled', payload: { regoleAccettateIl: '2026-11-03T10:00:00.000Z' } });

      expect(state.regoleAccettateIl).toBe('2026-11-03T10:00:00.000Z');
      expect(state.isLoading).toBe(false);
    });

    test('a failed confirmation keeps the player unconfirmed and says why', () => {
      const state = playerReducer({ ...initialState, id: 'p1' }, { type: 'player/acceptRules/rejected', payload: 'Impossibile contattare il server' });

      expect(state.regoleAccettateIl).toBeNull();
      expect(state.error).toBe('Impossibile contattare il server');
    });
  });

  describe('the tutorial seen', () => {
    const player = { id: 'p1', name: 'Anna', credits: 0, currentGameId: null };

    test('a player the server says has not seen it has null; one who saw it has the date; a server that says nothing leaves it unknown', () => {
      const nuovo = playerReducer(initialState, { type: 'player/login/fulfilled', payload: { player: { ...player, tutorialVistoIl: null } } });
      const visto = playerReducer(initialState, { type: 'player/login/fulfilled', payload: { player: { ...player, tutorialVistoIl: '2026-12-08T10:00:00.000Z' } } });
      const ignoto = playerReducer(initialState, { type: 'player/login/fulfilled', payload: { player } });

      expect(nuovo.tutorialVistoIl).toBeNull();
      expect(visto.tutorialVistoIl).toBe('2026-12-08T10:00:00.000Z');
      expect(ignoto.tutorialVistoIl).toBeUndefined();
    });

    test('the date is restored with the session', () => {
      const state = playerReducer(initialState, { type: 'player/restoreSession/fulfilled', payload: { ...player, tutorialVistoIl: '2026-12-08T10:00:00.000Z' } });

      expect(state.tutorialVistoIl).toBe('2026-12-08T10:00:00.000Z');
    });

    test('telling the server stores the date', () => {
      const state = playerReducer({ ...initialState, id: 'p1', tutorialVistoIl: null }, { type: 'player/tutorialVisto/fulfilled', payload: { tutorialVistoIl: '2026-12-08T10:00:00.000Z' } });

      expect(state.tutorialVistoIl).toBe('2026-12-08T10:00:00.000Z');
    });

    test('a failed telling keeps it unseen, without an error on the screen: it will be offered again at the next access', () => {
      const state = playerReducer({ ...initialState, id: 'p1', tutorialVistoIl: null }, { type: 'player/tutorialVisto/rejected', payload: 'Impossibile contattare il server' });

      expect(state.tutorialVistoIl).toBeNull();
      expect(state.error).toBeNull();
    });

    test('the thunk calls the service with the player and gives its answer', async () => {
      const { segnaTutorialVisto } = await import('../../store/slices/playerSlice');
      const playerService = await import('../../services/playerService');
      vi.spyOn(playerService, 'tutorialVisto').mockResolvedValue({ success: true, tutorialVistoIl: '2026-12-08T10:00:00.000Z' });
      const dispatch = vi.fn();

      const azione = await segnaTutorialVisto('p1')(dispatch, () => ({}), undefined);

      expect(playerService.tutorialVisto).toHaveBeenCalledWith('p1');
      expect(azione.payload).toEqual({ success: true, tutorialVistoIl: '2026-12-08T10:00:00.000Z' });
      vi.restoreAllMocks();
    });

    test('the thunk rejects with the message when the server cannot be reached', async () => {
      const { segnaTutorialVisto } = await import('../../store/slices/playerSlice');
      const playerService = await import('../../services/playerService');
      vi.spyOn(playerService, 'tutorialVisto').mockRejectedValue(new Error('Impossibile contattare il server'));

      const azione = await segnaTutorialVisto('p1')(vi.fn(), () => ({}), undefined);

      expect(azione.payload).toBe('Impossibile contattare il server');
      vi.restoreAllMocks();
    });
  });

  describe('acceptance of the terms', () => {
    test('a login of a player who has not accepted says so', () => {
      const state = playerReducer(initialState, {
        type: 'player/login/fulfilled',
        payload: { player: { id: 'p1', name: 'Anna', credits: 0, currentGameId: null, terminiDaAccettare: true }, role: 'player' },
      });

      expect(state.terminiDaAccettare).toBe(true);
    });

    test('a player without the field has nothing to accept (the state of the older tests)', () => {
      const state = playerReducer(initialState, {
        type: 'player/login/fulfilled',
        payload: { player: { id: 'p1', name: 'Anna', credits: 0, currentGameId: null }, role: 'player' },
      });

      expect(state.terminiDaAccettare).toBe(false);
    });

    test('accepting clears it', () => {
      const state = playerReducer(
        { ...initialState, id: 'p1', terminiDaAccettare: true },
        { type: 'player/acceptTerms/fulfilled', payload: { terminiVersione: '2026-1' } },
      );

      expect(state.terminiDaAccettare).toBe(false);
      expect(state.isLoading).toBe(false);
    });

    test('a failed acceptance keeps it to accept and says why', () => {
      const state = playerReducer(
        { ...initialState, id: 'p1', terminiDaAccettare: true },
        { type: 'player/acceptTerms/rejected', payload: 'I testi sono cambiati: ricarica la pagina' },
      );

      expect(state.terminiDaAccettare).toBe(true);
      expect(state.error).toBe('I testi sono cambiati: ricarica la pagina');
    });
  });

  test('should handle setPlayer', () => {
    const player = {
      id: 'player-123',
      name: 'Test Player',
      credits: 100,
    };
    
    const state = playerReducer(initialState, setPlayer(player));
    
    expect(state.id).toBe('player-123');
    expect(state.name).toBe('Test Player');
    expect(state.credits).toBe(100);
  });

  test('should handle clearPlayer', () => {
    const currentState = {
      id: 'player-123',
      name: 'Test Player',
      credits: 100,
      currentGameId: 'game-1',
      isLoading: false,
      error: null,
    };
    
    const state = playerReducer(currentState, clearPlayer());
    
    expect(state).toEqual({ ...initialState, sessionChecked: true });
  });

  test('should handle clearError', () => {
    const currentState = {
      ...initialState,
      error: 'Some error message'
    };

    const state = playerReducer(currentState, clearError());
    
    expect(state.error).toBe(null);
  });
});

describe('playerSlice: the role', () => {
  const player = { id: 'p1', name: 'Anna', credits: 10, currentGameId: null };
  const fresh = playerReducer(undefined, { type: 'unknown' });

  test('a player is a player until the server says otherwise', () => {
    expect(fresh.role).toBe('player');
  });

  test.each([
    ['player/login/fulfilled'],
    ['player/register/fulfilled'],
  ])('%s takes the role from beside the player', (type) => {
    const state = playerReducer(fresh, { type, payload: { accessToken: 't', player, role: 'admin' } });

    expect(state.role).toBe('admin');
    expect(state.name).toBe('Anna');
  });

  test('a login without a role is a player', () => {
    const state = playerReducer({ ...fresh, role: 'admin' }, { type: 'player/login/fulfilled', payload: { accessToken: 't', player } });

    expect(state.role).toBe('player');
  });

  test('restoring the session takes the role of the player', () => {
    const state = playerReducer(fresh, { type: 'player/restoreSession/fulfilled', payload: { ...player, role: 'admin' } });

    expect(state.role).toBe('admin');
  });

  test('setRole changes it (a 403 of the admin area makes a player of whoever was not an admin any more)', () => {
    expect(playerReducer({ ...fresh, role: 'admin' }, setRole('player')).role).toBe('player');
  });

  test('clearing the player forgets the role too', () => {
    expect(playerReducer({ ...fresh, role: 'admin' }, clearPlayer()).role).toBe('player');
  });
});

describe('playerSlice: the e-mail', () => {
  const player = { id: 'p1', name: 'Anna', credits: 10, currentGameId: null };
  const fresh = playerReducer(undefined, { type: 'unknown' });
  const email = { address: 'anna@example.com', verified: false };

  test('there is none until the server says so', () => {
    expect(fresh.email).toBeNull();
  });

  test.each(['player/login/fulfilled', 'player/register/fulfilled', 'player/changePassword/fulfilled'])(
    '%s takes the e-mail that comes beside the player, or null',
    (type) => {
      expect(playerReducer(fresh, { type, payload: { accessToken: 't', player, role: 'player', email } }).email).toEqual(email);
      expect(playerReducer({ ...fresh, email }, { type, payload: { accessToken: 't', player, role: 'player' } }).email).toBeNull();
    },
  );

  test('restoring the session takes the e-mail of the player', () => {
    expect(playerReducer(fresh, { type: 'player/restoreSession/fulfilled', payload: { ...player, role: 'player', email } }).email).toEqual(email);
    expect(playerReducer({ ...fresh, email }, { type: 'player/restoreSession/fulfilled', payload: { ...player, role: 'player', email: null } }).email).toBeNull();
  });

  test.each(['player/setEmail/fulfilled', 'player/requestEmailCode/fulfilled', 'player/verifyEmail/fulfilled'])(
    '%s replaces the e-mail with the one that comes back',
    (type) => {
      const verified = { address: 'anna@example.com', verified: true };
      expect(playerReducer({ ...fresh, email }, { type, payload: verified }).email).toEqual(verified);
    },
  );

  test('the codeSent flag is not kept: it says only what happened to that request', () => {
    const state = playerReducer(fresh, { type: 'player/setEmail/fulfilled', payload: { address: 'a@x.it', verified: false, codeSent: true } });

    expect(state.email).toEqual({ address: 'a@x.it', verified: false });
  });

  test('a logout forgets it', () => {
    expect(playerReducer({ ...fresh, email }, { type: 'player/logout/fulfilled' }).email).toBeNull();
  });
});
