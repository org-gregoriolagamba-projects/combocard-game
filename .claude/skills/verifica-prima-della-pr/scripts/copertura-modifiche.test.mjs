// Test di copertura-modifiche.mjs: node --test .claude/skills/verifica-prima-della-pr/scripts/copertura-modifiche.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { changedLines, parseLcov, uncovered } from "./copertura-modifiche.mjs";

const LCOV = `SF:src/a.js
DA:1,3
DA:2,0
DA:3,1
DA:5,0
BRDA:3,0,0,1
BRDA:3,0,1,0
BRDA:4,0,0,2
BRDA:4,0,1,-
end_of_record
SF:src/b.js
DA:1,1
end_of_record
`;

test("parseLcov legge le righe eseguibili e i rami di ogni file", () => {
  const files = parseLcov(LCOV);
  assert.deepEqual([...files.keys()], ["src/a.js", "src/b.js"]);
  assert.equal(files.get("src/a.js").lines.get(2), 0);
  assert.deepEqual(files.get("src/a.js").branches.get(3), [1, 0]);
  assert.deepEqual(files.get("src/a.js").branches.get(4), [2, 0], "un ramo '-' (mai valutato) conta come non percorso");
});

test("changedLines legge le righe nuove da git diff --unified=0, anche per più blocchi e file", () => {
  const diff = [
    "diff --git a/x.js b/x.js", "--- a/x.js", "+++ b/x.js", "@@ -1,0 +2,2 @@", "+a", "+b", "@@ -10 +12 @@", "-c", "+d",
    "diff --git a/y.js b/y.js", "--- a/y.js", "+++ b/y.js", "@@ -3 +3,0 @@", "-tolta",
    "diff --git a/z.js b/z.js", "--- a/z.js", "+++ /dev/null", "@@ -1 +0,0 @@", "-via",
  ].join("\n");
  const changed = changedLines(diff);
  assert.deepEqual([...changed.get("x.js")], [2, 3, 12]);
  assert.deepEqual([...changed.get("y.js")], [], "una riga tolta non aggiunge righe da coprire");
  assert.equal(changed.has("z.js"), false, "un file cancellato non si controlla");
});

test("uncovered segnala le righe mai eseguite e i rami mai percorsi, solo tra quelle modificate", () => {
  const a = parseLcov(LCOV).get("src/a.js");
  assert.deepEqual(uncovered(a, new Set([1, 2, 3, 4, 5, 6])), [
    { line: 2, kind: "riga" },
    { line: 3, kind: "ramo" },
    { line: 4, kind: "ramo" },
    { line: 5, kind: "riga" },
  ]);
  assert.deepEqual(uncovered(a, new Set([1])), [], "una riga coperta non si segnala");
  assert.deepEqual(uncovered(a, new Set([6, 7])), [], "una riga non eseguibile (commento, parentesi) non si segnala");
});

test("una riga coperta con tutti i rami percorsi non si segnala", () => {
  const lcov = parseLcov("SF:s.js\nDA:1,5\nBRDA:1,0,0,2\nBRDA:1,0,1,3\nend_of_record\n").get("s.js");
  assert.deepEqual(uncovered(lcov, new Set([1])), []);
});
