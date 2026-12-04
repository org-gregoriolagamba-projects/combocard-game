/**
 * RiepilogoFine Component
 *
 * Three short lines at the end of a game: the collections the player obtained, the credits obtained and the credits now,
 * and who completed Combocard Reale. It comes before the buttons, so the player sees what happened and then chooses
 * between playing again and going back to the hall. The words are "ottenuto", never words of winning (docs/CREDITI_DI_GIOCO.md).
 */

import React from "react";
import PropTypes from "prop-types";
import { useSelector } from "react-redux";
import { riepilogoFine } from "../../utils/finePartita.utils";

// "Tris", "Tris e Scopa", "Tris, Sequenza e Napola"
const elenco = (voci) => (voci.length > 1 ? `${voci.slice(0, -1).join(", ")} e ${voci[voci.length - 1]}` : voci[0]);

function RiepilogoFine({ game }) {
  const playerId = useSelector((state) => state.player.id);
  const credits = useSelector((state) => state.player.credits);
  const { ottenute, crediti, ora, reale } = riepilogoFine(game, playerId, credits);

  return (
    <div role="group" aria-label="Riepilogo della partita" className="space-y-0.5 text-sm text-testo-2">
      <p>{ottenute.length > 0 ? `Hai ottenuto ${elenco(ottenute)}.` : "Non hai ottenuto collezioni."}</p>
      <p>{crediti > 0 ? `Crediti ottenuti: ${crediti}. Ora ne hai ${ora}.` : `Ora hai ${ora} crediti.`}</p>
      {reale && <p>Combocard Reale: {reale.io ? "l’hai completata tu" : elenco(reale.nomi)}.</p>}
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
