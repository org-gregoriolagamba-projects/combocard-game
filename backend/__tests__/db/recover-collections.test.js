/**
 * Recovery of the collections lost by the finished games, against a real database
 *
 * Run when TEST_DATABASE_URL is set, skipped otherwise. The suite works in a schema of its own. It builds the state
 * that the bug left (a finished game saved without the players who left, with the winners still in `collezioni`),
 * runs the recovery and reads the statistics.
 */

import pg from 'pg';
import { runMigrations } from '../../src/db/migrate.js';
import { createPostgresStore } from '../../src/db/store.js';
import { planRecovery, applyRecovery, summarize } from '../../src/db/recoverCollections.js';

const url = process.env.TEST_DATABASE_URL;
const describeWithDb = url ? describe : describe.skip;

const OPEN = { vinto: false, vincitore: null };
const collezioni = (vinte = {}) => ({
  tris: { ...OPEN }, sequenza: { ...OPEN }, scopa: { ...OPEN }, napola: { ...OPEN }, combocard_reale: { ...OPEN }, ...vinte,
});

describeWithDb('the recovery of the collections, from the database', () => {
  let pool;
  let store;
  const SCHEMA = 'test_recover_collections';

  beforeAll(async () => {
    const admin = new pg.Pool({ connectionString: url });
    await admin.query(`DROP SCHEMA IF EXISTS ${SCHEMA} CASCADE`);
    await admin.query(`CREATE SCHEMA ${SCHEMA}`);
    await admin.end();
    pool = new pg.Pool({ connectionString: url, options: `-c search_path=${SCHEMA}` });
  });

  beforeEach(async () => {
    await pool.query('DROP TABLE IF EXISTS email_codes, announcement, maintenance, game_settings, audit_log, refresh_tokens, user_accounts, credit_transactions, games, players, schema_migrations CASCADE');
    await runMigrations(pool);
    store = createPostgresStore(pool);
    for (const [id, name] of [['p1', 'Anna'], ['p2', 'Bruno']]) {
      await store.createPlayer({ id, name, credits: 0, createdAt: '2026-01-01T00:00:00.000Z' });
      await store.recordCreditsTaken(id, 1000);
    }
  });

  afterAll(async () => {
    await pool.query(`DROP SCHEMA IF EXISTS ${SCHEMA} CASCADE`);
    await pool.end();
  });

  // A game as the bug left it: Anna and Bruno paid, Anna won the tris, both left the finished game
  const gameWithoutPlayers = async (id, { status = 'finished', winners = { tris: { vinto: true, vincitore: 'p1' } } } = {}) => {
    const g = {
      id, status, isPrivate: false, requiredCredits: 100, maxPlayers: 4, montepremi: 200, createdBy: 'p1',
      players: [], collezioni: collezioni(winners), mazzo: [], createdAt: '2026-01-01T00:00:00.000Z',
    };
    await store.saveGame(g, [
      { playerId: 'p1', gameId: id, type: 'game_entry', amount: -100 },
      { playerId: 'p2', gameId: id, type: 'game_entry', amount: -100 },
    ]);
  };

  test('before: the statistics miss the collections; after: they count them', async () => {
    await gameWithoutPlayers('g1');
    expect((await store.playerStats('p1')).collezioniVinte.tris).toBe(0);

    const plan = await planRecovery(pool);
    await applyRecovery(pool, plan);

    const stats = await store.playerStats('p1');
    expect(stats).toMatchObject({ partiteGiocate: 1, partiteConCollezione: 1 });
    expect(stats.collezioniVinte.tris).toBe(1);
    expect((await store.playerStats('p2')).partiteConCollezione).toBe(0);
  });

  test('the check alone writes nothing', async () => {
    await gameWithoutPlayers('g1');

    const plan = await planRecovery(pool);

    expect(summarize(plan)).toMatchObject({ games: 1, playersAdded: 2, collections: { tris: 1 } });
    const { rows } = await pool.query("SELECT jsonb_array_length(state->'players') AS n FROM games WHERE id = 'g1'");
    expect(rows[0].n).toBe(0);
  });

  test('running it twice changes nothing the second time', async () => {
    await gameWithoutPlayers('g1');
    await applyRecovery(pool, await planRecovery(pool));
    const { rows: before } = await pool.query("SELECT state FROM games WHERE id = 'g1'");

    const second = await planRecovery(pool);
    await applyRecovery(pool, second);

    expect(second.games).toHaveLength(0);
    const { rows: after } = await pool.query("SELECT state FROM games WHERE id = 'g1'");
    expect(after[0].state).toEqual(before[0].state);
  });

  test('a game that is not finished is never touched, and the credits and the movements stay as they are', async () => {
    await gameWithoutPlayers('g1', { status: 'playing' });
    const { rows: credits } = await pool.query('SELECT id, credits FROM players ORDER BY id');
    const { rows: movements } = await pool.query('SELECT count(*)::int AS n FROM credit_transactions');

    await applyRecovery(pool, await planRecovery(pool));

    const { rows } = await pool.query("SELECT jsonb_array_length(state->'players') AS n FROM games WHERE id = 'g1'");
    expect(rows[0].n).toBe(0);
    expect((await pool.query('SELECT id, credits FROM players ORDER BY id')).rows).toEqual(credits);
    expect((await pool.query('SELECT count(*)::int AS n FROM credit_transactions')).rows).toEqual(movements);
  });

  test('the creator is the first player of the rebuilt game', async () => {
    await gameWithoutPlayers('g1');

    await applyRecovery(pool, await planRecovery(pool));

    const { rows } = await pool.query("SELECT state->'players'->0->>'name' AS creatore FROM games WHERE id = 'g1'");
    expect(rows[0].creatore).toBe('Anna');
  });
});
