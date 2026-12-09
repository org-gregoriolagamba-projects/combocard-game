/**
 * GameScreen Component
 * 
 * Main game interface where the actual card game is played.
 *
 * On a phone the screen is one column: a header that stays on top with the
 * last drawn card, the prize pool and the credits; the player's sheet laid out
 * like a tombola sheet; the collections; the players. The main action lives in
 * a bar fixed at the bottom, within thumb reach. On wide screens the sheet sits
 * on the left and the collections and players on the right.
 *
 * The jolly is used in two steps, both in the bar: the player taps a card of
 * the sheet (only the cards it can turn are active), then confirms it by name.
 * Declaring the jolly pauses the draws for everybody (the server holds them for
 * at most 30 seconds): the others see who is choosing and for how long, and a
 * player who gives up, runs out of time or uses the jolly lets the draws go on.
 */

import React, { useEffect, useMemo, useRef, useState } from "react";
import PropTypes from "prop-types";
import { useDispatch, useSelector } from "react-redux";
import { DoorOpen, Pause } from "lucide-react";
import {
  drawCard,
  pausaPartita,
  riprendiPartita,
  playJolly,
  declareJolly,
  releaseJolly,
  leaveGame,
  setJollyMode,
  clearJollyInCorso,
  decrementDrawCooldown,
  clearGame,
} from "../../store/slices/gameSlice";
import { setScreen, addToast, clearVittoriaRecente } from "../../store/slices/uiSlice";
import { fetchPlayer } from "../../store/slices/playerSlice";
import Cartella from "./Cartella";
import CartaNapoletana from "./CartaNapoletana";
import CollezioniPanel from "./CollezioniPanel";
import AUnPasso from "./AUnPasso";
import Mazzo from "./Mazzo";
import PilaCrediti from "./PilaCrediti";
import PlayersList from "./PlayersList";
import GuidaPrimaPartita from "./GuidaPrimaPartita";
import RivelazioneCarta from "./RivelazioneCarta";
import StoricoCarte from "./StoricoCarte";
import PulsanteSuoni from "./PulsanteSuoni";
import Coriandoli from "./Coriandoli";
import BarraAzione from "./BarraAzione";
import SegnalazioneRitardo from "./SegnalazioneRitardo";
import RigiocaPulsante from "./RigiocaPulsante";
import RiepilogoFine from "./RiepilogoFine";
import { puoRigiocare } from "../../utils/finePartita.utils";
import { Modal, Button } from "../common";
import { carteConJolly, celleVincenti, servono, tessereConNomi } from "../../utils";
import { useSegnaliTurno } from "../../hooks/useSegnaliTurno";

const TIPI = ["tris", "sequenza", "scopa", "napola", "combocard_reale"];
const SECONDI_LUCI = 6000;

// The glow of the table takes the colour of the suit of the last card
const TINTE = {
  Denari: "rgba(255, 207, 74, 0.22)",
  Coppe: "rgba(255, 106, 85, 0.24)",
  Spade: "rgba(111, 151, 255, 0.26)",
  Bastoni: "rgba(61, 220, 151, 0.2)",
};
const CHIAVE_GUIDA = "combocard.guida-letta";

// The device remembers that the guide was read; storage can be blocked, so it is only a convenience
const guidaLetta = () => {
  try {
    return window.localStorage.getItem(CHIAVE_GUIDA) === "1";
  } catch {
    return false;
  }
};

