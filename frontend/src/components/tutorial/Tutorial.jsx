/**
 * Tutorial Component
 *
 * A guided lesson on the real screen of the game. It shows GameScreen (the same components the player will find in a game) with a
 * real sheet of 25 cards and a game that is made on the spot, with no server; at every step a card says what to look at, and
 * the part of the screen it talks about is lit while the rest is dimmed. The screen under it is inert: it is looked at, not used.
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

const MARGINE = 6;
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
  const [inAlto, setInAlto] = useState(false);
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

  // The page behind does not scroll while the lesson is open
  useEffect(() => {
    const prima = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prima;
    };
  }, []);

  // A step changes what the screen shows
  useEffect(() => {
    applicaStato(store, statoAlPasso(indice, nome));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [indice, store]);

  // The parts of the real screen that the step lights up: measured, and measured again when the screen moves or changes
  const misura = useCallback(() => {
    const dentro = schermo.current;
    if (!dentro) return;
    const trovati = passo.bersagli.map((selettore) => dentro.querySelector(selettore)).filter(Boolean);
    const rettangoli = trovati.map((el) => el.getBoundingClientRect());
    setBuchi(
      rettangoli.map((r) => ({ x: r.left - MARGINE, y: r.top - MARGINE, w: r.width + MARGINE * 2, h: r.height + MARGINE * 2 })),
    );
    // The card of the step goes to the side of the screen that has more room beside everything that is lit
    const sopra = rettangoli.length ? Math.max(0, Math.min(...rettangoli.map((r) => r.top))) : 0;
    const sotto = rettangoli.length ? Math.max(0, window.innerHeight - Math.max(...rettangoli.map((r) => r.bottom))) : window.innerHeight;
    setInAlto(sopra > sotto);
  }, [passo]);

  useLayoutEffect(() => {
    const primo = schermo.current?.querySelector(passo.bersagli[0]);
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

  // The key of the step is on "Avanti": a keyboard goes through the lesson with Enter
  useEffect(() => {
    avantiRef.current?.focus();
  }, [indice]);

  const salta = () => onFine({ completato: false });
  const avanti = () => (ultimo ? onFine({ completato: true }) : setIndice((i) => i + 1));

  const handleKeyDown = (event) => {
    if (event.key === "Escape") {
      event.stopPropagation();
      salta();
      return;
    }
    if (event.key !== "Tab") return;
    // The focus stays on the card of the lesson
    const attivabili = [...(scheda.current?.querySelectorAll("button:not(:disabled)") ?? [])];
    if (attivabili.length === 0) return;
    const primo = attivabili[0];
    const ultimoAttivabile = attivabili[attivabili.length - 1];
    if (event.shiftKey && document.activeElement === primo) {
      event.preventDefault();
      ultimoAttivabile.focus();
    } else if (!event.shiftKey && document.activeElement === ultimoAttivabile) {
      event.preventDefault();
      primo.focus();
    }
  };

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

      {/* The card of the step */}
      <div
        ref={scheda}
        className={`fixed inset-x-3 z-[72] mx-auto max-w-md rounded-2xl border-2 border-linea-forte bg-notte-800 px-4 pb-3 pt-1 shadow-2xl ${
          inAlto ? "top-3" : "bottom-3"
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <p className="text-xs font-bold tabular-nums text-testo-2">
            Passo {indice + 1} di {passi.length}
          </p>
          {!ultimo && (
            <button
              type="button"
              onClick={salta}
              className="-mr-2 min-h-[44px] rounded-lg px-3 text-sm font-bold text-testo-2 underline decoration-2 underline-offset-4 hover:text-testo"
            >
              Salta il tutorial
            </button>
          )}
        </div>
        <div
          className="mt-1 h-1.5 overflow-hidden rounded-full bg-notte-700"
          role="presentation"
          aria-hidden="true"
        >
          <div className="h-full bg-oro transition-all motion-reduce:transition-none" style={{ width: `${((indice + 1) / passi.length) * 100}%` }} />
        </div>
        <h2 id={idTitolo} className="titolo mt-2 text-lg text-testo">
          {passo.titolo}
        </h2>
        <p id={idTesto} aria-live="polite" className="mt-1 text-[13px] leading-snug text-testo-2 [text-wrap:pretty]">
          {passo.testo}
        </p>
        <div className="mt-3 flex items-center gap-2">
          <button
            type="button"
            onClick={() => setIndice((i) => Math.max(0, i - 1))}
            disabled={indice === 0}
            className="pezzo min-h-[44px] rounded-xl border-2 border-linea-forte bg-notte-700 px-4 text-sm font-bold text-testo hover:bg-notte-600 disabled:cursor-not-allowed disabled:text-testo-3"
          >
            Indietro
          </button>
          <button
            ref={avantiRef}
            type="button"
            onClick={avanti}
            className="pezzo pezzo-oro min-h-[44px] flex-1 rounded-xl bg-oro px-4 text-sm font-bold text-inchiostro-900 hover:bg-oro-dark"
          >
            {ultimo ? "Inizia a giocare" : "Avanti"}
          </button>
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
