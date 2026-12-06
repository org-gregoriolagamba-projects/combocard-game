/**
 * Settings Slice Tests
 *
 * The game settings of the server: read when the player is known, kept while the app runs.
 * Only the last request counts; a failure never replaces values that were already read.
 */

import settingsReducer, { clearSettings, fetchSettings } from '../../store/slices/settingsSlice';
import { clearPlayer, logout } from '../../store/slices/playerSlice';
import { createTestStore } from '../test-utils';
import * as settingsService from '../../services/settingsService';

vi.mock('../../services/settingsService');

const initial = { values: null, limits: null, ritmi: null, status: 'idle', error: null, requestId: null };
const RITMI = { tranquillo: { attesaSeconds: 15, turnoSeconds: 120, cartellini: false }, normale: { attesaSeconds: 8, turnoSeconds: 60, cartellini: true }, veloce: { attesaSeconds: 5, turnoSeconds: 45, cartellini: true } };
const VALUES = { minPlayers: 2, maxPlayers: 10, requiredCredits: 100, jollyHoldSeconds: 30, jollyMaxDeclarations: 3, drawCooldownSeconds: 8 };
const LIMITS = { requiredCredits: { min: 1, max: 10000 } };
const answer = (values = VALUES) => ({ values, limits: LIMITS, defaults: VALUES, ritmi: RITMI });
// A state with the values already read, as the app has it after the first answer
const readyState = () => {
  const loading = settingsReducer(initial, fetchSettings.pending('r0'));
  return settingsReducer(loading, fetchSettings.fulfilled(answer(), 'r0'));
};

describe('settingsSlice', () => {
  test('starts idle, with no values', () => {
    expect(settingsReducer(undefined, { type: 'unknown' })).toEqual(initial);
  });

  test('a request in progress is loading', () => {
    expect(settingsReducer(initial, fetchSettings.pending('r1'))).toMatchObject({ status: 'loading', requestId: 'r1' });
  });

  test('the answer also gives the three rhythms of a game, with the numbers of the moment; an answer without them leaves none', () => {
    let state = settingsReducer(initial, fetchSettings.pending('r1'));
    state = settingsReducer(state, fetchSettings.fulfilled(answer(), 'r1'));
    expect(state.ritmi).toEqual(RITMI);

    const senza = { values: VALUES, limits: LIMITS, defaults: VALUES };
    let altro = settingsReducer(initial, fetchSettings.pending('r2'));
    altro = settingsReducer(altro, fetchSettings.fulfilled(senza, 'r2'));
    expect(altro.ritmi).toBeNull();
  });

  test('the answer gives the values and the limits, and the state is ready', () => {
    let state = settingsReducer(initial, fetchSettings.pending('r1'));
    state = settingsReducer(state, fetchSettings.fulfilled(answer(), 'r1'));

    expect(state).toMatchObject({ values: VALUES, limits: LIMITS, status: 'ready', error: null });
  });

  test('a failure with no values read before is an error, with the message', () => {
    let state = settingsReducer(initial, fetchSettings.pending('r1'));
    state = settingsReducer(state, fetchSettings.rejected(null, 'r1', undefined, 'Impossibile contattare il server'));

    expect(state).toMatchObject({ values: null, status: 'error', error: 'Impossibile contattare il server' });
  });

  test('a failure after the values were read leaves them, and the state stays ready', () => {
    let state = readyState();
    state = settingsReducer(state, fetchSettings.pending('r1'));
    expect(state.status).toBe('ready');
    state = settingsReducer(state, fetchSettings.rejected(null, 'r1', undefined, 'Impossibile contattare il server'));

    expect(state).toMatchObject({ values: VALUES, status: 'ready', error: null });
  });

  test('two requests in flight: the last one wins, even if the old one answers after it', () => {
    const older = { ...VALUES, maxPlayers: 6 };
    const newer = { ...VALUES, maxPlayers: 8 };
    let state = settingsReducer(initial, fetchSettings.pending('old'));
    state = settingsReducer(state, fetchSettings.pending('new'));
    state = settingsReducer(state, fetchSettings.fulfilled(answer(newer), 'new'));
    state = settingsReducer(state, fetchSettings.fulfilled(answer(older), 'old'));

    expect(state.values.maxPlayers).toBe(8);
  });

  test('an old failure does not spoil the answer of the last request', () => {
    let state = settingsReducer(initial, fetchSettings.pending('old'));
    state = settingsReducer(state, fetchSettings.pending('new'));
    state = settingsReducer(state, fetchSettings.fulfilled(answer(), 'new'));
    state = settingsReducer(state, fetchSettings.rejected(null, 'old', undefined, 'Impossibile contattare il server'));

    expect(state).toMatchObject({ values: VALUES, status: 'ready', error: null });
  });

  test.each([
    ['clearSettings', clearSettings()],
    ['clearPlayer', clearPlayer()],
    ['logout.fulfilled', logout.fulfilled(undefined, 'r')],
    ['logout.rejected', logout.rejected(null, 'r')],
  ])('%s empties the settings', (_name, action) => {
    expect(settingsReducer(readyState(), action)).toEqual(initial);
  });
});

describe('fetchSettings, with the service', () => {
  test.each([
    ['nothing', undefined],
    ['an answer without the values', { limits: LIMITS }],
    ['an answer without the limits', { values: VALUES }],
  ])('%s is an error to show, not a crash', async (_name, answerOfTheServer) => {
    settingsService.getSettings.mockResolvedValue(answerOfTheServer);
    const store = createTestStore();

    await store.dispatch(fetchSettings());

    expect(store.getState().settings).toMatchObject({ values: null, status: 'error' });
    expect(store.getState().settings.error).toMatch(/riprova/i);
  });

  test('a good answer fills the state', async () => {
    settingsService.getSettings.mockResolvedValue(answer());
    const store = createTestStore();

    await store.dispatch(fetchSettings());

    expect(store.getState().settings).toMatchObject({ values: VALUES, limits: LIMITS, status: 'ready' });
  });
});
