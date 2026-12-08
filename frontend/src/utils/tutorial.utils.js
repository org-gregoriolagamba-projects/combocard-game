/**
 * The tutorial: a practice game, played by the real screen of the game
 *
 * The tutorial shows the real GameScreen with a game that is made here, with no server: a sheet like the ones the server
 * deals, a game in progress, and a few steps that change the state the way the server would (a card is drawn, a collection is
 * obtained, the Jolly is used). Nothing is written to the state of the real game. Every step is a pure function of the one
 * before, so each one can be reached on its own (going back is the same as going forward).
 */

import { VALORI_IN_ORDINE } from "./mazzo.utils";
import { durata } from "./ritmo.utils";

// Only a player the server says has not seen it (null): a server that says nothing (an old one) never shows it by itself
export const daMostrare = (tutorialVistoIl) => tutorialVistoIl === null;

// The times of the practice game (a game at the rhythm Normale). The texts of the steps and the settings of the game are made from the
// same numbers, so what the lesson says is what its screen shows
export const TURNO_SECONDI = 60;
export const ATTESA_SECONDI = 8;
export const JOLLY_SECONDI = 30;
export const JOLLY_DICHIARAZIONI = 3;

// The main action of the game is in a bar fixed at the bottom of a phone and in the panel beside the sheet on a wide screen (the other is
// hidden): the lesson lights the one that is shown
const BARRA_O_PANNELLO = '[data-testid="barra-azione"], [data-testid="azione-pannello"]';

const ID_TU = "tu";
const ID_ALTRO = "altro";
const PREMI = { tris: 20, sequenza: 20, scopa: 25, napola: 25, combocard_reale: 60 };

const carta = (valore, seme) => ({ valore, seme, emoji: "", valoreNum: VALORI_IN_ORDINE.indexOf(valore) + 1 });

// The 25 cards of the sheet, found so that the lesson is true on the real screen (the tests check every step with the same
// functions the screen uses): the tris of Cinque is built in front of the player (one card covered, then two, with the last one
// on the sheet), the sequenza has Asso, Due, Quattro and Cinque covered but no Tre on the sheet, so only the Jolly can complete it
const SHEET = [
  [carta("Re", "Bastoni"), carta("Sette", "Coppe"), carta("Asso", "Bastoni"), carta("Due", "Denari"), carta("Re", "Denari")],
  [carta("Fante", "Denari"), carta("Cavallo", "Coppe"), carta("Cavallo", "Bastoni"), carta("Sei", "Bastoni"), carta("Sette", "Bastoni")],
  [carta("Re", "Coppe"), carta("Quattro", "Coppe"), carta("Cinque", "Spade"), carta("Cavallo", "Denari"), carta("Cinque", "Coppe")],
  [carta("Fante", "Bastoni"), carta("Fante", "Spade"), carta("Re", "Spade"), carta("Sei", "Denari"), carta("Cavallo", "Spade")],
  [carta("Sei", "Coppe"), carta("Fante", "Coppe"), carta("Sette", "Denari"), carta("Cinque", "Denari"), carta("Sette", "Spade")],
];

// Already covered when the lesson starts: the game is in progress
const COPERTE_INIZIALI = new Set(["Asso Bastoni", "Due Denari", "Quattro Coppe", "Cinque Denari"]);
// Drawn before the lesson and not on the sheet (the last one is the one the header shows at the start)
const USCITE_FUORI_CARTELLA = [carta("Tre", "Coppe"), carta("Due", "Spade"), carta("Asso", "Spade"), carta("Sei", "Spade")];

// The state of a collection, as the server sends it. The names of these fields are the ones of the API: they are written as fields
// of an object (`collezione.vinto`), the way the rest of the code reads them, and never as words of a screen
const collezioneAperta = () => {
  const collezione = {};
  collezione.vinto = false;
  collezione.vincitore = null;
  return collezione;
};
const collezioneOttenuta = (vincitori) => {
  const collezione = collezioneAperta();
  collezione.vinto = true;
  collezione.vincitore = vincitori;
  return collezione;
};

const chiave = (c) => `${c.valore} ${c.seme}`;
const copia = (x) => structuredClone(x);

