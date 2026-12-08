/**
 * Server errors in the language of the game
 *
 * The server answers in English. The API client translates every message here,
 * once, so no screen has to: a message that is not known never reaches the
 * player in English, it becomes a generic one that says to try again.
 */

import { etichettaParametro } from "../config/parametri";
import { LEGALE } from "../config/legale";

const GENERIC = "Qualcosa non ha funzionato: riprova tra poco";
const NETWORK = "Impossibile contattare il server: controlla la connessione e riprova";
const INVALID_DATA = "I dati inseriti non sono validi";

// The server says the game does not exist, also to somebody who was not invited: for an invitation it means it is gone
export const PARTITA_NON_TROVATA = "Partita non trovata: controlla il codice";

const EXACT = {
  "Invalid username or password": "Nome utente o password non corretti",
  "Username already taken": "Questo nome utente è già in uso",
  "Username can contain only letters, numbers, spaces and _ . -":
    "Il nome utente può contenere solo lettere, numeri, spazi e i simboli _ . -",
  "Authentication required": "Accedi per continuare",
  "Session expired, please log in again": "Sessione scaduta: accedi di nuovo",
  "You can only access your own player": "Puoi usare solo il tuo account",
  "Player not found": "Giocatore non trovato",
  "Player name is required": "Inserisci un nome utente",
  "Invalid amount": "Inserisci un importo valido",
  "Insufficient credits": "Non hai crediti sufficienti",
  "Game not found": PARTITA_NON_TROVATA,
  "Game already started": "La partita è già iniziata",
  "The game is already finished": "La partita è già finita",
  "Game not in playing state": "La partita non è in corso",
  "The game is paused: wait for the creator to take it up": "La partita è in pausa: aspetta che il creatore la riprenda",
  "The game is paused: the jolly waits for the creator to take it up": "La partita è in pausa: il Jolly aspetta che il creatore la riprenda",
  "The game is already paused": "La partita è già in pausa",
  "The game is not paused": "La partita non è in pausa",
  "Only the game creator can pause the game": "Solo il creatore può mettere in pausa la partita",
  "Only the game creator can take the game up": "Solo il creatore può riprendere la partita",
  "Already in game": "Sei già in questa partita",
  "Cannot rename a player who is in a game": "Il giocatore è in una partita: il nome si può cambiare dopo",
  "Cannot remove the last admin": "Non si può togliere il ruolo all'ultimo admin",
  "The player does not have enough credits": "Il giocatore non ha abbastanza crediti",
  "User not found": "Utente non trovato",
  "This account is suspended": "Questo account è sospeso: rivolgiti all'amministrazione",
  "You cannot suspend yourself": "Non puoi sospendere te stesso",
  "Cannot suspend the last admin": "Non si può sospendere l'ultimo admin",
  "You must change your password first": "Scegli prima una nuova password",
  "Current password is incorrect": "La password attuale non è corretta",
  "Email already in use": "Questo indirizzo è già in uso",
  "Invalid or expired code": "Codice non valido o scaduto",
  "That is already your e-mail": "Questo è già il tuo indirizzo e-mail",
  "There is no e-mail to verify": "Non c'è nessuna e-mail da verificare",
  "Please wait before asking for another code": "Aspetta un momento prima di chiedere un altro codice",
  "Could not send the e-mail, please try again": "Non siamo riusciti a mandare l'e-mail: riprova tra poco",
  "The new password must be different": "La nuova password deve essere diversa da quella attuale",
  "Cannot delete a player who is in a game": "Il giocatore sta giocando una partita: annullala o aspetta che finisca",
  "Cannot delete the last admin": "Non si può eliminare l'ultimo admin",
  "You cannot delete your own account from the admin area": "Non puoi eliminare il tuo account da qui",
  "You cannot delete your account while you are in a game": "Non puoi eliminare il tuo account mentre sei in una partita: lasciala o aspetta che finisca",
  "You are the last active admin: make another admin first": "Sei l'ultimo admin attivo: promuovi prima un altro admin",
  "You cannot reset your own password": "Non puoi reimpostare la tua password: usa il cambio password",
  "You do not have permission to do this": "Non hai i permessi per farlo",
  "You must accept the terms of use first": "Per continuare devi accettare i termini d'uso",
  "The terms of use have changed, reload the page": "I testi sono cambiati: ricarica la pagina",
  "The game is in maintenance": "Il gioco è in manutenzione: riprova più tardi",
  "You are already in another game": "Sei già in un'altra partita: lasciala prima",
  "The game is not finished": "La partita non è ancora finita",
  "You were not in this game": "Non eri in questa partita",
  "A rematch of this game already exists": "Qualcuno ha già proposto di rigiocare",
  "There is nobody to invite": "Non c'è nessuno da invitare: gli altri sono usciti",
  "A player does not have enough credits to start": "Un giocatore non ha più abbastanza crediti: la partita non può iniziare",
  "You are not part of this game": "Non fai parte di questa partita",
  "Only the game creator can start the game": "Solo chi ha creato la partita può avviarla",
  "Only the game creator can draw cards": "Solo chi ha creato la partita può estrarre le carte",
  "Deck exhausted": "Le carte sono finite",
  "Collection not complete": "La collezione non è ancora completa",
  "Collection already won": "Questa collezione è già stata ottenuta",
  "Collection type not specified": "Scegli una collezione",
  "Jolly already used": "Hai già usato il Jolly",
  "A player is choosing the jolly: wait a few seconds":
    "Un giocatore sta scegliendo il Jolly: aspetta qualche secondo",
  "Another player is choosing the jolly":
    "Un altro giocatore sta scegliendo il Jolly: aspetta qualche secondo",
  "Too many jolly declarations in this game":
    "Hai già dichiarato il Jolly troppe volte in questa partita",
  "Waiting for all players to confirm they read the rules":
    "Aspetta che tutti i giocatori confermino di aver letto le regole",
  "Jolly cannot complete this collection or card already exists in grid":
    "Il Jolly non può completare questa collezione con quella carta. Scegli un'altra carta o un'altra collezione.",
  "Too many failed login attempts, please try again later.": "Troppi tentativi falliti: riprova tra poco",
  "Too many requests, please try again later.": "Troppe richieste: riprova tra poco",
  "Too many wrong codes, please try again later.": "Troppi codici sbagliati: riprova tra qualche minuto",
  "Too many requests from this IP, please try again later.": "Troppe richieste: riprova tra poco",
  "Could not renew the session": "Non riesco a rinnovare la sessione: riprova tra poco",
  // The game settings of the admin area
  "Storage temporarily unavailable, please try again": "Non sono riuscito a salvare: riprova tra poco",
  "Too many changes to the settings, please try again later.": "Troppe modifiche in poco tempo: riprova fra un minuto",
  "maxPlayers cannot be below minPlayers": "I giocatori massimi non possono essere meno dei minimi",
};

