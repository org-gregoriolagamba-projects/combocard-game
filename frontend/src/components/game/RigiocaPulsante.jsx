/**
 * RigiocaPulsante Component
 *
 * At the end of a game: "Rigioca con gli stessi" (the gold button, the main action), for a player who stayed until the end. It asks for a new game with the same players and
 * the same rules (by invitation, the others are invited). If somebody asked before, the game says it and the player can enter
 * it. Nothing is shown while the game is in progress, to somebody who was not in it, or when the others left and there is
 * nobody to play with.
 */

import React, { useState } from "react";
import PropTypes from "prop-types";
import { useDispatch, useSelector } from "react-redux";
import { gameService } from "../../services";
import { joinGame, rimuoviRigioca, setGame, startRematch } from "../../store/slices/gameSlice";
import { removeInvito } from "../../store/slices/rigiocaSlice";
import { addToast } from "../../store/slices/uiSlice";
import { useEntraInPartita } from "../../hooks/useEntraInPartita";
import { PARTITA_NON_TROVATA } from "../../utils/errors.utils";
import { puoRigiocare } from "../../utils/finePartita.utils";
import { Button } from "../common";

function RigiocaPulsante({ game }) {
  const dispatch = useDispatch();
  const playerId = useSelector((state) => state.player.id);
  const crediti = useSelector((state) => state.player.credits) ?? 0;
  const inviti = useSelector((state) => state.rigioca.inviti);
  const entraInPartita = useEntraInPartita();
  // While a request is on its way every button is off: a double tap cannot ask twice
  const [occupato, setOccupato] = useState(false);

  if (!puoRigiocare(game, playerId)) {
    return null;
  }

  // The proposal: in the game (read after it ended), or arrived by event
  const invito = inviti.find((i) => i.daGameId === game.id);
  const proposta = game.rigioca
    ? { gameId: game.rigioca.gameId, creatoreId: game.rigioca.creatore?.id, creatore: game.rigioca.creatore?.name }
    : invito
      ? { gameId: invito.gameId, creatoreId: null, creatore: invito.creatore }
      : null;
  const pochiCrediti = crediti < game.requiredCredits;

  const esegui = async (azione) => {
    setOccupato(true);
    try {
      await azione();
    } finally {
      setOccupato(false);
    }
  };

  const rigioca = () =>
    esegui(async () => {
      try {
        // The new game and the lobby are set together by the fulfilled action (see uiSlice)
        await dispatch(startRematch({ gameId: game.id })).unwrap();
      } catch (errore) {
        dispatch(addToast({ message: errore.message, type: "error" }));
        // Somebody asked first: the game is read again and shows it
        if (errore?.status === 409) {
          try {
            dispatch(setGame(await gameService.getGame(game.id)));
          } catch {
            // The proposal will show with the next reading of the game
          }
        }
      }
    });

  const entra = () =>
    esegui(async () => {
      const errore = await entraInPartita(() => dispatch(joinGame({ gameId: proposta.gameId })).unwrap().then(() => ({ gameId: proposta.gameId })));
      if (errore === PARTITA_NON_TROVATA) {
        // The new game is gone (the invitation ended, or its creator left it): the finished game forgets it, and "Rigioca" is back
        dispatch(removeInvito(proposta.gameId));
        dispatch(rimuoviRigioca(proposta.gameId));
        dispatch(addToast({ message: "L'invito a rigiocare non c'è più", type: "info" }));
      } else if (errore) {
        dispatch(addToast({ message: errore, type: "error" }));
      } else {
        dispatch(removeInvito(proposta.gameId));
      }
    });

  // Who proposed it is already in the new game: only the way to its lobby
  const vaiAllaSala = () =>
    esegui(async () => {
      const errore = await entraInPartita(async () => ({ gameId: proposta.gameId }));
      if (errore) {
        dispatch(addToast({ message: errore, type: "error" }));
      }
    });

  if (proposta && proposta.creatoreId === playerId) {
    return (
      <div className="flex flex-col gap-2">
        <p className="text-sm text-testo-2">Hai proposto di rigiocare: gli altri giocatori sono stati invitati.</p>
        <Button type="button" onClick={vaiAllaSala} disabled={occupato} className="min-h-[52px] w-full">
          Vai alla nuova partita
        </Button>
      </div>
    );
  }

  if (proposta) {
    return (
      <div className="flex flex-col gap-2">
        <p className="text-sm text-testo-2">{proposta.creatore} ha proposto di rigiocare: stessi giocatori e stesse regole.</p>
        {pochiCrediti && <p className="text-sm font-bold text-coppe">Servono {game.requiredCredits} crediti per rigiocare.</p>}
        <Button type="button" onClick={entra} disabled={pochiCrediti || occupato} className="min-h-[52px] w-full">
          Entra nella nuova partita
        </Button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-2">
      {pochiCrediti && <p className="text-sm font-bold text-coppe">Servono {game.requiredCredits} crediti per rigiocare.</p>}
      <Button type="button" onClick={rigioca} disabled={pochiCrediti || occupato} className="min-h-[52px] w-full">
        Rigioca con gli stessi
      </Button>
    </div>
  );
}

RigiocaPulsante.propTypes = {
  game: PropTypes.shape({
    id: PropTypes.string,
    status: PropTypes.string,
    requiredCredits: PropTypes.number,
    players: PropTypes.array.isRequired,
    rigioca: PropTypes.object,
  }).isRequired,
};

export default RigiocaPulsante;
