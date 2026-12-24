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
// The cards that arrived with an event (`cardDrawn`), by game and card: a card is announced once, whenever its event comes
const viste = new Set();
const chiaveEstrazione = (gameId, carta) => `${gameId}|${carta.valore}|${carta.seme}`;
// When the cards drawn arrived (ms on the clock of the page): a stall of the connection shows as a wait, then a burst
let arrivi = [];
// The delays that the app found by itself: the server had cards that the screen did not, and no event came
let ritardi = [];
let totaleRitardi = 0;
// Who wants to be told when a delay is found (the notice of the game screen), and when the player last saw the notice
const ascoltatori = new Set();
let rinviataA = null;
// After the player has seen the notice it is not offered again for this long
export const RINVIO_SEGNALAZIONE_MS = 30 * 60 * 1000;
// An event that is only on its way arrives within this: if nothing came by then, it is late
const ATTESA_EVENTO_MS = 2500;
// Cards drawn closer than this to the previous one arrived together after a stall (the usual wait is 8 seconds)
const QUASI_INSIEME_MS = 2000;

/** For the tests: forget the samples */
export function _reset() {
  campioni = [];
  nascosti = 0;
  arrivi = [];
  ritardi = [];
  totaleRitardi = 0;
  viste.clear();
  rinviataA = null;
  ascoltatori.clear();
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
  if (evento === "cardDrawn") {
    arrivi = [...arrivi, performance.now()].slice(-MAX_CAMPIONI);
  }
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
 * When the cards drawn arrived: how many, how many came less than two seconds after the previous one (a connection that stalls and
 * lets go delivers them together), and the longest wait between two
 * @returns {{estrazioni: number, quasiInsieme: number, attesaMassimaMs: number|null}}
 */
export function riepilogoArrivi() {
  const attese = arrivi.slice(1).map((t, i) => Math.round(t - arrivi[i]));
  return {
    estrazioni: arrivi.length,
    quasiInsieme: attese.filter((a) => a < QUASI_INSIEME_MS).length,
    attesaMassimaMs: attese.length ? Math.max(...attese) : null,
  };
}

/**
 * Somebody wants to know when the app finds that the events are late (the notice in the game screen)
 * @param {Function} funzione - Called with { mancanti, numero }: the cards the screen did not know, and how many delays so far
 * @returns {Function} The function that stops listening
 */
export function ascoltaRitardo(funzione) {
  ascoltatori.add(funzione);
  return () => ascoltatori.delete(funzione);
}

/** The player saw the notice (to report or to leave it): it is not offered again for half an hour */
export function rinviaSegnalazione() {
  rinviataA = Date.now();
}

/** @returns {boolean} True while the notice must not be offered again */
export function proposteSospese() {
  return rinviataA !== null && Date.now() - rinviataA < RINVIO_SEGNALAZIONE_MS;
}

/**
 * A card drawn has been announced by its event: from now on it is not a card that the events missed
 * @param {string} gameId - The game
 * @param {{valore: string, seme: string}} carta - The card of the event
 */
export function segnaEstrazione(gameId, carta) {
  viste.add(chiaveEstrazione(gameId, carta));
}

/**
 * The game was read again: the cards that the server has and the screen did not know (`nuove`) should have been announced by an event
 * by now. It waits a moment (an event is only on its way), then a card that no event ever announced is a card that is late. It
 * looks at the cards, not at the moment of the events: an event that came while the game was being read again, or just before, has
 * announced its card all the same. The delay is counted (the text of the diagnostics says how many were found and with how many
 * cards missing the last time).
 * @param {{gameId: string, nuove: Array<{valore: string, seme: string}>}} dati - The game, and the cards the server has that the screen
 *   did not know
 * @returns {Promise<boolean>} True if a delay was found
 */
export async function controllaRitardo({ gameId, nuove }) {
  if (nuove.length === 0) {
    return false;
  }
  await new Promise((resolve) => setTimeout(resolve, ATTESA_EVENTO_MS));
  const mancanti = nuove.filter((carta) => !viste.has(chiaveEstrazione(gameId, carta))).length;
  if (mancanti === 0) {
    return false;
  }
  totaleRitardi += 1;
  ritardi = [...ritardi, { mancanti }].slice(-MAX_CAMPIONI);
  ascoltatori.forEach((funzione) => funzione({ mancanti, numero: totaleRitardi }));
  return true;
}

/**
 * Measure and make the text to send: the server is asked a few times, then the text is made
 * @returns {Promise<string>}
 */
export async function raccogliDiagnostica() {
  return testoDiagnostica({ rtt: await misuraRtt() });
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

function rigaArrivi() {
  const a = riepilogoArrivi();
  if (a.estrazioni === 0) {
    return "nessuna ancora";
  }
  if (a.quasiInsieme === 0) {
    return `${a.estrazioni}, nessuna ravvicinata`;
  }
  return `${a.estrazioni}, di cui ${a.quasiInsieme} a meno di 2 s dalla precedente; attesa più lunga ${Math.round(a.attesaMassimaMs / 1000)} s`;
}

function rigaRitardi() {
  if (totaleRitardi === 0) {
    return "nessuno";
  }
  const ultimo = ritardi.at(-1).mancanti;
  return `${totaleRitardi}, l'ultimo con ${ultimo} ${ultimo === 1 ? "carta mancante" : "carte mancanti"}`;
}

function rigaSocket() {
  const s = socketService.getDiagnostica();
  if (!s) {
    return "non disponibile";
  }
  const ultima = s.ultimaDisconnessione ? `, ultima chiusura: ${s.ultimaDisconnessione}` : "";
  const ping = s.pausaMassimaPingMs === null ? "" : `, pausa più lunga tra i controlli del server ${Math.round(s.pausaMassimaPingMs / 1000)} s (normale: 10 s)`;
  return `${s.trasporto ?? "non ancora noto"}, stato ${s.stato}, ${s.riconnessioni} ${s.riconnessioni === 1 ? "tentativo" : "tentativi"} di riconnessione${ultima}${ping}`;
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
    `Ritardi rilevati dall'app: ${rigaRitardi()}`,
    `Estrazioni arrivate: ${rigaArrivi()}`,
    `Disegno della cartella: ${rigaDisegno()}`,
  ].join("\n");
}
