/**
 * useSocket Hook
 * 
 * Manages Socket.IO connection and event handling for the game.
 */

import { useEffect, useCallback, useRef } from "react";
import { useDispatch, useSelector } from "react-redux";
import socketService from "../services/socketService";
import { gameService } from "../services";
import {
  setGame,
  setCurrentPlayer,
  setUltimaCartaEstratta,
  setJollyInCorso,
  setTurno,
  clearJollyInCorso,
  setPausa,
  updatePlayerCards,
  updatePlayerGettoni,
  clearGame,
} from "../store/slices/gameSlice";
import { setScreen, addToast, setVittoriaRecente, setConnessione } from "../store/slices/uiSlice";
import { updateCredits, clearPlayer } from "../store/slices/playerSlice";
import { setAccessToken } from "../services/api";
import { fetchStatus, setAnnouncement, setMaintenance } from "../store/slices/noticeSlice";
import { fetchInviti, invitoRicevuto, invitoScaduto } from "../store/slices/rigiocaSlice";
import { suona, setPartitaConSuoni } from "../services/soundService";
import { misuraDisegno, controllaRitardo, segnaEstrazione } from "../services/diagnostica";
import { useRitornoInPrimoPiano } from "./useRitornoInPrimoPiano";

// While a game is in progress it is read again at this pace, in case the socket is dead without saying so
const RILETTURA_PARTITA_MS = 10_000;

// A lapse shorter than this is not shown (the banner waits as long), and its return is not told
export const RITARDO_BANDA_MS = 2000;

/**
 * Hook to manage socket connections and game events
 */
