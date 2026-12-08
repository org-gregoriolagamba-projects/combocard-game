/**
 * Tutorial Component
 *
 * A guided lesson on the real screen of the game. It shows GameScreen (the same components the player will find in a game) with a
 * real sheet of 25 cards and a game that is made on the spot, with no server; at every step a small bubble says what to look at, and
 * the part of the screen it talks about is lit while the rest is dimmed. The bubble sits beside what it explains, with an arrow
 * (utils/tutorial.layout.js): under or over it on a phone, beside it on a desktop, where a step that explains more than one thing
 * numbers them on the screen and in the bubble. The screen under it is inert: it is looked at, not used.
 * The steps change the state of the practice game the way the server would (a card is drawn, a collection is obtained, the Jolly
 * is used), and each step can be reached on its own, so "Indietro" brings the screen back too (utils/tutorial.utils.js).
 *
 * `onFine({ completato })`: done (the last button) or skipped (Salta, or the key Esc).
 */

import React, { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import PropTypes from "prop-types";
import { Provider } from "react-redux";
import { creaStoreDiProva } from "../../store/demoStore";
import { setGame, setCurrentPlayer, setUltimaCartaEstratta, setJollyMode } from "../../store/slices/gameSlice";
import { setPlayer } from "../../store/slices/playerSlice";
import { setVittoriaRecente, clearVittoriaRecente } from "../../store/slices/uiSlice";
import { GameScreen } from "../game";
import { passiDelTutorial, statoAlPasso } from "../../utils/tutorial.utils";
import { posizionaFumetto } from "../../utils/tutorial.layout";

const MARGINE = 6;
// The width the bubble would like: a phone gets what the screen gives it, a desktop a narrower one, beside the sheet
const LARGHEZZA_TELEFONO = 360;
const LARGHEZZA_DESKTOP = 372;
const QUERY_DESKTOP = "(min-width: 1024px)";

// The list of the media query, or null where the browser has none to give
const listaDesktop = () => window.matchMedia?.(QUERY_DESKTOP) ?? null;
// A part that the screen hides at this width (display: none) is not there to be lit; where the browser cannot tell, it is
const eVisibile = (el) => el.checkVisibility?.() ?? true;
const eDesktop = () => listaDesktop()?.matches === true;

// Which side of the bubble has the arrow: the corner that points to the lit part (two borders of a turned square)
const FRECCIA = {
  sopra: { stile: (pos) => ({ left: pos - 8, top: -9 }), bordi: "border-l-2 border-t-2" },
  sotto: { stile: (pos) => ({ left: pos - 8, bottom: -9 }), bordi: "border-b-2 border-r-2" },
  sinistra: { stile: (pos) => ({ top: pos - 8, left: -9 }), bordi: "border-b-2 border-l-2" },
  destra: { stile: (pos) => ({ top: pos - 8, right: -9 }), bordi: "border-r-2 border-t-2" },
};
// What a person does on the screen of the lesson stops there (the screen is inert as well: this is a second guard, so that nothing
// of what its buttons do can reach the server)
const FERMA = (event) => {
  event.preventDefault();
  event.stopPropagation();
};
// The scene of the card that is drawn lasts a moment: the parts of the screen are measured again after it
const ATTESA_SCENA_MS = 2000;

// The state of a step goes to the store of the lesson, the way the real screen receives it from the server
function applicaStato(store, stato) {
  store.dispatch(setGame(stato.game));
  store.dispatch(setCurrentPlayer(stato.currentPlayer));
  store.dispatch(setUltimaCartaEstratta(stato.ultimaCartaEstratta));
  store.dispatch(setJollyMode(stato.jollyMode));
  store.dispatch(stato.vittoriaRecente ? setVittoriaRecente(stato.vittoriaRecente) : clearVittoriaRecente());
}

function Tutorial({ nome, onFine }) {
  const passi = useMemo(() => passiDelTutorial(), []);
  const [indice, setIndice] = useState(0);
  const [buchi, setBuchi] = useState([]);
  const [desktop, setDesktop] = useState(eDesktop);
  const [posizione, setPosizione] = useState(null);
  const [dettagliAperti, setDettagliAperti] = useState(false);
  const idDettagli = useId();
  const idMaschera = useId();
  const idTitolo = useId();
  const idTesto = useId();
  const radice = useRef(null);
  const schermo = useRef(null);
  const scheda = useRef(null);
  const avantiRef = useRef(null);

  // The store of the lesson is made once, with the state of the first step
  const store = useMemo(() => {
    const s = creaStoreDiProva();
    s.dispatch(setPlayer({ id: "tu", name: nome, credits: 400 }));
    applicaStato(s, statoAlPasso(0, nome));
    return s;
    // The name does not change during a lesson
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const passo = passi[indice];
  const ultimo = indice === passi.length - 1;
  // A step that explains more than one thing numbers them on a wide screen (on the lit parts and in the bubble)
  const numerato = desktop && Array.isArray(passo.punti);

  // The page behind does not scroll while the lesson is open
  useEffect(() => {
    const prima = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prima;
    };
  }, []);

  // A phone turned, or a window made wider: the bubble is placed again
  useEffect(() => {
    const lista = listaDesktop();
    if (!lista) return undefined;
    const cambia = () => setDesktop(lista.matches);
    lista.addEventListener("change", cambia);
    return () => lista.removeEventListener("change", cambia);
  }, []);

  // A step changes what the screen shows
  useEffect(() => {
    applicaStato(store, statoAlPasso(indice, nome));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [indice, store]);

  // The parts of the real screen that the step lights up: measured, and measured again when the screen moves or changes
  const misura = useCallback(() => {
    const dentro = schermo.current;
    // A selector can have two places (the bar of a phone, the panel of a desktop): the one that is shown is lit
    const trovati = passo.bersagli.map((selettore) => [...dentro.querySelectorAll(selettore)].find(eVisibile)).filter(Boolean);
    const nuovi = trovati
      .map((el) => el.getBoundingClientRect())
      .map((r) => ({ x: r.left - MARGINE, y: r.top - MARGINE, w: r.width + MARGINE * 2, h: r.height + MARGINE * 2 }));
    // Nothing moved: the bubble does not move either
    setBuchi((prima) => (JSON.stringify(prima) === JSON.stringify(nuovi) ? prima : nuovi));
  }, [passo]);

  useLayoutEffect(() => {
    const primo = [...(schermo.current?.querySelectorAll(passo.bersagli[0]) ?? [])].find(eVisibile);
    // What is lit is brought into view (the header and the bar are always there)
    if (primo && !primo.closest("header") && !primo.closest('[data-testid="barra-azione"]')) {
      primo.scrollIntoView?.({ block: "center", behavior: "auto" });
    }
    misura();
    // The state of the step reaches the screen a moment after this effect, and the scene of the card lasts a moment more
    const dopoLoStato = setTimeout(misura, 50);
    const dopoLaScena = setTimeout(misura, ATTESA_SCENA_MS);
    window.addEventListener("resize", misura);
    const contenitore = radice.current;
    contenitore?.addEventListener("scroll", misura);
    return () => {
      clearTimeout(dopoLoStato);
      clearTimeout(dopoLaScena);
      window.removeEventListener("resize", misura);
      contenitore?.removeEventListener("scroll", misura);
    };
  }, [passo, misura]);

  // The bubble goes beside what is lit, with the height it has at that moment
  useLayoutEffect(() => {
    setPosizione(
      posizionaFumetto({
        buchi,
        vw: window.innerWidth,
        vh: window.innerHeight,
        w: desktop ? LARGHEZZA_DESKTOP : LARGHEZZA_TELEFONO,
        h: scheda.current.offsetHeight,
        desktop,
      }),
    );
  }, [buchi, desktop, indice, dettagliAperti]);

  // The key of the step is on "Avanti": a keyboard goes through the lesson with Enter
  // (the bubble is hidden until it has its place, and a hidden button cannot take the focus: it is asked again when it is placed)
  const collocato = posizione !== null;
  useEffect(() => {
    avantiRef.current?.focus();
  }, [indice, collocato]);

  const salta = () => onFine({ completato: false });
  // A step opens with its details closed (the ones of the step before are not the ones of this)
  const vaiAlPasso = (i) => {
    setDettagliAperti(false);
    setIndice(i);
  };
  const avanti = () => (ultimo ? onFine({ completato: true }) : vaiAlPasso(indice + 1));

  const handleKeyDown = (event) => {
    if (event.key === "Escape") {
      event.stopPropagation();
      salta();
      return;
    }
    if (event.key !== "Tab") return;
    // The focus stays on the bubble of the lesson
    const attivabili = [...scheda.current.querySelectorAll("button:not(:disabled)")];
    const primoAttivabile = attivabili[0];
    const ultimoAttivabile = attivabili[attivabili.length - 1];
    if (event.shiftKey && document.activeElement === primoAttivabile) {
      event.preventDefault();
      ultimoAttivabile.focus();
    } else if (!event.shiftKey && document.activeElement === ultimoAttivabile) {
      event.preventDefault();
      primoAttivabile.focus();
    }
  };

  const freccia = posizione?.freccia ? FRECCIA[posizione.freccia.lato] : null;

  return (
    <div
      ref={radice}
      role="dialog"
      aria-modal="true"
      aria-labelledby={idTitolo}
      aria-describedby={idTesto}
      onKeyDown={handleKeyDown}
      className="fixed inset-0 z-[70] overflow-y-auto bg-notte-950"
    >
      {/* The real screen of the game, with a game that is made on the spot: to look at, not to use */}
      <div
        ref={schermo}
        data-schermo-di-prova
        // The movements of the real screen (a new seal, the card that is drawn, the credits that count) are off: the lesson says what
        // happens, and a step that is reached by going back must not replay what had happened
        className="[&_.animate-conta]:animate-none [&_.animate-estrai]:animate-none [&_.animate-onda]:animate-none [&_.animate-sigillo]:animate-none"
        inert
        aria-hidden="true"
        onClickCapture={FERMA}
        onKeyDownCapture={FERMA}
        onSubmitCapture={FERMA}
      >
        <Provider store={store}>
          <GameScreen demo />
        </Provider>
      </div>

      {/* The dark, with a hole for each part of the screen that the step lights up */}
      <svg className="pointer-events-none fixed inset-0 z-[71] h-full w-full" aria-hidden="true">
        <defs>
          <mask id={idMaschera}>
            <rect width="100%" height="100%" fill="white" />
            {buchi.map((b, i) => (
              <rect key={i} x={b.x} y={b.y} width={b.w} height={b.h} rx="14" fill="black" />
            ))}
          </mask>
        </defs>
        <rect width="100%" height="100%" fill="rgba(7, 11, 31, 0.78)" mask={`url(#${idMaschera})`} />
        {buchi.map((b, i) => (
          <rect key={i} data-buco x={b.x} y={b.y} width={b.w} height={b.h} rx="14" fill="none" stroke="#ffcf4a" strokeWidth="3" />
        ))}
      </svg>

      {/* The numbers on the lit parts (a wide screen, a step that explains more than one thing): they are the ones of the bubble */}
      {numerato &&
        buchi.map((b, i) => (
          <span
            key={i}
            data-pin
            aria-hidden="true"
            className="titolo pointer-events-none fixed z-[72] flex h-7 w-7 items-center justify-center rounded-full bg-oro text-sm text-inchiostro-900 shadow-[0_0_0_3px_rgba(7,11,31,0.85)]"
            style={{ left: Math.max(2, b.x - 6), top: Math.max(2, b.y - 14) }}
          >
            {i + 1}
          </span>
        ))}

      {/* The bubble of the step: beside what it explains, small */}
      <div
        ref={scheda}
        data-fumetto
        data-lato={posizione?.lato}
        style={{
          left: posizione?.x ?? 0,
          top: posizione?.y ?? 0,
          width: posizione?.w ?? (desktop ? LARGHEZZA_DESKTOP : LARGHEZZA_TELEFONO),
          maxWidth: "calc(100vw - 24px)",
          // Placed at the first measure: not seen jumping from a corner
          visibility: posizione ? "visible" : "hidden",
        }}
        className="fixed z-[73] rounded-2xl border-2 border-linea-forte bg-notte-800 px-3.5 pb-2 pt-2.5 shadow-2xl"
      >
        {freccia && (
          <i
            data-freccia={posizione.freccia.lato}
            aria-hidden="true"
            className={`absolute block h-4 w-4 rotate-45 border-linea-forte bg-notte-800 ${freccia.bordi}`}
            style={freccia.stile(posizione.freccia.pos)}
          />
        )}
        <div className="flex items-center gap-2">
          <p className="text-[11px] font-bold uppercase tracking-wide tabular-nums text-testo-3">
            Passo {indice + 1} di {passi.length}
          </p>
          <div className="h-1 flex-1 overflow-hidden rounded-full bg-notte-700" role="presentation" aria-hidden="true">
            <div className="h-full bg-oro transition-all motion-reduce:transition-none" style={{ width: `${((indice + 1) / passi.length) * 100}%` }} />
          </div>
        </div>
        <h2 id={idTitolo} className="titolo mt-1.5 text-base leading-tight text-testo">
          {passo.titolo}
        </h2>
        {numerato ? (
          <ol id={idTesto} aria-live="polite" className="mt-1 space-y-1 text-[13px] leading-snug text-testo-2">
            {passo.punti.map((punto, i) => (
              <li key={i} className="flex gap-2">
                <span aria-hidden="true" className="titolo mt-px flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-oro text-[11px] text-inchiostro-900">
                  {i + 1}
                </span>
                <span>{punto}</span>
              </li>
            ))}
          </ol>
        ) : (
          <p id={idTesto} aria-live="polite" className="mt-1 text-[13px] leading-snug text-testo-2 [text-wrap:pretty]">
            {passo.testo}
          </p>
        )}
        {passo.dettagli && dettagliAperti && (
          <div id={idDettagli} className="mt-1.5 max-h-[38vh] space-y-1.5 overflow-y-auto border-t border-linea pt-1.5 text-[13px] leading-snug text-testo-2">
            {passo.dettagli.map((d, i) => (
              <p key={i}>{d}</p>
            ))}
          </div>
        )}
        <div className="mt-2 flex items-center gap-2">
          <button
            type="button"
            onClick={() => vaiAlPasso(Math.max(0, indice - 1))}
            disabled={indice === 0}
            className="pezzo min-h-[44px] rounded-xl border-2 border-linea-forte bg-notte-700 px-3 text-sm font-bold text-testo hover:bg-notte-600 disabled:cursor-not-allowed disabled:text-testo-3"
          >
            Indietro
          </button>
          <button
            ref={avantiRef}
            type="button"
            onClick={avanti}
            className="pezzo pezzo-oro min-h-[44px] min-w-0 flex-1 rounded-xl bg-oro px-3 text-sm font-bold text-inchiostro-900 hover:bg-oro-dark"
          >
            {ultimo ? "Inizia a giocare" : "Avanti"}
          </button>
          {passo.dettagli && (
            <button
              type="button"
              onClick={() => setDettagliAperti((aperti) => !aperti)}
              aria-expanded={dettagliAperti}
              aria-controls={idDettagli}
              className="min-h-[44px] whitespace-nowrap rounded-lg px-1.5 text-sm font-bold text-testo-2 underline decoration-2 underline-offset-4 hover:text-testo"
            >
              Dettagli {dettagliAperti ? "▴" : "▾"}
            </button>
          )}
          {!ultimo && (
            <button
              type="button"
              onClick={salta}
              aria-label="Salta il tutorial"
              className="min-h-[44px] rounded-lg px-2 text-sm font-bold text-testo-2 underline decoration-2 underline-offset-4 hover:text-testo"
            >
              Salta
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

Tutorial.propTypes = {
  nome: PropTypes.string.isRequired,
  onFine: PropTypes.func.isRequired,
};

export default Tutorial;