export function giocatoreDiProva(nome) {
  const cartella = copia(SHEET);
  return {
    id: ID_TU,
    name: nome,
    gettoni: 400,
    cartella,
    coperte: cartella.map((riga) => riga.map((c) => COPERTE_INIZIALI.has(chiave(c)))),
    collezioni: [],
    jollyUsato: false,
    jollyPos: null,
  };
}

export function partitaDiProva(nome) {
  const tu = giocatoreDiProva(nome);
  const dellaCartella = SHEET.flat().filter((c) => COPERTE_INIZIALI.has(chiave(c)));
  const carteEstratte = [...dellaCartella, ...USCITE_FUORI_CARTELLA].map(copia);

  const game = {
    id: "prova",
    status: "playing",
    estrazione: "tutti",
    ritmo: "normale",
    cartellini: true,
    soundsEnabled: false,
    isPrivate: true,
    requiredCredits: 100,
    maxPlayers: 2,
    carteRimaste: 40 - carteEstratte.length,
    carteEstratte,
    // The turn of the player, stopped: a lesson has no clock that runs
    turno: { playerId: ID_TU, attesaIn: 0, scadenzaIn: TURNO_SECONDI * 1000, sospeso: true, ricevutoA: 0 },
    players: [
      { id: ID_ALTRO, name: "Giocatore di prova", gettoni: 300, collezioni: [], jollyUsato: false, regoleLette: true, ammonizioni: 0, espulso: false },
      { id: ID_TU, name: nome, gettoni: tu.gettoni, collezioni: [], jollyUsato: false, regoleLette: true, ammonizioni: 0, espulso: false },
    ],
    collezioni: Object.fromEntries(Object.keys(PREMI).map((tipo) => [tipo, collezioneAperta()])),
    collezioniDistribuzione: { ...PREMI },
    settings: { minPlayers: 2, maxPlayers: 2, drawCooldownSeconds: ATTESA_SECONDI, drawTurnSeconds: TURNO_SECONDI, jollyHoldSeconds: JOLLY_SECONDI, jollyMaxDeclarations: JOLLY_DICHIARAZIONI },
    jollyInCorso: null,
    pausa: null,
  };
  // The credits that the two paid (the field of the game that the header reads)
  game.montepremi = 200;

  return game;
}

// ---- The changes of state, one for each thing that happens in the lesson ----

function esceUnaCarta(stato, valore, seme) {
  const uscita = carta(valore, seme);
  stato.ultimaCartaEstratta = uscita;
  stato.game.carteEstratte.push(copia(uscita));
  stato.game.carteRimaste -= 1;
  stato.currentPlayer.cartella.forEach((riga, r) =>
    riga.forEach((c, k) => {
      if (c.valore === valore && c.seme === seme) {
        stato.currentPlayer.coperte[r][k] = true;
      }
    }),
  );
}

function ottieni(stato, tipo) {
  stato.game.collezioni[tipo] = collezioneOttenuta([ID_TU]);
  stato.currentPlayer.collezioni.push(tipo);
  stato.currentPlayer.gettoni += stato.game.collezioniDistribuzione[tipo];
  const io = stato.game.players.find((p) => p.id === ID_TU);
  io.collezioni = [...stato.currentPlayer.collezioni];
  io.gettoni = stato.currentPlayer.gettoni;
  stato.vittoriaRecente = { tipo };
}

function usaIlJolly(stato) {
  const { cartella, coperte } = stato.currentPlayer;
  cartella.forEach((riga, r) =>
    riga.forEach((c, k) => {
      if (c.valore === "Fante" && c.seme === "Spade") {
        // The Jolly changes the number and keeps the suit: the Fante di Spade becomes the Tre that completes the sequenza
        cartella[r][k] = { ...carta("Tre", "Spade"), wasJolly: true };
        coperte[r][k] = true;
        stato.currentPlayer.jollyPos = { row: r, col: k };
      }
    }),
  );
  stato.currentPlayer.jollyUsato = true;
  stato.jollyMode = null;
  const io = stato.game.players.find((p) => p.id === ID_TU);
  io.jollyUsato = true;
  ottieni(stato, "sequenza");
}

