/**
 * InvitiRigioca Component
 *
 * In the hall: the invitations to play again. Somebody who stayed until the end of a game proposed a new game with the
 * same players and rules; the player can enter it (the fee is charged when it starts) or ignore the invitation. Each one
 * says who proposed it, the fee, and the minutes left, and goes away by itself when it ends.
 */

import React, { useRef, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { joinGame } from "../../store/slices/gameSlice";
import { removeInvito } from "../../store/slices/rigiocaSlice";
import { addToast } from "../../store/slices/uiSlice";
import { useAdesso } from "../../hooks/useAdesso";
import { useEntraInPartita } from "../../hooks/useEntraInPartita";
import { Button } from "../common";

const MINUTO = 60000;

const quantoResta = (ms) => {
  if (ms < MINUTO) return "meno di un minuto";
  const minuti = Math.ceil(ms / MINUTO);
  return minuti === 1 ? "1 minuto" : `${minuti} minuti`;
};

function InvitiRigioca() {
  const dispatch = useDispatch();
  const inviti = useSelector((state) => state.rigioca.inviti);
  const crediti = useSelector((state) => state.player.credits) ?? 0;
  const adesso = useAdesso();
  const entraInPartita = useEntraInPartita();
  // A double tap must not join twice: the ref answers at once, the state would not
  const inFlight = useRef(false);
  const [entrando, setEntrando] = useState(false);

  const validi = inviti.filter((invito) => invito.scade > adesso);
  if (validi.length === 0) {
    return null;
  }

  const entra = async (invito) => {
    if (inFlight.current) return;
    inFlight.current = true;
    setEntrando(true);
    try {
      const errore = await entraInPartita(() => dispatch(joinGame({ gameId: invito.gameId })).unwrap().then(() => ({ gameId: invito.gameId })));
      if (errore) {
        dispatch(addToast({ message: errore, type: "error" }));
      } else {
        dispatch(removeInvito(invito.gameId));
      }
    } finally {
      inFlight.current = false;
      setEntrando(false);
    }
  };

  return (
    <section aria-label="Inviti a rigiocare" className="superficie space-y-3 p-4">
      <h2 className="titolo text-lg text-testo">Inviti a rigiocare</h2>
      <ul className="space-y-3">
        {validi.map((invito) => {
          const pochiCrediti = crediti < invito.requiredCredits;
          return (
            <li key={invito.gameId} className="space-y-2 border-t-2 border-linea pt-3 first:border-t-0 first:pt-0">
              <p className="text-testo [overflow-wrap:anywhere]">
                <strong>{invito.creatore} propone di rigiocare</strong>: stessi giocatori e stesse regole, {invito.requiredCredits} crediti
                d&apos;ingresso. Restano {quantoResta(invito.scade - adesso)}.
              </p>
              {pochiCrediti && <p className="text-sm font-bold text-coppe">Servono {invito.requiredCredits} crediti per entrare.</p>}
              <div className="flex flex-wrap gap-2">
                <Button type="button" onClick={() => entra(invito)} disabled={pochiCrediti || entrando} className="min-h-[44px]">
                  Entra
                </Button>
                <Button type="button" variant="outline" onClick={() => dispatch(removeInvito(invito.gameId))} className="min-h-[44px]">
                  Ignora
                </Button>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export default InvitiRigioca;