// Messages that carry a number
const PATTERNS = [
  [/^Game full \(max (\d+) players\)$/, (m) => `La partita è al completo: massimo ${m[1]} giocatori`],
  [/^At least (\d+) players required$/, (m) => `Servono almeno ${m[1]} giocatori per iniziare`],
  [/^Wait (\d+) seconds before drawing$/, (m) => `Attendi ${m[1]} secondi prima di estrarre un'altra carta`],
  [/^maxPlayers must be from (\d+) to (\d+)$/, (m) => `Da ${m[1]} a ${m[2]} giocatori`],
  [/^Maximum credits per take is (\d+)$/, (m) => `Puoi prendere al massimo ${m[1]} crediti per volta`],
  [/"username" length must be at least (\d+)/, (m) => `Il nome utente deve avere almeno ${m[1]} caratteri`],
  [/"password" length must be at least (\d+)/, (m) => `La password deve avere almeno ${m[1]} caratteri`],
  [/"amount" must be/, () => "Inserisci un importo valido"],
  // The settings: the key is named with its label (the server joins several messages: the first one known counts)
  [/^(\w+) must be a whole number from (\d+) to (\d+)$/, (m) => `${etichettaParametro(m[1])}: da ${m[2]} a ${m[3]}`],
  [/"values\.(\w+)" must be less than or equal to (\d+)/, (m) => `${etichettaParametro(m[1])}: al massimo ${m[2]}`],
  [/"values\.(\w+)" must be greater than or equal to (\d+)/, (m) => `${etichettaParametro(m[1])}: almeno ${m[2]}`],
  [/"values\.(\w+)" must be (?:an integer|a number)/, (m) => `${etichettaParametro(m[1])}: scrivi un numero intero`],
];