/**
 * The steps. `bersagli` are CSS selectors of the real screen that the step lights up (none: the card of the step is alone);
 * `applica` changes the state of the lesson (it receives a copy and may change it).
 */
export function passiDelTutorial() {
  return [
    {
      id: "cartella",
      titolo: "Questa è la tua cartella",
      testo:
        "In ogni partita ricevi 25 carte, in riga il valore (da Asso a Re) e in colonna il seme. Il sigillo copre le carte già uscite; i posti tratteggiati sono carte che non hai.",
      bersagli: ["table"],
      applica: () => {},
    },
    {
      id: "carta-uscita",
      titolo: "Esce una carta",
      testo:
        "Esce una carta alla volta, a turno tra i giocatori. Se è sulla tua cartella si copre da sola con un sigillo: non devi fare niente. È uscito il Cinque di Coppe.",
      bersagli: ["header", 'button[aria-label="Cinque di Coppe, coperta"]'],
      punti: [
        "In alto vedi l'ultima carta uscita e quante ne restano nel mazzo.",
        "Il Cinque di Coppe è sulla tua cartella: si è coperto da solo con un sigillo.",
      ],
      applica: (stato) => esceUnaCarta(stato, "Cinque", "Coppe"),
    },
    {
      id: "tempi",
      titolo: "Il tempo del turno",
      testo: `Quando tocca a te, premi «Estrai Carta»: accanto c'è il conto del tuo turno, ${durata(TURNO_SECONDI)} in questa partita. Tra una carta e l'altra c'è un'attesa di ${durata(ATTESA_SECONDI)}. Nella lezione il conto è fermo.`,
      bersagli: [BARRA_O_PANNELLO],
      dettagli: [
        "Negli ultimi 5 secondi del turno si sente un bip per ogni secondo, e una sirena a zero (se i suoni sono accesi).",
        "Se il tempo finisce, la carta esce da sola e ricevi un cartellino giallo. La seconda volta il cartellino è rosso: non estrai più, ma continui a giocare e le tue collezioni restano tue.",
        "Chi crea la partita sceglie il ritmo. Tranquillo: attese e turni più lunghi e niente cartellini. Normale: quello del server. Veloce: attese e turni più corti.",
      ],
      applica: () => {},
    },
    {
      id: "a-un-passo",
      titolo: "A un passo",
      testo:
        "Sotto la testata ci sono le collezioni a cui manca una carta sola: ora il Tris (tre carte con lo stesso valore), con due Cinque coperti. Altre le completa solo il Jolly: le vedi tra poco.",
      bersagli: ['section[aria-label="A un passo"]'],
      applica: () => {},
    },
    {
      id: "anello",
      titolo: "La carta che ti serve",
      testo:
        "La striscia la nomina e sulla cartella ha un anello: è il Cinque di Spade, il terzo Cinque del Tris. Se esce, la collezione è tua.",
      bersagli: ['button[aria-label^="Cinque di Spade"]'],
      applica: () => {},
    },
    {
      id: "collezione",
      titolo: "La collezione si ottiene da sola",
      testo:
        "Ecco il Cinque di Spade: il Tris è completo. Non devi premere niente: una parte dei crediti in palio passa a te.",
      bersagli: ["table", "header dl"],
      punti: [
        "Le carte del Tris restano accese per qualche secondo.",
        "I crediti in palio e i tuoi: i tuoi sono saliti.",
      ],
      applica: (stato) => {
        esceUnaCarta(stato, "Cinque", "Spade");
        ottieni(stato, "tris");
      },
    },
    {
      id: "jolly",
      titolo: "Il Jolly",
      testo:
        "Il Jolly si usa una volta sola in tutta la partita. La Sequenza ha Asso, Due, Quattro e Cinque ma sulla tua cartella non c'è nessun Tre: non uscirà mai a completarla. Il Jolly sì: tocca «Jolly».",
      bersagli: ['[data-testid="a-un-passo-sequenza"]'],
      dettagli: [
        `Toccare «Jolly» lo dichiara: le estrazioni si fermano per tutti, anche per il creatore, per al massimo ${durata(JOLLY_SECONDI)}. Gli altri vedono «Anna sta scegliendo il Jolly» con i secondi che restano.`,
        `Puoi dichiararlo al massimo ${JOLLY_DICHIARAZIONI} volte in una partita, anche se poi lo annulli: pensaci prima di toccarlo.`,
      ],
      applica: (stato) => {
        stato.vittoriaRecente = null;
      },
    },
    {
      id: "scegli-carta",
      titolo: "Scegli la carta",
      testo:
        "Le carte che il Jolly può cambiare sono illuminate: ne tocchi una e prima di confermare ti dice in che carta si trasforma.",
      bersagli: ["table", BARRA_O_PANNELLO],
      dettagli: [
        "Tocca una carta illuminata: l'anteprima dice in che carta si trasforma. «Usa Jolly» la copre subito, «Cambia carta» ti lascia sceglierne un'altra.",
        "Nel Tris, nella Sequenza e nella Napola cambia il numero e il seme resta; nella Scopa cambia il seme e il numero resta.",
        "«Annulla» lo rinuncia e le estrazioni ripartono; se il tempo finisce, ripartono da sole.",
        "Non vale per la Combocard Reale, non può chiudere la partita e non può diventare una carta che hai già nella cartella.",
      ],
      punti: [
        "Le carte illuminate sono quelle che il Jolly può cambiare (di solito cambia il numero, il seme resta).",
        "La barra dice cosa fare e ha «Annulla»: il Jolly non può chiudere la partita.",
      ],
      applica: (stato) => {
        stato.jollyMode = "sequenza";
      },
    },
    {
      id: "con-il-jolly",
      titolo: "Una collezione con il Jolly",
      testo:
        "Il Fante di Spade è diventato un Tre di Spade e la Sequenza è completa, con i suoi crediti. Il Jolly è usato: in questa partita non si riusa.",
      bersagli: ["table", "header dl"],
      punti: [
        "Il Tre di Spade, in realtà un Fante: la carta che il Jolly ha cambiato, con il suo segno.",
        "I crediti sono saliti ancora.",
      ],
      applica: (stato) => usaIlJolly(stato),
    },
    {
      id: "crediti",
      titolo: "I crediti sono di gioco",
      testo:
        "Le lenticchie sono i crediti: servono solo a giocare, non hanno valore reale e non si cambiano con denaro. In alto vedi quelli in palio e i tuoi. La partita finisce con la Combocard Reale. Tocca a te: buon divertimento!",
      bersagli: ["header dl"],
      dettagli: [
        "La partita finisce quando qualcuno completa la Combocard Reale, o quando tutti gli altri escono: chi resta ottiene i premi non ancora assegnati.",
        "Se esci prima della fine perdi i crediti d'ingresso; quelli che hai ottenuto restano tuoi.",
        "Il creatore può mettere in pausa la partita: il turno e il Jolly restano fermi. Se il creatore resta assente per 5 minuti, la partita riparte da sola.",
      ],
      applica: (stato) => {
        stato.vittoriaRecente = null;
      },
    },
  ];
}

/**
 * The whole state of the lesson at a step: the state of the start with every step up to that one applied
 * @param {number} indice - Step (from 0)
 * @param {string} nome - Name of the player, as the real one
 * @returns {{ game: Object, currentPlayer: Object, ultimaCartaEstratta: Object, jollyMode: string|null, vittoriaRecente: Object|null }}
 */
export function statoAlPasso(indice, nome) {
  const game = partitaDiProva(nome);
  const stato = {
    game,
    currentPlayer: giocatoreDiProva(nome),
    ultimaCartaEstratta: copia(game.carteEstratte.at(-1)),
    jollyMode: null,
    vittoriaRecente: null,
  };
  // The card that the header shows at the start is the last one drawn out of the sheet
  stato.ultimaCartaEstratta = copia(USCITE_FUORI_CARTELLA.at(-1));
  passiDelTutorial()
    .slice(0, indice + 1)
    .forEach((passo) => passo.applica(stato));

  return stato;
}
