// Tests of hotfix-sync.cjs (the step of "Hotfix auto sync main -> develop") without GitHub: `github` and `context` are stubs.
// Usage: node --test .github/scripts/hotfix-sync.test.cjs
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const hotfixSync = require("./hotfix-sync.cjs");

const context = {
  repo: { owner: "org", repo: "game" },
  payload: { pull_request: { number: 297, html_url: "https://github.com/org/game/pull/297" } },
};

const stub = (aperte = []) => {
  const chiamate = { list: [], create: [] };
  const log = [];
  return {
    chiamate,
    log,
    github: {
      rest: {
        pulls: {
          list: async (args) => {
            chiamate.list.push(args);
            return { data: aperte };
          },
          create: async (args) => {
            chiamate.create.push(args);
            return { data: { html_url: "https://github.com/org/game/pull/300" } };
          },
        },
      },
    },
    core: { info: (messaggio) => log.push(messaggio) },
  };
};

test("opens the sync pull request from main to develop, named after the hotfix", async () => {
  const { github, chiamate, core } = stub();

  await hotfixSync({ github, context, core });

  assert.deepEqual(chiamate.list, [{ owner: "org", repo: "game", state: "open", base: "develop", head: "org:main" }]);
  assert.equal(chiamate.create.length, 1);
  assert.deepEqual(
    { ...chiamate.create[0], body: undefined },
    { owner: "org", repo: "game", base: "develop", head: "main", title: "Sync main into develop (hotfix #297)", body: undefined },
  );
  assert.match(chiamate.create[0].body, /pull\/297/);
});

test("does nothing if a sync pull request is already open", async () => {
  const { github, chiamate, core, log } = stub([{ html_url: "https://github.com/org/game/pull/298" }]);

  await hotfixSync({ github, context, core });

  assert.equal(chiamate.create.length, 0);
  assert.ok(log.some((riga) => riga.includes("pull/298")));
});

// What broke the real run: github-script runs the script as the body of a function that already has `github`, `octokit`,
// `context`, `core` ... as parameters, so a `const octokit = ...` in the workflow was a SyntaxError and the step never started.
test("the workflow declares none of the names that github-script already gives to the script", () => {
  const yaml = fs.readFileSync(path.join(__dirname, "..", "workflows", "hotfix-auto-sync.yml"), "utf8");
  const script = yaml.slice(yaml.indexOf("script: |"));
  const AsyncFunction = Object.getPrototypeOf(async () => {}).constructor;

  assert.doesNotThrow(
    () => new AsyncFunction("require", "github", "octokit", "context", "core", "exec", "glob", "io", script.replace("script: |", "")),
    "the script of the workflow does not even parse the way github-script runs it",
  );
});

test("the workflow gives the personal token to the action (the pull requests it opens must start the CI) and loads the script", () => {
  const yaml = fs.readFileSync(path.join(__dirname, "..", "workflows", "hotfix-auto-sync.yml"), "utf8");

  assert.match(yaml, /github-token:\s*\$\{\{\s*secrets\.GH_PAT\s*\}\}/);
  assert.match(yaml, /actions\/checkout@/);
  assert.match(yaml, /hotfix-sync\.cjs/);
});
