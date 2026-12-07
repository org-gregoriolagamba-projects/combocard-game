/**
 * PostgreSQL Integration Tests
 *
 * Run against a real database when TEST_DATABASE_URL is set, skipped otherwise.
 * WARNING: they drop and recreate the tables, so use a dedicated database.
 */

import { spawnSync } from 'child_process';
import { copyFile, mkdtemp, readdir, rm } from 'fs/promises';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';
import pg from 'pg';
import { runMigrations } from '../../src/db/migrate.js';
import { createPostgresStore, INSUFFICIENT_CREDITS, INVALID_ROLE, INVALID_SETTINGS, LAST_ADMIN, USERNAME_TAKEN } from '../../src/db/store.js';

const backendDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const url = process.env.TEST_DATABASE_URL;
const describeWithDb = url ? describe : describe.skip;

// npm run admin:promote, as the operator runs it, against the test database
const run = (args, databaseUrl) =>
  spawnSync(process.execPath, ['src/db/admin-promote.cli.js', ...args], {
    cwd: backendDir,
    env: { ...process.env, DATABASE_URL: databaseUrl, NODE_ENV: 'test' },
    encoding: 'utf8',
    timeout: 30000,
  });

const game = (overrides = {}) => ({
  id: 'g1',
  status: 'waiting',
  isPrivate: false,
  requiredCredits: 100,
  maxPlayers: 2,
  montepremi: 0,
  players: [{ id: 'p1', name: 'Anna', cartella: [[{ valore: 'A' }]], gettoni: 0 }],
  mazzo: [{ valore: '7', seme: 'coppe' }],
  createdAt: '2026-01-01T00:00:00.000Z',
  ...overrides,
});

const player = { id: 'p1', name: 'Anna', credits: 0, createdAt: '2026-01-01T00:00:00.000Z' };

// A write that fails stays queued and the store tries it again later (5 seconds by default). Here the
// tables are dropped and recreated between tests: a retry that fired in a later test would write the old
// game into the new tables. So a store never retries on its own, and a test that wants the queue flushes it.
const NO_RETRY = { retryDelayMs: 60 * 60 * 1000 };