const NETWORK_FAILURE = /failed to fetch|load failed|networkerror|network request failed/i;

// What a form says under a field, for a refusal of the server that names the field (fields: [{ field, type }]).
// `type` is the rule that was broken (string.min, string.email, any.required, ...). A rule that is not here
// has no message: the form falls back to the generic one, and never shows the rule in English.
const FIELD_MESSAGES = {
  username: {
    "any.required": "Inserisci un nome utente",
    "string.empty": "Inserisci un nome utente",
    "string.min": "Il nome utente deve avere almeno 3 caratteri",
    "string.max": "Il nome utente può avere al massimo 30 caratteri",
    "string.pattern.base": "Il nome utente può contenere solo lettere, numeri, spazi e i simboli _ . -",
  },
  password: {
    "any.required": "Inserisci la password",
    "string.empty": "Inserisci la password",
    "string.min": "La password deve avere almeno 8 caratteri",
    "string.max": "La password può avere al massimo 128 caratteri",
  },
  email: {
    "any.required": "Inserisci il tuo indirizzo e-mail",
    "string.empty": "Inserisci il tuo indirizzo e-mail",
    "string.email": "Controlla l'indirizzo e-mail: non sembra valido",
    "string.max": "L'indirizzo e-mail è troppo lungo",
  },
};

/**
 * The message, in Italian, for a field that the server refused
 * @param {string} field - The name of the field (username, password, email)
 * @param {string} type - The rule that was broken
 * @returns {string|null} The message, or null if there is none for that field and rule
 */
export function fieldMessage(field, type) {
  return FIELD_MESSAGES[field]?.[type] ?? null;
}

// The two declarations of the registration have their own message, under their box
export const TERMS_MESSAGE = "Per registrarti devi accettare l'informativa e i termini d'uso";
export const ADULT_MESSAGE = `Per registrarti devi dichiarare di avere almeno ${LEGALE.etaMinima} anni`;

/**
 * The refusal of the server, by field: the message that goes under each field it names
 * (the declarations are `adult` and `terms`). Two refusals that name no field belong to one: a username
 * already taken and an address already in use. `unknown` is true when the server named something that has
 * no field in the form: the generic message of the form stays too.
 * @param {Array<{field: string, type: string}>} [fields] - What the server named
 * @param {string} [text] - The message of the refusal, already in Italian
 * @returns {{found: Object, unknown: boolean}} The messages by field, and whether something has no field
 */
export function refusalByField(fields, text) {
  const found = {};
  let unknown = false;
  for (const { field, type } of fields ?? []) {
    if (field === "confirmAdult") {
      found.adult = ADULT_MESSAGE;
    } else if (field === "acceptTerms") {
      found.terms = TERMS_MESSAGE;
    } else {
      const known = fieldMessage(field, type);
      if (known) {
        found[field] ??= known;
      } else {
        unknown = true;
      }
    }
  }
  if (Object.keys(found).length === 0) {
    if (text === translateServerError("Username already taken")) found.username = text;
    if (text === translateServerError("Email already in use")) found.email = text;
  }
  return { found, unknown };
}

/**
 * Translate a message sent by the server, or by the browser when it cannot reach it
 * @param {string} [message] - Message in English
 * @returns {string} Message in Italian
 */
export function translateServerError(message) {
  if (typeof message !== "string" || message === "") {
    return GENERIC;
  }

  if (Object.hasOwn(EXACT, message)) {
    return EXACT[message];
  }

  for (const [pattern, translate] of PATTERNS) {
    const match = message.match(pattern);
    if (match) {
      return translate(match);
    }
  }

  if (NETWORK_FAILURE.test(message)) {
    return NETWORK;
  }

  // The remaining validation messages name a field of the request: "maxPlayers" must be ...
  if (message.includes('"') && message.includes(" must ")) {
    return INVALID_DATA;
  }

  return GENERIC;
}
