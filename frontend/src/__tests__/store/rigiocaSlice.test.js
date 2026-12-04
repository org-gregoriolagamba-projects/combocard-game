import { configureStore } from '@reduxjs/toolkit';
import rigiocaReducer, { addInvito, removeInvito, clearInviti, fetchInviti } from '../../store/slices/rigiocaSlice';
import * as gameService from '../../services/gameService';
import { logout } from '../../store/slices/playerSlice';

vi.mock('../../services/gameService');

const store = () => configureStore({ reducer: { rigioca: rigiocaReducer } });
const invito = (extra = {}) => ({ gameId: 'g2', daGameId: 'g1', creatore: 'Anna', maxPlayers: 4, requiredCredits: 150, scadenzaIn: 600000, ...extra });

describe('rigiocaSlice: the invitations to a rematch', () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: new Date('2026-12-04T10:00:00Z'), toFake: ['Date'] });
  });
  afterEach(() => vi.useRealTimers());

  test('starts with none', () => {
    expect(store().getState().rigioca.inviti).toEqual([]);
  });

  test('an invitation that arrives is kept with the moment it ends, from the time left that the server says', () => {
    const s = store();

    s.dispatch(addInvito(invito()));

    expect(s.getState().rigioca.inviti).toEqual([
      { gameId: 'g2', daGameId: 'g1', creatore: 'Anna', maxPlayers: 4, requiredCredits: 150, scade: Date.now() + 600000 },
    ]);
  });

  test('the same game twice is one invitation, with the newer data', () => {
    const s = store();
    s.dispatch(addInvito(invito({ creatore: 'Anna' })));

    s.dispatch(addInvito(invito({ creatore: 'Anna Maria', scadenzaIn: 300000 })));

    expect(s.getState().rigioca.inviti).toHaveLength(1);
    expect(s.getState().rigioca.inviti[0]).toMatchObject({ creatore: 'Anna Maria', scade: Date.now() + 300000 });
  });

  test('removeInvito takes one away by the id of the game, and clearInviti all', () => {
    const s = store();
    s.dispatch(addInvito(invito()));
    s.dispatch(addInvito(invito({ gameId: 'g4', daGameId: 'g3' })));

    s.dispatch(removeInvito('g2'));
    expect(s.getState().rigioca.inviti.map((i) => i.gameId)).toEqual(['g4']);

    s.dispatch(clearInviti());
    expect(s.getState().rigioca.inviti).toEqual([]);
  });

  test('fetchInviti replaces them with what the server says now', async () => {
    gameService.getRematchInvites.mockResolvedValue([invito(), invito({ gameId: 'g4', daGameId: 'g3', scadenzaIn: 120000 })]);
    const s = store();
    s.dispatch(addInvito(invito({ gameId: 'vecchio' })));

    await s.dispatch(fetchInviti());

    expect(s.getState().rigioca.inviti.map((i) => i.gameId)).toEqual(['g2', 'g4']);
    expect(s.getState().rigioca.inviti[1].scade).toBe(Date.now() + 120000);
  });

  test('an answer that is not a list counts as none', async () => {
    gameService.getRematchInvites.mockResolvedValue(undefined);
    const s = store();
    s.dispatch(addInvito(invito()));

    await s.dispatch(fetchInviti());

    expect(s.getState().rigioca.inviti).toEqual([]);
  });

  test('if the server cannot be read the invitations that were known stay, and nothing throws', async () => {
    gameService.getRematchInvites.mockRejectedValue(new Error('giù'));
    const s = store();
    s.dispatch(addInvito(invito()));

    await s.dispatch(fetchInviti());

    expect(s.getState().rigioca.inviti.map((i) => i.gameId)).toEqual(['g2']);
  });

  test('logout throws away the invitations: the next player in the same browser must not see them', () => {
    const s = store();
    s.dispatch(addInvito(invito()));

    s.dispatch(logout.fulfilled());
    expect(s.getState().rigioca.inviti).toEqual([]);

    s.dispatch(addInvito(invito()));
    s.dispatch(logout.rejected());
    expect(s.getState().rigioca.inviti).toEqual([]);
  });
});