describeWithDb('PostgreSQL store', () => {
  let pool;
  let store;

  const balance = async (id = 'p1') => {
    const { rows } = await pool.query(
      `SELECT p.credits, COALESCE(SUM(t.amount), 0) AS ledger
       FROM players p LEFT JOIN credit_transactions t ON t.player_id = p.id
       WHERE p.id = $1 GROUP BY p.credits`,
      [id],
    );
    return { credits: Number(rows[0].credits), ledger: Number(rows[0].ledger) };
  };

  beforeAll(() => {
    pool = new pg.Pool({ connectionString: url });
  });

  beforeEach(async () => {
    await pool.query(
      'DROP TABLE IF EXISTS email_codes, announcement, maintenance, game_settings, audit_log, refresh_tokens, user_accounts, credit_transactions, games, players, schema_migrations',
    );
    await runMigrations(pool);
    store = createPostgresStore(pool, NO_RETRY);
  });

  afterAll(async () => {
    await pool.end();
  });

  test('migrations are applied once', async () => {
    await expect(runMigrations(pool)).resolves.toEqual([]);
  });

  test('players and credits taken survive a reload', async () => {
    await store.createPlayer(player);
    await store.recordCreditsTaken('p1', 500);
    await store.recordCreditsTaken('p1', 250);

    const { players } = await createPostgresStore(pool).loadState();

    expect(players.p1).toMatchObject({ name: 'Anna', credits: 750 });
    await expect(balance()).resolves.toEqual({ credits: 750, ledger: 750 });
  });

  test('concurrent takes of credits are all counted', async () => {
    await store.createPlayer(player);
    await Promise.all(Array.from({ length: 20 }, () => store.recordCreditsTaken('p1', 10)));
    await expect(balance()).resolves.toEqual({ credits: 200, ledger: 200 });
  });

  test('taking credits for an unknown player changes nothing', async () => {
    await expect(store.recordCreditsTaken('ghost', 10)).rejects.toThrow('unknown player');
    const { rows } = await pool.query('SELECT count(*)::int AS n FROM credit_transactions');
    expect(rows[0].n).toBe(0);
  });

  test('an active game is restored with its full state', async () => {
    await store.createPlayer(player);
    await store.saveGame(game({ status: 'playing' }));

    const { games, players } = await createPostgresStore(pool).loadState();

    expect(games.g1).toEqual(game({ status: 'playing' }));
    expect(players.p1.currentGameId).toBe('g1');
  });

  test('game movements are stored with the snapshot and keep the balance consistent', async () => {
    await store.createPlayer(player);
    await store.recordCreditsTaken('p1', 500);

    await store.saveGame(game({ status: 'playing' }), [
      { playerId: 'p1', gameId: 'g1', type: 'game_entry', amount: -100 },
    ]);
    await store.saveGame(game({ status: 'finished' }), [
      { playerId: 'p1', gameId: 'g1', type: 'game_payout', amount: 30 },
    ]);

    await expect(balance()).resolves.toEqual({ credits: 430, ledger: 430 });
    const { rows } = await pool.query(
      'SELECT type, balance_after FROM credit_transactions ORDER BY id',
    );
    expect(rows.map((r) => [r.type, Number(r.balance_after)])).toEqual([
      ['credits_taken', 500],
      ['game_entry', 400],
      ['game_payout', 430],
    ]);
  });

  test('finished games stay readable but are not restored into memory', async () => {
    await store.createPlayer(player);
    await store.saveGame(game({ status: 'finished' }));

    const { games, players } = await createPostgresStore(pool).loadState();

    expect(games.g1).toBeUndefined();
    expect(players.p1.currentGameId).toBeNull();
    await expect(store.findGame('g1')).resolves.toMatchObject({ status: 'finished' });
  });

  describe('accounts', () => {
    const account = { username: 'Anna', usernameKey: 'anna', passwordHash: 'hash' };

    test('are stored together with the player', async () => {
      await store.createAccount(player, account);

      await expect(store.findAccountByUsernameKey('anna')).resolves.toEqual({
        playerId: 'p1',
        passwordHash: 'hash',
        role: 'player',
        suspended: false,
        sessionVersion: 0,
        mustChangePassword: false,
        email: null,
        emailVerified: false,
      });
      await expect(store.findAccountById('p1')).resolves.toMatchObject({ playerId: 'p1', role: 'player' });
      const { players } = await createPostgresStore(pool).loadState();
      expect(players.p1.name).toBe('Anna');
    });

    test('with a taken username leave no player behind', async () => {
      await store.createAccount(player, account);

      await expect(store.createAccount({ ...player, id: 'p2' }, account))
        .rejects.toMatchObject({ code: USERNAME_TAKEN });

      const { rows } = await pool.query('SELECT count(*)::int AS n FROM players');
      expect(rows[0].n).toBe(1);
    });

    test('are not required for existing players with duplicate names', async () => {
      await store.createPlayer(player);
      await store.createPlayer({ ...player, id: 'p2' });

      await expect(store.createAccount({ ...player, id: 'p3' }, account)).resolves.toBeUndefined();
    });
  });

  describe('admin: accounts, credits and audit log', () => {
    const system = { type: 'system' };
    const makeAccount = (id, username) =>
      store.createAccount({ ...player, id, name: username }, { username, usernameKey: username.toLowerCase(), passwordHash: 'hash' });

    beforeEach(async () => {
      await makeAccount('p1', 'Anna');
      await makeAccount('p2', 'Carlo Rossi');
      await makeAccount('p3', 'Dario');
      await makeAccount('p4', 'Anna Maria');
      await store.setAccountRole('p3', 'admin', { actor: system });
      await store.recordCreditsTaken('p1', 100);
    });

    test('getAccount gives the account as the admin area shows it, without the password hash, or null', async () => {
      await expect(store.getAccount('p2')).resolves.toEqual({
        playerId: 'p2', username: 'Carlo Rossi', role: 'player', createdAt: expect.any(Date), suspended: false, email: null, emailVerified: false,
      });
      await expect(store.getAccount('ghost')).resolves.toBeNull();
    });

    describe('listAccounts', () => {
      test('lists by name with the total, and never the password hash', async () => {
        const { items, total } = await store.listAccounts();

        expect(total).toBe(4);
        expect(items.map((a) => a.username)).toEqual(['Anna', 'Anna Maria', 'Carlo Rossi', 'Dario']);
        expect(items[0]).toEqual({ playerId: 'p1', username: 'Anna', role: 'player', createdAt: expect.any(Date), suspended: false, email: null, emailVerified: false });
        expect(JSON.stringify(items)).not.toMatch(/hash/);
      });

      test('searches a part of the name without caring about the case, and filters by role', async () => {
        await expect(store.listAccounts({ q: 'ANNA' })).resolves.toMatchObject({ total: 2 });
        await expect(store.listAccounts({ role: 'admin' })).resolves.toMatchObject({ total: 1, items: [{ playerId: 'p3' }] });
      });

      test('pages, with the total of the whole result', async () => {
        const second = await store.listAccounts({ limit: 2, offset: 2 });

        expect(second.items.map((a) => a.playerId)).toEqual(['p2', 'p3']);
        expect(second.total).toBe(4);
      });

      test('the characters of a pattern are searched as they are, not as a pattern', async () => {
        await store.setAccountUsername('p2', { username: '100% Carlo', usernameKey: '100% carlo' }, { actor: system });

        await expect(store.listAccounts({ q: '%' })).resolves.toMatchObject({ total: 1, items: [{ playerId: 'p2' }] });
        await expect(store.listAccounts({ q: '_' })).resolves.toMatchObject({ total: 0 });
        await expect(store.listAccounts({ q: "x' OR '1'='1" })).resolves.toMatchObject({ total: 0 });
      });
    });

    describe('setAccountUsername', () => {
      const rename = (playerId, username) =>
        store.setAccountUsername(playerId, { username, usernameKey: username.toLowerCase() }, { actor: system });

      test('renames the account and the player together, and the new name is the one of the login', async () => {
        await expect(rename('p2', 'Carlo Bianchi'))
          .resolves.toEqual({ playerId: 'p2', username: 'Carlo Bianchi', previousUsername: 'Carlo Rossi', changed: true });

        await expect(store.findAccountByUsernameKey('carlo bianchi')).resolves.toMatchObject({ playerId: 'p2' });
        await expect(store.findAccountByUsernameKey('carlo rossi')).resolves.toBeNull();
        const { players } = await createPostgresStore(pool).loadState();
        expect(players.p2.name).toBe('Carlo Bianchi');
      });

      test('a name in use by another account is refused, and neither the account nor the player changes', async () => {
        await expect(rename('p2', 'ANNA')).rejects.toMatchObject({ code: USERNAME_TAKEN });

        await expect(store.findAccountByUsernameKey('carlo rossi')).resolves.toMatchObject({ playerId: 'p2' });
        const { players } = await createPostgresStore(pool).loadState();
        expect(players.p2.name).toBe('Carlo Rossi');
        const events = await store.listAuditEvents({ targetId: 'p2' });
        expect(events).toEqual([]);
      });

      test('the same name with other capital letters is a change of the account itself; the same again is not', async () => {
        await expect(rename('p1', 'ANNA')).resolves.toMatchObject({ changed: true });
        await expect(rename('p1', 'ANNA')).resolves.toMatchObject({ changed: false });
        await expect(store.listAuditEvents({ targetId: 'p1' })).resolves.toHaveLength(1);
      });

      test('an unknown player gives null; without who does it, it refuses', async () => {
        await expect(rename('ghost', 'Nobody')).resolves.toBeNull();
        await expect(store.setAccountUsername('p1', { username: 'Zeta', usernameKey: 'zeta' })).rejects.toThrow();
      });

      test('two renames to the same name at the same time: one wins, the other is told it is taken', async () => {
        const results = await Promise.allSettled([rename('p1', 'Gemello'), rename('p2', 'GEMELLO')]);

        expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
        expect(results.filter((r) => r.status === 'rejected').map((r) => r.reason.code)).toEqual([USERNAME_TAKEN]);
      });
    });

    describe('adjustCredits', () => {
      test('adds credits: a movement of its own kind, the balance, and the audit row, together', async () => {
        await expect(store.adjustCredits('p1', 50, { actor: system, reason: 'regalo' }))
          .resolves.toEqual({ playerId: 'p1', amount: 50 });

        await expect(balance('p1')).resolves.toEqual({ credits: 150, ledger: 150 });
        const { rows } = await pool.query("SELECT type, amount, balance_after FROM credit_transactions WHERE type = 'admin_adjustment'");
        expect(rows.map((r) => [r.type, Number(r.amount), Number(r.balance_after)])).toEqual([['admin_adjustment', 50, 150]]);
        const [event] = await store.listAuditEvents({ targetId: 'p1' });
        expect(event).toMatchObject({ action: 'credits_adjusted', actorType: 'system', details: { amount: 50, reason: 'regalo' } });
      });

      test('takes credits away, down to zero', async () => {
        await store.adjustCredits('p1', -100, { actor: system, reason: 'azzeramento' });

        await expect(balance('p1')).resolves.toEqual({ credits: 0, ledger: 0 });
      });

      test('more than the balance is refused, and nothing changes: no movement, no audit row', async () => {
        await expect(store.adjustCredits('p1', -101, { actor: system, reason: 'troppo' }))
          .rejects.toMatchObject({ code: INSUFFICIENT_CREDITS });

        await expect(balance('p1')).resolves.toEqual({ credits: 100, ledger: 100 });
        await expect(store.listAuditEvents({ targetId: 'p1' })).resolves.toEqual([]);
      });

      test('an unknown player gives null; no reason, no actor or an amount that is not whole refuse', async () => {
        await expect(store.adjustCredits('ghost', 10, { actor: system, reason: 'x' })).resolves.toBeNull();
        await expect(store.adjustCredits('p1', 10, { actor: system })).rejects.toThrow();
        await expect(store.adjustCredits('p1', 10, { reason: 'x' })).rejects.toThrow();
        await expect(store.adjustCredits('p1', 0.5, { actor: system, reason: 'x' })).rejects.toThrow();
        await expect(balance('p1')).resolves.toEqual({ credits: 100, ledger: 100 });
      });

      test('the type of movement is allowed by the database, and an unknown one still is not', async () => {
        await expect(pool.query("INSERT INTO credit_transactions (player_id, type, amount, balance_after) VALUES ('p1', 'admin_adjustment', 1, 101)"))
          .resolves.toBeDefined();
        await expect(pool.query("INSERT INTO credit_transactions (player_id, type, amount, balance_after) VALUES ('p1', 'gift', 1, 101)"))
          .rejects.toMatchObject({ code: '23514' });
      });
    });

    describe('cancelGame and gameStats', () => {
      const playing = (overrides = {}) =>
        game({ id: 'g1', status: 'playing', requiredCredits: 100, montepremi: 100, players: [{ id: 'p1', name: 'Anna', gettoni: 0 }], ...overrides });

      beforeEach(async () => {
        // p1 has 100: the entry fee of the game takes them to zero
        await store.saveGame(playing(), [{ playerId: 'p1', gameId: 'g1', type: 'game_entry', amount: -100 }]);
      });

      test('removes the game, gives the fee back and writes the audit row, in one transaction', async () => {
        await store.cancelGame(playing(), [{ playerId: 'p1', amount: 100 }], { actor: { type: 'player', id: 'p3' }, reason: 'bloccata' });

        await expect(balance('p1')).resolves.toEqual({ credits: 100, ledger: 100 });
        const { rows } = await pool.query("SELECT type, amount, game_id FROM credit_transactions WHERE type = 'game_refund'");
        expect(rows.map((r) => [r.type, Number(r.amount)])).toEqual([['game_refund', 100]]);
        await expect(store.findGame('g1')).resolves.toBeNull();
        const [event] = await store.listAuditEvents({ targetId: 'g1' });
        expect(event).toMatchObject({
          action: 'game_cancelled',
          actorId: 'p3',
          details: { reason: 'bloccata', previousStatus: 'playing', refunds: [{ playerId: 'p1', amount: 100 }] },
        });
      });

      test('a refund that cannot be applied changes nothing: the game stays, no audit row', async () => {
        await expect(store.cancelGame(playing(), [{ playerId: 'ghost', amount: 100 }], { actor: system, reason: 'x' })).rejects.toThrow();

        await expect(store.findGame('g1')).resolves.not.toBeNull();
        await expect(balance('p1')).resolves.toEqual({ credits: 0, ledger: 0 });
        await expect(store.listAuditEvents({ targetId: 'g1' })).resolves.toEqual([]);
      });

      test('the actor and the reason are needed', async () => {
        await expect(store.cancelGame(playing(), [], { reason: 'x' })).rejects.toThrow();
        await expect(store.cancelGame(playing(), [], { actor: system })).rejects.toThrow();
        await expect(store.findGame('g1')).resolves.not.toBeNull();
      });

      test('the type of movement is allowed by the database', async () => {
        await expect(pool.query("INSERT INTO credit_transactions (player_id, type, amount, balance_after) VALUES ('p1', 'game_refund', 1, 1)"))
          .resolves.toBeDefined();
      });

      test('gameStats counts the finished games and their prizes, from the database', async () => {
        await store.saveGame(game({ id: 'f1', status: 'finished', montepremi: 300 }));
        await store.saveGame(game({ id: 'f2', status: 'finished', montepremi: 500 }));

        await expect(store.gameStats()).resolves.toEqual({ finished: 2, prizesDistributed: 800 });
      });

      test('countAuditEvents can count one action', async () => {
        await store.cancelGame(playing(), [{ playerId: 'p1', amount: 100 }], { actor: system, reason: 'x' });

        await expect(store.countAuditEvents({ action: 'game_cancelled' })).resolves.toBe(1);
        await expect(store.countAuditEvents({ action: 'role_changed' })).resolves.toBe(1); // the promotion of p3
      });
    });

    test('the audit log by target and by page, with the total', async () => {
      await store.adjustCredits('p1', 10, { actor: system, reason: 'uno' });
      await store.adjustCredits('p2', 20, { actor: system, reason: 'due' });
      await store.adjustCredits('p1', 30, { actor: system, reason: 'tre' });

      expect((await store.listAuditEvents({ targetId: 'p1' })).map((e) => e.details.reason)).toEqual(['tre', 'uno']);
      await expect(store.countAuditEvents({ targetId: 'p1' })).resolves.toBe(2);
      expect((await store.listAuditEvents({ limit: 2, offset: 1 })).map((e) => e.details.reason)).toEqual(['due', 'uno']);
      await expect(store.countAuditEvents()).resolves.toBe(4); // plus the promotion of p3
    });
  });

  describe('credits never go below zero', () => {
    const constraint = async () => {
      const { rows } = await pool.query(
        "SELECT convalidated FROM pg_constraint WHERE conname = 'players_credits_non_negative'",
      );
      return rows[0]?.convalidated;
    };

    test('a movement that would leave a negative balance is refused, with the whole write', async () => {
      await store.createPlayer(player);
      await store.recordCreditsTaken('p1', 100);

      await expect(store.saveGame(game({ status: 'playing' }), [
        { playerId: 'p1', gameId: 'g1', type: 'game_entry', amount: -101 },
      ])).rejects.toMatchObject({ code: INSUFFICIENT_CREDITS });

      await expect(balance()).resolves.toEqual({ credits: 100, ledger: 100 });
      await expect(store.findGame('g1')).resolves.toBeNull();
    });

    test('spending exactly what is left is allowed', async () => {
      await store.createPlayer(player);
      await store.recordCreditsTaken('p1', 100);

      await store.saveGame(game({ status: 'playing' }), [
        { playerId: 'p1', gameId: 'g1', type: 'game_entry', amount: -100 },
      ]);

      await expect(balance()).resolves.toEqual({ credits: 0, ledger: 0 });
    });

    test('a movement for a player that does not exist is still an error about the player', async () => {
      await expect(store.saveGame(game(), [
        { playerId: 'ghost', gameId: 'g1', type: 'game_entry', amount: -10 },
      ])).rejects.toThrow(/unknown player/);
    });

    test('the database itself refuses a negative balance', async () => {
      await store.createPlayer(player);

      await expect(pool.query("UPDATE players SET credits = -1 WHERE id = 'p1'")).rejects.toMatchObject({ code: '23514' });
      await expect(pool.query("INSERT INTO players (id, name, credits) VALUES ('p9', 'Nina', -5)")).rejects.toMatchObject({ code: '23514' });
    });

    test('on a database without negative balances the constraint is validated', async () => {
      await expect(constraint()).resolves.toBe(true);
    });

    test('a database that already has a negative balance still migrates: the old row stays, the rule applies from now on', async () => {
      const upTo004 = await mkdtemp(path.join(os.tmpdir(), 'migrations-'));
      try {
        const migrations = path.join(backendDir, 'db/migrations');
        for (const file of (await readdir(migrations)).filter((f) => f < '005')) {
          await copyFile(path.join(migrations, file), path.join(upTo004, file));
        }
        await pool.query(
          'DROP TABLE IF EXISTS email_codes, announcement, maintenance, game_settings, audit_log, refresh_tokens, user_accounts, credit_transactions, games, players, schema_migrations',
        );
        await runMigrations(pool, upTo004);
        await pool.query("INSERT INTO players (id, name, credits) VALUES ('debtor', 'Debitore', -50), ('ok', 'Anna', 100)");

        // the migrations after the 004 are applied now; the 005 is the one that matters here
        await expect(runMigrations(pool)).resolves.toEqual(expect.arrayContaining(['005_credits_non_negative.sql']));

        await expect(constraint()).resolves.toBe(false);
        const { rows } = await pool.query("SELECT credits FROM players WHERE id = 'debtor'");
        expect(Number(rows[0].credits)).toBe(-50);
        await expect(pool.query("UPDATE players SET credits = -1 WHERE id = 'ok'")).rejects.toMatchObject({ code: '23514' });
      } finally {
        await rm(upTo004, { recursive: true, force: true });
      }
    });
  });

  describe('the credits taken (migration 014)', () => {
    test('the movements already written as `purchase` become `credits_taken`, and the old name is refused', async () => {
      const upTo013 = await mkdtemp(path.join(os.tmpdir(), 'migrations-'));
      try {
        const migrations = path.join(backendDir, 'db/migrations');
        for (const file of (await readdir(migrations)).filter((f) => f < '014')) {
          await copyFile(path.join(migrations, file), path.join(upTo013, file));
        }
        await pool.query(
          'DROP TABLE IF EXISTS email_codes, announcement, maintenance, game_settings, audit_log, refresh_tokens, user_accounts, credit_transactions, games, players, schema_migrations',
        );
        await runMigrations(pool, upTo013);
        await pool.query("INSERT INTO players (id, name, credits) VALUES ('p1', 'Anna', 150)");
        await pool.query(
          "INSERT INTO credit_transactions (player_id, type, amount, balance_after) VALUES ('p1', 'initial', 50, 50), ('p1', 'purchase', 100, 150)",
        );

        await expect(runMigrations(pool)).resolves.toEqual(expect.arrayContaining(['014_credits_taken.sql']));

        const { rows } = await pool.query("SELECT type, amount FROM credit_transactions WHERE player_id = 'p1' ORDER BY id");
        expect(rows.map((r) => [r.type, Number(r.amount)])).toEqual([['initial', 50], ['credits_taken', 100]]);
        await expect(
          pool.query("INSERT INTO credit_transactions (player_id, type, amount, balance_after) VALUES ('p1', 'purchase', 1, 151)"),
        ).rejects.toMatchObject({ code: '23514' });
      } finally {
        await rm(upTo013, { recursive: true, force: true });
      }
    });
  });

  describe('e-mail on the account', () => {
    const ANNA = 'anna@example.com';
    const actor = { type: 'player', id: 'p1' };
    const issue = { email: ANNA, codeHash: 'hash-1', ttlSeconds: 600, cooldownSeconds: 60 };
    const verify = (codeHash = 'hash-1', maxAttempts = 5) => ({ codeHash, maxAttempts, actor });
    const makeAccount = (id, email = null) =>
      store.createAccount({ ...player, id, name: id }, { username: id, usernameKey: id, passwordHash: 'hash', email });
    const codeRow = async (playerId) =>
      (await pool.query("SELECT * FROM email_codes WHERE player_id = $1 AND purpose = 'verify_email'", [playerId])).rows[0];

    beforeEach(async () => {
      await makeAccount('p1', ANNA);
      await makeAccount('p2', 'carlo@example.com');
      await makeAccount('p3');
    });

    test('keeps the address given, not verified, and gives it back in every read of the account', async () => {
      await expect(store.findAccountById('p1')).resolves.toMatchObject({ email: ANNA, emailVerified: false });
      await expect(store.findAccountByUsernameKey('p1')).resolves.toMatchObject({ email: ANNA, emailVerified: false });
      await expect(store.findAccountById('p3')).resolves.toMatchObject({ email: null, emailVerified: false });
      await expect(store.getAccount('p1')).resolves.toMatchObject({ email: ANNA, emailVerified: false });
      const { items } = await store.listAccounts();
      expect(items.find((a) => a.playerId === 'p1')).toMatchObject({ email: ANNA, emailVerified: false });
    });

    test('the database refuses an address that is not in lower case, and a verified date without an address', async () => {
      await expect(pool.query("UPDATE user_accounts SET email = 'Anna@Example.com' WHERE player_id = 'p3'")).rejects.toMatchObject({ code: '23514' });
      await expect(pool.query("UPDATE user_accounts SET email_verified_at = now() WHERE player_id = 'p3'")).rejects.toMatchObject({ code: '23514' });
    });

    test('two accounts can hold the same address not verified, only one can verify it', async () => {
      await store.setAccountEmail('p2', ANNA, { actor });
      await store.issueEmailCode('p1', 'verify_email', issue);
      await store.issueEmailCode('p2', 'verify_email', issue);

      await expect(store.verifyEmailCode('p1', 'verify_email', verify())).resolves.toEqual({ status: 'verified' });
      await expect(store.verifyEmailCode('p2', 'verify_email', verify())).resolves.toEqual({ status: 'taken' });

      await expect(store.findAccountById('p2')).resolves.toMatchObject({ email: ANNA, emailVerified: false });
      await expect(store.emailTaken(ANNA)).resolves.toBe(true);
      await expect(store.emailTaken(ANNA, { exceptPlayerId: 'p1' })).resolves.toBe(false);
      await expect(codeRow('p2')).resolves.toBeUndefined();
    });

    test('two accounts verifying the same address at the same time: one verified, one taken', async () => {
      await store.setAccountEmail('p2', ANNA, { actor });
      await store.issueEmailCode('p1', 'verify_email', issue);
      await store.issueEmailCode('p2', 'verify_email', issue);

      const results = await Promise.all([
        store.verifyEmailCode('p1', 'verify_email', verify()),
        store.verifyEmailCode('p2', 'verify_email', verify()),
      ]);

      expect(results.map((r) => r.status).sort()).toEqual(['taken', 'verified']);
      const { rows } = await pool.query("SELECT count(*) AS n FROM user_accounts WHERE email = $1 AND email_verified_at IS NOT NULL", [ANNA]);
      expect(Number(rows[0].n)).toBe(1);
    });

    describe('setAccountEmail', () => {
      test('makes the address not verified, drops the pending code and writes email_changed without the address', async () => {
        await store.issueEmailCode('p1', 'verify_email', issue);
        await store.verifyEmailCode('p1', 'verify_email', verify());
        await store.issueEmailCode('p1', 'verify_email', { ...issue, cooldownSeconds: 0 });

        await expect(store.setAccountEmail('p1', 'new@example.com', { actor })).resolves.toEqual({ email: 'new@example.com', changed: true });

        await expect(store.findAccountById('p1')).resolves.toMatchObject({ email: 'new@example.com', emailVerified: false });
        await expect(codeRow('p1')).resolves.toBeUndefined();
        const [event] = await store.listAuditEvents({ targetId: 'p1', limit: 1 });
        expect(event).toMatchObject({ action: 'email_changed', actorId: 'p1', details: { hadEmail: true, wasVerified: true } });
        expect(JSON.stringify(event)).not.toContain('new@example.com');
      });

      test('on the same address changes nothing, and an account that does not exist gives null', async () => {
        await expect(store.setAccountEmail('p1', ANNA, { actor })).resolves.toEqual({ email: ANNA, changed: false });
        await expect(store.setAccountEmail('ghost', 'x@example.com', { actor })).resolves.toBeNull();
        expect((await store.listAuditEvents({ targetId: 'p1' })).filter((e) => e.action === 'email_changed')).toEqual([]);
      });

      test('a code issued for the old address is invalid after the change', async () => {
        await store.issueEmailCode('p1', 'verify_email', issue);
        await store.setAccountEmail('p1', 'new@example.com', { actor });

        await expect(store.verifyEmailCode('p1', 'verify_email', verify())).resolves.toEqual({ status: 'invalid' });
      });
    });

    describe('issueEmailCode', () => {
      test('replaces the code, and inside the cooldown it refuses with retryAfter', async () => {
        const first = await store.issueEmailCode('p1', 'verify_email', issue);
        expect(first).toMatchObject({ issued: true });
        expect(first.expiresAt.getTime()).toBeGreaterThan(Date.now() + 590000);

        const early = await store.issueEmailCode('p1', 'verify_email', { ...issue, codeHash: 'hash-2' });
        expect(early.issued).toBe(false);
        expect(early.retryAfter).toBeGreaterThan(0);
        expect(early.retryAfter).toBeLessThanOrEqual(60);

        await pool.query("UPDATE email_codes SET created_at = now() - interval '61 seconds' WHERE player_id = 'p1'");
        await expect(store.issueEmailCode('p1', 'verify_email', { ...issue, codeHash: 'hash-2' })).resolves.toMatchObject({ issued: true });
        await expect(store.verifyEmailCode('p1', 'verify_email', verify('hash-1'))).resolves.toEqual({ status: 'invalid' });
        await expect(store.verifyEmailCode('p1', 'verify_email', verify('hash-2'))).resolves.toEqual({ status: 'verified' });
      });

      test('keeps only a code for each account and purpose, and an account that does not exist gives null', async () => {
        await store.issueEmailCode('p1', 'verify_email', issue);
        await pool.query("UPDATE email_codes SET created_at = now() - interval '61 seconds'");
        await store.issueEmailCode('p1', 'verify_email', { ...issue, codeHash: 'hash-2' });

        const { rows } = await pool.query("SELECT count(*) AS n FROM email_codes WHERE player_id = 'p1'");
        expect(Number(rows[0].n)).toBe(1);
        await expect(store.issueEmailCode('ghost', 'verify_email', issue)).resolves.toBeNull();
      });
    });

    describe('verifyEmailCode', () => {
      test('the right code verifies, deletes the code and writes email_verified', async () => {
        await store.issueEmailCode('p1', 'verify_email', issue);

        await expect(store.verifyEmailCode('p1', 'verify_email', verify())).resolves.toEqual({ status: 'verified' });

        await expect(store.findAccountById('p1')).resolves.toMatchObject({ emailVerified: true });
        await expect(codeRow('p1')).resolves.toBeUndefined();
        await expect(store.verifyEmailCode('p1', 'verify_email', verify())).resolves.toEqual({ status: 'invalid' });
        const [event] = await store.listAuditEvents({ targetId: 'p1', limit: 1 });
        expect(event).toMatchObject({ action: 'email_verified', actorId: 'p1', details: {} });
      });

      test('a failed verification keeps the try that was counted', async () => {
        await store.issueEmailCode('p1', 'verify_email', issue);

        await expect(store.verifyEmailCode('p1', 'verify_email', verify('wrong'))).resolves.toEqual({ status: 'invalid' });

        expect((await codeRow('p1')).attempts).toBe(1);
      });

      test('after the maximum of tries even the right code is invalid', async () => {
        await store.issueEmailCode('p1', 'verify_email', issue);
        for (let i = 0; i < 3; i++) {
          await store.verifyEmailCode('p1', 'verify_email', verify('wrong', 3));
        }

        await expect(store.verifyEmailCode('p1', 'verify_email', verify('hash-1', 3))).resolves.toEqual({ status: 'invalid' });
        await expect(store.findAccountById('p1')).resolves.toMatchObject({ emailVerified: false });
      });

      test('ten wrong codes at the same time count at most the maximum, and then the right code is refused', async () => {
        await store.issueEmailCode('p1', 'verify_email', issue);

        const results = await Promise.all(Array.from({ length: 10 }, () => store.verifyEmailCode('p1', 'verify_email', verify('wrong'))));

        expect(results.every((r) => r.status === 'invalid')).toBe(true);
        expect((await codeRow('p1')).attempts).toBe(5);
        await expect(store.verifyEmailCode('p1', 'verify_email', verify())).resolves.toEqual({ status: 'invalid' });
      });

      test('an expired code and a missing one are invalid', async () => {
        await expect(store.verifyEmailCode('p1', 'verify_email', verify())).resolves.toEqual({ status: 'invalid' });
        await store.issueEmailCode('p1', 'verify_email', issue);
        await pool.query("UPDATE email_codes SET expires_at = now() - interval '1 second'");

        await expect(store.verifyEmailCode('p1', 'verify_email', verify())).resolves.toEqual({ status: 'invalid' });
      });

      test('a purpose other than verify_email is not handled here', async () => {
        await expect(store.verifyEmailCode('p1', 'password_reset', verify())).rejects.toThrow(TypeError);
      });
    });

    test('deleteAccount removes the address with the account and the codes', async () => {
      await store.issueEmailCode('p1', 'verify_email', issue);
      await store.verifyEmailCode('p1', 'verify_email', verify());
      await store.issueEmailCode('p1', 'verify_email', { ...issue, cooldownSeconds: 0 });

      await store.deleteAccount('p1', { actor: { type: 'system' } });

      const { rows: accounts } = await pool.query('SELECT 1 FROM user_accounts WHERE email = $1', [ANNA]);
      const { rows: codes } = await pool.query("SELECT 1 FROM email_codes WHERE player_id = 'p1'");
      expect(accounts).toEqual([]);
      expect(codes).toEqual([]);
      await expect(store.emailTaken(ANNA)).resolves.toBe(false);
    });

    test('deleteExpiredEmailCodes removes only the codes expired for more than a day, and issuing cleans them too', async () => {
      await store.issueEmailCode('p1', 'verify_email', issue);
      await store.issueEmailCode('p2', 'verify_email', { ...issue, email: 'carlo@example.com' });
      await pool.query("UPDATE email_codes SET expires_at = now() - interval '2 days' WHERE player_id = 'p1'");
      await pool.query("UPDATE email_codes SET expires_at = now() - interval '1 hour' WHERE player_id = 'p2'");

      await expect(store.deleteExpiredEmailCodes()).resolves.toBe(1);

      // issuing a code, for any account, cleans the ones that expired more than a day ago
      await pool.query("UPDATE email_codes SET expires_at = now() - interval '2 days' WHERE player_id = 'p2'");
      await store.issueEmailCode('p1', 'verify_email', { ...issue, cooldownSeconds: 0 });
      await expect(codeRow('p2')).resolves.toBeUndefined();
    });

    test('no audit event of these operations has the address or the code', async () => {
      await store.setAccountEmail('p1', 'secret.address@example.com', { actor });
      await store.issueEmailCode('p1', 'verify_email', { ...issue, email: 'secret.address@example.com', codeHash: 'secret-hash' });
      await store.verifyEmailCode('p1', 'verify_email', verify('secret-hash'));

      const text = JSON.stringify(await store.listAuditEvents({ targetId: 'p1' }));

      expect(text).not.toContain('secret.address');
      expect(text).not.toContain('secret-hash');
    });
  });

  describe('recovery of the password with a code', () => {
    const ANNA = 'anna@example.com';
    const actor = { type: 'player', id: 'p1' };
    const issue = { email: ANNA, codeHash: 'reset-hash', ttlSeconds: 600, cooldownSeconds: 60 };
    const recover = (overrides = {}) => ({ codeHash: 'reset-hash', maxAttempts: 5, passwordHash: 'new-hash', actor, ...overrides });
    const resetRow = async (playerId) =>
      (await pool.query("SELECT * FROM email_codes WHERE player_id = $1 AND purpose = 'password_reset'", [playerId])).rows[0];

    beforeEach(async () => {
      await store.createAccount({ ...player, id: 'p1', name: 'p1' }, { username: 'p1', usernameKey: 'p1', passwordHash: 'old-hash', email: ANNA });
      await store.createAccount({ ...player, id: 'p2', name: 'p2' }, { username: 'p2', usernameKey: 'p2', passwordHash: 'h2', email: 'carlo@example.com' });
      await store.issueEmailCode('p1', 'verify_email', { ...issue, codeHash: 'verify-hash' });
      await store.verifyEmailCode('p1', 'verify_email', { codeHash: 'verify-hash', maxAttempts: 5, actor });
      await store.issueEmailCode('p1', 'password_reset', issue);
    });

    test('findAccountByVerifiedEmail finds only an address that is verified, and says if the account is suspended', async () => {
      await expect(store.findAccountByVerifiedEmail(ANNA)).resolves.toEqual({ playerId: 'p1', suspended: false });
      await expect(store.findAccountByVerifiedEmail('carlo@example.com')).resolves.toBeNull();
      await expect(store.findAccountByVerifiedEmail('nobody@example.com')).resolves.toBeNull();

      await store.setAccountSuspended('p1', true, { actor: { type: 'system' }, reason: 'prova' });

      await expect(store.findAccountByVerifiedEmail(ANNA)).resolves.toEqual({ playerId: 'p1', suspended: true });
    });

    test('changes the password, ends the sessions, uses the code up and writes password_recovered, in one step', async () => {
      await store.resetAccountPassword('p1', 'temporary-hash', { actor: { type: 'system' }, reason: 'prova' });
      await store.createRefreshToken({ tokenHash: 'rt1', familyId: 'f1', playerId: 'p1', expiresAt: new Date(Date.now() + 86400000) });
      const before = (await store.findAccountById('p1')).sessionVersion;

      await expect(store.resetPasswordWithCode('p1', recover())).resolves.toEqual({ status: 'recovered' });

      await expect(store.getPasswordHash('p1')).resolves.toBe('new-hash');
      await expect(store.findAccountById('p1')).resolves.toMatchObject({ mustChangePassword: false, sessionVersion: before + 1 });
      await expect(store.rotateRefreshToken('rt1', { tokenHash: 'rt2', expiresAt: new Date(Date.now() + 86400000), graceSeconds: 10 })).resolves.toBeNull();
      await expect(resetRow('p1')).resolves.toBeUndefined();
      const [event] = await store.listAuditEvents({ targetId: 'p1', limit: 1 });
      expect(event).toMatchObject({ action: 'password_recovered', actorId: 'p1', details: {} });
      expect(JSON.stringify(event)).not.toContain(ANNA);
    });

    test('a failed try keeps the try that was counted, and after the maximum even the right code is refused', async () => {
      await expect(store.resetPasswordWithCode('p1', recover({ codeHash: 'wrong' }))).resolves.toEqual({ status: 'invalid' });
      expect((await resetRow('p1')).attempts).toBe(1);

      for (let i = 0; i < 4; i++) {
        await store.resetPasswordWithCode('p1', recover({ codeHash: 'wrong' }));
      }

      await expect(store.resetPasswordWithCode('p1', recover())).resolves.toEqual({ status: 'invalid' });
      await expect(store.getPasswordHash('p1')).resolves.toBe('old-hash');
    });

    test('ten wrong codes at the same time count at most the maximum, and then the right one is refused', async () => {
      const results = await Promise.all(Array.from({ length: 10 }, () => store.resetPasswordWithCode('p1', recover({ codeHash: 'wrong' }))));

      expect(results.every((r) => r.status === 'invalid')).toBe(true);
      expect((await resetRow('p1')).attempts).toBe(5);
      await expect(store.resetPasswordWithCode('p1', recover())).resolves.toEqual({ status: 'invalid' });
    });

    test('two right codes at the same time recover once: the code is used up', async () => {
      const results = await Promise.all([
        store.resetPasswordWithCode('p1', recover({ passwordHash: 'first' })),
        store.resetPasswordWithCode('p1', recover({ passwordHash: 'second' })),
      ]);

      expect(results.map((r) => r.status).sort()).toEqual(['invalid', 'recovered']);
      const hash = await store.getPasswordHash('p1');
      expect(['first', 'second']).toContain(hash);
    });

    test('an expired code, a code of another purpose, an address changed or an account suspended are all invalid', async () => {
      await pool.query("UPDATE email_codes SET expires_at = now() - interval '1 second' WHERE purpose = 'password_reset'");
      await expect(store.resetPasswordWithCode('p1', recover())).resolves.toEqual({ status: 'invalid' });

      await pool.query("UPDATE email_codes SET expires_at = now() + interval '10 minutes' WHERE purpose = 'password_reset'");
      await store.setAccountEmail('p1', 'new@example.com', { actor });
      await expect(store.resetPasswordWithCode('p1', recover())).resolves.toEqual({ status: 'invalid' });

      await expect(store.resetPasswordWithCode('p2', recover({ codeHash: 'verify-hash' }))).resolves.toEqual({ status: 'invalid' });
      await expect(store.getPasswordHash('p1')).resolves.toBe('old-hash');
    });

    test('a suspended account does not recover', async () => {
      await store.setAccountSuspended('p1', true, { actor: { type: 'system' }, reason: 'prova' });

      await expect(store.resetPasswordWithCode('p1', recover())).resolves.toEqual({ status: 'invalid' });
    });
  });

  describe('the e-mail and the accounts that exist (migration 015)', () => {
    test('the accounts of before have no address, and the table of the codes exists', async () => {
      const upTo014 = await mkdtemp(path.join(os.tmpdir(), 'migrations-'));
      try {
        const migrations = path.join(backendDir, 'db/migrations');
        for (const file of (await readdir(migrations)).filter((f) => f < '015')) {
          await copyFile(path.join(migrations, file), path.join(upTo014, file));
        }
        await pool.query(
          'DROP TABLE IF EXISTS email_codes, announcement, maintenance, game_settings, audit_log, refresh_tokens, user_accounts, credit_transactions, games, players, schema_migrations',
        );
        await runMigrations(pool, upTo014);
        await pool.query("INSERT INTO players (id, name, credits) VALUES ('old', 'Vecchio', 0)");
        await pool.query("INSERT INTO user_accounts (player_id, username, username_key, password_hash) VALUES ('old', 'Vecchio', 'vecchio', 'h')");

        await expect(runMigrations(pool)).resolves.toEqual(expect.arrayContaining(['015_account_email.sql']));

        const { rows } = await pool.query("SELECT email, email_verified_at FROM user_accounts WHERE player_id = 'old'");
        expect(rows).toEqual([{ email: null, email_verified_at: null }]);
        await expect(pool.query('SELECT count(*) FROM email_codes')).resolves.toBeDefined();
      } finally {
        await rm(upTo014, { recursive: true, force: true });
      }
    });
  });

  describe('roles and audit log', () => {
    const system = { type: 'system' };
    const makeAccount = (id) =>
      store.createAccount({ ...player, id, name: id }, { username: id, usernameKey: id, passwordHash: 'hash' });

    beforeEach(async () => {
      await makeAccount('p1');
      await makeAccount('p2');
      await makeAccount('p3');
    });

    test('existing accounts stay players, and the database refuses a role that does not exist', async () => {
      await expect(store.countAdmins()).resolves.toBe(0);
      await expect(pool.query("UPDATE user_accounts SET role = 'root' WHERE player_id = 'p1'"))
        .rejects.toMatchObject({ code: '23514' });
    });

    test('promotes and demotes, and the new role is the one found at the next request', async () => {
      await expect(store.setAccountRole('p1', 'admin', { actor: system }))
        .resolves.toEqual({ playerId: 'p1', role: 'admin', previousRole: 'player', changed: true });
      await expect(store.findAccountById('p1')).resolves.toMatchObject({ playerId: 'p1', role: 'admin' });
      await expect(store.findAccountByUsernameKey('p1')).resolves.toMatchObject({ role: 'admin' });

      await store.setAccountRole('p2', 'admin', { actor: system });
      await expect(store.setAccountRole('p1', 'player', { actor: system })).resolves.toMatchObject({ changed: true });
      await expect(store.findAccountById('p1')).resolves.toMatchObject({ playerId: 'p1', role: 'player' });
    });

    test('an unknown player gives null, a role that does not exist is refused before the database', async () => {
      await expect(store.setAccountRole('ghost', 'admin', { actor: system })).resolves.toBeNull();
      await expect(store.setAccountRole('p1', 'root', { actor: system })).rejects.toMatchObject({ code: INVALID_ROLE });
      await expect(store.setAccountRole('p1', 'admin')).rejects.toThrow();
      await expect(store.countAdmins()).resolves.toBe(0);
    });

    test('the only admin cannot be demoted, and the refusal leaves no trace', async () => {
      await store.setAccountRole('p1', 'admin', { actor: system });

      await expect(store.setAccountRole('p1', 'player', { actor: system })).rejects.toMatchObject({ code: LAST_ADMIN });

      await expect(store.countAdmins()).resolves.toBe(1);
      await expect(store.listAuditEvents()).resolves.toHaveLength(1);
    });

    test('two demotions at the same time of the only two admins leave one', async () => {
      await store.setAccountRole('p1', 'admin', { actor: system });
      await store.setAccountRole('p2', 'admin', { actor: system });

      const results = await Promise.allSettled([
        store.setAccountRole('p1', 'player', { actor: system }),
        store.setAccountRole('p2', 'player', { actor: system }),
      ]);

      expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
      expect(results.filter((r) => r.status === 'rejected').map((r) => r.reason.code)).toEqual([LAST_ADMIN]);
      await expect(store.countAdmins()).resolves.toBe(1);
    });

    test('the change and its audit row are one transaction, and the log keeps who did what to whom', async () => {
      await store.setAccountRole('p1', 'admin', { actor: system });
      await store.setAccountRole('p2', 'admin', { actor: { type: 'player', id: 'p1' } });
      await store.setAccountRole('p2', 'admin', { actor: { type: 'player', id: 'p1' } });

      const events = await store.listAuditEvents();

      expect(events).toHaveLength(2);
      expect(events[0]).toMatchObject({
        action: 'role_changed',
        actorType: 'player',
        actorId: 'p1',
        targetId: 'p2',
        details: { from: 'player', to: 'admin' },
      });
      expect(events[0].createdAt).toBeInstanceOf(Date);
      expect(events[1]).toMatchObject({ actorType: 'system', actorId: null, targetId: 'p1' });
      await expect(store.listAuditEvents({ limit: 1 })).resolves.toHaveLength(1);
    });

    test('the audit log refuses an actor type that does not exist', async () => {
      await expect(pool.query("INSERT INTO audit_log (actor_type, action) VALUES ('robot', 'x')"))
        .rejects.toMatchObject({ code: '23514' });
    });
  });

  describe('suspension and sessions', () => {
    const system = { type: 'system' };
    const admin = { type: 'player', id: 'p9' };
    const makeAccount = (id) =>
      store.createAccount({ ...player, id, name: id }, { username: id, usernameKey: id, passwordHash: 'hash' });
    const token = (playerId, tokenHash, familyId = `f-${tokenHash}`) =>
      store.createRefreshToken({ tokenHash, familyId, playerId, expiresAt: new Date(Date.now() + 60000) });
    const next = (tokenHash) => ({ tokenHash, expiresAt: new Date(Date.now() + 60000), graceSeconds: 10 });

    beforeEach(async () => {
      for (const id of ['p1', 'p2', 'p9']) {
        await makeAccount(id);
      }
      await store.setAccountRole('p9', 'admin', { actor: system });
    });

    test('the existing accounts are active, with the first version of the session', async () => {
      await expect(store.findAccountById('p1')).resolves.toMatchObject({ suspended: false, sessionVersion: 0 });
      await expect(store.findAccountByUsernameKey('p1')).resolves.toMatchObject({ suspended: false, sessionVersion: 0 });
      await expect(store.getAccount('p1')).resolves.toMatchObject({ suspended: false });
    });

    test('suspends, closes the sessions and writes the audit row, in one transaction', async () => {
      await token('p1', 'h1');
      await token('p2', 'h-other');

      await expect(store.setAccountSuspended('p1', true, { actor: admin, reason: '  abuso ' }))
        .resolves.toEqual({ playerId: 'p1', suspended: true, previousSuspended: false, changed: true });

      await expect(store.findAccountById('p1')).resolves.toMatchObject({ suspended: true, sessionVersion: 1 });
      await expect(store.rotateRefreshToken('h1', next('h2'))).resolves.toBeNull();
      await expect(store.rotateRefreshToken('h-other', next('h3'))).resolves.toBe('p2');
      const [event] = await store.listAuditEvents({ targetId: 'p1' });
      expect(event).toMatchObject({ action: 'user_suspended', actorId: 'p9', details: { reason: 'abuso' } });
    });

    test('reinstates, and doing it twice changes and writes nothing', async () => {
      await store.setAccountSuspended('p1', true, { actor: admin, reason: 'abuso' });
      await expect(store.setAccountSuspended('p1', true, { actor: admin, reason: 'ancora' })).resolves.toMatchObject({ changed: false });

      await expect(store.setAccountSuspended('p1', false, { actor: admin, reason: 'chiarito' })).resolves.toMatchObject({ changed: true });

      await expect(store.findAccountById('p1')).resolves.toMatchObject({ suspended: false });
      await expect(store.countAuditEvents({ targetId: 'p1' })).resolves.toBe(2);
    });

    test('an unknown account gives null; without a reason or an actor nothing happens', async () => {
      await expect(store.setAccountSuspended('ghost', true, { actor: admin, reason: 'x' })).resolves.toBeNull();
      await expect(store.setAccountSuspended('p1', true, { actor: admin })).rejects.toThrow(TypeError);
      await expect(store.setAccountSuspended('p1', true, { reason: 'x' })).rejects.toThrow(TypeError);
      await expect(store.findAccountById('p1')).resolves.toMatchObject({ suspended: false });
    });

    test('the last active admin cannot be suspended or demoted, and the refusal leaves no trace', async () => {
      await store.setAccountRole('p2', 'admin', { actor: system });
      await store.setAccountSuspended('p2', true, { actor: system, reason: 'x' });
      const events = await store.countAuditEvents({});

      await expect(store.setAccountSuspended('p9', true, { actor: system, reason: 'x' })).rejects.toMatchObject({ code: LAST_ADMIN });
      await expect(store.setAccountRole('p9', 'player', { actor: system })).rejects.toMatchObject({ code: LAST_ADMIN });

      await expect(store.countAuditEvents({})).resolves.toBe(events);
    });

    test('a suspended admin can be demoted', async () => {
      await store.setAccountRole('p2', 'admin', { actor: system });
      await store.setAccountSuspended('p2', true, { actor: system, reason: 'x' });

      await expect(store.setAccountRole('p2', 'player', { actor: system })).resolves.toMatchObject({ changed: true });
    });

    test('two suspensions at the same time of the only two admins leave one active', async () => {
      await store.setAccountRole('p2', 'admin', { actor: system });

      const results = await Promise.allSettled([
        store.setAccountSuspended('p9', true, { actor: system, reason: 'x' }),
        store.setAccountSuspended('p2', true, { actor: system, reason: 'x' }),
      ]);

      expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
      expect(results.filter((r) => r.status === 'rejected').map((r) => r.reason.code)).toEqual([LAST_ADMIN]);
    });

    test('revoking the sessions moves the version on, revokes the tokens of the account only, and is traced', async () => {
      await token('p1', 'a1');
      await token('p1', 'a2');
      await token('p2', 'b1');

      await expect(store.revokeAccountSessions('p1', { actor: admin, reason: 'furto' })).resolves.toEqual({ playerId: 'p1' });

      await expect(store.findAccountById('p1')).resolves.toMatchObject({ suspended: false, sessionVersion: 1 });
      await expect(store.rotateRefreshToken('a1', next('n1'))).resolves.toBeNull();
      await expect(store.rotateRefreshToken('a2', next('n2'))).resolves.toBeNull();
      await expect(store.rotateRefreshToken('b1', next('n3'))).resolves.toBe('p2');
      const [event] = await store.listAuditEvents({ targetId: 'p1' });
      expect(event).toMatchObject({ action: 'sessions_revoked', details: { reason: 'furto' } });
      await expect(store.revokeAccountSessions('ghost', { actor: admin, reason: 'x' })).resolves.toBeNull();
      await expect(store.revokeAccountSessions('p1', { actor: admin })).rejects.toThrow(TypeError);
    });
  });

  describe('password reset and change', () => {
    const admin = { type: 'player', id: 'p9' };
    const makeAccount = (id) =>
      store.createAccount({ ...player, id, name: id }, { username: id, usernameKey: id, passwordHash: `hash-${id}` });
    const next = (tokenHash) => ({ tokenHash, expiresAt: new Date(Date.now() + 60000), graceSeconds: 10 });

    beforeEach(async () => {
      await makeAccount('p1');
      await makeAccount('p2');
    });

    test('an existing account does not have to change the password; the hash is read only by its own method', async () => {
      await expect(store.findAccountById('p1')).resolves.toMatchObject({ mustChangePassword: false });
      expect(await store.findAccountById('p1')).not.toHaveProperty('passwordHash');
      await expect(store.getPasswordHash('p1')).resolves.toBe('hash-p1');
      await expect(store.getPasswordHash('ghost')).resolves.toBeNull();
    });

    test('a reset replaces the hash, asks for a change, closes the sessions and is traced without the password', async () => {
      await store.createRefreshToken({ tokenHash: 'h1', familyId: 'f1', playerId: 'p1', expiresAt: new Date(Date.now() + 60000) });
      await store.createRefreshToken({ tokenHash: 'h-other', familyId: 'f2', playerId: 'p2', expiresAt: new Date(Date.now() + 60000) });

      await expect(store.resetAccountPassword('p1', 'secret-new-hash', { actor: admin, reason: ' dimenticata ' })).resolves.toEqual({ playerId: 'p1' });

      await expect(store.getPasswordHash('p1')).resolves.toBe('secret-new-hash');
      await expect(store.findAccountById('p1')).resolves.toMatchObject({ mustChangePassword: true, sessionVersion: 1 });
      await expect(store.rotateRefreshToken('h1', next('n1'))).resolves.toBeNull();
      await expect(store.rotateRefreshToken('h-other', next('n2'))).resolves.toBe('p2');
      const [event] = await store.listAuditEvents({ targetId: 'p1' });
      expect(event).toMatchObject({ action: 'password_reset', actorId: 'p9', details: { reason: 'dimenticata' } });
      expect(JSON.stringify(event)).not.toMatch(/secret-new-hash/);
    });

    test('a change clears the obligation, closes the other sessions and gives the new version, traced', async () => {
      await store.resetAccountPassword('p1', 'temp-hash', { actor: admin, reason: 'x' });
      await store.createRefreshToken({ tokenHash: 'h2', familyId: 'f3', playerId: 'p1', expiresAt: new Date(Date.now() + 60000) });

      await expect(store.changeAccountPassword('p1', 'mine-hash', { actor: { type: 'player', id: 'p1' } }))
        .resolves.toEqual({ playerId: 'p1', sessionVersion: 2 });

      await expect(store.getPasswordHash('p1')).resolves.toBe('mine-hash');
      await expect(store.findAccountById('p1')).resolves.toMatchObject({ mustChangePassword: false, sessionVersion: 2 });
      await expect(store.rotateRefreshToken('h2', next('n3'))).resolves.toBeNull();
      const [event] = await store.listAuditEvents({ targetId: 'p1' });
      expect(event).toMatchObject({ action: 'password_changed', actorId: 'p1' });
      expect(JSON.stringify(event)).not.toMatch(/mine-hash/);
    });

    test('an unknown account gives null; a reason and an actor are needed and nothing changes without them', async () => {
      await expect(store.resetAccountPassword('ghost', 'h', { actor: admin, reason: 'x' })).resolves.toBeNull();
      await expect(store.changeAccountPassword('ghost', 'h', { actor: admin })).resolves.toBeNull();
      await expect(store.resetAccountPassword('p1', 'h', { actor: admin })).rejects.toThrow(TypeError);
      await expect(store.changeAccountPassword('p1', 'h')).rejects.toThrow(TypeError);
      await expect(store.getPasswordHash('p1')).resolves.toBe('hash-p1');
    });
  });

  describe('notices', () => {
    const actor = { type: 'player', id: 'p9' };
    const announcements = async () => (await pool.query('SELECT * FROM announcement ORDER BY id')).rows;

    test('the migration creates the tables empty: no announcement, the maintenance off', async () => {
      expect(await announcements()).toEqual([]);
      const { rows } = await pool.query('SELECT * FROM maintenance WHERE id = 1');
      expect(rows[0]).toMatchObject({ id: 1, active: false, message: '' });
      await expect(store.getAnnouncement()).resolves.toMatchObject({ id: null, active: false, message: '' });
    });

    test('the maintenance is still a single row, and a second one is refused', async () => {
      // 23514 = check_violation
      await expect(pool.query('INSERT INTO maintenance (id) VALUES (2)')).rejects.toMatchObject({ code: '23514' });
    });

    test('there can be many announcements, but only one active at a time (the table refuses a second active one)', async () => {
      await pool.query("INSERT INTO announcement (message, active) VALUES ('vecchio', false), ('altro vecchio', false), ('attuale', true)");

      // 23505 = unique_violation
      await expect(pool.query("INSERT INTO announcement (message, active) VALUES ('secondo attivo', true)")).rejects.toMatchObject({ code: '23505' });
      expect((await announcements()).filter((r) => r.active)).toHaveLength(1);
    });

    test('an announcement with no message is refused, and an end that is not after the start is refused by the table', async () => {
      await expect(pool.query("INSERT INTO announcement (message, active) VALUES ('', false)")).rejects.toMatchObject({ code: '23514' });
      await expect(
        pool.query("INSERT INTO announcement (message, starts_at, ends_at) VALUES ('x', '2026-12-01T12:00:00Z', '2026-12-01T12:00:00Z')"),
      ).rejects.toMatchObject({ code: '23514' });
    });

    test('publishing adds a row, active, and writes the audit row with its id', async () => {
      const result = await store.publishAnnouncement(
        { message: 'Alle 22 manutenzione', severity: 'importante', startsAt: null, endsAt: '2026-12-01T22:00:00.000Z' },
        { actor },
      );

      expect(result).toMatchObject({ active: true, severity: 'importante', endsAt: '2026-12-01T22:00:00.000Z', createdBy: 'p9', updatedBy: 'p9' });
      expect(Number.isInteger(result.id)).toBe(true);
      expect(result).not.toHaveProperty('version');
      expect(await announcements()).toHaveLength(1);
      const [event] = await store.listAuditEvents();
      expect(event).toMatchObject({ action: 'announcement_published', actorId: 'p9', targetId: null });
      expect(event.details).toMatchObject({ id: result.id, message: 'Alle 22 manutenzione', severity: 'importante' });
    });

    test('a second publication keeps the first one in the history, no longer active', async () => {
      const first = await store.publishAnnouncement({ message: 'a', severity: 'info' }, { actor });
      const second = await store.publishAnnouncement({ message: 'b', severity: 'importante' }, { actor });

      expect(second.id).toBeGreaterThan(first.id);
      await expect(store.getAnnouncement()).resolves.toMatchObject({ id: second.id, message: 'b', active: true });
      const history = await store.listAnnouncements();
      expect(history.map((n) => [n.id, n.message, n.active])).toEqual([[second.id, 'b', true], [first.id, 'a', false]]);
    });

    test('with an actor that is not valid nothing changes', async () => {
      await expect(store.publishAnnouncement({ message: 'x', severity: 'info' }, { actor: { type: 'player' } })).rejects.toThrow(TypeError);

      expect(await announcements()).toEqual([]);
      expect(await store.listAuditEvents()).toEqual([]);
    });

    test('withdrawing deactivates it and keeps it in the history, and again writes nothing', async () => {
      const published = await store.publishAnnouncement({ message: 'a', severity: 'info' }, { actor });

      const withdrawn = await store.withdrawAnnouncement({ actor });
      await store.withdrawAnnouncement({ actor });

      expect(withdrawn).toMatchObject({ id: null, active: false });
      expect((await announcements()).map((r) => [r.id, r.active])).toEqual([[published.id, false]]);
      const withdrawals = (await store.listAuditEvents()).filter((e) => e.action === 'announcement_withdrawn');
      expect(withdrawals).toHaveLength(1);
      expect(withdrawals[0].details).toEqual({ id: published.id });
    });

    test('two publications at the same time both succeed: two rows, the second one active, never two active', async () => {
      const results = await Promise.all([
        store.publishAnnouncement({ message: 'a', severity: 'info' }, { actor }),
        store.publishAnnouncement({ message: 'b', severity: 'info' }, { actor }),
      ]);

      expect(new Set(results.map((r) => r.id)).size).toBe(2);
      const rows = await announcements();
      expect(rows).toHaveLength(2);
      expect(rows.filter((r) => r.active)).toHaveLength(1);
    });

    describe('the migration of the old single row (016)', () => {
      const withOldRow = async (setup) => {
        const upTo015 = await mkdtemp(path.join(os.tmpdir(), 'migrations-'));
        try {
          const migrations = path.join(backendDir, 'db/migrations');
          for (const file of (await readdir(migrations)).filter((f) => f < '016')) {
            await copyFile(path.join(migrations, file), path.join(upTo015, file));
          }
          await pool.query(
            'DROP TABLE IF EXISTS email_codes, announcement, maintenance, game_settings, audit_log, refresh_tokens, user_accounts, credit_transactions, games, players, schema_migrations CASCADE',
          );
          await runMigrations(pool, upTo015);
          await pool.query(setup);
          await expect(runMigrations(pool)).resolves.toEqual(expect.arrayContaining(['016_announcements_history.sql']));
        } finally {
          await rm(upTo015, { recursive: true, force: true });
        }
      };

      test('an announcement that was published stays, with the number of its version as its id, and the next one goes on from there', async () => {
        await withOldRow(
          `UPDATE announcement SET version = 4, active = true, message = 'Alle 22 manutenzione', severity = 'importante',
                  updated_at = '2026-11-20T10:30:00Z', updated_by = 'p9' WHERE id = 1`,
        );

        const rows = await announcements();
        expect(rows).toHaveLength(1);
        expect(rows[0]).toMatchObject({ id: 4, active: true, message: 'Alle 22 manutenzione', severity: 'importante', created_by: 'p9' });
        expect(rows[0].created_at.toISOString()).toBe('2026-11-20T10:30:00.000Z');
        expect(rows[0]).not.toHaveProperty('version');
        await expect(store.getAnnouncement()).resolves.toMatchObject({ id: 4, message: 'Alle 22 manutenzione' });

        const next = await store.publishAnnouncement({ message: 'Nuovo', severity: 'info' }, { actor });
        expect(next.id).toBe(5);
      });

      test('an announcement that was withdrawn stays in the history, not active', async () => {
        await withOldRow("UPDATE announcement SET version = 2, active = false, message = 'Ritirato', updated_by = 'p9' WHERE id = 1");

        const rows = await announcements();
        expect(rows.map((r) => [r.id, r.message, r.active])).toEqual([[2, 'Ritirato', false]]);
        await expect(store.getAnnouncement()).resolves.toMatchObject({ id: null, active: false });
      });

      test('with no announcement ever published there is no row, and the first one is the number 1', async () => {
        await withOldRow('SELECT 1');

        expect(await announcements()).toEqual([]);
        const first = await store.publishAnnouncement({ message: 'Primo', severity: 'info' }, { actor });
        expect(first.id).toBe(1);
      });
    });

    test('maintenance: on, the same again (nothing written), off', async () => {
      const on = { active: true, message: 'Torno alle 22', endsAt: '2026-12-01T22:00:00.000Z' };

      const first = await store.setMaintenance(on, { actor });
      const second = await store.setMaintenance(on, { actor });
      const off = await store.setMaintenance({ active: false }, { actor });

      expect(first).toMatchObject({ changed: true, maintenance: { active: true, message: 'Torno alle 22', endsAt: '2026-12-01T22:00:00.000Z' } });
      expect(second.changed).toBe(false);
      expect(off).toMatchObject({ changed: true, maintenance: { active: false } });
      const actions = (await store.listAuditEvents()).map((e) => e.action);
      expect(actions.filter((a) => a.startsWith('maintenance_'))).toEqual(['maintenance_disabled', 'maintenance_enabled']);
    });
  });

  describe('the tutorial seen', () => {
    const seen = async (id = 'p1') => (await pool.query('SELECT tutorial_seen_at FROM players WHERE id = $1', [id])).rows[0].tutorial_seen_at;

    test('a player of before the migration has not seen it (NULL): the tutorial is for them too', async () => {
      await store.createAccount(player, { username: 'Anna', usernameKey: 'anna', passwordHash: 'hash' });

      expect(await seen()).toBeNull();
    });

    test('recordTutorialSeen updates the row, and loadState brings the date back', async () => {
      await store.createAccount(player, { username: 'Anna', usernameKey: 'anna', passwordHash: 'hash' });

      await store.recordTutorialSeen('p1', '2026-12-08T10:00:00.000Z');

      expect((await seen()).toISOString()).toBe('2026-12-08T10:00:00.000Z');
      const { players } = await createPostgresStore(pool).loadState();
      expect(players.p1.tutorialVistoIl).toBe('2026-12-08T10:00:00.000Z');
    });
  });

  describe('acceptance of the terms', () => {
    const accepted = { ...player, terminiAccettatiIl: '2026-11-22T10:00:00.000Z', terminiVersione: '2026-1' };
    const columns = async (id = 'p1') => {
      const { rows } = await pool.query('SELECT terms_accepted_at, terms_version FROM players WHERE id = $1', [id]);
      return rows[0];
    };

    test('a player created before the migration has no acceptance', async () => {
      await store.createAccount(player, { username: 'Anna', usernameKey: 'anna', passwordHash: 'hash' });

      expect(await columns()).toEqual({ terms_accepted_at: null, terms_version: null });
    });

    test('createAccount saves the acceptance carried by the player, and loadState brings it back', async () => {
      await store.createAccount(accepted, { username: 'Anna', usernameKey: 'anna', passwordHash: 'hash' });

      const row = await columns();
      expect(row.terms_accepted_at.toISOString()).toBe('2026-11-22T10:00:00.000Z');
      expect(row.terms_version).toBe('2026-1');
      const { players } = await createPostgresStore(pool).loadState();
      expect(players.p1.terminiAccettatiIl).toBe('2026-11-22T10:00:00.000Z');
      expect(players.p1.terminiVersione).toBe('2026-1');
    });

    test('recordTermsAccepted updates the row', async () => {
      await store.createAccount(player, { username: 'Anna', usernameKey: 'anna', passwordHash: 'hash' });

      await store.recordTermsAccepted('p1', '2026-11-23T08:00:00.000Z', '2026-2');

      const row = await columns();
      expect(row.terms_accepted_at.toISOString()).toBe('2026-11-23T08:00:00.000Z');
      expect(row.terms_version).toBe('2026-2');
    });

    test('deleting the account keeps the acceptance, and the name is anonymized', async () => {
      const admin = { type: 'system' };
      await store.createAccount(accepted, { username: 'Anna', usernameKey: 'anna', passwordHash: 'hash' });

      await store.deleteAccount('p1', { actor: admin, reason: 'x' });

      const { rows: [row] } = await pool.query('SELECT name, terms_accepted_at, terms_version FROM players WHERE id = $1', ['p1']);
      expect(row.name).toBe('Utente eliminato');
      expect(row.terms_accepted_at.toISOString()).toBe('2026-11-22T10:00:00.000Z');
      expect(row.terms_version).toBe('2026-1');
    });
  });

  describe('deleteAccount', () => {
    const system = { type: 'system' };
    const admin = { type: 'player', id: 'p9' };
    const makeAccount = (id, name = id) =>
      store.createAccount({ ...player, id, name }, { username: name, usernameKey: name.toLowerCase(), passwordHash: `hash-${id}` });
    const finished = (overrides = {}) =>
      game({
        id: 'g9', status: 'finished', montepremi: 200,
        players: [{ id: 'p1', name: 'Anna', gettoni: 0 }, { id: 'p2', name: 'Carlo', gettoni: 0 }],
        collezioni: { tris: { vincitore: { id: 'p1', name: 'Anna' }, vincitori: [{ id: 'p1', name: 'Anna' }] } },
        ...overrides,
      });

    beforeEach(async () => {
      await makeAccount('p1', 'Anna');
      await makeAccount('p2', 'Carlo');
      await makeAccount('p9', 'Admin');
      await store.setAccountRole('p9', 'admin', { actor: system });
      await store.recordCreditsTaken('p1', 300);
    });

    test('closes the balance with a movement, anonymizes the player, removes the account and keeps the ledger whole', async () => {
      await expect(store.deleteAccount('p1', { actor: admin, reason: 'abuso' })).resolves.toEqual({ playerId: 'p1' });

      await expect(balance('p1')).resolves.toEqual({ credits: 0, ledger: 0 });
      const { rows: movements } = await pool.query("SELECT type, amount FROM credit_transactions WHERE player_id = 'p1' ORDER BY id");
      expect(movements.map((m) => [m.type, Number(m.amount)])).toEqual([['credits_taken', 300], ['account_closed', -300]]);
      const { rows: [row] } = await pool.query("SELECT name, deleted_at FROM players WHERE id = 'p1'");
      expect(row.name).toBe('Utente eliminato');
      expect(row.deleted_at).toBeInstanceOf(Date);
      await expect(store.findAccountById('p1')).resolves.toBeNull();
      await expect(store.findAccountByUsernameKey('anna')).resolves.toBeNull();
    });

    test('a player with no credits gets no closing movement', async () => {
      await store.deleteAccount('p2', { actor: admin, reason: 'x' });

      const { rows } = await pool.query("SELECT 1 FROM credit_transactions WHERE player_id = 'p2'");
      expect(rows).toHaveLength(0);
    });

    test('the name is free again, and the deleted player is not loaded into the game', async () => {
      await store.deleteAccount('p1', { actor: admin, reason: 'x' });

      await expect(makeAccount('p5', 'Anna')).resolves.toBeUndefined();
      const { players } = await createPostgresStore(pool).loadState();
      expect(players.p1).toBeUndefined();
      expect(players.p2).toBeDefined();
    });

    test('the tokens are removed', async () => {
      await store.createRefreshToken({ tokenHash: 'h1', familyId: 'f1', playerId: 'p1', expiresAt: new Date(Date.now() + 60000) });

      await store.deleteAccount('p1', { actor: admin, reason: 'x' });

      await expect(store.rotateRefreshToken('h1', { tokenHash: 'n', expiresAt: new Date(Date.now() + 60000), graceSeconds: 10 })).resolves.toBeNull();
      const { rows } = await pool.query("SELECT 1 FROM refresh_tokens WHERE player_id = 'p1'");
      expect(rows).toHaveLength(0);
    });

    test('the name in the finished games becomes "Utente eliminato" everywhere, the id stays; other games are untouched', async () => {
      await store.saveGame(finished());
      await store.saveGame(finished({ id: 'g8', players: [{ id: 'p2', name: 'Carlo', gettoni: 0 }], collezioni: {} }));

      await store.deleteAccount('p1', { actor: admin, reason: 'x' });

      const state = await store.findGame('g9');
      expect(state.players).toEqual([{ id: 'p1', name: 'Utente eliminato', gettoni: 0 }, { id: 'p2', name: 'Carlo', gettoni: 0 }]);
      expect(state.collezioni.tris.vincitore).toEqual({ id: 'p1', name: 'Utente eliminato' });
      expect(JSON.stringify(state)).not.toContain('Anna');
      expect((await store.findGame('g8')).players[0].name).toBe('Carlo');
    });

    test('who left a game in progress is in the record of the finished game (usciti): the name is anonymized there too', async () => {
      await store.saveGame(finished({
        players: [{ id: 'p2', name: 'Carlo', gettoni: 0 }],
        usciti: [{ id: 'p1', name: 'Anna', collezioni: ['tris'], uscitoIl: '2026-12-01T10:00:00.000Z' }],
      }));

      await store.deleteAccount('p1', { actor: admin, reason: 'x' });

      const state = await store.findGame('g9');
      expect(state.usciti).toEqual([{ id: 'p1', name: 'Utente eliminato', collezioni: ['tris'], uscitoIl: '2026-12-01T10:00:00.000Z' }]);
      expect(JSON.stringify(state)).not.toContain('Anna');
    });

    test('the audit log: the names of that user are rewritten, user_deleted has no username', async () => {
      await store.setAccountUsername('p1', { username: 'Anna Rossi', usernameKey: 'anna rossi' }, { actor: admin });

      await store.deleteAccount('p1', { actor: admin, reason: 'abuso' });

      const events = await store.listAuditEvents({ targetId: 'p1' });
      expect(events[0]).toMatchObject({ action: 'user_deleted', details: { role: 'player', reason: 'abuso', self: false } });
      expect(events[1].details).toEqual({ from: 'Utente eliminato', to: 'Utente eliminato' });
      expect(JSON.stringify(events)).not.toMatch(/Anna/);
    });

    test('a player who is in a game that is waiting or in progress cannot be deleted, and nothing changes', async () => {
      await store.saveGame(game({ id: 'g1', status: 'playing', players: [{ id: 'p1', name: 'Anna', gettoni: 0 }] }));

      await expect(store.deleteAccount('p1', { actor: admin, reason: 'x' })).rejects.toMatchObject({ code: 'PLAYER_IN_GAME' });

      await expect(store.findAccountById('p1')).resolves.not.toBeNull();
      await expect(balance('p1')).resolves.toEqual({ credits: 300, ledger: 300 });
    });

    test('what is still waiting to be written for a game is written first: nothing arrives after the closing', async () => {
      // The fee is more than the 300 credits of p1: the write fails and stays queued, the game with it
      await expect(store.saveGame(finished({ id: 'g7' }), [
        { playerId: 'p1', gameId: 'g7', type: 'game_entry', amount: -350 },
      ])).rejects.toMatchObject({ code: INSUFFICIENT_CREDITS });
      expect(store.status().pendingWrites).toBe(1);
      await expect(store.findGame('g7')).resolves.toBeNull();
      await store.adjustCredits('p1', 100, { actor: admin, reason: 'x' });

      await store.deleteAccount('p1', { actor: admin, reason: 'x' });

      // The queue was written before the closing (the fee and the game), then the balance was closed
      expect(store.status().pendingWrites).toBe(0);
      await expect(store.findGame('g7')).resolves.toMatchObject({ status: 'finished' });
      const { rows } = await pool.query(
        "SELECT type, amount FROM credit_transactions WHERE player_id = 'p1' ORDER BY id DESC LIMIT 2",
      );
      expect(rows.map((r) => [r.type, Number(r.amount)])).toEqual([['account_closed', -50], ['game_entry', -350]]);
      await expect(balance('p1')).resolves.toEqual({ credits: 0, ledger: 0 });
    });

    test('the last active admin cannot be deleted, even by two requests at the same time', async () => {
      await store.setAccountRole('p2', 'admin', { actor: system });

      const results = await Promise.allSettled([
        store.deleteAccount('p9', { actor: system, reason: 'x' }),
        store.deleteAccount('p2', { actor: system, reason: 'x' }),
      ]);

      expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
      expect(results.filter((r) => r.status === 'rejected').map((r) => r.reason.code)).toEqual([LAST_ADMIN]);
    });

    test('an unknown account gives null, an actor is needed, and a suspended admin can go', async () => {
      await expect(store.deleteAccount('ghost', { actor: admin, reason: 'x' })).resolves.toBeNull();
      await expect(store.deleteAccount('p1', { reason: 'x' })).rejects.toThrow(TypeError);
      await store.setAccountRole('p2', 'admin', { actor: system });
      await store.setAccountSuspended('p2', true, { actor: system, reason: 'x' });
      await expect(store.deleteAccount('p2', { actor: system, reason: 'x' })).resolves.toEqual({ playerId: 'p2' });
    });
  });

  describe('admin script', () => {
    beforeEach(async () => {
      await store.createAccount(
        { id: 'p1', name: 'Anna', credits: 0, createdAt: '2026-01-01T00:00:00.000Z' },
        { username: 'Anna', usernameKey: 'anna', passwordHash: 'hash' },
      );
    });

    test('an unknown user: exits with 1', () => {
      const result = run(['nobody'], url);

      expect(result.status).toBe(1);
      expect(result.stderr).toMatch(/not found/i);
    });

    test('promotes a user, and says so; again, it says it already is', async () => {
      const first = run(['Anna'], url);
      const second = run(['anna'], url);

      expect(first.status).toBe(0);
      expect(first.stdout).toMatch(/anna is now an admin/i);
      expect(second.status).toBe(0);
      expect(second.stdout).toMatch(/already an admin/i);
      await expect(store.findAccountById('p1')).resolves.toMatchObject({ role: 'admin' });
    });

    test('records the change as done by the system, once', async () => {
      run(['anna'], url);
      run(['anna'], url);

      await expect(store.listAuditEvents()).resolves.toEqual([
        expect.objectContaining({ action: 'role_changed', actorType: 'system', targetId: 'p1' }),
      ]);
    });

    test('--demote refuses to remove the last admin: exits with 1', async () => {
      run(['anna'], url);

      const result = run(['--demote', 'anna'], url);

      expect(result.status).toBe(1);
      expect(result.stderr).toMatch(/last admin/i);
      await expect(store.findAccountById('p1')).resolves.toMatchObject({ role: 'admin' });
    });

    test('prints no password and no hash', () => {
      const result = run(['anna'], url);

      expect(result.stdout + result.stderr).not.toMatch(/hash|password/i);
    });
  });

  describe('game settings', () => {
    const actor = { type: 'player', id: 'p9' };
    const DEFAULTS = { minPlayers: 2, maxPlayers: 10, requiredCredits: 100, jollyHoldSeconds: 30, jollyMaxDeclarations: 3, drawCooldownSeconds: 8 };
    const auditOf = async () => (await pool.query("SELECT * FROM audit_log WHERE action = 'settings_changed' ORDER BY id")).rows;

    test('after the migrations the settings are the defaults, changed by nobody', async () => {
      await expect(store.getGameSettings()).resolves.toEqual({ settings: DEFAULTS, updatedAt: null, updatedBy: null });
    });

    test('a change is stored, and leaves one audit row with the values before and after and the reason', async () => {
      const result = await store.updateGameSettings({ drawCooldownSeconds: 12 }, { actor, reason: 'più tempo' });

      expect(result).toEqual({ before: DEFAULTS, after: { ...DEFAULTS, drawCooldownSeconds: 12 }, changed: ['drawCooldownSeconds'] });
      const read = await store.getGameSettings();
      expect(read.settings.drawCooldownSeconds).toBe(12);
      expect(read.updatedBy).toBe('p9');
      expect(read.updatedAt).toBeInstanceOf(Date);
      const [row, ...others] = await auditOf();
      expect(others).toHaveLength(0);
      expect(row).toMatchObject({ actor_type: 'player', actor_id: 'p9', target_id: null });
      expect(row.details).toEqual({ changes: { drawCooldownSeconds: { from: 8, to: 12 } }, reason: 'più tempo' });
    });

    test('a change that changes nothing writes nothing: no audit row, nobody is recorded as the author', async () => {
      const result = await store.updateGameSettings({ drawCooldownSeconds: 8 }, { actor, reason: 'x' });

      expect(result.changed).toEqual([]);
      await expect(auditOf()).resolves.toHaveLength(0);
      await expect(store.getGameSettings()).resolves.toMatchObject({ updatedAt: null, updatedBy: null });
    });

    test.each([
      ['a value below the interval', { jollyHoldSeconds: 9 }],
      ['a value above the interval', { requiredCredits: 10001 }],
      ['a maximum of players below the minimum', { minPlayers: 8, maxPlayers: 6 }],
      ['a value that is not whole', { jollyMaxDeclarations: 2.5 }],
    ])('%s is refused with INVALID_SETTINGS, and nothing changes: no audit row', async (_name, patch) => {
      await expect(store.updateGameSettings(patch, { actor, reason: 'x' })).rejects.toMatchObject({ code: INVALID_SETTINGS });

      await expect(store.getGameSettings()).resolves.toMatchObject({ settings: DEFAULTS });
      await expect(auditOf()).resolves.toHaveLength(0);
    });

    test('the database refuses what the schema would have refused: the CHECK constraints', async () => {
      await expect(pool.query('UPDATE game_settings SET min_players = 1')).rejects.toMatchObject({ code: '23514' });
      await expect(pool.query('UPDATE game_settings SET min_players = 8, max_players = 6')).rejects.toMatchObject({ code: '23514' });
      await expect(pool.query('UPDATE game_settings SET draw_cooldown_seconds = 31')).rejects.toMatchObject({ code: '23514' });
    });

    test('there is only one row', async () => {
      await expect(pool.query('INSERT INTO game_settings (id) VALUES (2)')).rejects.toMatchObject({ code: '23514' });
    });

    test('two changes at the same time on different keys are both kept', async () => {
      await Promise.all([
        store.updateGameSettings({ requiredCredits: 150 }, { actor, reason: 'a' }),
        store.updateGameSettings({ jollyHoldSeconds: 45 }, { actor, reason: 'b' }),
      ]);

      await expect(store.getGameSettings()).resolves.toMatchObject({ settings: { ...DEFAULTS, requiredCredits: 150, jollyHoldSeconds: 45 } });
      await expect(auditOf()).resolves.toHaveLength(2);
    });

    test('a reason and an actor are needed', async () => {
      await expect(store.updateGameSettings({ requiredCredits: 150 }, { actor })).rejects.toThrow(TypeError);
      await expect(store.updateGameSettings({ requiredCredits: 150 }, { actor, reason: '  ' })).rejects.toThrow(TypeError);
      await expect(store.updateGameSettings({ requiredCredits: 150 }, { reason: 'x' })).rejects.toThrow(TypeError);
    });
  });

  describe('refresh tokens', () => {
    const inOneHour = () => new Date(Date.now() + 3600 * 1000);
    const rotate = (from, to, graceSeconds = 10) =>
      store.rotateRefreshToken(from, { tokenHash: to, expiresAt: inOneHour(), graceSeconds });

    beforeEach(async () => {
      await store.createAccount(player, { username: 'Anna', usernameKey: 'anna', passwordHash: 'hash' });
      await store.createRefreshToken({ tokenHash: 't1', familyId: 'f1', playerId: 'p1', expiresAt: inOneHour() });
    });

    test('rotate and return the player', async () => {
      await expect(rotate('t1', 't2')).resolves.toBe('p1');
      await expect(rotate('t2', 't3')).resolves.toBe('p1');
    });

    test('are rejected when unknown', async () => {
      await expect(rotate('nope', 't2')).resolves.toBeNull();
    });

    test('are rejected when expired, and removed at the next login', async () => {
      await store.createRefreshToken({
        tokenHash: 'old', familyId: 'f2', playerId: 'p1', expiresAt: new Date(Date.now() - 1000),
      });
      await expect(rotate('old', 't2')).resolves.toBeNull();

      await store.createRefreshToken({ tokenHash: 't3', familyId: 'f3', playerId: 'p1', expiresAt: inOneHour() });
      const { rows } = await pool.query("SELECT 1 FROM refresh_tokens WHERE token_hash = 'old'");
      expect(rows).toHaveLength(0);
    });

    test('accept concurrent renewals of the same token in the grace period', async () => {
      const results = await Promise.all([rotate('t1', 'a'), rotate('t1', 'b'), rotate('t1', 'c')]);
      expect(results).toEqual(['p1', 'p1', 'p1']);
    });

    test('reused after the grace period revoke the whole family', async () => {
      await rotate('t1', 't2');

      await expect(rotate('t1', 't3', 0)).resolves.toBeNull();

      await expect(rotate('t2', 't4')).resolves.toBeNull();
    });

    test('revoked at logout stop the whole family, but not other sessions', async () => {
      await store.createRefreshToken({ tokenHash: 'other', familyId: 'f2', playerId: 'p1', expiresAt: inOneHour() });
      await rotate('t1', 't2');

      await store.revokeRefreshToken('t1');

      await expect(rotate('t2', 't3')).resolves.toBeNull();
      await expect(rotate('other', 'other2')).resolves.toBe('p1');
    });

    test('are stored only with the given hash', async () => {
      const { rows } = await pool.query('SELECT token_hash FROM refresh_tokens');
      expect(rows).toEqual([{ token_hash: 't1' }]);
    });
  });

  test('a deleted game disappears and its movements are kept', async () => {
    await store.createPlayer(player);
    await store.recordCreditsTaken('p1', 10);
    await store.saveGame(game(), [{ playerId: 'p1', gameId: 'g1', type: 'game_entry', amount: -1 }]);
    await store.deleteGame('g1');

    await expect(store.findGame('g1')).resolves.toBeNull();
    const { rows } = await pool.query("SELECT game_id FROM credit_transactions WHERE type = 'game_entry'");
    expect(rows).toEqual([{ game_id: null }]);
  });
});
