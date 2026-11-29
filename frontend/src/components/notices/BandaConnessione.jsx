/**
 * BandaConnessione
 *
 * At the top of every screen of a logged-in player: it says when the connection of the game is lost, and
 * only then. "Connessione persa, riprovo…" (with the number of the attempt) while the socket tries again by
 * itself; after 30 seconds "Non riesco a ricollegarmi" and the button "Ricollegati". It waits two seconds
 * before showing a lapse: a moment without network is not worth a banner. Nothing is shown to somebody who is
 * not logged in (there is no connection to lose).
 */

import React, { useEffect, useState } from "react";
import { useSelector } from "react-redux";
import { WifiOff } from "lucide-react";
import socketService from "../../services/socketService";

// How long a problem lasts before the banner shows it
const RITARDO_MS = 2000;

// A state of the UI that does not have the connection (an old saved state) is a connection that is fine
const TUTTO_OK = { stato: "ok", tentativo: 0, dal: null };

function BandaConnessione() {
  const playerId = useSelector((state) => state.player.id);
  const { stato, tentativo, dal } = useSelector((state) => state.ui.connessione) ?? TUTTO_OK;
  // The clock of the banner: it moves only when the wait of a problem is over. The wait counts from when the
  // problem began, not from now: a screen opened during a long problem shows it at once
  const [ora, setOra] = useState(() => Date.now());

  useEffect(() => {
    if (stato === "ok" || dal === null) {
      return undefined;
    }
    const resta = dal + RITARDO_MS - Date.now();
    if (resta <= 0) {
      return undefined;
    }
    const timer = setTimeout(() => setOra(Date.now()), resta);
    return () => clearTimeout(timer);
  }, [stato, dal]);

  const visibile = stato !== "ok" && dal !== null && ora >= dal + RITARDO_MS;

  if (!playerId || !visibile) {
    return null;
  }

  const persa = stato === "persa";

  return (
    <p
      role="status"
      className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b-2 border-oro-dark bg-oro px-4 py-2 text-sm font-bold text-inchiostro-900 [overflow-wrap:anywhere]"
    >
      <WifiOff size={18} aria-hidden="true" className="shrink-0" />
      <span className="min-w-0 flex-1">
        {persa ? "Non riesco a ricollegarmi: controlla la rete." : "Connessione persa, riprovo…"}
        {tentativo > 0 && <span className="ml-1 font-normal"> (tentativo {tentativo})</span>}
      </span>
      {persa && (
        <button
          type="button"
          onClick={() => socketService.riconnetti()}
          className="min-h-[44px] shrink-0 rounded-lg border-2 border-inchiostro-900 px-4 font-bold"
        >
          Ricollegati
        </button>
      )}
    </p>
  );
}

export default BandaConnessione;
