/**
 * BandaConnessione
 *
 * At the top of every screen of a logged-in player: it says when the connection of the game is lost, and
 * only then. "Connessione persa, riprovo…" (with the number of the attempt) while the socket tries again by
 * itself; after 30 seconds "Non riesco a ricollegarmi" and the button "Ricollegati". It waits two seconds
 * before showing a lapse: a moment without network is not worth a banner. Nothing is shown to somebody who is
 * not logged in (there is no connection to lose). It stays in view (sticky, above the sticky header of the game) and says its
 * height to the page in `--banda-h`, so that header sticks under it and not behind it.
 */

import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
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

  const visibile = Boolean(playerId) && stato !== "ok" && dal !== null && ora >= dal + RITARDO_MS;
  const banda = useRef(null);

  // The height of the banner, for whatever sticks to the top under it; with no banner the page has no space to give
  useLayoutEffect(() => {
    if (!visibile) {
      return undefined;
    }
    const radice = document.documentElement;
    const misura = () => radice.style.setProperty("--banda-h", `${banda.current?.offsetHeight ?? 0}px`);
    misura();
    const osservatore = typeof ResizeObserver === "function" ? new ResizeObserver(misura) : null;
    osservatore?.observe(banda.current);
    return () => {
      osservatore?.disconnect();
      radice.style.removeProperty("--banda-h");
    };
  }, [visibile]);

  if (!visibile) {
    return null;
  }

  const persa = stato === "persa";

  return (
    <p
      ref={banda}
      role="status"
      className="sticky top-0 z-40 flex flex-wrap items-center gap-x-3 gap-y-1 border-b-2 border-oro-dark bg-oro px-4 py-2 text-sm font-bold text-inchiostro-900 [overflow-wrap:anywhere]"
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
