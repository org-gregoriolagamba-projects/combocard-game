// Guard for the license: what LICENSE, the README and the four package.json say is the same. LICENSE is the text that counts
// ("Proprietary-Use License – Personal & Educational Only"); the packages point to it (`SEE LICENSE IN ...`) instead of
// declaring another one (the root said MIT while nothing granted it, and GitHub could not read the license: "Other").
// Usage: node --test .github/scripts/licenza.test.cjs
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const radice = path.resolve(__dirname, "../..");
const TITOLO = "Proprietary-Use License – Personal & Educational Only";
const leggi = (...parti) => fs.readFileSync(path.join(radice, ...parti), "utf8");

test("LICENSE starts with its title", () => {
  assert.equal(leggi("LICENSE").split(/\r?\n/)[0].trim(), TITOLO);
});

test("the README names the same license and points to LICENSE", () => {
  const readme = leggi("README.md");
  assert.ok(readme.includes(`**${TITOLO}**`), "the README does not say the title of LICENSE");
  assert.ok(readme.includes("[LICENSE](LICENSE)"));
});

for (const [pacchetto, riferimento] of [
  [".", "SEE LICENSE IN LICENSE"],
  ["backend", "SEE LICENSE IN ../LICENSE"],
  ["frontend", "SEE LICENSE IN ../LICENSE"],
  ["e2e", "SEE LICENSE IN ../LICENSE"],
]) {
  test(`${pacchetto}: package.json and its lockfile point to LICENSE, and the file is there`, () => {
    const pkg = JSON.parse(leggi(pacchetto, "package.json"));
    const lock = JSON.parse(leggi(pacchetto, "package-lock.json"));

    assert.equal(pkg.license, riferimento);
    assert.equal(lock.packages[""].license, riferimento);
    assert.ok(fs.existsSync(path.join(radice, pacchetto, riferimento.replace("SEE LICENSE IN ", ""))));
  });
}

test("no document says that the project is MIT", () => {
  // Only the documents of the repository: PRODUCT.md is local to the author (excluded from git) and is not there in CI
for (const doc of ["README.md", "CONTRIBUTING.md", "DESIGN.md", "docs/GAME_DESIGN.md"]) {
    assert.ok(!/\bMIT\b/.test(leggi(doc)), `${doc} mentions MIT`);
  }
});
