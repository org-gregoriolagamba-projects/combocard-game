/**
 * The layout of the e-mail of the service
 *
 * One structure for every message: a band with the name of the game, the body on a card, the code in a box and a
 * foot. The colours are the ones of the site (the night of the table, the card, the gold). It is made of tables and
 * styles in line, with the width of a phone in mind, and it asks nothing of the mail client: no script, no
 * image, no style sheet, no link and no address on the web (the images are blocked by default, and everything that
 * is fetched makes a message look like spam). Every value that is put in it goes through escapeHtml.
 */

// The same address as the contacts of the site (frontend/src/config/contatti.js)
export const CONTACT_EMAIL = "info@combocard.it";

const COLORS = {
  table: "#0b1130", // the ground
  band: "#070b1f",
  card: "#f7f1e1",
  box: "#fffdf6",
  ink: "#1a1208",
  muted: "#5b5340",
  gold: "#ffcf4a",
  goldDark: "#e6b52e",
  light: "#b7bfdc",
};
const SANS = "-apple-system, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";
const MONO = "'SFMono-Regular', Consolas, 'Liberation Mono', Menlo, 'Courier New', monospace";

/**
 * What the HTML would read as markup becomes text
 * @param {*} value - Anything: it is written as text
 * @returns {string} The text, safe to put in a page
 */
export function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll("\"", "&quot;")
    .replaceAll("'", "&#39;");
}

/**
 * A paragraph of the body
 * @param {string} text - The text (escaped here)
 * @param {Object} [options] - { muted, small }
 * @returns {string} The HTML
 */
export function renderParagraph(text, { muted = false, small = false } = {}) {
  const color = muted ? COLORS.muted : COLORS.ink;
  const size = small ? "14px/1.5" : "16px/1.55";
  return `<p style="margin:0 0 16px;font:${size} ${SANS};color:${color};">${escapeHtml(text)}</p>`;
}

/**
 * The title of the body
 * @param {string} text - The text (escaped here)
 * @returns {string} The HTML
 */
export function renderHeading(text) {
  return `<h1 style="margin:0 0 20px;font:800 24px/1.25 ${SANS};color:${COLORS.ink};">${escapeHtml(text)}</h1>`;
}

/**
 * The code, big, in a box: text that can be selected and copied, with the letters apart
 * @param {string} code - The code (escaped here)
 * @returns {string} The HTML
 */
export function renderCodeBox(code) {
  return (
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:4px 0 20px;">` +
    `<tr><td align="center" bgcolor="${COLORS.box}" style="padding:18px 12px;background-color:${COLORS.box};` +
    `border:2px solid ${COLORS.goldDark};border-radius:10px;font-family:${MONO};font-size:34px;font-weight:700;` +
    `line-height:1.2;letter-spacing:8px;color:${COLORS.ink};">${escapeHtml(code)}</td></tr></table>`
  );
}

// The preview of the message is the first text of the page: without a filler the text of the body would follow it
const FILLER = "&#8204;&nbsp;".repeat(60);

/**
 * The whole page
 * @param {Object} page - { title, preheader, bodyHtml }: the title, the neutral preview (hidden; the line that
 *   the phone shows before the message is opened), and the body (HTML already built with the helpers)
 * @returns {string} The page
 */
export function renderMailLayout({ title, preheader, bodyHtml }) {
  return (
    `<!doctype html>\n` +
    `<html lang="it">\n` +
    `<head>\n` +
    `<meta charset="utf-8">\n` +
    `<meta name="viewport" content="width=device-width, initial-scale=1">\n` +
    `<meta name="color-scheme" content="light dark">\n` +
    `<meta name="supported-color-schemes" content="light dark">\n` +
    `<title>${escapeHtml(title)}</title>\n` +
    `</head>\n` +
    `<body style="margin:0;padding:0;background-color:${COLORS.table};">\n` +
    `<div style="display:none;max-height:0;overflow:hidden;opacity:0;font-size:1px;line-height:1px;color:${COLORS.table};mso-hide:all;">${escapeHtml(preheader)}${FILLER}</div>\n` +
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${COLORS.table}" style="background-color:${COLORS.table};">\n` +
    `<tr><td align="center" style="padding:24px 12px;">\n` +
    `<table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;">\n` +
    // The band with the name
    `<tr><td bgcolor="${COLORS.band}" style="padding:22px 28px 18px;background-color:${COLORS.band};border-radius:12px 12px 0 0;">` +
    `<div style="font:800 24px/1 ${SANS};letter-spacing:3px;color:${COLORS.gold};">COMBOCARD</div>` +
    `<div style="margin-top:6px;font:14px/1.4 ${SANS};color:${COLORS.light};">Colleziona, combina, conquista!</div>` +
    `</td></tr>\n` +
    `<tr><td height="4" bgcolor="${COLORS.gold}" style="height:4px;line-height:4px;font-size:4px;background-color:${COLORS.gold};">&nbsp;</td></tr>\n` +
    // The card with the body
    `<tr><td bgcolor="${COLORS.card}" style="padding:32px 28px 16px;background-color:${COLORS.card};">${bodyHtml}</td></tr>\n` +
    // The foot
    `<tr><td style="padding:20px 28px 4px;font:13px/1.5 ${SANS};color:${COLORS.light};">` +
    `ComboCard si gioca con crediti di gioco, senza pagamenti e senza valore reale.<br>` +
    `Domande? <a href="mailto:${CONTACT_EMAIL}" style="color:${COLORS.gold};">${CONTACT_EMAIL}</a>` +
    `</td></tr>\n` +
    `</table>\n` +
    `</td></tr>\n` +
    `</table>\n` +
    `</body>\n` +
    `</html>\n`
  );
}
