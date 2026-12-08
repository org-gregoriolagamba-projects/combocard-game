/**
 * Support Service
 *
 * The report of a problem: a player presses "Segnala" and the server writes an e-mail to the support (SUPPORT_EMAIL) with the data
 * of the device that the app collected. What the app sends is only text in the body of the message: never in the subject, which is
 * fixed, and stripped of control characters, so that nobody can add a header or an escape sequence to the message.
 */

export const MAX_DIAGNOSTICA = 4000;
export const OGGETTO_SEGNALAZIONE = "ComboCard: segnalazione di un problema di collegamento";

// Control characters (carriage returns included) out; the line feeds of the text stay where they are asked to
const eCarattereDiTesto = (carattere) => {
  const codice = carattere.codePointAt(0);
  return codice === 10 || (codice >= 32 && codice !== 127);
};

const pulisci = (testo) => [...String(testo)].filter(eCarattereDiTesto).join("");
// A name or an id is one line: no line feed either
const pulisciRiga = (testo) => pulisci(testo).replace(/\n/g, "");

/**
 * The message of a report
 * @param {Object} dati - { player: { name }, gameId: string|null, diagnostica: string, ora?: Date }
 * @returns {{subject: string, text: string}}
 */
export function componiSegnalazione({ player, gameId, diagnostica, ora = new Date() }) {
  const dati = pulisci(diagnostica).slice(0, MAX_DIAGNOSTICA);
  const text = [
    "Segnalazione inviata dal gioco ComboCard.",
    "",
    `Giocatore: ${pulisciRiga(player.name)}`,
    `Partita: ${gameId ? pulisciRiga(gameId) : "nessuna"}`,
    `Ricevuta: ${ora.toISOString()}`,
    "",
    "--- Dati del dispositivo (testo inviato dall'app) ---",
    dati,
  ].join("\n");
  return { subject: OGGETTO_SEGNALAZIONE, text };
}
