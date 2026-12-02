/**
 * Command line entry point: npm run db:recover-collections -- [--apply]
 *
 * Puts back, in the finished games, the players and the collections that the bug of the statistics had removed
 * (see recoverCollections.js). Without --apply it only says what it would do. It runs with the DATABASE_URL of
 * the environment: pass it on the command line, never write it in a file, and take a copy of the database first.
 */

import config from "../config/index.js";
import { createPool } from "./index.js";
import { planRecovery, applyRecovery, summarize } from "./recoverCollections.js";

const USAGE = "Usage: npm run db:recover-collections -- [--apply]";
const args = process.argv.slice(2);
const apply = args.includes("--apply");

if (args.some((arg) => arg !== "--apply")) {
  console.error(USAGE);
  process.exit(2);
}

if (!config.databaseUrl) {
  console.error("❌ DATABASE_URL is not set");
  process.exit(1);
}

const pool = createPool();

try {
  const plan = await planRecovery(pool);
  const report = summarize(plan);

  console.log(`Finished games read: ${report.scanned}`);
  console.log(`Games to fix: ${report.games}`);
  console.log(`Players put back: ${report.playersAdded}, players that miss collections: ${report.playersCompleted}`);
  console.log("Collections recovered:", report.collections);
  if (report.unknown > 0) {
    console.log(`⚠️  Winners with no known name, not put back: ${report.unknown}`);
  }

  if (report.games === 0) {
    console.log("Nothing to do.");
  } else if (!apply) {
    console.log("\nThis was only a check: nothing was written. Run it again with --apply to write.");
  } else {
    const changed = await applyRecovery(pool, plan);
    console.log(`\n✅ Done: ${changed} games fixed. Running it again changes nothing.`);
  }
} catch (err) {
  console.error(`❌ ${err.message}`);
  process.exitCode = 1;
} finally {
  await pool.end();
}
