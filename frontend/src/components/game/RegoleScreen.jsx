/**
 * RegoleScreen Component
 *
 * The first time a player uses the game, they see the essential of the rules in a few lines and declare that
 * they read it. The whole rules are on the same screen, closed under "Leggi tutte le regole", and can be read
 * again at any time with the button "Le regole". The declaration can be made at once: nothing has to be scrolled.
 * The game does not start until every new player of it has confirmed.
 */

import React, { useEffect, useRef, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { acceptRules, logout } from "../../store/slices/playerSlice";
import { fetchSettings } from "../../store/slices/settingsSlice";
import { Disclosure } from "../common";
import RegoleEssenziali from "./RegoleEssenziali";
import RegoleGioco from "./RegoleGioco";

function RegoleScreen() {
  const dispatch = useDispatch();
  const { id: playerId, name: playerName, error } = useSelector((state) => state.player);
  const { values: settings, status: settingsStatus, error: settingsError } = useSelector((state) => state.settings);
  const inFlight = useRef(false);
  const [dichiarato, setDichiarato] = useState(false);

  // The numbers of the rules are the ones of the server: read them if the screen does not have them yet
  useEffect(() => {
    if (!settings) {
      dispatch(fetchSettings());
    }
    // Only once, when the screen opens: the retry is the button
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // A double tap must not send two confirmations: the ref answers at once, the state would not
  const conferma = async () => {
    if (!dichiarato || inFlight.current) return;
    inFlight.current = true;
    try {
      await dispatch(acceptRules(playerId)).unwrap();
    } catch {
      // The reason is in the state of the player and is shown under the button
    } finally {
      inFlight.current = false;
    }
  };

  return (
    <div className="min-h-[100dvh] tavolo p-4 max-[359px]:p-2">
      <div className="mx-auto max-w-2xl">
        <main className="superficie p-5 max-[359px]:p-3 sm:p-8">
          <h1 className="titolo text-2xl text-testo sm:text-3xl">Prima di giocare: le regole</h1>
          <p className="mt-2 [overflow-wrap:anywhere] text-testo-2 [text-wrap:pretty]">
            Ciao {playerName}! Ecco come funziona il gioco. La partita non inizia finché tutti i giocatori
            nuovi non hanno confermato di aver letto l&apos;essenziale: così partiamo tutti sapendo come si gioca.
          </p>

          <div className="mt-5 border-t border-linea pt-5">
            <RegoleEssenziali />
          </div>

          <Disclosure title="Leggi tutte le regole" className="mt-4 border-t border-linea pt-2">
            {settingsStatus === "error" && !settings && (
              <div role="alert" className="mb-4 space-y-2 rounded-xl border border-linea-forte p-3 text-sm text-testo">
                <p>{settingsError}</p>
                <button
                  type="button"
                  onClick={() => dispatch(fetchSettings())}
                  className="min-h-[44px] rounded-lg border-2 border-linea-forte bg-notte-700 px-4 font-bold text-testo transition hover:bg-notte-600"
                >
                  Riprova
                </button>
              </div>
            )}
            <RegoleGioco game={null} parametri={settings} />
          </Disclosure>

          <div className="mt-4 border-t border-linea pt-5">
            <label className="flex min-h-[44px] cursor-pointer items-start gap-3 text-testo">
              <input
                type="checkbox"
                checked={dichiarato}
                onChange={(e) => setDichiarato(e.target.checked)}
                className="mt-1 h-5 w-5 shrink-0"
              />
              <span className="min-w-0 [overflow-wrap:anywhere] font-bold">Ho letto l&apos;essenziale delle regole</span>
            </label>
            <p className="mt-1 text-sm text-testo-2">Le regole complete le rileggi quando vuoi con «Le regole».</p>

            {error && (
              <p role="alert" className="mt-3 text-sm font-bold text-coppe">{error}</p>
            )}

            <button
              type="button"
              onClick={conferma}
              disabled={!dichiarato}
              className="mt-4 min-h-[52px] w-full rounded-xl bg-oro px-6 py-3 font-bold text-inchiostro-900 shadow-md transition hover:bg-oro-dark disabled:cursor-not-allowed disabled:bg-notte-600 disabled:text-testo-3"
            >
              Confermo e continuo
            </button>

            <button
              type="button"
              onClick={() => dispatch(logout())}
              className="mt-2 min-h-[44px] w-full [overflow-wrap:anywhere] text-sm font-bold text-testo-2 underline decoration-2 underline-offset-4 hover:text-testo"
            >
              Non sei {playerName}? Esci dall&apos;account
            </button>
          </div>
        </main>
      </div>
    </div>
  );
}

export default RegoleScreen;
