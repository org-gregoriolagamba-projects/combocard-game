/**
 * SegnalazioneRitardo Component
 *
 * In the game screen. The app finds by itself that the events are late (services/diagnostica.js: the server has cards that the screen
 * does not, and no event comes); the player does not have to notice, measure or copy anything. A strip says it and, if the player wants,
 * "Segnala" sends the details by e-mail to the support. It says what goes before the player presses. It is offered only where the server
 * has an address for the reports, and not again for half an hour once the player has seen it.
 */

import React, { useEffect, useState } from "react";
import { useSelector } from "react-redux";
import { ascoltaRitardo, proposteSospese, raccogliDiagnostica, rinviaSegnalazione } from "../../services/diagnostica";
import { inviaSegnalazione } from "../../services/supportService";

const PULSANTE = "min-h-[44px] rounded-xl pezzo border-2 border-linea-forte bg-notte-700 px-4 font-bold text-testo disabled:opacity-60";

function SegnalazioneRitardo() {
  const attive = useSelector((state) => state.notices.segnalazioni);
  // nascosta | proposta | invio | inviata | errore
  const [fase, setFase] = useState("nascosta");

  useEffect(() => {
    if (!attive) {
      return undefined;
    }
    return ascoltaRitardo(() => {
      // A second delay while the strip is there, or soon after the player saw it, does not make another
      if (!proposteSospese()) {
        setFase((corrente) => (corrente === "nascosta" ? "proposta" : corrente));
      }
    });
  }, [attive]);

  const segnala = async () => {
    setFase("invio");
    try {
      await inviaSegnalazione(await raccogliDiagnostica());
    } catch {
      setFase("errore");
      return;
    }
    rinviaSegnalazione();
    setFase("inviata");
  };

  const nonOra = () => {
    rinviaSegnalazione();
    setFase("nascosta");
  };

  if (fase === "nascosta") {
    return null;
  }

  return (
    <div role="status" className="rounded-xl border-2 border-linea-forte bg-notte-700 p-3 text-testo lg:col-span-2">
      {fase === "inviata" ? (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm font-bold">Segnalazione inviata, grazie.</p>
          <button type="button" onClick={() => setFase("nascosta")} className={PULSANTE}>
            Chiudi
          </button>
        </div>
      ) : (
        <>
          <p className="text-sm [text-wrap:pretty]">
            <strong className="titolo block text-base">Il collegamento al gioco è in ritardo</strong>
            Alcune carte sono arrivate tardi su questo dispositivo. Se premi «Segnala» invii a chi gestisce il gioco i dati tecnici del dispositivo e il
            tuo nome utente, per capire che cosa succede.
          </p>
          {fase === "errore" && (
            <p className="mt-1 text-sm font-bold text-coppe">Non sono riuscito a inviare la segnalazione: riprova più tardi.</p>
          )}
          <div className="mt-2 flex flex-wrap gap-2">
            <button type="button" onClick={segnala} disabled={fase === "invio"} className={PULSANTE}>
              {fase === "invio" ? "Invio…" : "Segnala"}
            </button>
            <button type="button" onClick={nonOra} disabled={fase === "invio"} className={PULSANTE}>
              Non ora
            </button>
          </div>
        </>
      )}
    </div>
  );
}

export default SegnalazioneRitardo;
