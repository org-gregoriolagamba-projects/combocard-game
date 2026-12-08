/**
 * Diagnostics: why the game seems late on a device
 *
 * Some players see the cards drawn and the collections obtained late on the sheet, and it may depend on the device. Before
 * guessing, this measures what can be measured on the device itself, and gives the player a text to send (nothing is sent by
 * itself, and nothing of the player is in it): the time that goes from the arrival of an event of the game to the screen being
 * drawn (a slow phone), the time the server takes to answer (a slow network), the transport of the socket (websocket or the
 * slower polling), the attempts to connect again, and the device. Events that arrive while the page is in the background are
 * counted apart: the browser slows those down, and that is not the device.
 */

import { APP_VERSION, BUILD_DATE } from "../config/buildInfo";
import { getStatus } from "./statusService";
import socketService from "./socketService";

const MAX_CAMPIONI = 30;

let campioni = [];
let nascosti = 0;

/** For the tests: forget the samples */
export function _reset() {
  campioni = [];
  nascosti = 0;
}

const mediana = (ordinati) => ordinati[Math.floor((ordinati.length - 1) / 2)];
// Nearest rank: the value under which 95 of every 100 samples are
const percentile95 = (ordinati) => ordinati[Math.ceil(ordinati.length * 0.95) - 1];

/**
 * An event of the game has just arrived: measure how long the screen takes to be drawn after it (two frames: the first one
 * after the state changed, the second when the browser has painted it). In the background nothing is measured, only counted.
 * @param {string} evento - Name of the event (for whoever reads the samples)
 */
export function misuraDisegno(evento) {
  if (document.hidden) {
    nascosti += 1;
    return;
  }
  const inizio = performance.now();
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      campioni = [...campioni, { evento, ms: performance.now() - inizio }].slice(-MAX_CAMPIONI);
    }),
  );
}

/**
 * The samples so far
 * @returns {{campioni: number, medianaMs: number|null, p95Ms: number|null, massimoMs: number|null, mentreNascosta: number}}
 */
export function riepilogoDisegno() {
  const ordinati = campioni.map((c) => Math.round(c.ms)).sort((a, b) => a - b);
  if (ordinati.length === 0) {
    return { campioni: 0, medianaMs: null, p95Ms: null, massimoMs: null, mentreNascosta: nascosti };
  }
  return {
    campioni: ordinati.length,
    medianaMs: mediana(ordinati),
    p95Ms: percentile95(ordinati),
    massimoMs: ordinati.at(-1),
    mentreNascosta: nascosti,
  };
}

/**
 * How long the server takes to answer: the public status is asked a few times, one after the other
 * @param {number} [volte] - How many times
 * @returns {Promise<{minimoMs: number|null, medianaMs: number|null, massimoMs: number|null, errori: number}>}
 */
export async function misuraRtt(volte = 3) {
  const tempi = [];
  let errori = 0;
  for (let i = 0; i < volte; i++) {
    const inizio = performance.now();
    try {
      await getStatus();
      tempi.push(Math.round(performance.now() - inizio));
    } catch {
      errori += 1;
    }
  }
  const ordinati = tempi.sort((a, b) => a - b);
  return {
    minimoMs: ordinati[0] ?? null,
    medianaMs: ordinati.length ? mediana(ordinati) : null,
    massimoMs: ordinati.at(-1) ?? null,
    errori,
  };
}

const ms = (valore) => `${valore} ms`;

function rigaServer(rtt) {
  if (!rtt) {
    return "non misurata";
  }
  if (rtt.medianaMs === null) {
    return `nessuna risposta (${rtt.errori} ${rtt.errori === 1 ? "errore" : "errori"})`;
  }
  const errori = rtt.errori > 0 ? `, ${rtt.errori} ${rtt.errori === 1 ? "errore" : "errori"}` : "";
  return `minima ${ms(rtt.minimoMs)}, mediana ${ms(rtt.medianaMs)}, massima ${ms(rtt.massimoMs)}${errori}`;
}

function rigaDisegno() {
  const r = riepilogoDisegno();
  const nascosta = r.mentreNascosta > 0 ? ` (${r.mentreNascosta} ${r.mentreNascosta === 1 ? "evento arrivato" : "eventi arrivati"} con la pagina in secondo piano, non contati)` : "";
  if (r.campioni === 0) {
    return `nessuna misura ancora${nascosta}`;
  }
  return `${r.campioni} ${r.campioni === 1 ? "misura" : "misure"}: mediana ${ms(r.medianaMs)}, 95% ${ms(r.p95Ms)}, massima ${ms(r.massimoMs)}${nascosta}`;
}

function rigaSocket() {
  const s = socketService.getDiagnostica();
  if (!s) {
    return "non disponibile";
  }
  const ultima = s.ultimaDisconnessione ? `, ultima chiusura: ${s.ultimaDisconnessione}` : "";
  return `${s.trasporto ?? "non ancora noto"}, stato ${s.stato}, ${s.riconnessioni} ${s.riconnessioni === 1 ? "tentativo" : "tentativi"} di riconnessione${ultima}`;
}

function rigaRete() {
  const c = navigator.connection;
  if (!c) {
    return "non disponibile";
  }
  const parti = [c.effectiveType, typeof c.downlink === "number" ? `${c.downlink} Mbit/s` : null, c.saveData ? "risparmio dati attivo" : null];
  return parti.filter(Boolean).join(", ") || "non disponibile";
}

/**
 * The text the player can send: plain words, no name, no id, no address
 * @param {{rtt: Object|null}} misure - The answer of misuraRtt, or null if it was not measured
 * @returns {string}
 */
export function testoDiagnostica({ rtt }) {
  const n = navigator;
  const schermo = `${window.innerWidth}x${window.innerHeight}, densità ${window.devicePixelRatio}x`;
  const risorse = [n.deviceMemory ? `${n.deviceMemory} GB` : null, n.hardwareConcurrency ? `${n.hardwareConcurrency} core` : null].filter(Boolean).join(", ");
  return [
    "Diagnostica ComboCard",
    `Versione: ${APP_VERSION || "non disponibile"}${BUILD_DATE ? ` (${BUILD_DATE})` : ""}`,
    `Browser: ${n.userAgent}`,
    `Schermo: ${schermo}`,
    `Memoria e processore: ${risorse || "non disponibile"}`,
    `Rete del browser: ${rigaRete()}`,
    `In linea: ${n.onLine === false ? "no" : "sì"}`,
    `Collegamento del gioco: ${rigaSocket()}`,
    `Risposta del server: ${rigaServer(rtt)}`,
    `Disegno della cartella: ${rigaDisegno()}`,
  ].join("\n");
}
