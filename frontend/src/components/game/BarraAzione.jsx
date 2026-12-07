/**
 * BarraAzione Component
 *
 * The main action of the game screen. The player who draws (the creator, or the
 * one on turn when everybody draws in turn) has the button, the others
 * see who draws and the time left (a player with a red card is told he no longer draws), the jolly mode shows its instruction or asks for the
 * confirmation (saying which card becomes which), and a finished game offers
 * the way back to the hall. While a player chooses the card for the jolly the
 * draws are paused: everybody is told who it is and for how long, and the draw
 * button waits. GameScreen puts it in a bar fixed at the bottom
 * of a phone screen and inside the side panel on wide screens.
 */

import React from "react";
import PropTypes from "prop-types";
import { Clock, Dices, Pause, Play, Sparkles, WifiOff } from "lucide-react";
import ConteggioJolly from "./ConteggioJolly";
import ConteggioTurno from "./ConteggioTurno";

// What the countdown needs from the turn
const contoProps = ({ scadenza, sospeso, restanteMs }) => ({ scadenza, sospeso, restanteMs });

const PULSANTE =
  "pezzo min-h-[52px] w-full rounded-xl px-4 font-bold focus-visible:outline-offset-2";

function BarraAzione({
  puoEstrarre,
  chiEstrae = "",
  turno = null,
  espulso = false,
  status,
  drawCooldown = 0,
  // The wait of the game in seconds, the total the bar is measured on (without it the bar stays empty)
  attesaTotale = 0,
  jollyMode = null,
  jollyPending = null,
  jollyConversione = null,
  jollyScelte = null,
  pausa = null,
  // The pause of the creator ({ nome, mia }) or null; the creator has the button to pause (`puoPausare`) and, while it lasts, to take it up
  inPausa = null,
  puoPausare = false,
  // The time to choose the jolly card of the game, in seconds: the count never shows more
  durataJolly,
  variant = "bar",
  // Without a connection the actions that need the server are off, and the count of the turn is the last data
  offline = false,
  onDraw,
  onCancelJolly,
  onConfirmJolly,
  onChangeJollyCard,
  onLeave,
  onPausa = () => {},
  onRiprendi = () => {},
  // At the end of a game: what is offered for playing again (the button of Rigioca, or nothing when there is nobody to
  // play with). The summary is not here: it lives in the card of the end of the game (GameScreen)
  rigioca = null,
}) {
  if (status === "finished") {
    return (
      <div className="flex flex-col gap-2">
        {/* In the panel of the wide screens the card of the end has the title already */}
        {(variant !== "panel" || !rigioca) && (
          <div>
            {variant !== "panel" && <p className="titolo text-lg text-testo">Partita terminata</p>}
            {!rigioca && <p className="text-sm text-testo-2">Torna alla Hall per iniziare una nuova partita</p>}
          </div>
        )}
        {rigioca}
        {/* The gold button is the main action: playing again when there is somebody to play with, else the way back */}
        <button
          type="button"
          onClick={onLeave}
          className={`${PULSANTE} ${
            rigioca
              ? "border-2 border-linea-forte bg-notte-700 text-testo hover:bg-notte-600"
              : "pezzo-oro bg-oro text-inchiostro-900 hover:bg-oro-dark"
          }`}
        >
          Torna alla Hall
        </button>
      </div>
    );
  }

  const canDraw = status === "playing" && drawCooldown === 0 && !pausa && !inPausa && !offline;
  const tipo = jollyMode ? jollyMode.toUpperCase().replace("_", " ") : "";

  // Esc takes one step back: from the question to the choice, from the choice out of the mode
  const handleKeyDown = (event) => {
    if (event.key !== "Escape") return;
    event.stopPropagation();
    (jollyPending ? onChangeJollyCard : onCancelJolly)();
  };

  return (
    <div className="flex flex-col gap-2">
      {jollyMode && (
        <div
          role="group"
          aria-label={jollyPending ? "Conferma Jolly" : "Modalità Jolly"}
          onKeyDown={handleKeyDown}
          className="rounded-xl bg-oro px-3 py-2 text-inchiostro-900"
        >
          {jollyPending ? (
            <>
              <p aria-live="polite" className="text-sm font-bold [text-wrap:balance]">
                Per {tipo}, il Jolly cambia {jollyPending.valore} di {jollyPending.seme}
                {jollyConversione
                  ? ` in ${jollyConversione.valore} di ${jollyConversione.seme}`
                  : ""}
                . Usarlo?
              </p>
              <div className="mt-2 flex gap-2">
                <button
                  type="button"
                  autoFocus
                  onClick={onConfirmJolly}
                  disabled={offline}
                  className="flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-lg bg-inchiostro-900 px-3 text-sm font-bold text-testo transition hover:bg-notte-600 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <Sparkles size={16} aria-hidden="true" />
                  Usa Jolly
                </button>
                <button
                  type="button"
                  onClick={onChangeJollyCard}
                  className="min-h-[44px] flex-1 rounded-lg border-2 border-linea-forte bg-notte-700 px-3 text-sm font-bold text-testo transition hover:bg-notte-600"
                >
                  Cambia carta
                </button>
              </div>
            </>
          ) : (
            <div className="flex items-center justify-between gap-3">
              <p aria-live="polite" className="min-w-0 text-sm font-bold [text-wrap:balance]">
                Jolly per {tipo}: tocca una carta evidenziata
                {typeof jollyScelte === "number" ? ` (${jollyScelte})` : ""}
              </p>
              <button
                type="button"
                autoFocus
                onClick={onCancelJolly}
                className="min-h-[44px] shrink-0 rounded-lg border-2 border-linea-forte bg-notte-700 px-4 text-sm font-bold text-testo transition hover:bg-notte-600"
              >
                Annulla
              </button>
            </div>
          )}
          {pausa?.mia && (
            <p className="mt-1 text-xs font-bold">
              Le estrazioni sono ferme: hai ancora{" "}
              <ConteggioJolly key={pausa.scadenza} scadenza={pausa.scadenza} durata={durataJolly} /> per scegliere
            </p>
          )}
        </div>
      )}

      {pausa && !pausa.mia && (
        <p
          role="status"
          className="flex min-h-[44px] items-center justify-center gap-2 rounded-xl border-2 border-oro bg-notte-700 px-3 py-2 text-center text-sm font-bold text-testo"
        >
          <Pause size={18} aria-hidden="true" className="shrink-0 text-oro" />
          <span>
            {pausa.nome} sta scegliendo il Jolly:{" "}
            <ConteggioJolly key={pausa.scadenza} scadenza={pausa.scadenza} durata={durataJolly} />
          </span>
        </p>
      )}

      {espulso && (
        <p
          role="status"
          className="flex min-h-[44px] items-center justify-center gap-2 rounded-xl border-2 border-coppe bg-notte-700 px-3 py-2 text-center text-sm font-bold text-testo"
        >
          <span aria-hidden="true" className="h-5 w-3.5 shrink-0 rounded-[2px] bg-coppe" />
          Cartellino rosso: non puoi più estrarre in questa partita
        </p>
      )}

      {inPausa?.mia ? (
        <button
          type="button"
          onClick={onRiprendi}
          disabled={offline}
          className={`${PULSANTE} pezzo-oro flex items-center justify-center gap-2 bg-oro text-inchiostro-900 hover:bg-oro-dark disabled:cursor-not-allowed disabled:bg-notte-600 disabled:text-testo-2`}
        >
          <Play size={20} aria-hidden="true" />
          Riprendi la partita
        </button>
      ) : (
        <div className="flex gap-2">
          {puoPausare && (
            <button
              type="button"
              onClick={onPausa}
              disabled={offline}
              aria-label="Metti in pausa la partita"
              title="Pausa"
              className="pezzo flex h-[52px] w-[52px] shrink-0 items-center justify-center rounded-xl border-2 border-linea-forte bg-notte-700 text-testo hover:bg-notte-600 disabled:cursor-not-allowed disabled:text-testo-3"
            >
              <Pause size={22} aria-hidden="true" />
            </button>
          )}
          <div className="min-w-0 flex-1">
      {puoEstrarre ? (
        <button
          type="button"
          onClick={onDraw}
          disabled={!canDraw}
          className={`${PULSANTE} relative overflow-hidden pezzo-oro bg-oro text-inchiostro-900 hover:bg-oro-dark disabled:cursor-not-allowed disabled:bg-notte-600 disabled:text-testo-2`}
        >
          {drawCooldown > 0 && (
            <span
              aria-hidden="true"
              className="absolute inset-y-0 left-0 bg-black/25 transition-all duration-1000 ease-linear motion-reduce:transition-none"
              style={{ width: `${attesaTotale > 0 ? Math.min(100, (drawCooldown / attesaTotale) * 100) : 0}%` }}
            />
          )}
          <span className="relative flex items-center justify-center gap-2 tabular-nums">
            {offline ? (
              <>
                <WifiOff size={20} aria-hidden="true" />
                Sei offline: aspetta di ricollegarti
              </>
            ) : pausa || inPausa ? (
              <>
                <Pause size={20} aria-hidden="true" />
                Estrazione in pausa
              </>
            ) : drawCooldown > 0 ? (
              <>
                <Clock size={20} aria-hidden="true" />
                Attendi {drawCooldown}s
              </>
            ) : (
              <>
                <Dices size={20} aria-hidden="true" />
                Estrai Carta
              </>
            )}
          </span>
          {turno && <ConteggioTurno {...contoProps(turno)} offline={offline} className="absolute right-3 top-1/2 -translate-y-1/2 text-sm" />}
        </button>
      ) : (
        <p
          role="status"
          className="flex min-h-[52px] items-center justify-center gap-2 rounded-xl border-2 border-linea-forte bg-notte-700 px-4 text-center font-bold text-testo [overflow-wrap:anywhere]"
        >
          <Clock size={20} aria-hidden="true" />
          <span>Estrae {chiEstrae}</span>
          {turno && <ConteggioTurno {...contoProps(turno)} offline={offline} className="ml-auto text-sm" />}
        </p>
      )}
          </div>
        </div>
      )}

      {variant === "panel" && drawCooldown > 0 && (
        <p className="text-center text-xs font-bold text-testo-2">
          Usa questo tempo per valutare il Jolly
        </p>
      )}
    </div>
  );
}

