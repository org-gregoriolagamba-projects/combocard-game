/**
 * useRilettura
 *
 * Calls a function again and again while the page is in front, so a screen that shows data of the server (the
 * users of the admin, the announcement) follows what changes without a reload. It reads every few seconds, only when
 * the page is visible and the network is up, and at once when the page comes back in front or the network comes back.
 * It never reads in the background: a hidden tab costs nothing.
 */

import { useEffect, useRef } from "react";

const OGNI_SECONDI = 10;

/**
 * @param {Function} rileggi - Reads the data again (it does the work, and handles its own errors)
 * @param {Object} [options] - { ogniSecondi, attivo }: the interval, and whether to read at all
 */
export function useRilettura(rileggi, { ogniSecondi = OGNI_SECONDI, attivo = true } = {}) {
  // The latest function is called, without starting the timer again every time it changes
  const callback = useRef(rileggi);
  useEffect(() => {
    callback.current = rileggi;
  }, [rileggi]);

  useEffect(() => {
    if (!attivo) {
      return undefined;
    }

    const leggi = () => {
      if (document.visibilityState === "visible" && navigator.onLine !== false) {
        callback.current();
      }
    };
    const timer = setInterval(leggi, ogniSecondi * 1000);
    document.addEventListener("visibilitychange", leggi);
    window.addEventListener("online", leggi);

    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", leggi);
      window.removeEventListener("online", leggi);
    };
  }, [attivo, ogniSecondi]);
}
