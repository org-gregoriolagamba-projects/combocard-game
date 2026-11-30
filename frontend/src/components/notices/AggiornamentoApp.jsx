/**
 * AggiornamentoApp
 *
 * Registers the service worker and tells the player when a new version of the app is waiting: "Nuova versione
 * disponibile" with "Ricarica" (the page is reloaded with the new worker) and "Più tardi". The player decides when:
 * in a game in progress there is no button, only the invitation to update when the game is over (a reload costs a
 * moment in which the turn may pass). An app that stays open for days looks for a new version every hour.
 * Nothing is shown when there is no worker (development, a browser without them) or no new version.
 */

import React, { useState } from "react";
import { useSelector } from "react-redux";
import { useRegisterSW } from "virtual:pwa-register/react";

const CONTROLLO_OGNI_MS = 60 * 60 * 1000;
const BASE = "flex flex-wrap items-center gap-x-3 gap-y-2 border-b-2 border-linea-forte bg-notte-700 px-4 py-2 text-sm text-testo";
const BOTTONE = "min-h-[44px] shrink-0 rounded-lg px-4 font-bold";

function AggiornamentoApp() {
  const [nascosto, setNascosto] = useState(false);
  const inPartita = useSelector((state) => state.game?.game?.status === "playing");

  const {
    needRefresh: [nuovaVersione],
    updateServiceWorker,
  } = useRegisterSW({
    // The registration of a worker that exists: a check every hour, for the app that is never closed
    onRegisteredSW(_url, registration) {
      if (registration) {
        setInterval(() => registration.update(), CONTROLLO_OGNI_MS);
      }
    },
  });

  if (!nuovaVersione || nascosto) {
    return null;
  }

  return (
    <div role="status" className={BASE}>
      <p className="min-w-0 flex-1 font-bold [overflow-wrap:anywhere]">
        Nuova versione disponibile
        {inPartita && <span className="block font-normal text-testo-2">Aggiorna quando la partita finisce.</span>}
      </p>
      {!inPartita && (
        <button type="button" onClick={() => updateServiceWorker(true)} className={`${BOTTONE} bg-oro text-inchiostro-900 hover:bg-oro-dark`}>
          Ricarica
        </button>
      )}
      <button type="button" onClick={() => setNascosto(true)} className={`${BOTTONE} border-2 border-linea-forte bg-notte-600 text-testo hover:bg-notte-800`}>
        Più tardi
      </button>
    </div>
  );
}

export default AggiornamentoApp;
