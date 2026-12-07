import { translateServerError, fieldMessage, refusalByField, TERMS_MESSAGE, ADULT_MESSAGE } from '../../utils/errors.utils';

describe('translateServerError', () => {
  test.each([
    ['Invalid username or password', 'Nome utente o password non corretti'],
    ['Username already taken', 'Questo nome utente è già in uso'],
    ['Collection not complete', 'La collezione non è ancora completa'],
    ['Collection already won', 'Questa collezione è già stata ottenuta'],
    ['Game not found', 'Partita non trovata: controlla il codice'],
    ['Insufficient credits', 'Non hai crediti sufficienti'],
    ['Game already started', 'La partita è già iniziata'],
    ['Already in game', 'Sei già in questa partita'],
    ['You are already in another game', "Sei già in un'altra partita: lasciala prima"],
    ['A player does not have enough credits to start', 'Un giocatore non ha più abbastanza crediti: la partita non può iniziare'],
    ['Deck exhausted', 'Le carte sono finite'],
    ['Only the game creator can draw cards', 'Solo chi ha creato la partita può estrarre le carte'],
    ['Only the game creator can start the game', 'Solo chi ha creato la partita può avviarla'],
    ['You are not part of this game', 'Non fai parte di questa partita'],
    ['Session expired, please log in again', 'Sessione scaduta: accedi di nuovo'],
    ['Authentication required', 'Accedi per continuare'],
    ['Too many failed login attempts, please try again later.', 'Troppi tentativi falliti: riprova tra poco'],
    ['Too many requests, please try again later.', 'Troppe richieste: riprova tra poco'],
    ['Too many requests from this IP, please try again later.', 'Troppe richieste: riprova tra poco'],
    ['Jolly already used', 'Hai già usato il Jolly'],
    ['The game is paused: wait for the creator to take it up', 'La partita è in pausa: aspetta che il creatore la riprenda'],
    ['The game is paused: the jolly waits for the creator to take it up', 'La partita è in pausa: il Jolly aspetta che il creatore la riprenda'],
    ['The game is already paused', 'La partita è già in pausa'],
    ['The game is not paused', 'La partita non è in pausa'],
    ['Only the game creator can pause the game', 'Solo il creatore può mettere in pausa la partita'],
    ['Only the game creator can take the game up', 'Solo il creatore può riprendere la partita'],
    ['A player is choosing the jolly: wait a few seconds', 'Un giocatore sta scegliendo il Jolly: aspetta qualche secondo'],
    ['Another player is choosing the jolly', 'Un altro giocatore sta scegliendo il Jolly: aspetta qualche secondo'],
    ['Too many jolly declarations in this game', 'Hai già dichiarato il Jolly troppe volte in questa partita'],
    ['Invalid amount', 'Inserisci un importo valido'],
    ['Cannot rename a player who is in a game', 'Il giocatore è in una partita: il nome si può cambiare dopo'],
    ['Cannot remove the last admin', "Non si può togliere il ruolo all'ultimo admin"],
    ['The player does not have enough credits', 'Il giocatore non ha abbastanza crediti'],
    ['User not found', 'Utente non trovato'],
    ['This account is suspended', "Questo account è sospeso: rivolgiti all'amministrazione"],
    ['You cannot suspend yourself', 'Non puoi sospendere te stesso'],
    ['You must change your password first', 'Scegli prima una nuova password'],
    ['Current password is incorrect', 'La password attuale non è corretta'],
    ['The new password must be different', 'La nuova password deve essere diversa da quella attuale'],
    ['Cannot delete a player who is in a game', 'Il giocatore sta giocando una partita: annullala o aspetta che finisca'],
    ['Cannot delete the last admin', "Non si può eliminare l'ultimo admin"],
    ['You cannot delete your own account from the admin area', "Non puoi eliminare il tuo account da qui"],
    ['You cannot delete your account while you are in a game', 'Non puoi eliminare il tuo account mentre sei in una partita: lasciala o aspetta che finisca'],
    ['You are the last active admin: make another admin first', "Sei l'ultimo admin attivo: promuovi prima un altro admin"],
    ['You cannot reset your own password', 'Non puoi reimpostare la tua password: usa il cambio password'],
    ['Cannot suspend the last admin', "Non si può sospendere l'ultimo admin"],
    ['You do not have permission to do this', 'Non hai i permessi per farlo'],
    ['You must accept the terms of use first', "Per continuare devi accettare i termini d'uso"],
    ['The game is in maintenance', 'Il gioco è in manutenzione: riprova più tardi'],
    ['Email already in use', 'Questo indirizzo è già in uso'],
    ['Invalid or expired code', 'Codice non valido o scaduto'],
    ['That is already your e-mail', 'Questo è già il tuo indirizzo e-mail'],
    ['There is no e-mail to verify', "Non c'è nessuna e-mail da verificare"],
    ['Please wait before asking for another code', 'Aspetta un momento prima di chiedere un altro codice'],
    ['Could not send the e-mail, please try again', "Non siamo riusciti a mandare l'e-mail: riprova tra poco"],
    ['The terms of use have changed, reload the page', 'I testi sono cambiati: ricarica la pagina'],
    ['Waiting for all players to confirm they read the rules', 'Aspetta che tutti i giocatori confermino di aver letto le regole'],
  ])('"%s" is shown as "%s"', (english, italian) => {
    expect(translateServerError(english)).toBe(italian);
  });

  test('keeps the numbers of the messages that carry them', () => {
    expect(translateServerError('Game full (max 4 players)')).toBe('La partita è al completo: massimo 4 giocatori');
    expect(translateServerError('At least 2 players required')).toBe('Servono almeno 2 giocatori per iniziare');
    expect(translateServerError('Maximum credits per take is 10000'))
      .toBe('Puoi prendere al massimo 10000 crediti per volta');
  });

  test.each([
    ['Wait 5 seconds before drawing', "Attendi 5 secondi prima di estrarre un'altra carta"],
    ['Wait 1 seconds before drawing', "Attendi 1 secondi prima di estrarre un'altra carta"],
    ['Wait 30 seconds before drawing', "Attendi 30 secondi prima di estrarre un'altra carta"],
  ])('the wait between draws: %s', (message, expected) => {
    expect(translateServerError(message)).toBe(expected);
  });

  test.each([
    ['maxPlayers must be from 2 to 8', 'Da 2 a 8 giocatori'],
    ['maxPlayers must be from 3 to 20', 'Da 3 a 20 giocatori'],
  ])('the range of the players of a game: %s', (message, expected) => {
    expect(translateServerError(message)).toBe(expected);
  });

  test('explains how to recover from the jolly that cannot be used', () => {
    expect(translateServerError('Jolly cannot complete this collection or card already exists in grid'))
      .toBe("Il Jolly non può completare questa collezione con quella carta. Scegli un'altra carta o un'altra collezione.");
  });

  test('validation messages of the form fields', () => {
    expect(translateServerError('"username" length must be at least 3 characters long'))
      .toBe('Il nome utente deve avere almeno 3 caratteri');
    expect(translateServerError('"password" length must be at least 8 characters long'))
      .toBe('La password deve avere almeno 8 caratteri');
    expect(translateServerError('Username can contain only letters, numbers, spaces and _ . -'))
      .toBe('Il nome utente può contenere solo lettere, numeri, spazi e i simboli _ . -');
    expect(translateServerError('"amount" must be greater than or equal to 1')).toBe('Inserisci un importo valido');
  });

  test('any other validation message is shown as a generic one', () => {
    expect(translateServerError('"maxPlayers" must be less than or equal to 10')).toBe('I dati inseriti non sono validi');
  });

  test('a network failure says what to do', () => {
    for (const message of ['Failed to fetch', 'Load failed', 'NetworkError when attempting to fetch resource.']) {
      expect(translateServerError(message)).toBe('Impossibile contattare il server: controlla la connessione e riprova');
    }
  });

  test('an unknown message never reaches the player in English', () => {
    expect(translateServerError('Something went wrong')).toBe('Qualcosa non ha funzionato: riprova tra poco');
    expect(translateServerError('Route /api/x not found')).toBe('Qualcosa non ha funzionato: riprova tra poco');
    expect(translateServerError(undefined)).toBe('Qualcosa non ha funzionato: riprova tra poco');
  });

  describe('the game settings of the admin', () => {
    test.each([
      ['Storage temporarily unavailable, please try again', 'Non sono riuscito a salvare: riprova tra poco'],
      ['Too many changes to the settings, please try again later.', 'Troppe modifiche in poco tempo: riprova fra un minuto'],
      ['maxPlayers cannot be below minPlayers', 'I giocatori massimi non possono essere meno dei minimi'],
    ])('"%s" is shown as "%s"', (english, italian) => {
      expect(translateServerError(english)).toBe(italian);
    });

    test.each([
      ['drawCooldownSeconds must be a whole number from 3 to 30', 'Attesa tra le estrazioni: da 3 a 30'],
      ['requiredCredits must be a whole number from 1 to 10000', "Quota d'ingresso predefinita: da 1 a 10000"],
      ['"values.drawCooldownSeconds" must be less than or equal to 30', 'Attesa tra le estrazioni: al massimo 30'],
      ['"values.jollyHoldSeconds" must be greater than or equal to 10', 'Pausa del Jolly: almeno 10'],
      ['"values.requiredCredits" must be an integer', "Quota d'ingresso predefinita: scrivi un numero intero"],
      ['"values.minPlayers" must be a number', 'Giocatori minimi per avviare: scrivi un numero intero'],
    ])('the range of a setting, with its label: %s', (english, italian) => {
      expect(translateServerError(english)).toBe(italian);
    });

    test('when the server joins several messages, the first one it knows is translated', () => {
      expect(translateServerError('"values.minPlayers" must be greater than or equal to 2, "reason" is not allowed to be empty'))
        .toBe('Giocatori minimi per avviare: almeno 2');
    });

    test('a setting it does not know is shown with its key', () => {
      expect(translateServerError('"values.cheat" must be an integer')).toBe('cheat: scrivi un numero intero');
    });
  });
});

