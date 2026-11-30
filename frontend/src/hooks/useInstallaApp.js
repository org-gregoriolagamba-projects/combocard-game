/**
 * useInstallaApp
 *
 * What the invitation to install the app can do now: "prompt" (the browser can open its invitation: a button), "ios"
 * (Safari has none: the steps of "Aggiungi a Home"), or null (the app is already open as an app, was just installed, or
 * the browser cannot install it).
 */

import { useSyncExternalStore } from "react";
import { chiediInstallazione, getStato, isIos, isStandalone, iscriviti } from "../services/installaApp";

export function useInstallaApp() {
  const stato = useSyncExternalStore(iscriviti, getStato);

  let modo = null;
  if (!isStandalone() && !stato.installata) {
    if (stato.pronto) {
      modo = "prompt";
    } else if (isIos()) {
      modo = "ios";
    }
  }

  return { modo, installa: chiediInstallazione };
}

export default useInstallaApp;
