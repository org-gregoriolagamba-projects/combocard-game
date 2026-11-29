import { describe, test, expect } from "@jest/globals";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { MOVEMENT_TYPES } from "../../src/validation/schemas.js";

// The rule of the game credits (docs/CREDITI_DI_GIOCO.md): play money, with no real value. It is never sold, never
// converted into money or goods, never refunded. If one of these tests fails, read that page before changing it.
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const PAGE = "docs/CREDITI_DI_GIOCO.md";
const READ_THE_RULE = `The credits are play money: read ${PAGE} before changing this`;

const read = (file) => fs.readFileSync(path.join(ROOT, file), "utf8");

function filesUnder(dir, extensions) {
  const found = [];
  for (const entry of fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true })) {
    const relative = path.posix.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (!["node_modules", "__tests__", "dist", "coverage"].includes(entry.name)) found.push(...filesUnder(relative, extensions));
    } else if (extensions.some((extension) => entry.name.endsWith(extension))) {
      found.push(relative);
    }
  }
  return found;
}

describe("the rule of the game credits", () => {
  test("no package takes payments", () => {
    const payment = /stripe|paypal|braintree|adyen|mollie|satispay|nexi|klarna|paddle|lemonsqueezy|razorpay|revolut|worldpay|sumup|payplug|square/i;
    for (const file of ["package.json", "backend/package.json", "frontend/package.json", "e2e/package.json"]) {
      const { dependencies = {}, devDependencies = {} } = JSON.parse(read(file));
      const names = [...Object.keys(dependencies), ...Object.keys(devDependencies)];
      expect({ file, payment: names.filter((name) => payment.test(name)), note: READ_THE_RULE }).toEqual({ file, payment: [], note: READ_THE_RULE });
    }
  });

  test("no route is about payments, withdrawals or prizes in money", () => {
    // Only the paths: "withdraw the announcement" is a notice, not money
    const money = /payment|checkout|withdraw|cash-?out|redeem|deposit|invoice|wallet|iban|paypal|stripe/i;
    const paths = filesUnder("backend/src/routes", [".js"]).flatMap((file) =>
      [...read(file).matchAll(/router\.\w+\(\s*["'`]([^"'`]+)["'`]/g)].map((match) => `${file}: ${match[1]}`),
    );
    expect(paths.length).toBeGreaterThan(20);
    expect({ found: paths.filter((route) => money.test(route)), note: READ_THE_RULE }).toEqual({ found: [], note: READ_THE_RULE });
  });

  test("the kinds of credit movement are the known ones: a new one must be a decision", () => {
    expect({ types: MOVEMENT_TYPES, note: READ_THE_RULE }).toEqual({
      types: ["initial", "credits_taken", "game_entry", "game_payout", "game_refund", "admin_adjustment", "account_closed"],
      note: READ_THE_RULE,
    });
  });

  test("the screens show no currency and no way to pay", () => {
    const money = /€|\beuro\b|\bEUR\b|\biban\b|paypal|stripe|carta di credito/i;
    const found = filesUnder("frontend/src", [".js", ".jsx"]).filter((file) => money.test(read(file)));
    expect({ found, note: READ_THE_RULE }).toEqual({ found: [], note: READ_THE_RULE });
  });

  test("the screens do not use words of money or of betting: credits in palio, to obtain", () => {
    // Words that make the credits look like money (opinion of the lawyer, 28/11/2026). Only the words alone: not a part
    // of a name of the code (`collezioneVinta`, `game.montepremi`), a file name or a field of the API.
    const words = /(?<![\w./?-])(montepremi|vincit[ae]|puntat[ae]|scommess[ae]|prelievi?|incass[oi]|vincere|vinci|vince|vincono|vint[oaie])(?!\w)/gi;
    const found = filesUnder("frontend/src", [".js", ".jsx"]).flatMap((file) =>
      read(file)
        .split("\n")
        .flatMap((line, index) => [...line.matchAll(words)].map((match) => `${file}:${index + 1} ${match[0]}`)),
    );
    expect({ found, note: READ_THE_RULE }).toEqual({ found: [], note: READ_THE_RULE });
  });

  test("the page of the rule exists and the project instructions point to it", () => {
    expect(fs.existsSync(path.join(ROOT, PAGE))).toBe(true);
    expect(read("CLAUDE.md")).toContain(PAGE);
  });
});
