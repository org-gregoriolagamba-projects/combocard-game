/**
 * LobbyScreen Component
 * 
 * Waiting room for a game, shows players and allows starting the game.
 */

import React, { useEffect } from "react";
import { useDispatch, useSelector } from "react-redux";
import { Users, PlayCircle, ArrowLeft, Copy, Share2 } from "lucide-react";
import { setGame, setCurrentPlayer, startGame, leaveGame, clearGame } from "../../store/slices/gameSlice";
import { setScreen, addToast } from "../../store/slices/uiSlice";
import { fetchPlayer } from "../../store/slices/playerSlice";
import { gameService } from "../../services";
import { Button } from "../common";
import { copyText, statoInvitati } from "../../utils";
import { linkInvito, testoInvito } from "../../utils/codicePartita";
import { condividi } from "../../utils/condividi.utils";
import { NOMI_RITMO, descrizioneRitmo } from "../../utils/ritmo.utils";
import RegoleLink from "./RegoleLink";

function LobbyScreen() {
  const dispatch = useDispatch();
  const { id: playerId, name: playerName } = useSelector((state) => state.player);
  const { currentGameId: gameId, game } = useSelector((state) => state.game);
  // A rematch: who of the invited is not in yet (the lobby is redrawn at every poll, so the minutes are up to date)
  const invitati = statoInvitati(game);

  // Polling to update lobby state
  useEffect(() => {
    const fetchGameState = async () => {
      if (!gameId) return;
      
      try {
        const gameData = await gameService.getGame(gameId);
        dispatch(setGame(gameData));
        
        // Check if game started while we were polling
        if (gameData.status === "playing") {
          const cp = gameData.players.find((p) => p.id === playerId);
          if (cp) {
            dispatch(setCurrentPlayer(cp));
          }
          dispatch(setScreen("game"));
        }
      } catch (error) {
        console.error("Error updating lobby:", error);
        // The game does not exist any more (the invitation of a rematch ended and the server deleted it): the lobby would ask for it
        // for ever, with a list of players that is no longer true
        if (error?.status === 404) {
          dispatch(clearGame());
          dispatch(setScreen("hall"));
          dispatch(addToast({ message: "La partita non c'è più", type: "info" }));
        }
      }
    };

    fetchGameState();
    const interval = setInterval(fetchGameState, 2000);
    return () => clearInterval(interval);
  }, [gameId, playerId, dispatch]);

  const handleIniziaPartita = async () => {
    try {
      const result = await dispatch(startGame({ gameId })).unwrap();
      dispatch(setGame(result.game));
      
      const cp = result.game.players.find((p) => p.id === playerId);
      if (cp) {
        dispatch(setCurrentPlayer(cp));
      }
      dispatch(setScreen("game"));
    } catch (error) {
      dispatch(addToast({ message: error || "Errore avvio partita", type: "error" }));
    }
  };

  const handleTornaAllaHall = async () => {
    try {
      await dispatch(leaveGame({ gameId })).unwrap();
      await dispatch(fetchPlayer(playerId));
      dispatch(setScreen("hall"));
    } catch (error) {
      dispatch(addToast({ message: error || "Errore uscita partita", type: "error" }));
    }
  };

  // The code the players say to each other; a game that is waiting from before the codes still shows its id
  const codice = game?.code ?? String(gameId);

  const handleCopiaCodice = async () => {
    const copied = await copyText(codice);
    dispatch(
      addToast(
        copied
          ? { message: "Codice copiato: mandalo agli amici", type: "success" }
          : { message: "Non riesco a copiare: tieni premuto sul codice e scegli Copia", type: "error" }
      )
    );
  };

  // The invitation: the phone offers its own sheet with the text and the link that opens the code; where it
  // cannot, the invitation is copied. Closing the sheet is not an error.
  const handleCondividi = async () => {
    const esito = await condividi({ titolo: "ComboCard", testo: testoInvito(codice), url: linkInvito(codice, window.location.origin) });
    if (esito === "copiato") {
      dispatch(addToast({ message: "Invito copiato: incollalo dove vuoi", type: "success" }));
    } else if (esito === "non-copiato") {
      dispatch(addToast({ message: "Non riesco a copiare: tieni premuto sul codice e scegli Copia", type: "error" }));
    }
  };

  // Check if current user is the creator
  const isCreator = game?.players?.length > 0 && game.players[0].id === playerId;
  // Players who are new to the game must confirm that they read the rules before it starts
  const inAttesaDiRegole = (game?.players ?? []).filter((p) => p.regoleLette === false);
  const nomiInAttesa = inAttesaDiRegole.map((p) => p.name);
  const fraseAttesa =
    nomiInAttesa.length === 1
      ? `In attesa che ${nomiInAttesa[0]} confermi di aver letto le regole`
      : `In attesa che ${nomiInAttesa.slice(0, -1).join(", ")} e ${nomiInAttesa.at(-1)} confermino di aver letto le regole`;
  // The players needed and the table size are the ones the game was created with. Without them (not expected)
  // no number is invented: the creator can start as soon as there is somebody else, and the server decides
  const minPlayers = game?.settings?.minPlayers;
  const maxPlayers = game?.maxPlayers ?? game?.settings?.maxPlayers;
  const enoughPlayers = minPlayers === undefined ? (game?.players?.length ?? 0) > 1 : (game?.players?.length ?? 0) >= minPlayers;
  const canStart = isCreator && enoughPlayers && inAttesaDiRegole.length === 0;

  return (
    <div className="min-h-[100dvh] tavolo p-4">
      <div className="mx-auto max-w-3xl">
        <section className="superficie p-4 sm:p-6">
          <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0">
              <h1 className="titolo flex items-center gap-2 text-xl text-testo sm:text-3xl">
                Lobby
              </h1>
              <p className="mt-1 break-words text-testo-2">Benvenuto, {playerName}!</p>
            </div>
            <button
              onClick={handleTornaAllaHall}
              className="flex min-h-[44px] shrink-0 items-center gap-2 self-start rounded-lg pezzo border-2 border-linea-forte bg-notte-700 px-4 py-2 font-bold text-testo transition hover:bg-notte-600"
            >
              <ArrowLeft size={18} aria-hidden="true" />
              Lascia la partita
            </button>
          </div>
          <p className="-mt-2 mb-4 text-sm text-testo-2 [text-wrap:pretty]">
            Uscire ora non costa niente: la quota d&apos;ingresso si paga quando la partita parte.
          </p>
          {invitati && (
            <p data-testid="invitati" role="status" className="mb-4 text-sm font-bold text-testo [text-wrap:pretty]">
              {invitati.mancano === 0
                ? "Sono entrati tutti gli invitati."
                : invitati.scaduto
                ? "L\u2019invito è scaduto: chi non è entrato resta fuori."
                : `Aspettiamo ${invitati.mancano} ${invitati.mancano === 1 ? "giocatore invitato" : "giocatori invitati"}${
                    invitati.minuti === null
                      ? "."
                      : `: ${invitati.mancano === 1 ? "ha" : "hanno"} ancora ${invitati.minuti} ${invitati.minuti === 1 ? "minuto" : "minuti"} per entrare.`
                  }`}
              {/* Who gave up is not waited for: it is said, so that nobody wonders where they are */}
              {invitati.rinunce > 0 && ` (${invitati.rinunce} ${invitati.rinunce === 1 ? "ha rinunciato" : "hanno rinunciato"})`}
            </p>
          )}

          <div className="mb-4 border-y-2 border-linea py-4">
            <p className="text-sm font-bold text-testo-2">Codice partita</p>
            <p className="titolo select-all break-all text-4xl tracking-wide text-testo max-[259px]:text-3xl">{codice}</p>
            <div className="mt-2 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleCopiaCodice}
                aria-label="Copia il codice della partita"
                className="inline-flex min-h-[44px] max-w-full items-center gap-2 rounded-lg pezzo border-2 border-linea-forte bg-notte-700 px-4 font-bold text-testo hover:bg-notte-600 max-[259px]:px-2 [overflow-wrap:anywhere]"
              >
                <Copy size={18} aria-hidden="true" />
                Copia codice
              </button>
              <button
                type="button"
                onClick={handleCondividi}
                className="inline-flex min-h-[44px] max-w-full items-center gap-2 rounded-lg bg-oro px-4 font-bold text-inchiostro-900 hover:bg-oro-dark max-[259px]:px-2 [overflow-wrap:anywhere]"
              >
                <Share2 size={18} aria-hidden="true" />
                Condividi
              </button>
            </div>
            <p className="mt-3 text-sm text-testo">
              Costa {game?.requiredCredits} crediti a testa. {game?.isPrivate ? "Partita privata" : "Partita pubblica"}.
            </p>
            <p className="mt-1 text-sm text-testo-2 [text-wrap:pretty]">
              {game?.estrazione === "tutti"
                ? "Le carte le estraggono a turno tutti i giocatori."
                : "Le carte le estrae il creatore."}
            </p>
            {/* A game saved before the rhythm existed does not say one */}
            {NOMI_RITMO[game?.ritmo] && (
              <p className="mt-1 text-sm text-testo-2 [text-wrap:pretty]">
                Ritmo {NOMI_RITMO[game.ritmo]}:{" "}
                {descrizioneRitmo(
                  { attesaSeconds: game.settings.drawCooldownSeconds, turnoSeconds: game.settings.drawTurnSeconds, cartellini: game.cartellini },
                  { conTurni: game.estrazione === "tutti" },
                )}
                .
              </p>
            )}
            {game?.isPrivate && (
              <p className="mt-1 text-sm text-testo-2 [text-wrap:pretty]">
                Gli amici entrano dalla Hall con «Unisciti a Partita Privata» e questo codice.
              </p>
            )}
            <RegoleLink className="-ml-3 mt-1" />
          </div>

          <h2 className="titolo mb-3 flex items-center gap-2 text-xl text-testo">
            <Users size={22} aria-hidden="true" />
            Giocatori ({game?.players?.length || 0}{maxPlayers ? `/${maxPlayers}` : ""})
          </h2>
          <ul className="mb-6 grid grid-cols-2 gap-x-4 md:grid-cols-3">
            {game?.players?.map((player, index) => (
              <li
                key={player.id}
                className={`border-t-2 border-linea py-2 ${
                  player.id === playerId ? "rounded-md bg-notte-700 px-2" : "px-2"
                }`}
              >
                <p className="break-words font-bold text-testo">{player.name}</p>
                <p className="text-xs text-testo-2">
                  {[player.id === playerId && "Tu", index === 0 && "Creatore"].filter(Boolean).join(" · ") || "\u00a0"}
                </p>
                {player.regoleLette === false && (
                  <p className="text-xs font-bold text-oro">Sta leggendo le regole</p>
                )}
              </li>
            ))}
          </ul>

          {inAttesaDiRegole.length > 0 && (
            <div
              role="status"
              aria-label="Attesa delle regole"
              className="mb-4 rounded-xl border border-oro/60 bg-oro/10 p-4 text-center"
            >
              <p className="font-bold text-oro [text-wrap:balance]">{fraseAttesa}</p>
              <p className="text-sm text-testo-2">La partita inizia appena tutti hanno confermato.</p>
            </div>
          )}

          {isCreator && inAttesaDiRegole.length === 0 && (
            <div>
              {canStart ? (
                <Button
                  onClick={handleIniziaPartita}
                  size="lg"
                  className="mx-auto flex max-w-full items-center gap-2"
                >
                  <PlayCircle size={24} aria-hidden="true" />
                  Inizia Partita
                </Button>
              ) : (
                <div className="rounded-xl border-2 border-dashed border-linea p-4 text-center">
                  <p className="font-bold text-testo [text-wrap:balance]">In attesa di altri giocatori...</p>
                  <p className="text-sm text-testo-2">
                    {minPlayers ? `Servono almeno ${minPlayers} giocatori per iniziare` : "Non ci sono ancora abbastanza giocatori per iniziare"}
                  </p>
                </div>
              )}
            </div>
          )}

          {!isCreator && (
            <div className="rounded-xl border-2 border-dashed border-linea p-4 text-center">
              <p className="font-bold text-testo [text-wrap:balance]">
                In attesa che il creatore avvii la partita...
              </p>
              <p className="text-sm text-testo-2">Quando parte, la cartella ti arriva da sola.</p>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

export default LobbyScreen;
