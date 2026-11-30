/**
 * The invitation to install the app: what the browser says
 *
 * Chrome (Android and desktop) sends `beforeinstallprompt` once, early, and only if the app can be installed. The
 * dialog that offers the installation opens much later, so the event is kept here from the start of the app until the
 * player asks; it is forgotten when the app is installed or the player has chosen (it can be used once). iOS sends nothing:
 * there the app can only say that it is iOS and that it is not open as an app yet, and give the steps of Safari.
 */

let evento = null;
let stato = { pronto: false, installata: false };
let avviato = false;
const ascoltatori = new Set();

// The state is a new object only when it changes: a component that reads it does not draw again for nothing
function cambia(nuovo) {
  stato = nuovo;
  ascoltatori.forEach((ascoltatore) => ascoltatore());
}

/**
 * The state of the invitation
 * @returns {{ pronto: boolean, installata: boolean }} Whether the browser can open its invitation now, and whether the app was installed
 */
export const getStato = () => stato;

/**
 * Be told when the state changes
 * @param {Function} ascoltatore - Called at every change
 * @returns {Function} The function that stops listening
 */
export function iscriviti(ascoltatore) {
  ascoltatori.add(ascoltatore);
  return () => ascoltatori.delete(ascoltatore);
}

/**
 * Start to listen to the browser: to be called once, when the app starts, before the event can arrive
 */
export function avviaAscoltoInstallazione() {
  if (avviato || typeof window === "undefined") {
    return;
  }
  avviato = true;

  window.addEventListener("beforeinstallprompt", (event) => {
    // The mini bar of the browser is not shown by itself: the invitation is offered in "Info e contatti"
    event.preventDefault();
    evento = event;
    cambia({ ...stato, pronto: true });
  });
  window.addEventListener("appinstalled", () => {
    evento = null;
    cambia({ pronto: false, installata: true });
  });
}

/**
 * Open the invitation of the browser
 * @returns {Promise<string|null>} What the player chose ("accepted" or "dismissed"), or null if there was no invitation to open
 */
export async function chiediInstallazione() {
  if (!evento) {
    return null;
  }
  const invito = evento;
  invito.prompt();
  const { outcome } = await invito.userChoice;
  // An event can be used once: after the choice the browser sends a new one if it wants to
  evento = null;
  cambia({ ...stato, pronto: false });
  return outcome;
}

/**
 * Whether the browser is on iOS (iPhone, iPad, and an iPad that says it is a Mac): there Safari has no invitation
 * @returns {boolean} True on iOS
 */
export function isIos() {
  const { userAgent, platform, maxTouchPoints } = navigator;
  return /iPad|iPhone|iPod/.test(userAgent) || (platform === "MacIntel" && maxTouchPoints > 1);
}

/**
 * Whether the app is open as an app (from the icon on the Home) and not in a tab of the browser
 * @returns {boolean} True if it is installed and open
 */
export function isStandalone() {
  const media = typeof window.matchMedia === "function" ? window.matchMedia("(display-mode: standalone)") : null;
  return Boolean(media?.matches) || navigator.standalone === true;
}