describe('the refusal of the server, by field', () => {
  test('gives a message in Italian for the field and the rule that failed', () => {
    expect(fieldMessage('email', 'string.email')).toBe("Controlla l'indirizzo e-mail: non sembra valido");
    expect(fieldMessage('username', 'string.pattern.base')).toBe('Il nome utente può contenere solo lettere, numeri, spazi e i simboli _ . -');
    expect(fieldMessage('password', 'string.min')).toBe('La password deve avere almeno 8 caratteri');
  });

  test('a field or a rule that is not known has no message: the English rule never reaches the player', () => {
    expect(fieldMessage('email', 'string.base')).toBeNull();
    expect(fieldMessage('nickname', 'string.min')).toBeNull();
  });

  test('names each field of the refusal, and the declarations as terms and adult', () => {
    const { found, unknown } = refusalByField([
      { field: 'email', type: 'string.email' },
      { field: 'confirmAdult', type: 'any.only' },
      { field: 'acceptTerms', type: 'any.only' },
    ]);

    expect(found).toEqual({ email: "Controlla l'indirizzo e-mail: non sembra valido", adult: ADULT_MESSAGE, terms: TERMS_MESSAGE });
    expect(unknown).toBe(false);
  });

  test('says that something has no field in the form (the generic message stays)', () => {
    const { found, unknown } = refusalByField([{ field: 'termsVersion', type: 'any.only' }]);

    expect(found).toEqual({});
    expect(unknown).toBe(true);
  });

  test('a username taken and an address in use name no field, but belong to one', () => {
    expect(refusalByField(undefined, 'Questo nome utente è già in uso').found).toEqual({ username: 'Questo nome utente è già in uso' });
    expect(refusalByField(undefined, 'Questo indirizzo è già in uso').found).toEqual({ email: 'Questo indirizzo è già in uso' });
    expect(refusalByField(undefined, 'Nome utente o password non corretti').found).toEqual({});
  });
});
