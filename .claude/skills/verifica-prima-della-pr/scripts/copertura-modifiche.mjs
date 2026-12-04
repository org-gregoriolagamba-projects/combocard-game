#!/usr/bin/env node
/**
 * Copertura delle righe e dei rami MODIFICATI.
 *
 * Confronta le righe aggiunte o cambiate rispetto a una base (di solito origin/develop) con i report lcov di backend e
 * frontend, e segnala le righe eseguibili che nessun test esegue e i rami (if, ternari, ||, ??) che nessun test percorre.
 * Il 100% globale non è realistico (e non dice che i test siano buoni): il 100% su ciò che si cambia sì.
 *
 * Uso: node copertura-modifiche.mjs [--base <riferimento>] [--lcov <percorso-sorgenti>=<file lcov>]...
 * Senza opzioni: base = merge-base con origin/develop; lcov = backend/coverage/lcov.info e frontend/coverage/lcov.info.
 * Esce con 1 se qualcosa non è coperto, 0 altrimenti.
 */

import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

/**
 * Legge un file lcov: per ogni file le righe eseguibili con le esecuzioni e i rami con i passaggi.
 * @param {string} text - Contenuto di lcov.info
 * @returns {Map<string, { lines: Map<number, number>, branches: Map<number, number[]> }>} Per file (percorso come scritto in SF)
 */
export function parseLcov(text) {
  const files = new Map();
  let current = null;
  for (const raw of text.split("\n")) {
    const line = raw.trim();
    if (line.startsWith("SF:")) {
      current = { lines: new Map(), branches: new Map() };
      files.set(line.slice(3), current);
    } else if (current && line.startsWith("DA:")) {
      const [number, hits] = line.slice(3).split(",");
      current.lines.set(Number(number), Number(hits));
    } else if (current && line.startsWith("BRDA:")) {
      const [number, , , taken] = line.slice(5).split(",");
      const list = current.branches.get(Number(number)) ?? [];
      list.push(taken === "-" ? 0 : Number(taken));
      current.branches.set(Number(number), list);
    } else if (line === "end_of_record") {
      current = null;
    }
  }
  return files;
}

/**
 * Le righe aggiunte o cambiate di ogni file, da `git diff --unified=0`
 * @param {string} diff - Output di git diff --unified=0
 * @returns {Map<string, Set<number>>} Per file (percorso nel repository) i numeri di riga nuovi
 */
export function changedLines(diff) {
  const result = new Map();
  let file = null;
  for (const line of diff.split("\n")) {
    if (line.startsWith("+++ ")) {
      file = line.startsWith("+++ b/") ? line.slice(6) : null;
      if (file) result.set(file, new Set());
    } else if (file && line.startsWith("@@")) {
      const match = /\+(\d+)(?:,(\d+))?/.exec(line);
      const start = Number(match[1]);
      const count = match[2] === undefined ? 1 : Number(match[2]);
      for (let n = start; n < start + count; n += 1) result.get(file).add(n);
    }
  }
  return result;
}

/**
 * Righe e rami modificati che i test non coprono
 * @param {Map} lcov - Risultato di parseLcov (percorsi relativi alla cartella dei sorgenti)
 * @param {Set<number>} changed - Righe modificate del file
 * @returns {Array<{ line: number, kind: "riga" | "ramo" }>} Quello che manca, in ordine di riga
 */
export function uncovered(lcov, changed) {
  const missing = [];
  for (const number of [...changed].sort((a, b) => a - b)) {
    if (lcov.lines.get(number) === 0) missing.push({ line: number, kind: "riga" });
    else if ((lcov.branches.get(number) ?? []).some((taken) => taken === 0)) missing.push({ line: number, kind: "ramo" });
  }
  return missing;
}

// File che i test non misurano per scelta (collectCoverageFrom di jest): l'avvio del server si prova con gli e2e
const ESCLUSI = ["backend/src/server.js"];

// I sorgenti che contano e il report lcov che li copre: [cartella, file lcov relativo al repository]
const AREE = [
  ["backend/src/", "backend/coverage/lcov.info"],
  ["frontend/src/", "frontend/coverage/lcov.info"],
];

function main() {
  const args = process.argv.slice(2);
  const root = execFileSync("git", ["rev-parse", "--show-toplevel"], { encoding: "utf8" }).trim();
  const baseIndex = args.indexOf("--base");
  const base = baseIndex >= 0
    ? args[baseIndex + 1]
    : execFileSync("git", ["merge-base", "HEAD", "origin/develop"], { cwd: root, encoding: "utf8" }).trim();
  const diff = execFileSync("git", ["diff", "--unified=0", "--no-color", base, "HEAD", "--", "backend/src", "frontend/src"], {
    cwd: root, encoding: "utf8", maxBuffer: 64 * 1024 * 1024,
  });

  const changed = changedLines(diff);
  const problems = [];
  let checked = 0;
  for (const [file, lines] of changed) {
    if (!/\.(js|jsx)$/.test(file) || file.includes("/__tests__/") || ESCLUSI.includes(file)) continue;
    const area = AREE.find(([folder]) => file.startsWith(folder));
    if (!area) continue;
    const lcovFile = path.join(root, area[1]);
    if (!existsSync(lcovFile)) {
      problems.push(`${file}: manca il report di copertura (${area[1]}): esegui i test con --coverage`);
      continue;
    }
    const sourceRoot = area[0].split("/")[0];
    const lcov = [...parseLcov(readFileSync(lcovFile, "utf8"))]
      .find(([name]) => name === file.slice(sourceRoot.length + 1) || name.endsWith(`/${file}`) || name === file)?.[1];
    if (!lcov) {
      // Un file che non è nel report non è stato caricato da nessun test: ogni sua riga eseguibile è scoperta
      problems.push(`${file}: nessun test lo carica`);
      continue;
    }
    checked += 1;
    for (const { line, kind } of uncovered(lcov, lines)) problems.push(`${file}:${line} ${kind === "riga" ? "riga non coperta" : "ramo non coperto"}`);
  }

  if (problems.length > 0) {
    console.log(`Copertura delle modifiche: MANCANO ${problems.length} punti (su ${checked} file controllati)`);
    problems.forEach((p) => console.log(`  - ${p}`));
    console.log("Scrivi i test che li eseguono (o togli il codice che non serve): il 100% si chiede su ciò che si cambia.");
    process.exit(1);
  }
  console.log(`Copertura delle modifiche: 100% (${checked} file di codice controllati)`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main();
}
