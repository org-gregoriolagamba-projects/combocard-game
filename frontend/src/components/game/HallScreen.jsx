/**
 * HallScreen Component
 * 
 * Main hall where players can view lobbies, take credits, and create/join games.
 */

import React, { useState, useEffect, useRef } from "react";
import { useDispatch, useSelector } from "react-redux";
import { DoorOpen, Download, GraduationCap, History, Plus, Share2, ShieldCheck } from "lucide-react";
import { takeCredits, logout, segnaTutorialVisto } from "../../store/slices/playerSlice";
import { fetchLobby, createGame, joinGame, joinGameByCode } from "../../store/slices/gameSlice";
import { fetchInviti } from "../../store/slices/rigiocaSlice";
import { fetchSettings } from "../../store/slices/settingsSlice";
import { setScreen, addToast } from "../../store/slices/uiSlice";
import { useEntraInPartita } from "../../hooks/useEntraInPartita";
import { NOMI_RITMO, descrizioneRitmo } from "../../utils/ritmo.utils";
import { condividi } from "../../utils/condividi.utils";
import { linkApp, testoInvitoApp } from "../../utils/codicePartita";
import { Modal, Button, Input, Footer, Disclosure } from "../common";
import InfoDialog from "../common/InfoDialog";
import { useInstallaApp } from "../../hooks/useInstallaApp";
import PilaCrediti from "./PilaCrediti";
import DeleteAccountDialog from "./DeleteAccountDialog";
import EmailBanner from "./EmailBanner";
import InvitiRigioca from "./InvitiRigioca";
import VerificaEmailDialog from "./VerificaEmailDialog";
import RegoleLink from "./RegoleLink";
import { Tutorial } from "../tutorial";
import { daMostrare } from "../../utils/tutorial.utils";
import CambiaEmailDialog from "./CambiaEmailDialog";
import { cancellaCodiceInvito, formattaCodice, leggiCodiceInvito } from "../../utils/codicePartita";

// The number typed in a field, NaN when it is empty or is not a whole number
const numero = (testo) => (/^\d+$/.test(testo) ? parseInt(testo, 10) : NaN);

// The fee a new game starts from: the one of the server, or what the player has if it is less, never below the minimum
const creditiIniziali = (settings, limits, playerCredits) =>
  String(Math.max(limits.requiredCredits.min, Math.min(settings.requiredCredits, playerCredits)));

// After how many seconds without a refresh the list of the games says it is old (it is refreshed every three)
const SECONDI_ELENCO_VECCHIO = 10;

