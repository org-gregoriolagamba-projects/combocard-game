/**
 * Command line entry point: npm run mail:preview [-- --to <address>]
 *
 * Writes the e-mail of the service as files to open in the browser, in the folder mail-preview (it is not in the
 * repository): the page and the text of each message, and an index that shows them at the width of a computer and
 * of a phone. With --to <address> the two messages are also sent to that address with the provider of the
 * environment (MAIL_PROVIDER, RESEND_API_KEY, MAIL_FROM): it is the way to see them in a real inbox, and it sends
 * only what the person who runs it asked for.
 */

import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { buildPasswordResetMessage, buildVerificationMessage } from "./services/emailCode.service.js";
import { escapeHtml } from "./services/mailLayout.js";
import { sendMail } from "./services/mail.service.js";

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
    console.log("The two messages were sent to the address you gave.");
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((err) => {
    console.error(`❌ ${err.message}`);
    process.exit(1);
  });
}
