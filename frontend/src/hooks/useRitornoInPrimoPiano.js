/**
 * useRitornoInPrimoPiano
 *
 * Tells when the app comes back in front after a while: the page becomes visible again after at least five seconds
 * (the phone was locked, another app was in front), the network comes back (online), or the page comes back from
 * the back-forward cache of the browser (pageshow). On a phone those are the moments when the connection of the
 * game may be dead without the app knowing: the browser froze its timers, and the server already closed the client.
 * A lapse of a moment (a notification pulled down) is not a return, and two signals of the same return (visible and
 * online together) are one.
 */

import { useEffect, useRef } from "react";

const SOGLIA_MS = 5000;
// Two signals closer than this are the same return
const STESSO_RITORNO_MS = 1000;

/**
 * @param {Function} onRitorno - Called with { motivo: "visibile" | "online" | "pageshow", assenteMs? }
 * @param {Object} [options] - { attivo, sogliaMs }: listen only when active; how long a page must have been hidden
 */
export function useRitornoInPrimoPiano(onRitorno, { attivo = true, sogliaMs = SOGLIA_MS } = {}) {
  // The latest function is called, without listening again every time it changes
  const callback = useRef(onRitorno);
  useEffect(() => {
    callback.current = onRitorno;
  }, [onRitorno]);

  useEffect(() => {
    if (!attivo) {
      return undefined;
    }

    let nascostaDal = null;
    let ultimoRitorno = -Infinity;
    const ritorno = (dati) => {
      const ora = Date.now();
      if (ora - ultimoRitorno < STESSO_RITORNO_MS) {
        return;
      }
      ultimoRitorno = ora;
      callback.current(dati);
    };

    const alCambioDiVisibilita = () => {
      if (document.visibilityState === "hidden") {
        nascostaDal = Date.now();
        return;
      }
      if (nascostaDal === null) {
        return;
      }
      const assenteMs = Date.now() - nascostaDal;
      nascostaDal = null;
      if (assenteMs >= sogliaMs) {
        ritorno({ motivo: "visibile", assenteMs });
      }
    };
    const allaRete = () => ritorno({ motivo: "online" });
    const allaCache = (event) => {
      if (event.persisted) {
        ritorno({ motivo: "pageshow" });
      }
    };

    document.addEventListener("visibilitychange", alCambioDiVisibilita);
    window.addEventListener("online", allaRete);
    window.addEventListener("pageshow", allaCache);
    return () => {
      document.removeEventListener("visibilitychange", alCambioDiVisibilita);
      window.removeEventListener("online", allaRete);
      window.removeEventListener("pageshow", allaCache);
    };
  }, [attivo, sogliaMs]);
}

export default useRitornoInPrimoPiano;
