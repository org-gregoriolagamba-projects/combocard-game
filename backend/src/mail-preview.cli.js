/**
 * Command line entry point: npm run mail:preview [-- --to <address>]
 *
 * Writes the e-mail of the service as files to open in the browser, in the folder mail-preview (it is not in the
 * repository): the page and the text of each message, and an index that shows them at the width of a computer and
 * of a phone. With --to <address> the two messages are also sent to that address through Resend: it is the way to see
 * them in a real inbox, and it sends only what the person who runs it asked for. It needs MAIL_PROVIDER=resend,
 * RESEND_API_KEY and MAIL_FROM: on a computer that does not have them in its .env they are given on the command
 * line, for that one command. With any other provider nothing leaves the machine, so the command refuses and says so.
 */

import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { buildPasswordResetMessage, buildVerificationMessage } from "./services/emailCode.service.js";
import { escapeHtml } from "./services/mailLayout.js";
import { sendMail } from "./services/mail.service.js";
import mailConfig from "./config/mail.js";

const MESSAGES = [
  { file: "verifica-email", label: "Verifica dell'e-mail", build: buildVerificationMessage },
  { file: "reimposta-password", label: "Recupero della password", build: buildPasswordResetMessage },
];

function renderIndex(entries) {
  const frames = entries
    .map(
      ({ file, label, subject }) => `
    <section>
      <h2>${escapeHtml(label)}</h2>
      <p>Oggetto: <strong>${escapeHtml(subject)}</strong><br>
      Anteprima nell'elenco della posta (la riga che si legge prima di aprire): <strong>${escapeHtml(subject)}</strong></p>
      <div class="frames">
        <figure><figcaption>Computer (600 px)</figcaption>
          <iframe src="${file}.html" title="${escapeHtml(label)}, computer" style="width: 600px; height: 640px;"></iframe></figure>
        <figure><figcaption>Telefono (360 px)</figcaption>
          <iframe src="${file}.html" title="${escapeHtml(label)}, telefono" style="width: 360px; height: 640px;"></iframe></figure>
      </div>
      <p><a href="${file}.html">Apri la pagina</a> · <a href="${file}.txt">Apri il testo</a></p>
    </section>`,
    )
    .join("\n");

  return `<!doctype html>
<html lang="it"><head><meta charset="utf-8"><title>Anteprima delle e-mail di ComboCard</title>
<style>
  body { font: 15px/1.5 system-ui, sans-serif; margin: 24px; background: #eef0f7; color: #1a1208; }
  h1 { margin-top: 0; } .frames { display: flex; flex-wrap: wrap; gap: 24px; align-items: flex-start; }
  iframe { border: 1px solid #99a; background: white; } figure { margin: 0; } figcaption { font-weight: 700; margin-bottom: 6px; }
  section { margin-bottom: 40px; }
</style></head><body>
<h1>Anteprima delle e-mail di ComboCard</h1>
<p>Il codice di questa anteprima è un esempio. Le pagine sono quelle che il servizio manda davvero.</p>
${frames}
</body></html>
`;
}

/**
 * What is missing for --to to send a message for real
 * @param {Object} cfg - The mail settings (mailConfig)
 * @returns {string[]} What is wrong, in words; empty if the messages can be sent. Never the value of a key.
 */
export function checkSendConfig(cfg) {
  if (cfg.provider !== "resend") {
    return [
      `MAIL_PROVIDER is "${cfg.provider ?? "not set"}": with this provider nothing is sent (the message is only written in the terminal or kept in memory).`,
      "Give Resend on the command line, for this command only (riga di comando; do not write it in .env):",
      "  MAIL_PROVIDER=resend RESEND_API_KEY=<key> MAIL_FROM='ComboCard <no-reply@your-domain>' npm --prefix backend run mail:preview -- --to <address>",
    ];
  }
  const missing = [];
  if (!cfg.resendApiKey) {
    missing.push("RESEND_API_KEY is not set.");
  }
  if (!cfg.from) {
    missing.push("MAIL_FROM is not set (an address of the domain verified on Resend).");
  }
  return missing;
}

/**
 * The files of the preview, in memory
 * @param {Object} [options] - { code, ttlMinutes }: the example
 * @returns {Object<string, string>} The content of each file, by name
 */
export function buildPreviewFiles({ code = "482915", ttlMinutes = 10 } = {}) {
  const files = {};
  const entries = [];
  for (const { file, label, build } of MESSAGES) {
    const { subject, text, html } = build({ code, ttlMinutes });
    files[`${file}.html`] = html;
    files[`${file}.txt`] = `${subject}\n\n${text}\n`;
    entries.push({ file, label, subject });
  }
  files["index.html"] = renderIndex(entries);
  return files;
}

async function main() {
  const args = process.argv.slice(2);
  const toIndex = args.indexOf("--to");
  const to = toIndex >= 0 ? args[toIndex + 1] : null;
  if (toIndex >= 0 && (!to || to.startsWith("-"))) {
    console.error("Usage: npm run mail:preview [-- --to <address>]");
    process.exit(2);
  }

  // Before writing anything: a command that would not send must not say that it did
  if (to) {
    const problems = checkSendConfig(mailConfig);
    if (problems.length > 0) {
      console.error(`❌ The messages cannot be sent:\n${problems.join("\n")}`);
      process.exit(1);
    }
  }

  const folder = join(dirname(fileURLToPath(import.meta.url)), "..", "mail-preview");
  mkdirSync(folder, { recursive: true });
  const files = buildPreviewFiles();
  for (const [name, content] of Object.entries(files)) {
    writeFileSync(join(folder, name), content, "utf-8");
  }
  console.log(`Preview written in ${folder}\nOpen ${join(folder, "index.html")} in the browser.`);

  if (to) {
    for (const { build } of MESSAGES) {
      await sendMail({ to, ...build({ code: "482915", ttlMinutes: 10 }) });
    }
    console.log("Resend accepted the two messages for the address you gave: check the inbox, and the junk folder.");
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((err) => {
    console.error(`❌ ${err.message}`);
    process.exit(1);
  });
}
