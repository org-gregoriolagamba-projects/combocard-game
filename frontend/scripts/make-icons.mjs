/**
 * Makes the icons of the app from the logo (public/icons/icon.svg)
 *
 *   node frontend/scripts/make-icons.mjs
 *
 * The logo is drawn by hand as an SVG: a fan of four cards, one for each suit (coral, blue, green and ivory), the
 * front one with the gold seal, lit by a warm glow and a few sparkles, on the night of the table. From it this script
 * writes, in public/icons/, the PNG that the manifest and the phones ask for: 192 and 512 (the whole square), the
 * same two "maskable" (the logo at 80% with the background up to the edge, so that the shapes that Android cuts
 * leave it whole) and the apple-touch-icon of 180; and public/favicon.svg and favicon-32.png for the tab, which have
 * the drawing without the effects (the glow and the sparkles are lost at 32 px, and the tab wants round corners).
 * The files are committed: this script is run again only when the logo changes.
 * It draws with Chromium (the Playwright of the end-to-end tests, in ../e2e), so it needs no other package.
 */

import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const publicDir = join(here, "..", "public");
const iconsDir = join(publicDir, "icons");
const { chromium } = createRequire(join(here, "..", "..", "e2e", "package.json"))("@playwright/test");

// The logo is in three parts: the definitions (gradients, shadows), the background, and the drawing. The effects of the
// drawing (the glow, the sparkles) are between <!-- effects --> and <!-- /effects -->.
const source = readFileSync(join(iconsDir, "icon.svg"), "utf8");
const defs = source.match(/<defs>[\s\S]*?<\/defs>/)[0];
const background = source.match(/<\/defs>\s*(<rect[^>]*\/>)/)[1];
const drawing = source.replace(/^[\s\S]*?<!-- drawing -->/, "").replace(/<\/svg>\s*$/, "");
const withoutEffects = drawing.replace(/<!-- effects -->[\s\S]*?<!-- \/effects -->/g, "").replace(/ filter="url\(#sh\)"/g, "");

const svg = (inner) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">${defs}${inner}</svg>`;
const whole = svg(`${background}${drawing}`);
// The logo at 80%, centered: the safe zone of a maskable icon is a circle of 80% of the width
const maskable = svg(`${background}<g transform="translate(51.2 51.2) scale(0.8)">${drawing}</g>`);
// The tab: the drawing without the effects, with the corners round (a square would be a block of blue in the list of tabs)
const favicon = svg(`<rect width="512" height="512" rx="112" fill="url(#bg)"/>${withoutEffects}`);

writeFileSync(join(publicDir, "favicon.svg"), `${favicon}\n`);

const files = [
  ["pwa-192.png", whole, 192],
  ["pwa-512.png", whole, 512],
  ["pwa-maskable-192.png", maskable, 192],
  ["pwa-maskable-512.png", maskable, 512],
  ["apple-touch-icon.png", whole, 180],
];

const browser = await chromium.launch();
const page = await browser.newPage();
const draw = async (markup, size, path) => {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<style>html,body{margin:0;background:transparent}svg{display:block;width:${size}px;height:${size}px}</style>${markup}`);
  await page.screenshot({ path, omitBackground: true, clip: { x: 0, y: 0, width: size, height: size } });
};
for (const [name, markup, size] of files) {
  await draw(markup, size, join(iconsDir, name));
}
await draw(favicon, 32, join(publicDir, "favicon-32.png"));
await browser.close();
console.log(`Icons written in ${iconsDir}`);
