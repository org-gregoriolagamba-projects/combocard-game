/**
 * RegoleEssenziali Component
 *
 * The essential of the game in six short points, for the screen every new player sees before the first game:
 * readable in a few seconds, with the whole rules (RegoleGioco) one tap away. The last point, the loss of the
 * entry credits when a player leaves, is in bold: it is the rule that costs the most. No number of the
 * settings of the server is written here, so it never goes out of date.
 */

import React from "react";

function RegoleEssenziali() {
  return (
    <section className="space-y-2" aria-labelledby="regole-essenziali">
      <h2 id="regole-essenziali" className="titolo text-lg text-testo">
        L&apos;essenziale
      </h2>
      <ul className="list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-testo-2 [text-wrap:pretty]">
        <li>Ognuno paga i crediti d&apos;ingresso: messi insieme sono i crediti in palio.</li>
        <li>Ricevi una cartella di 25 carte: quando esce una carta che hai, si copre da sola.</li>
        <li>Si estrae a turno: se non estrai in tempo ricevi un cartellino giallo, poi rosso.</li>
        <li>
          Completa Tris, Sequenza, Scopa, Napola o Combocard Reale per ottenere i crediti in palio. La Combocard Reale
          chiude la partita.
        </li>
        <li>Hai un Jolly a partita, per la carta che ti manca. Non vale per la Combocard Reale.</li>
        <li>
          Se esci prima della fine, <strong className="text-testo">perdi i crediti d&apos;ingresso</strong>.
        </li>
      </ul>
    </section>
  );
}

export default RegoleEssenziali;
