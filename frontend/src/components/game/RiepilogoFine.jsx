/**
 * RiepilogoFine Component
 *
 * Three short lines at the end of a game: the collections the player obtained, the credits the player has now,
 * and who completed Combocard Reale. It comes before the buttons, so the player sees what happened and then chooses
 * between playing again and going back to the hall. The words are "ottenuto", never words of winning (docs/CREDITI_DI_GIOCO.md).
 */

import React from "react";
import PropTypes from "prop-types";
import { useSelector } from "react-redux";
import { riepilogoFine } from "../../utils/finePartita.utils";
import PilaCrediti from "./PilaCrediti";

// "Tris", "Tris e Scopa", "Tris, Sequenza e Napola"
const elenco = (voci) => (voci.length > 1 ? `${voci.slice(0, -1).join(", ")} e ${voci[voci.length - 1]}` : voci[0]);

function RiepilogoFine({ game }) {
  const playerId = useSelector((state) => state.player.id);
  const riepilogo = riepilogoFine(game, playerId);
  if (!riepilogo) {
    return null;
  }
  const { ottenute, ora, reale } = riepilogo;

  return (
    <div role="group" aria-label="Riepilogo della partita" className="space-y-1 text-sm text-testo-2">
      {/* The line of the collections is the one that stands out */}
      <p className="text-base font-bold text-testo">
        {ottenute.length > 0 ? `Hai ottenuto ${elenco(ottenute)}.` : "Non hai ottenuto collezioni."}
      </p>
      <p className="flex items-center gap-1.5">
        <PilaCrediti crediti={ora} />
        <span>Ora hai {ora} crediti.</span>
      </p>
      {/* Whoever completed it is told in the ink of the obtained (as "Ottenuta da" in the collections), in bold only the player */}
      {reale && (
        <p className={reale.io ? "font-bold text-bastoni" : undefined}>
          Combocard Reale: {reale.io ? "l’hai completata tu" : elenco(reale.nomi)}.
        </p>
      )}
    </div>
  );
}

RiepilogoFine.propTypes = {
  game: PropTypes.shape({
    players: PropTypes.array.isRequired,
    collezioni: PropTypes.object,
  }).isRequired,
};

export default RiepilogoFine;