export function useSocket() {
  const dispatch = useDispatch();
  const { currentGameId, game } = useSelector((state) => state.game);
  const { id: playerId, mustChangePassword } = useSelector((state) => state.player);

  // Refresh game state from server
  const refreshGameState = useCallback(async () => {
    if (!currentGameId) return;
    
    try {
      const gameData = await gameService.getGame(currentGameId);
      dispatch(setGame(gameData));
      
      if (playerId) {
        const currentPlayer = gameData.players?.find((p) => p.id === playerId);
        if (currentPlayer) {
          dispatch(setCurrentPlayer(currentPlayer));
        }
      }
      return gameData;
    } catch (error) {
      console.error("Error refreshing game state:", error);
      return null;
    }
  }, [currentGameId, playerId, dispatch]);

  // The game the player is in has sounds or not (the creator's choice); a game with no such field has them
  const soundsEnabled = game?.soundsEnabled;
  useEffect(() => {
    setPartitaConSuoni(soundsEnabled);
  }, [soundsEnabled]);

  // The server accepts only authenticated connections: connect after the login,
  // disconnect after the logout. Not with a temporary password: the server refuses it, and every
  // refusal would renew the session behind the back of the change of the password
  useEffect(() => {
    if (!playerId || mustChangePassword) {
      socketService.disconnect();
      return undefined;
    }

    const socket = socketService.connect();

    const handleConnect = () => {
      if (currentGameId) {
        socketService.joinGame(currentGameId);
      }
      // What was published while the socket was down is read again, and the invitations to play again too
      dispatch(fetchStatus());
      dispatch(fetchInviti());
    };
    socket.on("connect", handleConnect);

    // The announcement and the maintenance mode, told to everybody; a message without the field is not
    // an order to clear them
    const handleAvviso = (payload) => {
      if (payload && "announcement" in payload) {
        dispatch(setAnnouncement(payload.announcement));
      }
    };
    const handleManutenzione = (payload) => {
      if (payload && "maintenance" in payload) {
        dispatch(setMaintenance(payload.maintenance));
      }
    };
    socket.on("avviso", handleAvviso);
    socket.on("manutenzione", handleManutenzione);

    // Rigioca: somebody proposed to play again (told to each player who stayed until the end), or the invitation ended
    const handleRigiocaProposta = (payload) => dispatch(invitoRicevuto(payload));
    const handleRigiocaScaduta = (payload) => dispatch(invitoScaduto(payload));
    socket.on("rigiocaProposta", handleRigiocaProposta);
    socket.on("rigiocaScaduta", handleRigiocaScaduta);

    return () => {
      socket.off("connect", handleConnect);
      socket.off("avviso", handleAvviso);
      socket.off("manutenzione", handleManutenzione);
      socket.off("rigiocaProposta", handleRigiocaProposta);
      socket.off("rigiocaScaduta", handleRigiocaScaduta);
    };
  }, [playerId, mustChangePassword, currentGameId, dispatch]);

  // The state of the connection goes into the store (the banner and the game screen read it). When it comes
  // back after a problem the game is read again, for the cards that were drawn while the player was offline;
  // and if the problem lasted long enough for the banner to show, the return is told.
  const refreshRef = useRef(refreshGameState);
  useEffect(() => {
    refreshRef.current = refreshGameState;
  }, [refreshGameState]);

  // A connection can be dead without saying so (a phone whose Wi-Fi sleeps, a battery saver): the events do not arrive and the player
  // sees the cards late, until the socket finds out. While the game is in progress and the page is in front, the game is read again
  // every few seconds, so that what is seen is never more than that old, whatever the socket does.
  const gameStatus = game?.status;
  const gameRef = useRef(game);
  useEffect(() => {
    gameRef.current = game;
  }, [game]);
  useEffect(() => {
    if (gameStatus !== "playing" || !currentGameId) {
      return undefined;
    }
    const timer = setInterval(async () => {
      if (document.hidden) {
        return;
      }
      // The cards the screen knows, before the re-read: the ones the server has beyond them should have come with an event; if one did
      // not, in a moment, the events are late (diagnostics)
      const locali = gameRef.current.carteEstratte?.length ?? 0;
      const dati = await refreshRef.current();
      if (dati) {
        controllaRitardo({ gameId: currentGameId, nuove: (dati.carteEstratte ?? []).slice(locali) });
      }
    }, RILETTURA_PARTITA_MS);
    return () => clearInterval(timer);
  }, [gameStatus, currentGameId]);
  useEffect(() => {
    if (!playerId || mustChangePassword) return undefined;

    let precedente = "ok";
    let dal = 0;
    return socketService.onStato?.((nuovo) => {
      dispatch(setConnessione(nuovo));
      if (nuovo.stato !== "ok" && precedente === "ok") {
        dal = Date.now();
      }
      if (nuovo.stato === "ok" && precedente !== "ok") {
        if (Date.now() - dal >= RITARDO_BANDA_MS) {
          dispatch(addToast({ message: "Sei di nuovo connesso", type: "success" }));
        }
        refreshRef.current();
      }
      precedente = nuovo.stato;
    });
  }, [playerId, mustChangePassword, dispatch]);

  // The app comes back in front (a phone that was locked, the network that comes back): the socket may be dead without
  // the app knowing, and the game stopped. A socket that is down connects again at once (and its return reads the
  // game); one that is up reads the game and the notices again, because events may have been missed while it slept.
  useRitornoInPrimoPiano(
    () => {
      const riconnette = socketService.assicuraConnessione?.() ?? false;
      if (!riconnette) {
        refreshRef.current();
        dispatch(fetchStatus());
      }
    },
    { attivo: Boolean(playerId) && !mustChangePassword },
  );

  // Join game room when gameId changes
  useEffect(() => {
    if (currentGameId) {
      socketService.joinGame(currentGameId);
    }
  }, [currentGameId]);

  // Game event handlers
  useEffect(() => {
    if (!playerId || mustChangePassword) return undefined;

    const socket = socketService.getSocket();

    // Player joined
    const handlePlayerJoined = ({ player }) => {
      dispatch(addToast({ message: `${player.name} si è unito alla partita` }));
      refreshGameState();
    };

    // Player left
    const handlePlayerLeft = ({ playerName }) => {
      // A finished game is the record of who played it: the server keeps the list as it is when somebody leaves it, and the end
      // screen is still open (taking the player out of the list under it emptied the whole app: the black screen)
      if (game?.status === "finished") {
        return;
      }
      dispatch(addToast({ message: `${playerName} ha lasciato la partita` }));
      dispatch(setGame({
        ...game,
        players: game?.players?.filter((p) => p.name !== playerName) || [],
      }));
    };

    // Game started
    const handleGameStarted = ({ game: srvGame }) => {
      if (srvGame) {
        dispatch(setGame(srvGame));
        const cp = srvGame.players.find((p) => p.id === playerId);
        if (cp) {
          dispatch(setCurrentPlayer(cp));
        }
        dispatch(setScreen("game"));
        dispatch(addToast({ message: "Partita iniziata", type: "success" }));
      }
    };

    // Card drawn
    const handleCardDrawn = ({ carta }) => {
      if (!carta) return;
      // How long the screen takes to show it on this device (for "Problemi di collegamento?" in "Info e contatti")
      misuraDisegno("cardDrawn");
      // The card is announced by its event: a re-read of the game that finds it must not take it for a card that was missed
      segnaEstrazione(currentGameId, carta);
      dispatch(setUltimaCartaEstratta(carta));
      suona("estratta", { seme: carta.seme });
      // The card is in the own sheet: a second chime, just after the tone of the draw
      const mioFoglio = game?.players?.find((p) => p.id === playerId)?.cartella ?? [];
      if (mioFoglio.some((riga) => riga.some((c) => c.valore === carta.valore && c.seme === carta.seme))) {
        suona("miaCarta", { ritardo: 0.2 });
      }
      refreshGameState();
    };

    // Card covered: the server notifies only the owner of the grid
    const handleCardCovered = ({ row, col }) => {
      misuraDisegno("cardCovered");
      dispatch(updatePlayerCards({ row, col, covered: true }));
    };

    // Collection won
    const handleCollezioneVinta = ({ tipo, vincitore, vincitori, ammontare, divided }) => {
      misuraDisegno("collezioneVinta");
      const nome = tipo.toUpperCase().replace("_", " ");
      const winnerNames = vincitori.map((v) => v.name).join(", ");
      const iHaveWon = vincitori.some((v) => v.id === playerId);

      let message;
      if (iHaveWon) {
        message = divided
          ? `Hai ottenuto ${nome} insieme ad altri: +${ammontare} crediti`
          : `Hai ottenuto ${nome}: +${ammontare} crediti`;
      } else {
        message = divided
          ? `${nome} ottenuta da ${winnerNames}: ${ammontare} crediti ciascuno`
          : `${vincitore.name} ha ottenuto ${nome}: ${ammontare} crediti`;
      }

      // The combocard reale ends the game, and the sound of the end says it
      if (tipo !== "combocard_reale") {
        suona(iHaveWon ? "collezioneMia" : "collezioneAltrui");
      }
      dispatch(addToast({ message, type: iHaveWon ? "win" : "success", duration: iHaveWon ? 6000 : 4000 }));
      if (iHaveWon) {
        dispatch(setVittoriaRecente({ tipo }));
      }
      refreshGameState();
    };

    // Tokens updated
    const handleGettoniAggiornati = ({ playerId: updatedPlayerId, gettoni }) => {
      if (updatedPlayerId === playerId) {
        dispatch(updatePlayerGettoni(gettoni));
        dispatch(updateCredits(gettoni));
      }
    };

    // Remaining prizes distributed
    const handlePremiRimanentiDivisi = ({ ammontare, collezioniNonVinte }) => {
      dispatch(addToast({
        message: `Premi rimanenti divisi: ${ammontare} crediti (${collezioniNonVinte.join(", ")})`,
        type: "info",
        duration: 5000,
      }));
    };

    // A player declares the jolly: the draws are paused until the card is chosen
    const handleJollyInCorso = (hold) => {
      if (hold?.scadenza) {
        suona("jollyDichiarato");
        dispatch(setJollyInCorso(hold));
      }
    };

    // The player gave the jolly up (or left): the draws can go on
    const handleJollyAnnullato = ({ playerId: jollyPlayerId }) => {
      dispatch(clearJollyInCorso(jollyPlayerId));
      if (jollyPlayerId !== playerId) {
        dispatch(addToast({ message: "Il Jolly è stato lasciato: si può estrarre di nuovo" }));
      }
    };

    // A new turn of the draws: who draws and the times left
    // The creator paused the game, or the game goes on: the screen says so to everybody
    const handlePartitaInPausa = ({ di, nome }) => {
      dispatch(setPausa({ da: Date.now(), di }));
      // Everybody hears it, the creator who paused too (it confirms the click); the service decides if the game has sounds and if the player muted
      suona("pausa");
      if (di !== playerId) {
        dispatch(addToast({ message: `${nome} ha messo in pausa la partita` }));
      }
    };

    const handlePartitaRiprende = ({ motivo }) => {
      dispatch(setPausa(null));
      suona("ripresa");
      const messaggi = {
        uscito: "Il creatore è uscito dalla partita: la partita riprende",
        assente: "Il creatore non è più collegato: la partita riprende",
      };
      dispatch(addToast({ message: messaggi[motivo] ?? "La partita riprende" }));
    };

    const handleTurnoEstrazione = (turno) => {
      if (turno) {
        dispatch(setTurno(turno));
      }
    };

    // A player did not draw in time: yellow card, red the second time
    const handleAmmonizione = ({ playerId: ammonitoId, name, colore }) => {
      suona("ammonizione");
      const rossa = colore === "rossa";
      const mio = ammonitoId === playerId;
      let message;
      if (mio) {
        message = rossa
          ? "Non hai estratto in tempo: cartellino rosso. Non estrai più in questa partita"
          : "Non hai estratto in tempo: cartellino giallo. Al prossimo ritardo sarà rosso";
      } else {
        message = rossa
          ? `${name} non ha estratto in tempo: cartellino rosso, non estrae più`
          : `${name} non ha estratto in tempo: cartellino giallo`;
      }
      dispatch(addToast({ message, type: "warning", duration: mio ? 8000 : 5000 }));
      refreshGameState();
    };

    // Jolly used
    const handleJollyUsato = ({ playerId: jollyPlayerId, tipo }) => {
      suona("jollyUsato");
      dispatch(clearJollyInCorso(jollyPlayerId));
      if (jollyPlayerId !== playerId) {
        dispatch(addToast({
          message: `Un giocatore ha usato il Jolly per ${tipo.toUpperCase().replace("_", " ")}`,
        }));
      }
      refreshGameState();
    };

    // Game finished
    const handleGameFinished = ({ _vincitore, vincitori, motivo }) => {
      let message;
      if (motivo === "abbandono") {
        // The others left: there is nobody to name, the prizes nobody had won went to the player who stayed
        message = "Partita terminata: gli altri giocatori sono usciti";
      } else if (vincitori && vincitori.length > 0) {
        const names = vincitori.map((v) => v.name).join(", ");
        message = `Partita terminata. Vincitore/i: ${names}`;
      } else {
        message = "Partita terminata";
      }
      
      suona("fine");
      dispatch(addToast({ message, type: "success", duration: 10000 }));
      refreshGameState();
    };

    // An admin cancelled the game: back to the hall, with the balance the server says
    const handleGameCancelled = ({ gameId, gettoni, refund }) => {
      if (typeof gettoni === "number") {
        dispatch(updateCredits(gettoni));
      }
      if (gameId !== currentGameId) {
        return;
      }
      dispatch(clearGame());
      dispatch(setScreen("hall"));
      dispatch(addToast({
        message: refund > 0
          ? `La partita è stata annullata dall'amministrazione: ti sono stati restituiti ${refund} crediti`
          : "La partita è stata annullata dall'amministrazione",
        type: "warning",
        duration: 8000,
      }));
    };

    // An admin suspended the account or closed its sessions: the server drops the connection and the
    // tokens no longer work, so the player goes back to the start
    const handleSessionEnded = ({ reason }) => {
      setAccessToken(null);
      dispatch(clearPlayer());
      dispatch(clearGame());
      dispatch(setScreen("home"));
      dispatch(addToast({
        message: {
          suspended: "Il tuo account è stato sospeso",
          deleted: "Il tuo account è stato eliminato",
        }[reason] ?? "L'amministrazione ha chiuso la tua sessione: accedi di nuovo",
        type: "warning",
        duration: 8000,
      }));
    };

    // Register event listeners
    // Rigioca: an invited player gave up. The game has a seat less and one invited less: it is read again
    const handleRigiocaRifiutata = (payload) => {
      if (!payload?.name) {
        return;
      }
      dispatch(addToast({ message: `${payload.name} ha rinunciato a rigiocare`, type: "info" }));
      refreshGameState();
    };

    socket.on("playerJoined", handlePlayerJoined);
    socket.on("rigiocaRifiutata", handleRigiocaRifiutata);
    socket.on("playerLeft", handlePlayerLeft);
    socket.on("gameStarted", handleGameStarted);
    socket.on("cardDrawn", handleCardDrawn);
    socket.on("cardCovered", handleCardCovered);
    socket.on("collezioneVinta", handleCollezioneVinta);
    socket.on("gettoniAggiornati", handleGettoniAggiornati);
    socket.on("premiRimanentiDivisi", handlePremiRimanentiDivisi);
    socket.on("jollyInCorso", handleJollyInCorso);
    socket.on("jollyAnnullato", handleJollyAnnullato);
    socket.on("jollyUsato", handleJollyUsato);
    socket.on("partitaInPausa", handlePartitaInPausa);
    socket.on("partitaRiprende", handlePartitaRiprende);
    socket.on("turnoEstrazione", handleTurnoEstrazione);
    socket.on("ammonizione", handleAmmonizione);
    socket.on("gameFinished", handleGameFinished);
    socket.on("gameCancelled", handleGameCancelled);
    socket.on("sessionEnded", handleSessionEnded);

    // Cleanup
    return () => {
      socket.off("playerJoined", handlePlayerJoined);
      socket.off("rigiocaRifiutata", handleRigiocaRifiutata);
      socket.off("playerLeft", handlePlayerLeft);
      socket.off("gameStarted", handleGameStarted);
      socket.off("cardDrawn", handleCardDrawn);
      socket.off("cardCovered", handleCardCovered);
      socket.off("collezioneVinta", handleCollezioneVinta);
      socket.off("gettoniAggiornati", handleGettoniAggiornati);
      socket.off("premiRimanentiDivisi", handlePremiRimanentiDivisi);
      socket.off("jollyInCorso", handleJollyInCorso);
      socket.off("jollyAnnullato", handleJollyAnnullato);
      socket.off("jollyUsato", handleJollyUsato);
      socket.off("partitaInPausa", handlePartitaInPausa);
      socket.off("partitaRiprende", handlePartitaRiprende);
      socket.off("turnoEstrazione", handleTurnoEstrazione);
      socket.off("ammonizione", handleAmmonizione);
      socket.off("gameFinished", handleGameFinished);
      socket.off("gameCancelled", handleGameCancelled);
      socket.off("sessionEnded", handleSessionEnded);
    };
  }, [currentGameId, playerId, mustChangePassword, game, dispatch, refreshGameState]);

  return {
    refreshGameState,
    joinGame: socketService.joinGame.bind(socketService),
    leaveGame: socketService.leaveGame.bind(socketService),
  };
}

export default useSocket;
