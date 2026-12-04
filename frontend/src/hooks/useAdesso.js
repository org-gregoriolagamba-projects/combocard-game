/**
 * useAdesso
 *
 * The current time in milliseconds, renewed every so often: a screen that counts down (the minutes left of an invitation)
 * is drawn again by itself without asking the server.
 */

import { useEffect, useState } from "react";

/**
 * @param {number} [ogniMs] - How often the time is renewed
 * @returns {number} Date.now(), as of the last renewal
 */
export function useAdesso(ogniMs = 30000) {
  const [adesso, setAdesso] = useState(() => Date.now());

  useEffect(() => {
    const timer = setInterval(() => setAdesso(Date.now()), ogniMs);
    return () => clearInterval(timer);
  }, [ogniMs]);

  return adesso;
}
