// Guard for the warning "Node.js 20 is deprecated" of the pipeline: every action of the workflows is on a major version that runs
// on Node.js 24 (or later), and none is one that is no longer kept (the label of the hotfix is added with github-script).
// Usage: node --test .github/scripts/versioni-actions.test.cjs
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const cartella = path.resolve(__dirname, "../workflows");

// The first major version of each action that runs on Node.js 24 (read in the action.yml of each tag)
const MINIME = {
  "actions/checkout": 5,
  "actions/setup-node": 5,
  "actions/cache": 5,
  "actions/upload-artifact": 6,
  "actions/download-artifact": 6,
  "actions/github-script": 8,
};
// Actions that run on a runtime that is gone and are not kept
const VIETATE = ["actions-ecosystem/action-add-labels"];

const usate = fs
  .readdirSync(cartella)
  .filter((nome) => /\.ya?ml$/.test(nome))
  .flatMap((nome) =>
    [...fs.readFileSync(path.join(cartella, nome), "utf8").matchAll(/^\s*(?:-\s*)?uses:\s*([^\s#]+)/gm)].map((m) => ({
      nome,
      uso: m[1],
    })),
  );

test("there are actions to check", () => {
  assert.ok(usate.length > 0);
});

for (const { nome, uso } of usate) {
  test(`${nome}: ${uso} runs on Node.js 24`, () => {
    const [azione, versione = ""] = uso.split("@");
    assert.ok(!VIETATE.includes(azione), `${azione} is not kept any more`);
    if (azione in MINIME) {
      const maggiore = Number(versione.replace(/^v/, "").split(".")[0]);
      assert.ok(maggiore >= MINIME[azione], `${uso}: use v${MINIME[azione]} or later`);
    }
  });
}
