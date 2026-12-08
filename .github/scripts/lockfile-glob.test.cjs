// Guard for the Dependabot alert 39 (GHSA-c6wh-w8c3-cv3g): no `glob` up to 14.0.5 in the lockfiles of the packages.
// The old copy came from eslint 8 (file-entry-cache 6 -> flat-cache 3 -> rimraf 3 -> glob 7): `overrides` in frontend/package.json
// moves file-entry-cache to 8, which has none of that chain. A copy that comes back fails this test.
// Usage: node --test .github/scripts/lockfile-glob.test.cjs
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const radice = path.resolve(__dirname, "../..");
const MINIMA = [14, 0, 6];

const versione = (testo) => testo.split("-")[0].split(".").map(Number);
const e_minore = (a, b) => {
  for (let i = 0; i < 3; i++) {
    if (a[i] !== b[i]) return a[i] < b[i];
  }
  return false;
};

for (const pacchetto of [".", "backend", "frontend", "e2e"]) {
  test(`${pacchetto}: no glob older than 14.0.6 in package-lock.json`, () => {
    const lock = JSON.parse(fs.readFileSync(path.join(radice, pacchetto, "package-lock.json"), "utf8"));
    const vecchie = Object.entries(lock.packages)
      .filter(([nome]) => nome === "node_modules/glob" || nome.endsWith("/node_modules/glob"))
      .filter(([, info]) => e_minore(versione(info.version), MINIMA))
      .map(([nome, info]) => `${nome}@${info.version}`);

    assert.deepEqual(vecchie, []);
  });
}