function HallScreen() {
  const dispatch = useDispatch();
  const { id: playerId, name: playerName, credits: playerCredits, role } = useSelector((state) => state.player);
  const { lobbies, lobbyAggiornataIl } = useSelector((state) => state.game);
  // A clock for the age of the list: a list that is no longer refreshed does not change the state, so nothing else would redraw it
  const [ora, setOra] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setOra(Date.now()), 2000);
    return () => clearInterval(timer);
  }, []);
  const secondiVecchio = lobbyAggiornataIl ? Math.floor((ora - lobbyAggiornataIl) / 1000) : 0;
  // The limits of a game are the ones of the server: nothing is invented while they are not there
  const { values: settings, limits, ritmi, status: settingsStatus, error: settingsError } = useSelector((state) => state.settings);
  
  // Local state
  const [showCassa, setShowCassa] = useState(false);
  // The three numeric fields keep the text as typed: a number made of it would turn an empty field
  // into 0, and the field could never be cleared to type a new value
  const [creditiTesto, setCreditiTesto] = useState("");
  const creditiDaPrendere = numero(creditiTesto) || 0;
  const [showCreaPartita, setShowCreaPartita] = useState(false);
  // The fee and the players of a new game start from the settings of the server, as soon as they are there
  const [creditiRichiestiTesto, setCreditiRichiestiTesto] = useState("");
  const creditiRichiesti = numero(creditiRichiestiTesto);
  const [isPrivate, setIsPrivate] = useState(false);
  const [soundsEnabled, setSoundsEnabled] = useState(true);
  // Who draws the cards: every player in turn (default) or only the creator, as in the classic game
  const [estrazione, setEstrazione] = useState("tutti");
  // How fast the game goes: tranquillo, normale (the usual one) or veloce
  const [ritmo, setRitmo] = useState("normale");
  const [maxPlayersTesto, setMaxPlayersTesto] = useState("");
  // A field the user has written in is not given a new starting value when the settings change
  const toccati = useRef({ crediti: false, giocatori: false });
  const maxPlayers = numero(maxPlayersTesto);
  // A code that came with a link (?codice=) opens the dialog already filled: it is read here, and forgotten right after
  // (the effect below), so that the dialog opens once
  const [invito] = useState(leggiCodiceInvito);
  useEffect(() => {
    cancellaCodiceInvito();
  }, []);
  const [showJoinPrivate, setShowJoinPrivate] = useState(Boolean(invito));
  const [privateGameCode, setPrivateGameCode] = useState(formattaCodice(invito ?? ""));
  const [createErrors, setCreateErrors] = useState({});
  const [privateError, setPrivateError] = useState(null);
  const [showDelete, setShowDelete] = useState(false);
  const [confermaEsci, setConfermaEsci] = useState(false);
  // The tutorial: by itself at the first access of a player who never saw it (the server says so, also for the ones registered
  // before it existed), once in a visit; and when the player asks for it, without changing what the server remembers
  const tutorialVistoIl = useSelector((state) => state.player.tutorialVistoIl);
  const [tutorial, setTutorial] = useState(null);
  // "Installa": the dialog where the app is installed. The link is there only where there is something to install.
  const { modo: modoInstallazione } = useInstallaApp();
  const [infoAperto, setInfoAperto] = useState(false);

  // The invitation to download the app: the sheet of the phone, or the text and the link copied. Closing the sheet is not an error.
  const invitaAmici = async () => {
    const esito = await condividi({ titolo: "ComboCard", testo: testoInvitoApp(), url: linkApp(window.location.origin) });
    if (esito === "copiato") {
      dispatch(addToast({ message: "Invito copiato: incollalo dove vuoi", type: "success" }));
    } else if (esito === "non-copiato") {
      dispatch(addToast({ message: "Non riesco a copiare: manda agli amici l'indirizzo del sito", type: "error" }));
    }
  };
  const tutorialProposto = useRef(false);
  useEffect(() => {
    if (!tutorialProposto.current && daMostrare(tutorialVistoIl)) {
      tutorialProposto.current = true;
      setTutorial("automatico");
    }
  }, [tutorialVistoIl]);
  const chiudiTutorial = () => {
    // Seen, finished or skipped: the server remembers it (a failure is silent, and it will be offered again at the next access)
    if (tutorial === "automatico") {
      dispatch(segnaTutorialVisto(playerId));
    }
    setTutorial(null);
  };
  // The dialog of the e-mail that is open: 'verify', 'change' or none
  const [emailDialog, setEmailDialog] = useState(null);
  const hasEmail = useSelector((state) => Boolean(state.player.email));
  const inFlight = useRef(false);
  // Joins a game and opens its lobby; resolves to an error message, or null when it worked (the hall, the invitations
  // to play again and the end screen all enter a game this way)
  const entraInPartita = useEntraInPartita();

  // The invitations to play again that the player has (those that arrive later come by event)
  useEffect(() => {
    dispatch(fetchInviti());
  }, [dispatch]);

  // The settings are read when the hall opens, and again when the form opens (an admin may have changed them)
  useEffect(() => {
    dispatch(fetchSettings());
  }, [dispatch]);

  useEffect(() => {
    if (!showCreaPartita || !settings || !limits) {
      return;
    }
    if (!toccati.current.crediti) {
      setCreditiRichiestiTesto(creditiIniziali(settings, limits, playerCredits));
    }
    if (!toccati.current.giocatori) {
      setMaxPlayersTesto(String(settings.maxPlayers));
    }
  }, [showCreaPartita, settings, limits, playerCredits]);

  const handleApriCreaPartita = () => {
    toccati.current = { crediti: false, giocatori: false };
    setCreateErrors({});
    dispatch(fetchSettings());
    setShowCreaPartita(true);
  };

  // Load lobbies on mount and periodically
  useEffect(() => {
    dispatch(fetchLobby());
    const interval = setInterval(() => {
      dispatch(fetchLobby());
    }, 3000);
    return () => clearInterval(interval);
  }, [dispatch]);

  const handleEsci = async () => {
    // The game and the screen are cleared by the slices on logout (the same for every screen that has an exit)
    await dispatch(logout());
  };

  const handleApriCassa = () => {
    setCreditiTesto("");
    setShowCassa(true);
  };

  // A double tap must not add the credits twice: the ref answers at once, the state would not
  const handlePrendiCrediti = async () => {
    if (creditiDaPrendere <= 0 || creditiDaPrendere > 10000 || inFlight.current) {
      return;
    }

    inFlight.current = true;
    try {
      await dispatch(takeCredits({ playerId, amount: creditiDaPrendere })).unwrap();
      dispatch(addToast({ message: `Aggiunti ${creditiDaPrendere} crediti!`, type: "success" }));
      setShowCassa(false);
    } catch (error) {
      dispatch(addToast({ message: error || "Non sono riuscito ad aggiungere i crediti", type: "error" }));
    } finally {
      inFlight.current = false;
    }
  };

  // Each problem is shown in its field, once
  const validaCreaPartita = () => {
    const errors = {};

    if (!settings || !limits) {
      return { settings: "I parametri di gioco non sono ancora disponibili" };
    }

    const { min: creditiMin, max: creditiMax } = limits.requiredCredits;
    if (Number.isNaN(creditiRichiesti)) {
      errors.creditiRichiesti = "Scrivi quanti crediti servono per entrare";
    } else if (creditiRichiesti < creditiMin || creditiRichiesti > creditiMax) {
      errors.creditiRichiesti = `Da ${creditiMin} a ${creditiMax} crediti`;
    } else if (playerCredits < creditiRichiesti) {
      errors.creditiRichiesti = `Hai ${playerCredits} crediti: aggiungine con «Prendi crediti» o chiedi meno crediti`;
    }

    if (Number.isNaN(maxPlayers) || maxPlayers < settings.minPlayers || maxPlayers > settings.maxPlayers) {
      errors.maxPlayers = `Da ${settings.minPlayers} a ${settings.maxPlayers} giocatori`;
    }

    return errors;
  };

  const handleCreaPartita = async () => {
    const errors = validaCreaPartita();
    setCreateErrors(errors);
    if (Object.keys(errors).length > 0 || inFlight.current) {
      return;
    }

    inFlight.current = true;
    try {
      const result = await dispatch(createGame({
        requiredCredits: creditiRichiesti,
        isPrivate,
        maxPlayers,
        soundsEnabled,
        estrazione,
        // Without the rhythms from the server there is no such choice, and the server gives its usual one
        ritmo: ritmi ? ritmo : undefined,
      })).unwrap();

      setShowCreaPartita(false);
      setIsPrivate(false);
      setSoundsEnabled(true);
      setEstrazione("tutti");
      setRitmo("normale");

      // Automatically join the created game
      await handleUniscitiPartita(result.gameId);
    } catch (error) {
      dispatch(addToast({ message: error || "Non sono riuscito a creare la partita", type: "error" }));
    } finally {
      inFlight.current = false;
    }
  };


  const handleUniscitiPartita = async (targetGameId) => {
    const lobby = lobbies.find((l) => l.id === targetGameId);

    if (lobby && playerCredits < lobby.requiredCredits) {
      dispatch(addToast({
        message: `Servono ${lobby.requiredCredits} crediti per unirsi a questa partita!`,
        type: "error"
      }));
      return;
    }

    const errore = await entraInPartita(() => dispatch(joinGame({ gameId: targetGameId })).unwrap().then(() => ({ gameId: targetGameId })));
    if (errore) {
      dispatch(addToast({ message: errore, type: "error" }));
    }
  };

  // A wrong code stays in the dialog, in its field, with what was typed
  const handleUniscitiPrivata = async () => {
    // What was typed is put in its format now (while typing the field is left alone: see the field)
    const codice = formattaCodice(privateGameCode);
    setPrivateGameCode(codice);
    if (!codice) {
      setPrivateError("Inserisci il codice della partita");
      return;
    }

    const errore = await entraInPartita(() => dispatch(joinGameByCode({ code: codice })).unwrap());
    if (errore) {
      setPrivateError(errore);
      return;
    }

    setShowJoinPrivate(false);
    setPrivateGameCode("");
  };

  return (
    <div className="min-h-[100dvh] tavolo p-4">
      <div className="mx-auto max-w-3xl space-y-4">
        <EmailBanner onOpen={setEmailDialog} />
        <InvitiRigioca />
        {/* Header and the two ways into a game */}
        <section className="superficie p-4 sm:p-6">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h1 className="titolo flex items-center gap-2 text-2xl text-testo sm:text-3xl">
                Hall
              </h1>
              <p className="break-words text-testo-2">Benvenuto, {playerName}!</p>
            </div>
            <div className="flex shrink-0 gap-2">
              {/* The invitation to download the app: only an icon, so the hall does not change */}
              <button
                type="button"
                onClick={invitaAmici}
                aria-label="Invita gli amici a scaricare l'app"
                title="Invita gli amici a scaricare l'app"
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-linea-forte bg-notte-700 text-testo transition hover:bg-notte-600"
              >
                <Share2 size={22} aria-hidden="true" />
              </button>
              {/* The same door as the exit from a game: it asks before leaving */}
              <button
                type="button"
                onClick={() => setConfermaEsci(true)}
                aria-label="Esci dall'account"
                title="Esci dall'account"
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-linea-forte bg-notte-700 text-testo transition hover:bg-notte-600"
              >
                <DoorOpen size={22} aria-hidden="true" />
              </button>
            </div>
          </div>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t-2 border-linea pt-3">
            <div className="flex flex-wrap items-center gap-3">
              <div className="sm:text-right">
                <p className="text-sm text-testo-2">I tuoi crediti</p>
                <p className="titolo flex items-center gap-2 text-2xl text-testo sm:text-3xl">
                  <PilaCrediti crediti={playerCredits} className="h-6 w-6" />
                  {playerCredits}
                </p>
              </div>
              <button
                onClick={handleApriCassa}
                className="flex min-h-[44px] max-w-full items-center gap-2 rounded-xl pezzo border-2 border-linea-forte bg-notte-700 px-5 py-3 max-[259px]:px-3 font-bold text-testo transition hover:bg-notte-600"
              >
                {/* One lentil: the button is about taking credits, not about an amount */}
                <PilaCrediti crediti={1} className="h-6 w-6" />
                Prendi crediti
              </button>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-3 border-t-2 border-linea pt-4 sm:grid-cols-2">
            <button
              onClick={handleApriCreaPartita}
              className="flex min-h-[52px] items-center justify-center gap-2 rounded-xl pezzo pezzo-oro bg-oro px-6 py-3 font-bold text-inchiostro-900 hover:bg-oro-dark"
            >
              <Plus size={22} aria-hidden="true" />
              Crea Nuova Partita
            </button>
            <button
              onClick={() => {
                setPrivateError(null);
                setShowJoinPrivate(true);
              }}
              className="min-h-[52px] rounded-xl pezzo border-2 border-linea-forte bg-notte-700 px-6 py-3 font-bold text-testo transition hover:bg-notte-600"
            >
              Unisciti a Partita Privata
            </button>
          </div>

          {/* The links of every day */}
          <div className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1">
            <button
              onClick={() => dispatch(setScreen("storico"))}
              className="flex min-h-[44px] max-w-full items-center gap-2 rounded-lg px-3 text-sm font-bold text-testo underline decoration-2 underline-offset-4 hover:text-oro"
            >
              <History size={18} aria-hidden="true" />
              Storico e statistiche
            </button>
            <RegoleLink />
            <button
              type="button"
              onClick={() => setTutorial("richiesta")}
              className="flex min-h-[44px] max-w-full items-center gap-2 rounded-lg px-3 text-sm font-bold text-testo underline decoration-2 underline-offset-4 hover:text-oro"
            >
              <GraduationCap size={18} aria-hidden="true" />
              Tutorial
            </button>
            {modoInstallazione && (
              <button
                type="button"
                onClick={() => setInfoAperto(true)}
                className="flex min-h-[44px] max-w-full items-center gap-2 rounded-lg px-3 text-sm font-bold text-testo underline decoration-2 underline-offset-4 hover:text-oro"
              >
                <Download size={18} aria-hidden="true" />
                Installa
              </button>
            )}
            {/* Only an admin sees the way in: the server refuses everybody else anyway */}
            {role === "admin" ? (
              <button
                onClick={() => dispatch(setScreen("admin"))}
                className="flex min-h-[44px] max-w-full items-center gap-2 rounded-lg px-3 text-sm font-bold text-testo underline decoration-2 underline-offset-4 hover:text-oro"
              >
                <ShieldCheck size={18} aria-hidden="true" />
                Amministrazione
              </button>
            ) : null}
          </div>

          {/* What is rare, or cannot be undone, is out of the way: closed until the player opens it */}
          <Disclosure title="Il tuo account" className="mt-2 border-t-2 border-linea pt-1">
            <div className="flex flex-col items-start">
              <button
                type="button"
                onClick={() => setEmailDialog("change")}
                className="min-h-[44px] [overflow-wrap:anywhere] rounded-lg px-3 text-left text-sm font-bold text-testo underline decoration-2 underline-offset-4"
              >
                {hasEmail ? "Cambia e-mail" : "Aggiungi e-mail"}
              </button>
              {/* Last and apart: it cannot be undone */}
              <button
                type="button"
                onClick={() => setShowDelete(true)}
                className="mt-2 min-h-[44px] [overflow-wrap:anywhere] rounded-lg px-3 text-left text-sm font-bold text-testo-2 underline decoration-2 underline-offset-4 hover:text-coppe"
              >
                Elimina il mio account
              </button>
            </div>
          </Disclosure>
        </section>

        {/* Games waiting for players */}
        <section className="superficie p-4 sm:p-6">
          <h2 className="titolo mb-3 text-xl text-testo sm:text-2xl">Partite in attesa</h2>
          {/* The list is refreshed every three seconds: if it is not, it may not be true any more */}
          {secondiVecchio >= SECONDI_ELENCO_VECCHIO && (
            <p role="status" data-testid="elenco-vecchio" className="mb-3 text-sm font-bold text-testo-2 [text-wrap:pretty]">
              Elenco non aggiornato da{" "}
              {secondiVecchio < 60
                ? `${secondiVecchio} secondi`
                : `${Math.floor(secondiVecchio / 60)} ${Math.floor(secondiVecchio / 60) === 1 ? "minuto" : "minuti"}`}
              : la connessione potrebbe essere lenta.
            </p>
          )}

          {lobbies.length === 0 ? (
            <p className="py-6 text-center text-testo-2 [text-wrap:pretty]">
              Nessuna partita in attesa. Creane una nuova!
            </p>
          ) : (
            <ul>
              {lobbies.map((lobby) => {
                const mancano = lobby.requiredCredits - playerCredits;
                return (
                  <li
                    key={lobby.id}
                    className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-t-2 border-linea py-3 first:border-t-0 first:pt-0"
                  >
                    <div className="min-w-0">
                      <p className="[overflow-wrap:anywhere] font-bold text-testo">Partita di {lobby.creatorName}</p>
                      {/* Normale is the usual one: only the others are told */}
                      {NOMI_RITMO[lobby.ritmo] && lobby.ritmo !== "normale" && (
                        <span className="mt-0.5 inline-block rounded-md border border-linea-forte px-2 py-0.5 text-xs font-bold text-testo-2">
                          Ritmo {NOMI_RITMO[lobby.ritmo].toLowerCase()}
                        </span>
                      )}
                      <p className="text-sm text-testo-2">
                        {lobby.playerCount}/{lobby.maxPlayers} giocatori · costa {lobby.requiredCredits} crediti
                        {mancano <= 0 && ` · te ne restano ${playerCredits - lobby.requiredCredits}`}
                      </p>
                      {mancano > 0 && (
                        <p className="text-sm font-bold text-coppe">Ti mancano {mancano} crediti</p>
                      )}
                    </div>
                    <button
                      onClick={() => handleUniscitiPartita(lobby.id)}
                      disabled={mancano > 0}
                      className="min-h-[44px] shrink-0 rounded-lg pezzo border-2 border-linea-forte bg-notte-700 px-4 py-2 max-[259px]:px-2 font-bold text-testo transition hover:bg-notte-600 disabled:cursor-not-allowed disabled:border-transparent disabled:text-testo-3 disabled:bg-notte-600"
                    >
                      Unisciti
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <Footer />
      </div>

      {/* Cash Register Modal */}
      <Modal
        isOpen={showCassa}
        onClose={() => setShowCassa(false)}
        title="Prendi crediti di gioco"
      >
        <div className="space-y-4">
          <p className="text-sm text-testo">
            Sono crediti di gioco: non hanno valore reale e non serve nessun pagamento.
          </p>
          <Input
            label="Quanti crediti vuoi?"
            type="number"
            inputMode="numeric"
            value={creditiTesto}
            onChange={(e) => setCreditiTesto(numero(e.target.value) > 10000 ? "10000" : e.target.value)}
            min="0"
            max="10000"
          />
          <div className="grid grid-cols-4 gap-2" role="group" aria-label="Importi rapidi">
            {[10, 50, 100, 500].map((amount) => (
              <button
                key={amount}
                type="button"
                onClick={() => setCreditiTesto(String(Math.min(10000, creditiDaPrendere + amount)))}
                className="min-h-[44px] rounded-lg pezzo border-2 border-linea-forte bg-notte-700 py-2 text-sm font-bold text-testo transition hover:bg-notte-600"
              >
                +{amount}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => setCreditiTesto("")}
            className="min-h-[44px] w-full rounded-lg py-2 text-sm font-bold text-testo-2 underline decoration-2 underline-offset-4 transition hover:text-testo"
          >
            Azzera
          </button>
          <Button
            onClick={handlePrendiCrediti}
            disabled={creditiDaPrendere <= 0}
            className="w-full"
          >
            {creditiDaPrendere > 0 ? `Aggiungi ${creditiDaPrendere} crediti` : "Scegli un importo"}
          </Button>
        </div>
      </Modal>

      {/* Create Game Modal */}
      <Modal
        isOpen={showCreaPartita}
        onClose={() => setShowCreaPartita(false)}
        title="Crea nuova partita"
      >
        <div className="space-y-4">
          {!settings && (
            <div role={settingsStatus === "error" ? "alert" : "status"} className="space-y-2 rounded-xl border border-linea-forte p-3 text-sm text-testo">
              {settingsStatus === "error" ? (
                <>
                  <p>{settingsError}</p>
                  <Button variant="secondary" size="sm" onClick={() => dispatch(fetchSettings())}>
                    Riprova
                  </Button>
                </>
              ) : (
                <p>Carico i parametri di gioco…</p>
              )}
            </div>
          )}
          {/* The first choice: how fast the game goes. The numbers are the server's, so they are never out of date */}
          {ritmi && (
            <fieldset role="radiogroup" className="space-y-1">
              <legend className="mb-1 text-testo">Ritmo del gioco</legend>
              {Object.keys(NOMI_RITMO).map((nome) => (
                <label key={nome} className="flex min-h-[44px] cursor-pointer items-start gap-2 py-1 text-testo">
                  <input
                    type="radio"
                    name="ritmo"
                    value={nome}
                    checked={ritmo === nome}
                    onChange={() => setRitmo(nome)}
                    aria-describedby={`ritmo-${nome}`}
                    className="mt-1 h-5 w-5 shrink-0"
                  />
                  <span>
                    {NOMI_RITMO[nome]}
                    <span id={`ritmo-${nome}`} className="block text-xs text-testo-2">
                      {descrizioneRitmo(ritmi[nome], { conTurni: estrazione === "tutti" })}
                    </span>
                  </span>
                </label>
              ))}
            </fieldset>
          )}
          <Input
            label="Crediti richiesti per partecipare"
            type="number"
            inputMode="numeric"
            value={creditiRichiestiTesto}
            onChange={(e) => {
              toccati.current.crediti = true;
              setCreditiRichiestiTesto(e.target.value);
              setCreateErrors((errors) => ({ ...errors, creditiRichiesti: undefined }));
            }}
            error={createErrors.creditiRichiesti}
            hint={`${limits ? `Da ${limits.requiredCredits.min} a ${limits.requiredCredits.max} crediti. ` : ""}Ogni giocatore li paga per entrare e vanno nei crediti in palio.`}
            min={limits?.requiredCredits.min}
            max={limits?.requiredCredits.max}
          />
          <Input
            label="Numero massimo giocatori"
            type="number"
            inputMode="numeric"
            value={maxPlayersTesto}
            onChange={(e) => {
              toccati.current.giocatori = true;
              setMaxPlayersTesto(e.target.value);
              setCreateErrors((errors) => ({ ...errors, maxPlayers: undefined }));
            }}
            error={createErrors.maxPlayers}
            hint={`${settings ? `Da ${settings.minPlayers} a ${settings.maxPlayers} giocatori. ` : ""}Se la partita si riempie, parte da sola.`}
            min={settings?.minPlayers}
            max={settings?.maxPlayers}
          />
          {/* The label holds the box: the whole row of 44 px is the target to tap */}
          <label className="flex min-h-[44px] cursor-pointer items-center gap-2 text-testo">
            <input
              type="checkbox"
              id="isPrivate"
              checked={isPrivate}
              onChange={(e) => setIsPrivate(e.target.checked)}
              className="h-5 w-5 shrink-0"
            />
            Partita Privata
          </label>
          <fieldset className="space-y-1">
            <legend className="mb-1 text-testo">Chi estrae le carte</legend>
            {[
              ["tutti", "A turno, tutti i giocatori", "A ogni carta il sistema sceglie chi estrae, a giro. Chi non estrae entro il tempo limite riceve un cartellino giallo, e uno rosso la seconda volta."],
              ["creatore", "Solo il creatore", "Estrae sempre chi ha creato la partita."],
            ].map(([valore, etichetta, spiegazione]) => (
              <label key={valore} className="flex min-h-[44px] cursor-pointer items-start gap-2 py-1 text-testo">
                <input
                  type="radio"
                  name="estrazione"
                  value={valore}
                  checked={estrazione === valore}
                  onChange={() => setEstrazione(valore)}
                  className="mt-1 h-5 w-5 shrink-0"
                />
                <span>
                  {etichetta}
                  <span className="block text-xs text-testo-2">{spiegazione}</span>
                </span>
              </label>
            ))}
          </fieldset>
          <label className="flex min-h-[44px] cursor-pointer items-center gap-2 text-testo">
            <input
              type="checkbox"
              id="soundsEnabled"
              checked={soundsEnabled}
              onChange={(e) => setSoundsEnabled(e.target.checked)}
              aria-describedby="soundsEnabled-hint"
              className="h-5 w-5 shrink-0"
            />
            Suoni di gioco
          </label>
          <p id="soundsEnabled-hint" className="-mt-2 text-xs text-testo-2">
            Un suono a ogni carta, collezione e Jolly. Ognuno può comunque silenziarli per sé.
          </p>
          <Button onClick={handleCreaPartita} disabled={!settings} className="w-full">
            Crea Partita
          </Button>
        </div>
      </Modal>

      {/* Join Private Game Modal */}
      <Modal
        isOpen={showJoinPrivate}
        onClose={() => setShowJoinPrivate(false)}
        title="Unisciti a una partita privata"
      >
        <div className="space-y-4">
          <Input
            label="Codice Partita"
            type="text"
            value={privateGameCode}
            // The text is NOT rewritten while it is typed: a phone keyboard that is composing loses or doubles the characters if the page
            // changes the text under it (it showed at the 3rd-4th character, where the first hyphen went in). The capitals are a style;
            // the format (capitals, hyphens) is given when the player leaves the field, pastes or confirms.
            onChange={(e) => {
              setPrivateGameCode(e.target.value);
              setPrivateError(null);
            }}
            onBlur={() => setPrivateGameCode((scritto) => formattaCodice(scritto))}
            onPaste={(e) => {
              e.preventDefault();
              setPrivateGameCode(formattaCodice(e.clipboardData.getData("text")));
              setPrivateError(null);
            }}
            error={privateError ?? undefined}
            placeholder="AB-123-CD"
            className="uppercase"
            maxLength={36}
            enterKeyHint="go"
            autoCapitalize="characters"
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
          />
          <Button onClick={handleUniscitiPrivata} className="w-full">
            Unisciti
          </Button>
        </div>
      </Modal>

      {tutorial && <Tutorial nome={playerName} onFine={chiudiTutorial} />}
      {infoAperto && <InfoDialog onClose={() => setInfoAperto(false)} />}

      {showDelete && <DeleteAccountDialog onClose={() => setShowDelete(false)} />}

      <Modal isOpen={confermaEsci} title="Uscire dall'account?" onClose={() => setConfermaEsci(false)}>
        <p className="text-testo">Per rientrare ti serve la password. I tuoi crediti restano sull&apos;account.</p>
        <div className="mt-4 flex flex-col gap-2 sm:flex-row-reverse">
          <Button variant="danger" onClick={handleEsci} className="flex-1">
            Esci
          </Button>
          <Button variant="outline" onClick={() => setConfermaEsci(false)} className="flex-1">
            Resta
          </Button>
        </div>
      </Modal>
      {emailDialog === "verify" && <VerificaEmailDialog onClose={() => setEmailDialog(null)} />}
      {emailDialog === "verify-sent" && <VerificaEmailDialog alreadySent onClose={() => setEmailDialog(null)} />}
      {emailDialog === "change" && (
        <CambiaEmailDialog onClose={() => setEmailDialog(null)} onChanged={() => setEmailDialog("verify-sent")} />
      )}
    </div>
  );
}

export default HallScreen;
