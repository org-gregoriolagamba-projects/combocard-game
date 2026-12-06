/**
 * InstallaApp
 *
 * The invitation to install the app, in "Info e contatti" (and nowhere else: nothing interrupts who is playing).
 * Where the browser can open its invitation (Chrome on Android) it is a button; on iOS Safari has none, so the
 * steps of "Aggiungi a Home". Nothing where the app is already open as an app or the browser cannot install it.
 */

import React from "react";
import { useInstallaApp } from "../../hooks/useInstallaApp";

function InstallaApp() {
  const { modo, installa } = useInstallaApp();

  if (!modo) {
    return null;
  }

  return (
    <div className="mt-4 border-t border-linea pt-4">
      <h3 className="titolo text-lg text-testo">Installa l&apos;app</h3>
      <p className="mt-1 text-sm text-testo-2 [overflow-wrap:anywhere] [text-wrap:pretty]">
        Aggiungi ComboCard alla schermata Home: si apre a schermo intero, con la sua icona, come un&apos;app.
      </p>
      {modo === "prompt" ? (
        <button
          type="button"
          onClick={installa}
          className="mt-2 min-h-[44px] rounded-xl pezzo pezzo-oro bg-oro px-5 font-bold text-inchiostro-900 hover:bg-oro-dark"
        >
          Installa l&apos;app
        </button>
      ) : (
        <ol className="mt-2 list-decimal space-y-1 pl-5 text-left text-sm text-testo [overflow-wrap:anywhere]">
          <li>Tocca <strong>Condividi</strong> (il quadrato con la freccia in su) nella barra di Safari.</li>
          <li>Scorri e tocca <strong>Aggiungi a Home</strong>.</li>
          <li>Tocca <strong>Aggiungi</strong>: l&apos;icona di ComboCard compare sulla Home.</li>
        </ol>
      )}
    </div>
  );
}

export default InstallaApp;