// `demo`: the screen as the lesson of the tutorial shows it, with a game that is made on the spot (the tutorial keeps it inert).
// The only difference is that the guide of the first game is not shown on it, and its closing is not written on the device
function GameScreen({ demo = false }) {
  const dispatch = useDispatch();
  const gridRef = useRef(null);
  const [jollyCarta, setJollyCarta] = useState(null);
  const [confermaUscita, setConfermaUscita] = useState(false);
  const [guidaChiusa, setGuidaChiusa] = useState(() => demo || guidaLetta());
  const { id: playerId } = useSelector((state) => state.player);
  const vittoriaRecente = useSelector((state) => state.ui.vittoriaRecente);
  const {
    currentGameId: gameId,
    game,
    currentPlayer,
    ultimaCartaEstratta,
    jollyMode,
    drawCooldown,
  } = useSelector((state) => state.game);

  const inPalio = game?.montepremi || 0;
  const isCreator = game?.players?.[0]?.id === playerId;
  const creatorName = game?.players?.[0]?.name || "";
  const isGameFinished = game?.status === "finished";

  // The cards of the sheet that would complete a collection nobody has obtained: the strip at the top names them and the sheet rings
  // them (one calculation for both). Not at the end of the game
  const ottenuteDaTutti = Object.keys(game?.collezioni ?? {}).filter((tipo) => game.collezioni[tipo]?.vinto);
  const chiaveOttenute = ottenuteDaTutti.join(",");
  const servonoPerTipo = useMemo(
    () => (currentPlayer && game && !isGameFinished ? servono(currentPlayer.cartella, currentPlayer.coperte, chiaveOttenute ? chiaveOttenute.split(",") : []) : {}),
    [currentPlayer, game, isGameFinished, chiaveOttenute]
  );

  // Drawing by turns: the server says who draws and the times left; the creator has no privilege
  const tutti = game?.estrazione === "tutti";
  const turno = tutti ? game?.turno ?? null : null;
  const espulso = Boolean(game?.players?.find((p) => p.id === playerId)?.espulso);
  const [ora, setOra] = useState(() => Date.now());
  // Without a connection the game is not seen as it is: the count of the turn stops, the beeps are silent and
  // the actions that need the server are off, until the socket is back and the game has been read again
  const offline = useSelector((state) => state.ui.connessione?.stato ?? "ok") !== "ok";
  const turnoAttivo = Boolean(turno) && !turno.sospeso && game?.status === "playing";
  useEffect(() => {
    if (!turnoAttivo || offline) return undefined;
    const timer = setInterval(() => setOra(Date.now()), 500);
    return () => clearInterval(timer);
  }, [turnoAttivo, offline]);
  const attesaTurno = turno
    ? Math.max(0, Math.ceil(((turno.sospeso ? turno.attesaIn : turno.ricevutoA + turno.attesaIn - ora)) / 1000))
    : 0;
  // The beeps of the last five seconds and the siren: not while the turn is stopped
  useSegnaliTurno(turnoAttivo && !offline ? turno.ricevutoA + turno.scadenzaIn : null);
  const puoEstrarre = tutti ? Boolean(turno) && turno.playerId === playerId && !espulso : isCreator;
  const chiEstrae = tutti
    ? game?.players?.find((p) => p.id === turno?.playerId)?.name ?? "il sistema, in automatico"
    : creatorName;
  const attesaEstrazione = tutti ? attesaTurno : drawCooldown;

  // The player who is choosing the jolly card now (the server holds the draws meanwhile)
  const pausa = game?.status === "playing" ? game.jollyInCorso ?? null : null;
  const pausaDi = pausa?.playerId;
  const pausaScadenza = pausa?.scadenza;
  const pausaTipo = pausa?.tipo;
  const pausaMia = Boolean(pausa) && pausaDi === playerId;
  // The pause of the creator (not the one of the Jolly): the game is stopped until he takes it up
  const pausaCreatore = game?.status === "playing" ? game.pausa ?? null : null;
  const nomeCreatore = game?.players?.find((p) => p.id === pausaCreatore?.di)?.name ?? game?.players?.[0]?.name ?? "";
  const puoPausare = isCreator && game?.status === "playing" && !pausaCreatore && !pausa;
  const durataJolly = game?.settings?.jollyHoldSeconds;

  // Handle draw cooldown timer: it stands still while the creator has the game paused (the server keeps the wait)
  useEffect(() => {
    if (drawCooldown > 0 && !pausaCreatore) {
      const timer = setTimeout(() => {
        dispatch(decrementDrawCooldown());
      }, 1000);
      return () => clearTimeout(timer);
    }
  }, [drawCooldown, pausaCreatore, dispatch]);

  // The pause ends by itself: the server lets the draws go on, and so does the screen
  useEffect(() => {
    if (!pausaScadenza) return undefined;
    // The pause is the moment the server sent, and never longer than the time to choose of the game
    const restante = Math.max(pausaScadenza - Date.now(), 0);
    const ms = durataJolly === undefined ? restante : Math.min(restante, durataJolly * 1000);
    const timer = setTimeout(() => {
      // The pause first, then the mode: the mode is never restored from a pause that has ended
      dispatch(clearJollyInCorso(pausaDi));
      if (pausaDi === playerId) {
        dispatch(setJollyMode(null));
        setJollyCarta(null);
        dispatch(addToast({
          message: "Tempo scaduto: le estrazioni sono ripartite. Puoi dichiarare di nuovo il Jolly.",
          type: "warning",
          duration: 6000,
        }));
      }
    }, ms);
    return () => clearTimeout(timer);
  }, [pausaScadenza, pausaDi, playerId, durataJolly, dispatch]);

  // After a reload the player's own pause is still running: the mode comes back with it
  useEffect(() => {
    if (pausaMia && pausaTipo && !jollyMode) {
      dispatch(setJollyMode(pausaTipo));
    }
  }, [pausaMia, pausaTipo, jollyMode, dispatch]);

  // The places of a collection the player has just won stay lit for a few seconds
  useEffect(() => {
    if (!vittoriaRecente) return undefined;
    const timer = setTimeout(() => dispatch(clearVittoriaRecente()), SECONDI_LUCI);
    return () => clearTimeout(timer);
  }, [vittoriaRecente, dispatch]);

  // What the jolly could do now: how many cards for each collection, and which ones for the chosen one
  const jollyAttivabile = Boolean(currentPlayer) && !currentPlayer.jollyUsato && game?.status === "playing";
  const jollyPossibili = useMemo(() => {
    if (!jollyAttivabile) return null;
    return Object.fromEntries(
      TIPI.map((tipo) => [tipo, carteConJolly(currentPlayer.cartella, currentPlayer.coperte, tipo).length])
    );
  }, [jollyAttivabile, currentPlayer]);
  const carteJolly = useMemo(
    () => (jollyAttivabile && jollyMode ? carteConJolly(currentPlayer.cartella, currentPlayer.coperte, jollyMode) : []),
    [jollyAttivabile, jollyMode, currentPlayer]
  );

  const chiudiGuida = () => {
    setGuidaChiusa(true);
    try {
      window.localStorage.setItem(CHIAVE_GUIDA, "1");
    } catch {
      // The guide only stays closed until the page is reloaded
    }
  };

  // Leaving the mode forgets the card that was chosen
  const lasciaModalita = () => {
    dispatch(setJollyMode(null));
    setJollyCarta(null);
  };

  // Giving the jolly up also tells the server, so the draws can go on at once
  const esciDaJolly = () => {
    dispatch(clearJollyInCorso(playerId));
    lasciaModalita();
    // A failure changes nothing: the pause runs out by itself in a few seconds
    dispatch(releaseJolly({ gameId }));
  };

  const scrollToGrid = () => {
    const reduceMotion =
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)")?.matches;
    gridRef.current?.scrollIntoView?.({ behavior: reduceMotion ? "auto" : "smooth", block: "start" });
  };

  // The actions that need the server say so, instead of failing without a word
  const avvisaOffline = () => {
    dispatch(addToast({ message: "Sei offline: aspetta di ricollegarti", type: "warning" }));
  };

  const handleEstraiCarta = async () => {
    if (offline) {
      avvisaOffline();
      return;
    }
    if (attesaEstrazione > 0) {
      dispatch(addToast({
        message: `Attendi ${attesaEstrazione} secondi prima di estrarre un'altra carta`,
        type: "warning",
      }));
      return;
    }

    try {
      await dispatch(drawCard({ gameId })).unwrap();
    } catch (error) {
      dispatch(addToast({ message: error || "Errore estrazione carta", type: "error" }));
    }
  };

  // The creator pauses the game, or takes it up: the server says it to everybody, the screen waits for its answer
  const handlePausa = async () => {
    // Offline the button is off: there is nothing to check here
    try {
      await dispatch(pausaPartita({ gameId })).unwrap();
    } catch (error) {
      dispatch(addToast({ message: error || "Non riesco a mettere in pausa la partita", type: "error" }));
    }
  };

  const handleRiprendi = async () => {
    try {
      await dispatch(riprendiPartita({ gameId })).unwrap();
    } catch (error) {
      dispatch(addToast({ message: error || "Non riesco a riprendere la partita", type: "error" }));
    }
  };

  const handleAttivaModalitaJolly = (tipo) => {
    if (offline) {
      avvisaOffline();
      return;
    }
    if (currentPlayer?.jollyUsato) {
      dispatch(addToast({ message: "Jolly già usato!", type: "warning" }));
      return;
    }

    if (game?.collezioni[tipo]?.vinto) {
      dispatch(addToast({ message: "Questa collezione è già stata ottenuta!", type: "warning" }));
      return;
    }

    if (pausa && !pausaMia) {
      dispatch(addToast({ message: `${pausa.name} sta scegliendo il Jolly: aspetta qualche secondo`, type: "warning" }));
      return;
    }

    dispatch(setJollyMode(tipo));
    setJollyCarta(null);
    scrollToGrid();

    // The mode opens at once; the server pauses the draws, and if it refuses the mode closes
    if (!pausaMia) {
      dispatch(declareJolly({ gameId, tipo }))
        .unwrap()
        .catch((error) => {
          lasciaModalita();
          dispatch(addToast({ message: error || "Non riesco a dichiarare il Jolly", type: "error", duration: 6000 }));
        });
    }
  };

  // Step one: the player taps a card, the bar asks for the confirmation
  const handleSceglieCartaJolly = (row, col) => {
    if (currentPlayer?.jollyUsato) {
      dispatch(addToast({ message: "Jolly già usato!", type: "warning" }));
      return;
    }

    if (!jollyMode) {
      dispatch(addToast({ message: "Seleziona prima per quale collezione vuoi usare il Jolly!", type: "warning" }));
      return;
    }

    setJollyCarta({ row, col });
  };

  // Step two: the player confirms, the jolly is used
  const handleConfermaJolly = async () => {
    if (!jollyCarta) {
      return;
    }
    if (offline) {
      avvisaOffline();
      return;
    }

    const { row, col } = jollyCarta;
    try {
      const result = await dispatch(playJolly({ gameId, row, col, tipo: jollyMode })).unwrap();
      dispatch(addToast({
        message: `Jolly usato: ora hai ${result.convertedTo.valore} di ${result.convertedTo.seme}`,
        type: "success",
      }));
      lasciaModalita();
    } catch (error) {
      // The mode stays on: the player can try with another card
      dispatch(addToast({ message: error || "Errore uso jolly", type: "error", duration: 6000 }));
      setJollyCarta(null);
    }
  };

  // Leaving a game in progress costs the entry fee: it is asked in a dialog that names it
  // What leaving costs, in numbers: the entry fee of this game (already paid when it started) is lost; the balance
  // that the player has now (what is left after the fee, with the prizes obtained) is saved. A credit is said in the
  // singular when it is one.
  const quota = game?.requiredCredits;
  const saldo = currentPlayer?.gettoni ?? 0;
  const persi = typeof quota === "number"
    ? `perdi ${quota === 1 ? "il credito" : `i ${quota} crediti`} che hai pagato per partecipare`
    : "perdi i crediti che hai pagato per partecipare";
  const restano = saldo > 0
    ? saldo === 1
      ? "Il tuo credito resta tuo: viene salvato."
      : `I tuoi ${saldo} crediti restano tuoi: vengono salvati.`
    : "Non ti restano crediti da salvare.";

  // The collections already obtained stay in the statistics even if the player does not finish the game (the screens
  // say "ottenuta", never words of winning: docs/CREDITI_DI_GIOCO.md)
  const ottenute = currentPlayer?.collezioni?.length ?? 0;
  const collezioniRestano = ottenute === 1
    ? "La collezione che hai già ottenuto resta nelle tue statistiche."
    : `Le ${ottenute} collezioni che hai già ottenuto restano nelle tue statistiche.`;

  // With two players left, the one who leaves ends the game: the other takes the prizes nobody has won
  const inDue = (game?.players?.length ?? 0) === 2;

  const handleTornaAllaHall = () => {
    if (game && game.status === "playing") {
      setConfermaUscita(true);
      return;
    }

    esciDallaPartita();
  };

  const esciDallaPartita = async () => {
    setConfermaUscita(false);

    try {
      await dispatch(leaveGame({ gameId })).unwrap();
      await dispatch(fetchPlayer(playerId));
      dispatch(clearGame());
      dispatch(setScreen("hall"));
    } catch (error) {
      console.error("Errore uscita partita:", error);
      dispatch(setScreen("hall"));
    }
  };

  // Just entered: the game is being read (it shows nothing of the one before)
  if (!currentPlayer || !game) {
    return (
      <div className="flex min-h-screen items-center justify-center tavolo">
        <div className="titolo text-xl text-testo">Caricamento...</div>
      </div>
    );
  }

  const cartaScelta = jollyMode && jollyCarta ? currentPlayer.cartella[jollyCarta.row]?.[jollyCarta.col] : null;
  const conversione = jollyCarta
    ? carteJolly.find((x) => x.row === jollyCarta.row && x.col === jollyCarta.col)?.conversione ?? null
    : null;
  const luci = vittoriaRecente ? celleVincenti(currentPlayer.cartella, currentPlayer.coperte, vittoriaRecente.tipo) : [];

  const azione = (variant) => (
    <BarraAzione
      variant={variant}
      puoEstrarre={puoEstrarre}
      chiEstrae={chiEstrae}
      espulso={espulso}
      turno={turno ? { scadenza: turno.ricevutoA + turno.scadenzaIn, sospeso: turno.sospeso, restanteMs: turno.scadenzaIn } : null}
      status={game?.status}
      offline={offline}
      drawCooldown={attesaEstrazione}
      attesaTotale={game?.settings?.drawCooldownSeconds}
      durataJolly={durataJolly}
      jollyMode={isGameFinished ? null : jollyMode}
      jollyPending={cartaScelta ? { valore: cartaScelta.valore, seme: cartaScelta.seme } : null}
      jollyConversione={conversione}
      jollyScelte={carteJolly.length}
      pausa={pausa ? { nome: pausa.name, scadenza: pausa.scadenza, mia: pausaMia } : null}
      inPausa={pausaCreatore ? { nome: nomeCreatore, mia: pausaCreatore.di === playerId } : null}
      puoPausare={puoPausare}
      onPausa={handlePausa}
      onRiprendi={handleRiprendi}
      onDraw={handleEstraiCarta}
      onCancelJolly={esciDaJolly}
      onConfirmJolly={handleConfermaJolly}
      onChangeJollyCard={() => setJollyCarta(null)}
      onLeave={handleTornaAllaHall}
      rigioca={puoRigiocare(game, playerId) ? <RigiocaPulsante game={game} /> : null}
    />
  );

  return (
    <div
      className="min-h-[100dvh] tavolo pb-32 lg:pb-6"
      style={ultimaCartaEstratta ? { "--tinta": TINTE[ultimaCartaEstratta.seme] } : undefined}
    >
      {/* The lesson of the tutorial has no scene of the drawn card: it would cover the sheet it is talking about */}
      <RivelazioneCarta carta={demo ? null : ultimaCartaEstratta} />
      {vittoriaRecente && <Coriandoli id={vittoriaRecente.tipo} />}
      {/* The header stays on top: the last card, the prize pool, the credits, the way out */}
      <header className="sticky top-[var(--banda-h,0px)] z-30 border-b border-linea-forte bg-notte-800/95 shadow-lg">
        <div className="mx-auto flex max-w-7xl items-center gap-2 px-2.5 py-1 min-[360px]:gap-3 min-[360px]:px-3 max-[259px]:flex-wrap">
          <div className="flex min-w-0 flex-1 items-center gap-2 max-[259px]:basis-full">
            {/* The deck as a pile that gets thinner, and the card drawn lying next to it, a little tilted, with its shadow */}
            <Mazzo rimaste={game?.carteRimaste ?? 0} />
            {ultimaCartaEstratta ? (
              <span data-carta-uscita className="shrink-0 -rotate-3 drop-shadow-[0_4px_5px_rgba(0,0,0,0.65)]">
                <CartaNapoletana
                  key={`${ultimaCartaEstratta.seme}-${ultimaCartaEstratta.valore}`}
                  valore={ultimaCartaEstratta.valore}
                  seme={ultimaCartaEstratta.seme}
                  className="h-11 w-auto animate-estrai rounded-[3px] border border-linea-forte"
                />
              </span>
            ) : null}
            <div className="min-w-0">
              {/* The card on one line: the header is 53 px, not 76 */}
              {ultimaCartaEstratta ? (
                <p className="titolo truncate text-[17px] leading-tight text-testo" aria-live="polite">
                  {ultimaCartaEstratta.valore}{" "}
                  <span className="font-sans text-[13px] font-bold text-testo-2">
                    di {ultimaCartaEstratta.seme}
                  </span>
                </p>
              ) : (
                <p className="truncate text-sm font-bold leading-tight text-testo-2">Nessuna carta</p>
              )}
              {/* The number is on the pile; the words are for who reads the screen, and the header stays on one line */}
              <p className="sr-only">
                <span>Ultima carta. </span>
                {game?.carteRimaste ?? 0} carte rimaste
              </p>
            </div>
          </div>

          {/* The pot and the credits side by side, with short words on the screen and the full names for who reads it */}
          <dl className="flex shrink-0 gap-2 text-right min-[360px]:gap-3">
            <div>
              <dt className="text-[11px] leading-none text-testo-2">
                <span className="sr-only">Crediti in palio</span>
                <span aria-hidden="true">In palio</span>
              </dt>
              <dd className="titolo flex items-center justify-end gap-1 text-base leading-tight text-testo">
                <PilaCrediti crediti={inPalio} />
                {inPalio}
              </dd>
            </div>
            <div>
              <dt className="text-[11px] leading-none text-testo-2">
                <span className="sr-only">I tuoi crediti</span>
                <span aria-hidden="true">Tuoi</span>
              </dt>
              <dd
                key={currentPlayer.gettoni}
                className="titolo flex animate-conta items-center justify-end gap-1 text-base leading-tight text-testo"
              >
                <PilaCrediti crediti={currentPlayer.gettoni} />
                {currentPlayer.gettoni}
              </dd>
            </div>
          </dl>

          <button
            type="button"
            onClick={handleTornaAllaHall}
            aria-label="Lascia la partita"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-linea-forte bg-notte-700 text-testo transition hover:bg-notte-600"
          >
            <DoorOpen size={22} aria-hidden="true" />
          </button>
        </div>
      </header>

      <div className="mx-auto grid max-w-7xl grid-cols-1 gap-3 p-2 lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)] lg:gap-4 lg:p-6">
        {/* The app found by itself that the events are late: "Segnala" sends the details to the support (not in the lesson of the tutorial) */}
        {!demo && <SegnalazioneRitardo />}

        {/* The creator has paused the game: everybody reads it, and what stands still */}
        {pausaCreatore && !isGameFinished && (
          <div
            data-testid="partita-in-pausa"
            role="status"
            className="flex items-start gap-3 rounded-xl border-2 border-linea-forte bg-notte-700 p-3 text-testo lg:col-span-2"
          >
            <Pause size={20} aria-hidden="true" className="mt-0.5 shrink-0 text-testo" />
            <p className="min-w-0 text-sm [text-wrap:pretty]">
              <strong className="titolo block text-base">Partita in pausa</strong>
              {pausaCreatore.di === playerId
                ? "Hai fermato la partita: non escono carte e il tempo dei turni è fermo. Riprendi quando sei pronto."
                : `${nomeCreatore} ha fermato la partita: non escono carte e il tempo dei turni è fermo. Riparte quando la riprende.`}
            </p>
          </div>
        )}
        {/* How near the player is to each collection, with the Jolly to hand: no scrolling down to the collections */}
        {!isGameFinished && (
          <div className="lg:col-span-2">
            <AUnPasso
              game={game}
              currentPlayer={currentPlayer}
              servonoPerTipo={servonoPerTipo}
              jollyPossibili={jollyPossibili}
              jollyBloccatoDa={pausaCreatore ? nomeCreatore : pausa && !pausaMia ? pausa.name : null}
              offline={offline}
              isGameFinished={isGameFinished}
              onJollyMode={handleAttivaModalitaJolly}
            />
          </div>
        )}
        {!guidaChiusa && game?.status === "playing" && !(currentPlayer.collezioni?.length > 0) && (
          <div className="lg:col-span-2">
            <GuidaPrimaPartita onClose={chiudiGuida} />
          </div>
        )}

        {/* The player's sheet, laid out like a tombola sheet */}
        {/* The end of the game has a card of its own on top: the title, what the player got and, on wide screens, the buttons
            (on a phone they are in the bar at the bottom, within reach of the thumb) */}
        {isGameFinished && (
          <section aria-labelledby="fine-partita" className="superficie space-y-3 p-4 lg:col-span-2 lg:p-6">
            <h2 id="fine-partita" className="titolo text-xl text-testo lg:text-2xl">Partita terminata</h2>
            <RiepilogoFine game={game} />
            <div className="hidden max-w-md lg:block">{azione("panel")}</div>
          </section>
        )}

        <section ref={gridRef} className="superficie scroll-mt-20 p-2 max-[359px]:p-1.5 lg:sticky lg:top-24 lg:row-span-3 lg:self-start lg:p-2.5">
          {/* The title is for who reads the screen on a phone (it takes no room); on a wide screen it is seen */}
          <h2 className="titolo sr-only text-lg text-testo lg:not-sr-only lg:mb-1 lg:px-1">La tua cartella</h2>

          {/* Under 320 px the sheet is wider than the screen: it scrolls in its own box, not the page */}
          <div className="max-[319px]:overflow-x-auto">
            <Cartella
              cartella={currentPlayer.cartella}
              coperte={currentPlayer.coperte}
              estratte={game?.carteEstratte ?? []}
              jollyPos={currentPlayer.jollyPos}
              jollyMode={isGameFinished ? null : jollyMode}
              jollyUsato={currentPlayer.jollyUsato}
              selected={jollyCarta}
              possibili={jollyMode ? carteJolly : null}
              destinazione={conversione}
              evidenziate={luci}
              servono={tessereConNomi(servonoPerTipo)}
              onCardClick={handleSceglieCartaJolly}
            />
          </div>

          {/* The legend and the sound button on one row: the button is 44 px and does not push the legend down */}
          <div className="mt-2 flex items-start justify-between gap-2 px-1">
            <p className="text-[13px] leading-snug text-testo-2">
              Posto vuoto: carta che non hai. Puntino: carta già uscita.
            </p>
            {game?.soundsEnabled !== false && <PulsanteSuoni className="-my-2 shrink-0" />}
          </div>

          {!isGameFinished && (
            <div data-testid="azione-pannello" className="mt-3 hidden lg:block">
              {azione("panel")}
            </div>
          )}
        </section>

        <div className="lg:col-start-2">
          <CollezioniPanel game={game} currentPlayer={currentPlayer} isGameFinished={isGameFinished} />
        </div>

        <div className="lg:col-start-2">
          <StoricoCarte estratte={game?.carteEstratte ?? []} />
        </div>

        <div className="lg:col-start-2">
          <PlayersList game={game} currentPlayerId={playerId} />
        </div>
      </div>

      <Modal
        isOpen={confermaUscita}
        title="Uscire dalla partita?"
        onClose={() => setConfermaUscita(false)}
      >
        <p className="text-testo">
          La partita è ancora in corso. Se esci ora {persi} e non potrai rientrare.
        </p>
        <p className="mt-2 text-testo-2">{restano}</p>
        {ottenute > 0 && <p className="mt-2 text-testo-2">{collezioniRestano}</p>}
        {inDue && (
          <p className="mt-2 text-testo">
            Siete rimasti in due: se esci, la partita finisce e l&apos;altro giocatore ottiene tutti i premi non ancora assegnati.
          </p>
        )}
        <div className="mt-4 flex flex-col gap-2 sm:flex-row-reverse">
          <Button variant="danger" onClick={esciDallaPartita} className="flex-1">
            Esci dalla partita
          </Button>
          <Button variant="outline" onClick={() => setConfermaUscita(false)} className="flex-1">
            Resta in partita
          </Button>
        </div>
      </Modal>

      {/* Main action, fixed at the bottom of a phone screen */}
      <div
        data-testid="barra-azione"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-linea-forte bg-notte-800 px-3 py-3 shadow-[0_-6px_16px_rgba(5,8,30,0.45)] lg:hidden"
      >
        <div className="mx-auto max-w-md">{azione("bar")}</div>
      </div>
    </div>
  );
}

GameScreen.propTypes = { demo: PropTypes.bool };

export default GameScreen;
