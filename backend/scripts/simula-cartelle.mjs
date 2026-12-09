/**
 * Simulation of the sheets: how often two players complete a collection on the same draw
 *
 * Plays many games with the real rules (`verificaCollezione`) and compares the sheets that are only random (what was given before) with
 * the ones that are made different where it matters (`diversificaCartelle`, `utils/card.utils.js`): the cards in common between two
 * players and the percentage of collections that were completed by more than one player on the same draw (the prize is split).
 * With `VITT=1` it also prints, for each position in the order in which the sheets were given, the share of the collections won, to
 * check that nobody is favoured. The criteria here ("sovrapposizione", "chiave") are the ones that were tried; the game uses "chiave".
 *
 *   node backend/scripts/simula-cartelle.mjs 1000                      # 1000 games for each number of players
 *   VITT=1 K=30 MODI=casuale,chiave NS=3,4 node backend/scripts/simula-cartelle.mjs 3000
 */

import { generaMazzo, shuffleArray, collezioniPossibili } from '../src/utils/card.utils.js';
import { verificaCollezione } from '../src/services/game.service.js';
import { GAME_DEFAULTS } from '../src/config/constants.js';

const TIPI = ['tris', 'sequenza', 'scopa', 'napola', 'combocard_reale'];
const G = GAME_DEFAULTS.GRID_SIZE;
const chiave = (c) => `${c.valore}|${c.seme}`;
const mazzo = generaMazzo();

function casuale() {
  const m = shuffleArray(mazzo).slice(0, 25);
  const cartella = []; let i = 0;
  for (let r = 0; r < G; r++) { cartella.push([]); for (let c = 0; c < G; c++) cartella[r].push({ ...m[i++] }); }
  return cartella;
}
function valida() { for (;;) { const c = casuale(); if (Object.values(collezioniPossibili(c)).every(Boolean)) return c; } }

// importance of each card of a sheet: in how many structures of collections it takes part
function importanza(cartella) {
  const carte = cartella.flat(); const cont = { v: {}, s: {} }; const set = new Set(carte.map(chiave));
  for (const c of carte) { cont.v[c.valoreNum] = (cont.v[c.valoreNum] || 0) + 1; cont.s[c.seme] = (cont.s[c.seme] || 0) + 1; }
  const valoriPresenti = new Set(carte.map((c) => c.valoreNum));
  const inFinestra = (n) => { for (let a = n - 3; a <= n; a++) { let ok = true; for (let k = a; k < a + 4; k++) if (!valoriPresenti.has(k)) ok = false; if (a >= 1 && a + 3 <= 10 && ok) return true; } return false; };
  const inReale = (c) => { for (let a = c.valoreNum - 3; a <= c.valoreNum; a++) { if (a < 1 || a + 3 > 10) continue; let ok = true; for (let k = a; k < a + 4; k++) { const x = mazzo.find((m) => m.valoreNum === k && m.seme === c.seme); if (!set.has(chiave(x))) ok = false; } if (ok) return true; } return false; };
  const w = new Map();
  for (const c of carte) w.set(chiave(c), (cont.v[c.valoreNum] >= 3 ? 1 : 0) + (cont.v[c.valoreNum] === 2 ? 0.5 : 0) + (cont.s[c.seme] >= 5 ? 1 : 0) + (inFinestra(c.valoreNum) ? 1 : 0) + (inReale(c) ? 1 : 0));
  return w;
}
const simil = (A, B, pesi) => { let s = 0; const wa = pesi ? importanza(A) : null, wb = pesi ? importanza(B) : null; const bs = new Set(B.flat().map(chiave)); for (const c of A.flat()) if (bs.has(chiave(c))) s += pesi ? Math.min(wa.get(chiave(c)), wb.get(chiave(c))) : 1; return s; };

function scegli(altre, modo, K = Number(process.env.K || 30)) {
  if (modo === 'casuale' || altre.length === 0) return valida();
  let best = null, bs = Infinity;
  for (let i = 0; i < K; i++) { const c = valida(); const s = altre.reduce((t, a) => t + simil(c, a, modo === 'chiave'), 0); if (s < bs) { bs = s; best = c; } }
  return best;
}

const VITT = {};
function partita(N, modo) {
  const sheets = []; for (let i = 0; i < N; i++) sheets.push(scegli(sheets, modo));
  // overlap
  let ov = 0, np = 0; for (let i = 0; i < N; i++) for (let j = i + 1; j < N; j++) { ov += simil(sheets[i], sheets[j], false); np++; }
  const coperte = sheets.map(() => Array.from({ length: G }, () => Array(G).fill(false)));
  const gia = new Set(); let pareggi = 0, assegnate = 0; const mazzoP = shuffleArray(mazzo);
  for (const carta of mazzoP) {
    const vincono = {};
    sheets.forEach((s, p) => { for (let r = 0; r < G; r++) for (let c = 0; c < G; c++) if (s[r][c].valore === carta.valore && s[r][c].seme === carta.seme) coperte[p][r][c] = true; });
    for (const t of TIPI) { if (gia.has(t)) continue; const chi = []; sheets.forEach((s, p) => { if (verificaCollezione(s, coperte[p], t)) chi.push(p); }); if (chi.length) { gia.add(t); assegnate++; if (chi.length > 1) pareggi++; const k = `${N}|${modo}`; VITT[k] ??= Array(N).fill(0); chi.forEach((p) => { VITT[k][p] += 1 / chi.length; }); } }
    if (gia.size === TIPI.length) break;
  }
  return { ov: ov / np, pareggi, assegnate };
}

const RUN = Number(process.argv[2] || 600);
for (const N of (process.env.NS || '2,3,4,6').split(',').map(Number)) {
  const riga = [];
  for (const modo of (process.env.MODI || 'casuale,sovrapposizione,chiave').split(',')) {
    let ov = 0, par = 0, ass = 0; const t0 = Date.now();
    for (let i = 0; i < RUN; i++) { const r = partita(N, modo); ov += r.ov; par += r.pareggi; ass += r.assegnate; }
    riga.push(`${modo}: carte in comune ${(ov / RUN).toFixed(1)}, pareggi ${(100 * par / ass).toFixed(1)}% (${((Date.now() - t0) / RUN).toFixed(0)} ms/partita)`);
  }
  console.log(`N=${N} | ${riga.join(' | ')}`);
}

if (process.env.VITT) for (const [k, v] of Object.entries(VITT)) { const tot = v.reduce((a, b) => a + b, 0); console.log(k, 'quota di collezioni per posto di ingresso:', v.map((x) => (100 * x / tot).toFixed(1) + '%').join(' ')); }
