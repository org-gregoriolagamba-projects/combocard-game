/**
 * Recovery of the collections lost by the finished games
 *
 * Until the fix of the statistics, "Torna alla hall" at the end of a game removed the player from the saved game, and
 * with the player the collections won: the statistics read them from `players[].collezioni`. What the saved game still
 * has is `collezioni.<tipo>.vincitore` (the id of the winner, or the ids if the prize was shared), and the movements
 * say who paid the fee of the game. From those two the players are put back, with what they won.
 *
 * Only the `state` of games that are finished is changed, and only to add what is missing: nothing is removed,
 * the credits and the movements are not touched, and running it again changes nothing.
 */

const TIPI = ["tris", "sequenza", "scopa", "napola", "combocard_reale"];

// The collections each player won, from the winners recorded in the game: { playerId: [tipo, ...] }
function wonBy(state) {
  const won = {};
  for (const tipo of TIPI) {
    const entry = state.collezioni?.[tipo];
    if (!entry?.vinto || !entry.vincitore) {
      continue;
    }
    for (const id of [].concat(entry.vincitore)) {
      (won[id] ??= []).push(tipo);
    }
  }
  return won;
}

/**
 * The saved game with its players put back. It works on a copy.
 * @param {Object} state - The saved game
 * @param {Array} participants - [{ id, name }] who paid the fee, in the order they joined
 * @param {Object} [names] - { playerId: name } for winners that are not among the participants
 * @returns {Object|null} { state, added: [{ id, name, collezioni }], completed: [{ id, collezioni }], unknown: [id] },
 *   or null when there is nothing to put back
 */
export function rebuildGame(state, participants, names = {}) {
  const won = wonBy(state);
  const next = structuredClone(state);
  next.players ??= [];

  const added = [];
  const completed = [];
  const unknown = [];

  // Who is still in the game, and who left it while it was in progress (`usciti`, kept since the games record their
  // leavers), keeps everything; only the collections that are missing are added
  for (const player of [...next.players, ...(next.usciti ?? [])]) {
    const missing = (won[player.id] ?? []).filter((tipo) => !(player.collezioni ?? []).includes(tipo));
    if (missing.length > 0) {
      player.collezioni = [...(player.collezioni ?? []), ...missing];
      completed.push({ id: player.id, collezioni: missing });
    }
  }
  const recorded = (id) => next.players.some((p) => p.id === id) || (next.usciti ?? []).some((p) => p.id === id);

  // Who left is put back with what is known: the id, the name and the collections
  const known = new Map(participants.map((p) => [p.id, p.name]));
  for (const id of Object.keys(won)) {
    if (!known.has(id) && names[id] !== undefined) {
      known.set(id, names[id]);
    }
  }
  for (const id of Object.keys(won)) {
    if (!known.has(id) && !recorded(id)) {
      unknown.push(id);
    }
  }
  for (const [id, name] of known) {
    if (recorded(id)) {
      continue;
    }
    const player = { id, name, collezioni: won[id] ?? [], ricostruito: true };
    next.players.push(player);
    added.push({ id, name, collezioni: player.collezioni });
  }

  if (added.length === 0 && completed.length === 0) {
    return null;
  }

  // The history shows "Partita di <creatore>" from the first player: the creator goes first
  const creator = next.players.findIndex((p) => p.id === next.createdBy);
  if (creator > 0) {
    next.players.unshift(...next.players.splice(creator, 1));
  }

  return { state: next, added, completed, unknown };
}

/**
 * What the recovery would do, without writing anything
 * @param {Object} db - Pool of pg (or anything with `query`)
 * @returns {Promise<Object>} { games: [{ gameId, ...result of rebuildGame }], scanned }
 */
export async function planRecovery(db) {
  const { rows: games } = await db.query("SELECT id, state FROM games WHERE status = 'finished' ORDER BY created_at, id");
  const { rows: entries } = await db.query(
    `SELECT t.game_id AS "gameId", t.player_id AS id, p.name
     FROM credit_transactions t
     JOIN games g ON g.id = t.game_id AND g.status = 'finished'
     JOIN players p ON p.id = t.player_id
     WHERE t.type = 'game_entry'
     ORDER BY t.id`,
  );
  const { rows: everyone } = await db.query("SELECT id, name FROM players");

  const participantsOf = new Map();
  for (const { gameId, id, name } of entries) {
    if (!participantsOf.has(gameId)) {
      participantsOf.set(gameId, []);
    }
    participantsOf.get(gameId).push({ id, name });
  }
  const names = Object.fromEntries(everyone.map((p) => [p.id, p.name]));

  const plan = [];
  for (const { id, state } of games) {
    const result = rebuildGame(state, participantsOf.get(id) ?? [], names);
    if (result) {
      plan.push({ gameId: id, ...result });
    }
  }
  return { games: plan, scanned: games.length };
}

/**
 * Write the plan, in one transaction: all or nothing
 * @param {Object} pool - Pool of pg
 * @param {Object} plan - What planRecovery returned
 * @returns {Promise<number>} The games changed
 */
export async function applyRecovery(pool, plan) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    for (const { gameId, state } of plan.games) {
      // The status is checked again: a game that is not finished is never touched
      await client.query("UPDATE games SET state = $2, updated_at = now() WHERE id = $1 AND status = 'finished'", [
        gameId,
        JSON.stringify(state),
      ]);
    }
    await client.query("COMMIT");
    return plan.games.length;
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

/**
 * The totals of a plan, for the report
 * @param {Object} plan - What planRecovery returned
 * @returns {Object} { games, playersAdded, playersCompleted, collections: { tipo: n }, unknown }
 */
export function summarize(plan) {
  const collections = Object.fromEntries(TIPI.map((tipo) => [tipo, 0]));
  let playersAdded = 0;
  let playersCompleted = 0;
  const unknown = new Set();
  for (const game of plan.games) {
    playersAdded += game.added.length;
    playersCompleted += game.completed.length;
    for (const { collezioni } of [...game.added, ...game.completed]) {
      collezioni.forEach((tipo) => (collections[tipo] += 1));
    }
    game.unknown.forEach((id) => unknown.add(id));
  }
  return { games: plan.games.length, scanned: plan.scanned, playersAdded, playersCompleted, collections, unknown: unknown.size };
}
