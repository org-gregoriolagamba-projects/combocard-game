/**
 * Rebuild of the players of a finished game (pure part of the recovery script)
 *
 * Before the fix of the statistics, the players who left a finished game were removed from the saved game, and with
 * them the collections they had won. The saved game still says who won each collection (`collezioni.<tipo>.vincitore`)
 * and the movements say who paid the fee: that is enough to put back what the statistics read.
 */

import { rebuildGame } from '../../src/db/recoverCollections.js';

const OPEN = { vinto: false, vincitore: null };
const stato = (overrides = {}) => ({
  id: 'g1',
  status: 'finished',
  createdBy: 'anna',
  players: [],
  collezioni: { tris: { ...OPEN }, sequenza: { ...OPEN }, scopa: { ...OPEN }, napola: { ...OPEN }, combocard_reale: { ...OPEN } },
  ...overrides,
});
const vinta = (vincitore) => ({ vinto: true, vincitore });
const ANNA = { id: 'anna', name: 'Anna' };
const BRUNO = { id: 'bruno', name: 'Bruno' };
const CARLO = { id: 'carlo', name: 'Carlo' };

describe('rebuildGame', () => {
  test('puts back every player who paid the fee, with the collections they won', () => {
    const state = stato({ collezioni: { ...stato().collezioni, tris: vinta('bruno'), combocard_reale: vinta('anna') } });

    const result = rebuildGame(state, [ANNA, BRUNO]);

    expect(result.added.map((p) => p.id)).toEqual(['anna', 'bruno']);
    expect(result.state.players.find((p) => p.id === 'anna')).toMatchObject({ name: 'Anna', collezioni: ['combocard_reale'], ricostruito: true });
    expect(result.state.players.find((p) => p.id === 'bruno')).toMatchObject({ name: 'Bruno', collezioni: ['tris'], ricostruito: true });
  });

  test('a collection shared by several players (an array of winners) goes to each of them', () => {
    const state = stato({ collezioni: { ...stato().collezioni, scopa: vinta(['anna', 'bruno']) } });

    const { state: next } = rebuildGame(state, [ANNA, BRUNO]);

    expect(next.players.map((p) => p.collezioni)).toEqual([['scopa'], ['scopa']]);
  });

  test('a player who is still in the game is kept as he is, and gets only the collections he is missing', () => {
    const anna = { id: 'anna', name: 'Anna', cartella: [[1]], collezioni: ['tris'], gettoni: 40 };
    const state = stato({
      players: [anna],
      collezioni: { ...stato().collezioni, tris: vinta('anna'), napola: vinta('anna') },
    });

    const result = rebuildGame(state, [ANNA]);

    expect(result.state.players).toHaveLength(1);
    expect(result.state.players[0]).toMatchObject({ cartella: [[1]], gettoni: 40, collezioni: ['tris', 'napola'] });
    expect(result.added).toEqual([]);
    expect(result.completed).toEqual([{ id: 'anna', collezioni: ['napola'] }]);
  });

  test('a player who left and a player still there: the one there is not duplicated', () => {
    const bruno = { id: 'bruno', name: 'Bruno', collezioni: [] };
    const state = stato({ players: [bruno], collezioni: { ...stato().collezioni, tris: vinta('anna') } });

    const { state: next, added } = rebuildGame(state, [ANNA, BRUNO]);

    expect(next.players.map((p) => p.id).sort()).toEqual(['anna', 'bruno']);
    expect(added.map((p) => p.id)).toEqual(['anna']);
  });

  test('the creator comes first, as the history shows "Partita di <creatore>" from the first player', () => {
    const state = stato({ createdBy: 'anna' });

    const { state: next } = rebuildGame(state, [BRUNO, CARLO, ANNA]);

    expect(next.players.map((p) => p.id)).toEqual(['anna', 'bruno', 'carlo']);
  });

  test('a winner who paid no fee that the movements know of is added too, if the name is known', () => {
    const state = stato({ collezioni: { ...stato().collezioni, tris: vinta('carlo') } });

    const { state: next } = rebuildGame(state, [ANNA], { carlo: 'Carlo' });

    expect(next.players.find((p) => p.id === 'carlo')).toMatchObject({ name: 'Carlo', collezioni: ['tris'] });
  });

  test('a winner with no known name cannot be put back, and is reported', () => {
    const state = stato({ collezioni: { ...stato().collezioni, tris: vinta('ignoto') } });

    const result = rebuildGame(state, [ANNA]);

    expect(result.unknown).toEqual(['ignoto']);
    expect(result.state.players.map((p) => p.id)).not.toContain('ignoto');
  });

  test('nothing to do: a game that already has everyone gives null, and doing it twice changes nothing', () => {
    const state = stato({ collezioni: { ...stato().collezioni, tris: vinta('anna') } });
    const once = rebuildGame(state, [ANNA, BRUNO]);

    expect(rebuildGame(once.state, [ANNA, BRUNO])).toBeNull();
    expect(rebuildGame(stato({ players: [{ id: 'anna', name: 'Anna', collezioni: [] }] }), [ANNA])).toBeNull();
  });

  test('who left a game in progress is already in the record (usciti): not put back among the players, and not counted twice', () => {
    const bruno = { id: 'bruno', name: 'Bruno', collezioni: ['tris'], uscitoIl: '2026-12-01T10:00:00.000Z' };
    const state = stato({ usciti: [bruno], collezioni: { ...stato().collezioni, tris: vinta('bruno') } });

    const result = rebuildGame(state, [ANNA, BRUNO]);

    expect(result.state.players.map((p) => p.id)).toEqual(['anna']);
    expect(result.state.usciti).toEqual([bruno]);
    expect(result.added.map((p) => p.id)).toEqual(['anna']);
  });

  test('a leaver in the record that misses a collection gets it, in the record', () => {
    const bruno = { id: 'bruno', name: 'Bruno', collezioni: [], uscitoIl: '2026-12-01T10:00:00.000Z' };
    const state = stato({
      players: [{ id: 'anna', name: 'Anna', collezioni: [] }],
      usciti: [bruno],
      collezioni: { ...stato().collezioni, scopa: vinta('bruno') },
    });

    const result = rebuildGame(state, [ANNA, BRUNO]);

    expect(result.state.usciti[0].collezioni).toEqual(['scopa']);
    expect(result.completed).toEqual([{ id: 'bruno', collezioni: ['scopa'] }]);
    expect(result.state.players.map((p) => p.id)).toEqual(['anna']);
  });

  test('a game whose leavers are all in the record, with their collections, has nothing to do', () => {
    const state = stato({
      players: [{ id: 'anna', name: 'Anna', collezioni: [] }],
      usciti: [{ id: 'bruno', name: 'Bruno', collezioni: ['tris'] }],
      collezioni: { ...stato().collezioni, tris: vinta('bruno') },
    });

    expect(rebuildGame(state, [ANNA, BRUNO])).toBeNull();
  });

  test('does not change the state it is given', () => {
    const state = stato({ collezioni: { ...stato().collezioni, tris: vinta('anna') } });
    const prima = JSON.stringify(state);

    rebuildGame(state, [ANNA, BRUNO]);

    expect(JSON.stringify(state)).toBe(prima);
  });
});