BarraAzione.propTypes = {
  puoEstrarre: PropTypes.bool.isRequired,
  rigioca: PropTypes.node,
  offline: PropTypes.bool,
  chiEstrae: PropTypes.string,
  turno: PropTypes.shape({
    scadenza: PropTypes.number,
    sospeso: PropTypes.bool,
    restanteMs: PropTypes.number,
  }),
  espulso: PropTypes.bool,
  status: PropTypes.string,
  drawCooldown: PropTypes.number,
  attesaTotale: PropTypes.number,
  durataJolly: PropTypes.number,
  jollyMode: PropTypes.string,
  jollyPending: PropTypes.shape({
    valore: PropTypes.string,
    seme: PropTypes.string,
  }),
  jollyConversione: PropTypes.shape({
    valore: PropTypes.string,
    seme: PropTypes.string,
  }),
  jollyScelte: PropTypes.number,
  pausa: PropTypes.shape({
    nome: PropTypes.string,
    scadenza: PropTypes.number,
    mia: PropTypes.bool,
  }),
  inPausa: PropTypes.shape({ nome: PropTypes.string, mia: PropTypes.bool }),
  puoPausare: PropTypes.bool,
  variant: PropTypes.oneOf(["bar", "panel"]),
  onPausa: PropTypes.func,
  onRiprendi: PropTypes.func,
  onDraw: PropTypes.func.isRequired,
  onCancelJolly: PropTypes.func.isRequired,
  onConfirmJolly: PropTypes.func.isRequired,
  onChangeJollyCard: PropTypes.func.isRequired,
  onLeave: PropTypes.func.isRequired,
};

export default BarraAzione;
