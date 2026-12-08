/**
 * Diagnostica Component
 *
 * In "Info e contatti": for a player who sees the game late (the cards, the collections). One line with its question; opened, a
 * button measures what the device can measure (services/diagnostica.js), copies the text and shows it, so that the player can send
 * it. Nothing is sent by itself and nothing of the player is in the text.
 */

import React, { useId, useState } from "react";
import { ChevronDown } from "lucide-react";
import { raccogliDiagnostica } from "../../services/diagnostica";
import { copyText } from "../../utils/clipboard.utils";

function Diagnostica() {
  const [aperto, setAperto] = useState(false);
  const [misurando, setMisurando] = useState(false);
  const [testo, setTesto] = useState("");
  const [copiato, setCopiato] = useState(null);
  const idPannello = useId();

  const misura = async () => {
    setMisurando(true);
    const testoFinale = await raccogliDiagnostica();
    setTesto(testoFinale);
    setCopiato(await copyText(testoFinale));
    setMisurando(false);
  };

  return (
    <div className="mt-4 border-t border-linea pt-4">
      <button
        type="button"
        aria-expanded={aperto}
        aria-controls={idPannello}
        onClick={() => setAperto((corrente) => !corrente)}
        className="flex min-h-[44px] w-full items-center justify-between gap-2 rounded-lg text-left font-bold text-testo"
      >
        <span className="min-w-0 [overflow-wrap:anywhere]">Problemi di collegamento?</span>
        <ChevronDown size={20} aria-hidden="true" className={`shrink-0 transition-transform motion-reduce:transition-none ${aperto ? "rotate-180" : ""}`} />
      </button>
      <div id={idPannello} hidden={!aperto} className="space-y-2">
        <p className="text-sm text-testo-2 [text-wrap:pretty]">
          Se vedi le carte o le collezioni in ritardo, misuro quanto ci mette il tuo telefono a disegnarle e quanto ci mette il server a
          rispondere, e copio il testo da mandarci. Non viene inviato niente: il testo lo mandi tu, e dentro non c&apos;è il tuo nome.
        </p>
        <button
          type="button"
          onClick={misura}
          disabled={misurando}
          className="min-h-[44px] rounded-xl pezzo border-2 border-linea-forte bg-notte-700 px-5 font-bold text-testo disabled:opacity-60"
        >
          {misurando ? "Misuro…" : "Misura e copia"}
        </button>
        {testo && (
          <>
            <p role="status" className="text-sm font-bold text-testo">
              {copiato ? "Testo copiato: incollalo dove ci scrivi." : "Non riesco a copiare: tieni premuto sul testo e scegli Copia."}
            </p>
            <pre className="select-all overflow-x-auto whitespace-pre-wrap rounded-lg border border-linea bg-notte-900 p-3 text-xs text-testo-2 [overflow-wrap:anywhere]">{testo}</pre>
          </>
        )}
      </div>
    </div>
  );
}

export default Diagnostica;
