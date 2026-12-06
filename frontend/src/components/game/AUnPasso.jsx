/**
 * AUnPasso Component
 *
 * At the top of the game, under the header: how near the player is to each collection that nobody has obtained yet, without
 * scrolling down to the collections. A pill for the collections that are a step away: the ones that are one card away say
 * "ne manca 1", the ones that only the jolly can complete say "col Jolly" (gold edge both), and where the jolly can work the pill is
 * the way to it (a button of 44 px). The far ones are not here: they are in the collections panel, and a row of five pills would
 * scroll sideways and hide the ones that matter. Under the pills,
 * the cards of the sheet that would complete a collection, by name ("Ti servono: Cinque di Spade"). It is the same
 * calculation as the ring on the sheet, so the two always agree.
 */

import React from "react";
import PropTypes from "prop-types";
import { calcolaProgresso, statoJolly } from "../../utils";
import { NOMI_COLLEZIONE as NOMI, TIPI_COLLEZIONE } from "../../utils/servono.utils";

// How many cards are named before "e altre N": two keep the line short
const NOMI_AL_MASSIMO = 2;

const nomeCarta = (carta) => `${carta.valore} di ${carta.seme}`;

function AUnPasso({
  game = null,
  currentPlayer = null,
  servonoPerTipo = {},
  jollyPossibili = null,
  jollyBloccatoDa = null,
  offline = false,
  isGameFinished = false,
  onJollyMode = () => {},
}) {
  if (!currentPlayer || isGameFinished) {
    return null;
  }

  const ottenuta = (tipo) => Boolean(game?.collezioni?.[tipo]?.vinto);
  const tipi = TIPI_COLLEZIONE.filter((tipo) => !ottenuta(tipo));

  // The cards that serve, by name, once each, in the order of the collections
  const carte = [];
  tipi.forEach((tipo) =>
    (servonoPerTipo[tipo] ?? []).forEach(({ row, col }) => {
      const nome = nomeCarta(currentPlayer.cartella[row][col]);
      if (!carte.includes(nome)) {
        carte.push(nome);
      }
    })
  );
  const mostrate = carte.slice(0, NOMI_AL_MASSIMO);
  const altre = carte.length - mostrate.length;

  // Only what is a step away: one card (the progress says one is missing) or only the Jolly completes it
  const vicine = tipi
    .map((tipo) => {
      const { count, total } = calcolaProgresso(currentPlayer, tipo);
      const vicina = total - count === 1;
      const stato = statoJolly({ tipo, ottenuta: false, currentPlayer, isGameFinished, offline, jollyBloccatoDa, jollyPossibili });
      return { tipo, vicina, stato, soloJolly: stato === "ok" && !vicina };
    })
    .filter(({ vicina, soloJolly }) => vicina || soloJolly);

  return (
    <section aria-label="A un passo" className="space-y-1">
      {vicine.length === 0 ? (
        <p className="px-0.5 text-[13px] leading-snug text-testo-2">Nessuna collezione a un passo.</p>
      ) : (
        <ul className="flex gap-1.5 overflow-x-auto pb-1">
          {vicine.map(({ tipo, vicina, stato }) => {
            const contenuto = (
              <>
                <span className="block text-[13px] font-bold leading-tight text-testo">{NOMI[tipo]}</span>
                <span className="block text-xs font-bold leading-tight text-oro">{vicina ? "ne manca 1" : "col Jolly"}</span>
              </>
            );
            const classi = "min-h-[44px] rounded-xl border-2 border-oro bg-notte-800 px-2.5 py-1 text-left";

            return (
              <li key={tipo} data-testid={`a-un-passo-${tipo}`} className="flex-none">
                {stato === "ok" ? (
                  <button
                    type="button"
                    onClick={() => onJollyMode(tipo)}
                    aria-label={`Jolly per ${NOMI[tipo].toUpperCase()}${vicina ? ": ne manca 1" : ""}`}
                    className={`${classi} flex items-center gap-2 transition hover:bg-notte-700`}
                  >
                    <span>{contenuto}</span>
                    <span aria-hidden="true" className="rounded-md border-2 border-linea-forte bg-notte-700 px-1.5 py-0.5 text-xs font-bold text-testo">
                      Jolly
                    </span>
                  </button>
                ) : (
                  <div className={classi}>{contenuto}</div>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {mostrate.length > 0 && (
        <p className="px-0.5 text-[13px] leading-snug text-testo-2">
          Ti servono: <strong className="font-bold text-oro">{mostrate.join(" · ")}</strong>
          {altre > 0 && ` e altre ${altre}`}
        </p>
      )}
    </section>
  );
}

AUnPasso.propTypes = {
  game: PropTypes.shape({ collezioni: PropTypes.object }),
  currentPlayer: PropTypes.shape({
    cartella: PropTypes.array,
    coperte: PropTypes.array,
    jollyUsato: PropTypes.bool,
  }),
  // { [tipo]: [{ row, col }] }: the cards of the sheet that would complete each collection
  servonoPerTipo: PropTypes.object,
  jollyPossibili: PropTypes.object,
  jollyBloccatoDa: PropTypes.string,
  offline: PropTypes.bool,
  isGameFinished: PropTypes.bool,
  onJollyMode: PropTypes.func,
};

export default AUnPasso;
