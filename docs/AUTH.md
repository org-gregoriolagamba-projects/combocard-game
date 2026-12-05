# Autenticazione

I giocatori accedono con nome utente e password. L'identità di ogni richiesta arriva solo dal token: un `playerId` nel corpo viene ignorato.

## Come funziona

| | Access token | Refresh token |
|---|---|---|
| **Formato** | JWT firmato (HS256) | Valore casuale |
| **Durata** | 15 minuti | 7 giorni, rinnovati a ogni uso |
| **Nel browser** | Solo in memoria | Cookie `HttpOnly`, valido solo per `/api/auth` |
| **Nel server** | Non salvato | Salvato solo come hash |
| **Revoca** | Sì, con la versione delle sessioni (vedi sotto); altrimenti scade da solo | Sì, con il logout o per mano di un admin |

1. Registrazione o login restituiscono l'access token e impostano il cookie.
2. Ogni chiamata API invia `Authorization: Bearer <token>`.
3. Quando il token scade il server risponde `401`: il frontend lo rinnova e ripete la richiesta, senza che l'utente veda nulla.
4. Ricaricando la pagina il token in memoria si perde: il frontend ne ottiene uno nuovo dal cookie e riporta il giocatore nella partita in corso.

### Eliminazione di un account

Si elimina un account per le richieste di cancellazione dei dati, gli abusi o gli account di prova. Che cosa resta e che cosa no è stato deciso nella #97:

- **Va via:** l'account (nome utente e password), i refresh token e il ruolo. Il nome utente si libera subito. Le connessioni dell'utente si chiudono (`sessionEnded` con `reason: "deleted"`).
- **Resta, anonimizzato:** la riga di `players` (nome «Utente eliminato», `deleted_at`) e **tutti i movimenti di crediti**, così la somma dei movimenti continua a tornare. Il saldo residuo si chiude con un movimento `account_closed` negativo, senza rimborso: i crediti non hanno valore reale.
- **Partite finite:** nello stato di ogni partita finita in cui ha giocato il nome diventa «Utente eliminato»; l'id resta, ma non identifica più nessuno perché la riga di `players` è anonima.
- **Registro:** le righe precedenti che nominano l'utente restano (hanno solo id), ma i nomi nei `username_changed` si riscrivono. La riga `user_deleted` ha id, ruolo, motivo e se l'ha fatto l'utente stesso (`self`), **mai il nome utente**.
- **L'utente stesso:** può eliminare il proprio account dalla hall («Il tuo account» → «Elimina il mio account»), riscrivendo la password e il proprio nome utente. Stesse regole e stesso motore; nessun motivo; nel registro `user_deleted` ha l'utente come attore e `self: true`. Sul dispositivo che lo fa e sugli altri compare «Il tuo account è stato eliminato», una volta sola.
- **Regole:** non si elimina l'ultimo admin attivo (conta chi è admin e non è sospeso, anche con due richieste insieme) né chi è in una partita in attesa o in corso (`409`: prima si annulla la partita, o l'utente la lascia). Un admin non elimina sé stesso dall'area di amministrazione.
- **Atomicità:** tutto avviene in un'unica transazione, dopo aver scritto ciò che le partite avevano ancora in coda; se il database non risponde non cambia nulla (`503`). Mentre la cancellazione è in corso il token dell'utente non è accettato, così non può entrare in una partita nel frattempo.
- **Schermata:** nella scheda Utenti, in «Accesso», «Elimina l'account» apre una finestra che dice che l'azione non si annulla, chiede il motivo e il nome utente scritto a mano (il pulsante resta spento finché non coincide). L'utente connesso torna al login con l'avviso «Il tuo account è stato eliminato»; l'errore per un utente in partita o per l'ultimo admin è spiegato nella finestra. Nel Registro compare come «ha eliminato un account: «motivo»», senza il nome.
- **Limite noto:** una richiesta già in corso che aggiunge crediti (per esempio la Cassa) nel momento esatto della cancellazione potrebbe lasciare un saldo sulla riga anonima; il caso richiede due richieste dello stesso utente in contemporanea con la cancellazione.

### E-mail dell'account

Ogni account ha un'e-mail, obbligatoria alla registrazione. Serve a verificare l'account e a recuperare la password (vedi «Recupero della password»): un codice di recupero parte **solo verso un'e-mail verificata**. Chi ha l'indirizzo non ancora verificato **gioca lo stesso**: in hall vede una barra che lo invita a verificarlo. Gli account di prima non hanno l'e-mail e la aggiungono dalla hall («Aggiungi e-mail»).

- **Indirizzo:** si salva tagliato e in minuscolo. L'unicità vale solo tra gli indirizzi **verificati**: chi si registra con l'indirizzo di un altro non lo occupa, lo ottiene chi lo verifica per primo (l'altro riceve `409` alla verifica).
- **Codice:** 6 cifre da `crypto.randomInt`, salvate solo come HMAC-SHA256 (con una chiave derivata da `JWT_SECRET`, il giocatore e lo scopo) e confrontate a tempo costante. Vale 10 minuti, ha 5 tentativi (anche uno sbagliato conta, con richieste in parallelo), un codice nuovo sostituisce il vecchio e tra due invii allo stesso account passano almeno 60 secondi. Cambiare l'indirizzo cancella il codice in attesa. Il codice si cancella quando si usa o con l'account; quelli scaduti da più di un giorno si cancellano a ogni invio e all'avvio del server.
- **Invio:** `backend/src/services/mail.service.js` con tre trasporti scelti da `MAIL_PROVIDER`: `resend` (chiamata HTTPS, timeout di 5 secondi), `console` (sviluppo) e `memory` (solo per le prove end-to-end, che leggono il codice da `GET /api/test/outbox?to=`; la route esiste solo con questo trasporto). In produzione il server non parte senza `resend` con la chiave e il mittente, e `console` e `memory` vogliono `MAIL_ALLOW_CONSOLE` e `MAIL_ALLOW_MEMORY` impostati a `true`: mai `memory` su un server vero, mostra i codici a chiunque.
- **Cosa non esce mai:** né il codice né l'indirizzo compaiono nei log, nel registro (`email_verified` e `email_changed` dicono solo che è successo, e se c'era un indirizzo e se era verificato), negli errori o negli eventi in tempo reale. Le risposte che portano l'indirizzo o riguardano un codice hanno `Cache-Control: no-store`. L'admin vede l'indirizzo **mascherato** (`a***@gmail.com`) e se è verificato.
- **Risposta del giocatore:** le sessioni (registrazione, accesso, rinnovo, cambio password) e le route sopra hanno `email: { address, verified, codeSent? } | null`, accanto al ruolo; è l'indirizzo di chi chiede.
- **Eliminazione dell'account:** cancella l'indirizzo con l'account e i codici nella stessa transazione.
- **Limite noto:** la registrazione con un indirizzo già verificato da un altro account risponde `409`, quindi rivela che quell'indirizzo ha un account (lo limita `strictLimiter`); lo stesso vale per `PUT /api/auth/email` e per `POST /api/auth/email/code`. Il recupero della password risponde invece in modo identico per indirizzi che esistono e non esistono.

### Recupero della password

Chi ha dimenticato la password la recupera da solo, con l'e-mail verificata dell'account: dal login, «Password dimenticata?».

1. **`POST /api/auth/password/forgot`** `{ email }`: risponde **sempre allo stesso modo** (stesso `200`, stesso testo, stessa intestazione `no-store`) per un indirizzo che ha un account e per uno che non ce l'ha, e **risponde prima di lavorare**, così neppure il tempo dice qualcosa. Dopo la risposta, e solo se l'indirizzo è **verificato** da un account **non sospeso**, manda il codice. Gli stessi limiti dei codici di verifica: un codice per account e scopo, 60 secondi tra due invii, al massimo 3 codici all'ora per indirizzo (`EMAIL_CODE_MAX_PER_ADDRESS`), e `strictLimiter` per indirizzo IP. L'e-mail dice «Il tuo codice per reimpostare la password di ComboCard», senza collegamenti.
2. **`POST /api/auth/password/reset`** `{ email, code, newPassword }` (il codice di 6 cifre, la password da 8 a 128 caratteri come alla registrazione). In **una transazione** controlla il codice (5 tentativi, anche in parallelo; vale 10 minuti), cambia la password (argon2id), toglie `must_change_password`, **chiude ogni sessione** (versione delle sessioni e refresh token), cancella il codice e scrive `password_recovered` nel registro (senza codice né indirizzo). Un codice sbagliato, scaduto, già usato, mai chiesto, oltre i tentativi, di un indirizzo che nessuno ha verificato o di un account sospeso dà sempre lo **stesso** `400` «Invalid or expired code». La nuova password si calcola sempre per prima, così un indirizzo sconosciuto costa lo stesso tempo. Alle connessioni dell'utente arriva `sessionEnded` con `reason: "revoked"` e vengono chiuse. Con `loginLimiter` (contano solo i tentativi falliti).
3. **Nessuno entra da solo**: dopo il recupero si accede con la password nuova.

Il codice del recupero ha un altro scopo (`password_reset`) nella tabella `email_codes`: quello che verifica l'indirizzo (`verify_email`) non serve a recuperare una password, e viceversa.

### Password provvisoria

Quando un admin reimposta una password (`POST /api/admin/users/:playerId/password/reset`, con motivo) il server genera una password provvisoria casuale (tre gruppi di quattro caratteri senza lettere ambigue, circa 59 bit, con un generatore sicuro) e la risponde **una sola volta** all'admin, con `Cache-Control: no-store`. Non finisce mai nel registro, nei log né in nessuna risposta successiva: del registro resta chi, per chi e perché (`password_reset`); del cambio resta chi e quando (`password_changed`), mai la password né l'hash. Un admin non può reimpostare la propria password (`409`).

- L'account ha `must_change_password`: la vecchia password non vale più, le sue sessioni si chiudono (versione delle sessioni e refresh token, come nella sospensione) e le sue connessioni vengono chiuse.
- Con la password provvisoria il login riesce e risponde `mustChangePassword: true` (come il rinnovo della sessione), ma **ogni altra route risponde `403 You must change your password first`** e il tempo reale rifiuta la connessione: l'unica route aperta è `POST /api/auth/password`, con `requireAuthToChangePassword`.
- Il frontend mostra solo la schermata "Scegli una nuova password" (prima anche delle regole) e non apre il socket: i tentativi rifiutati rinnoverebbero la sessione e si scontrerebbero con il cambio.
- Cambiata la password, l'obbligo cade e la sessione nuova è quella normale. Lo stesso percorso serve a chi vuole cambiare la propria password senza reset, e chi ha dimenticato la password la recupera con il codice (vedi «Recupero della password»).

### Sospensione e chiusura delle sessioni

L'access token porta la **versione delle sessioni** dell'account (`sv`, 0 per i token emessi prima della migrazione 008). A **ogni richiesta** e a ogni connessione Socket.IO il server rilegge l'account dal database e rifiuta il token con `401` se l'account è sospeso, se non esiste più o se la versione è cambiata. Una lettura per chiave primaria a richiesta: il ruolo che arriva in `req.auth.role` è quello dell'account adesso, non quello scritto nel token.

- **Sospensione** (`suspended_at`): l'utente non fa login (`403 This account is suspended`, detto solo dopo la password giusta, così non rivela quali nomi esistono), non rinnova la sessione (`401`) e perde l'accesso alla richiesta successiva anche con un token ancora valido. Sospendere sale la versione e revoca tutti i refresh token dell'account.
- **Chiusura delle sessioni**: sale la versione e revoca i refresh token, senza sospendere. L'utente rifà il login con la sua password.
- Alle sue connessioni Socket.IO arriva `sessionEnded` `{ reason: "suspended" | "revoked" }` e subito dopo vengono chiuse. Il frontend riporta il giocatore alla schermata iniziale con l'avviso.
- Una partita in corso di un utente sospeso resta com'è: l'admin può annullarla (con rimborso), oppure l'utente la ritrova se viene riabilitato.

### Rotazione del refresh token

Ogni rinnovo sostituisce il refresh token con uno nuovo, e ogni login apre una "famiglia" di token.

Se arriva un token già sostituito da più di 10 secondi, forse è stato rubato: l'intera famiglia viene revocata e bisogna rifare il login. Nei primi 10 secondi viene accettato, perché può capitare normalmente con due schede che rinnovano insieme. Il logout revoca solo la famiglia di quel dispositivo.

## API

| Route | Accesso | Descrizione |
|---|---|---|
| `POST /api/auth/register` | Pubblico | `{ username, password, email, confirmAdult, acceptTerms, termsVersion }`. `email` è obbligatoria (vedi «E-mail dell'account»); `confirmAdult` deve essere `true`: è la dichiarazione di avere almeno 18 anni (altrimenti `400`); `acceptTerms` deve essere `true` e `termsVersion` la versione corrente dei termini (altrimenti `400`): vedi «Accettazione dei termini». Risponde `409` se il nome è già in uso o se un altro account ha già **verificato** quell'indirizzo (`Email already in use`). L'account si crea anche se il codice non può essere mandato: la risposta ha `email.codeSent: false` |
| `POST /api/auth/login` | Pubblico | `{ username, password }`. Stesso `401` per password errata e utente inesistente |
| `POST /api/auth/refresh` | Cookie | Nuovo access token. Senza cookie risponde `200` con valori `null` |
| `POST /api/auth/logout` | Cookie | Chiude la sessione su questo dispositivo |
| `DELETE /api/auth/account` | Token | `{ password }`: l'utente elimina il **proprio** account (vedi "Eliminazione di un account"). Ricontrolla la password (`400` se è sbagliata), `409` se sta giocando una partita in attesa o in corso o se è l'ultimo admin attivo. Chiude le sessioni di tutti i dispositivi (`sessionEnded` `reason: "deleted"`) e toglie il cookie: per questo sta sotto `/api/auth`, dove il cookie viaggia. Un account con password provvisoria non può (`403`). Limite di tentativi come il login |
| `POST /api/auth/password` | Token (anche con password provvisoria) | `{ currentPassword, newPassword }` (8–128 caratteri, diversa dalla attuale). Controlla di nuovo la password attuale (`400` se è sbagliata: non `401`, che il frontend prenderebbe per una sessione scaduta), chiude **tutte** le sessioni e ne apre una nuova per questo dispositivo: risponde come il login. Limite di tentativi come il login |

| `PUT /api/auth/email` | Token | `{ email, password }`: imposta o cambia l'indirizzo (ricontrolla la password: `400` se è sbagliata; `400` se è lo stesso; `409` se un altro account l'ha già verificato). L'indirizzo nuovo è **non verificato** e riceve un codice; il cambio vale anche se il messaggio non parte (`codeSent: false`) |
| `POST /api/auth/email/code` | Token | Manda un altro codice. `409` se non c'è un indirizzo o è già verificato; `429` con `retryAfter` (secondi, e intestazione `Retry-After`) se l'ultimo invio è di meno di 60 secondi fa (`reason: "cooldown"`) o se l'indirizzo ha già ricevuto troppi codici nell'ultima ora e **non è stato inviato nulla** (`reason: "recipient"`); `503` se il messaggio non parte |
| `POST /api/auth/email/verify` | Token | `{ code }` (esattamente 6 cifre). Codice sbagliato, scaduto, già usato, oltre i 5 tentativi o mai chiesto: lo **stesso** `400` «Invalid or expired code». `409` se un altro account ha verificato l'indirizzo prima |

- **Nome utente:** da 3 a 30 caratteri tra lettere, numeri, spazi e `_ . -`. Maiuscole e minuscole contano come lo stesso nome.
- **Password:** da 8 a 128 caratteri, salvata con argon2id.
- **Tentativi:** al massimo 10 registrazioni e 10 login falliti al minuto per indirizzo IP. Le route dell'e-mail contano **per giocatore**: 10 invii all'ora (`PUT /email` e `/email/code`) e 10 verifiche al minuto (`/email/verify`), oltre a quanto sotto. In più un **indirizzo** riceve al massimo 3 codici all'ora (`EMAIL_CODE_MAX_PER_ADDRESS`), da qualunque account: gli indirizzi non verificati non sono unici, e senza questo limite un estraneo potrebbe riempire la casella di un altro e consumare la quota di Resend. Oltre il limite la registrazione e il cambio di indirizzo riescono con `codeSent: false`, e `POST /email/code` risponde `429` con `retryAfter` (il contatore sta in memoria: un riavvio lo azzera).

Tutte le route di `/api/games` e `/api/players` richiedono il token. In particolare:

- `/api/players/:playerId` è accessibile solo al giocatore stesso;
- `GET /api/games/:gameId` è accessibile solo a chi ha creato la partita e ai suoi giocatori;
- avviare la partita ed estrarre carte spetta solo al primo giocatore della partita.

Sono state rimosse `POST /api/players/register` e `GET /api/players`.

| Route | Accesso | Descrizione |
|---|---|---|
| `POST /api/players/:playerId/accept-terms` | Token, solo se stessi | `{ version }`. Accetta i termini d'uso con la versione dei testi che il giocatore ha visto. `409` con `code: "TERMS_VERSION_OUTDATED"` se non è la versione corrente; una ripetizione risponde `200` senza riscrivere. `503` se il salvataggio fallisce |

### Quale campo è sbagliato

Un corpo rifiutato dalla validazione (`400`) risponde con il solito `message` (le frasi di Joi in inglese, unite) e con `fields`: un elenco `[{ "field": "email", "type": "string.email" }]`, una voce per ogni campo che non va. `type` è la regola che non è stata rispettata (`string.min`, `string.email`, `any.required`, `string.pattern.base`, `any.only`…). Non contiene il messaggio di Joi né il valore inviato: solo il nome del campo e la regola. Lo usa il modulo di registrazione e di accesso per scrivere ogni problema sotto il campo giusto, in italiano (`fieldMessage` e `refusalByField` in `frontend/src/utils/errors.utils.js`). Chi non conosce `fields` ignora il campo: `message` non cambia.

## Accettazione dei termini

L'informativa sulla privacy e i termini d'uso sono due schermate pubbliche dell'app. L'informativa **informa** (la base giuridica è l'esecuzione del servizio); i termini si **accettano**, con una casella che dice «Ho letto l'informativa sulla privacy e accetto i termini d'uso».

- **Alla registrazione** la casella è obbligatoria: il corpo porta `acceptTerms: true` e `termsVersion`. Il giocatore nasce con la data e la versione già scritte.
- **Chi è già registrato** (account creati prima dei testi, o con una versione vecchia) parte senza accettazione e al prossimo accesso vede «Prima di continuare», prima delle regole (dopo la password provvisoria, se c'è). Può uscire senza accettare.
- **Versione:** una costante per lato (`backend/src/config/legale.js`, `frontend/src/config/legale.js`) con lo stesso valore. Quando i testi cambiano in modo importante si cambia e tutti accettano di nuovo; lo script `check-docs.mjs` dà errore se i due valori sono diversi.
- **Cosa dice il server:** il giocatore (accesso, rinnovo della sessione, `GET /api/players/:id`) ha `terminiDaAccettare`. Finché è vero, `POST /api/games`, `POST /api/games/:id/join` (per chi non è già nella partita) e `POST /api/players/:id/take-credits` rispondono `403` con `code: "TERMS_REQUIRED"`.
- **Eliminazione dell'account:** la data e la versione dell'accettazione restano, senza il nome (vedi `DATABASE.md`).
- **Visibilità:** i campi `terminiAccettatiIl`, `terminiVersione` e `terminiDaAccettare` non compaiono in nessuna vista di partita né evento.

`GET /api/settings` (ogni utente con il token) dà i parametri di gioco in vigore, i limiti di ciascuno e i predefiniti, e **non** dice chi li ha cambiati. Si cambiano solo dalle route di amministrazione.

### Socket.IO

La connessione richiede un access token valido in `auth.token`. Il server fa entrare un giocatore solo nelle stanze delle sue partite. Una connessione già aperta non viene chiusa alla scadenza del token: il token viene ricontrollato alla connessione successiva. Un account sospeso, o le cui sessioni sono state chiuse, non si connette (il token si ricontrolla sul database), e le connessioni già aperte vengono chiuse quando l'admin agisce.

## Ruoli

Ogni account ha un ruolo: `player` (il giocatore normale, chiamato "user" nei testi di prodotto) oppure `admin`. Alla registrazione il ruolo è sempre `player`. Un admin gioca come qualsiasi giocatore, con le stesse regole e la stessa visibilità delle partite: l'amministrazione è una sezione in più, non un vantaggio nel gioco.

- **Il ruolo nel token non decide nulla.** L'access token dura 15 minuti e non si può revocare: un admin declassato sarebbe rimasto admin fino alla scadenza. `requireAuth` rilegge l'account a ogni richiesta (vedi "Sospensione e chiusura delle sessioni") e mette in `req.auth.role` il ruolo di adesso. Le route riservate usano `requireRole('admin')`, che legge il ruolo dal database a ogni richiesta: chi viene declassato perde i privilegi alla richiesta successiva, e chi viene promosso li ha subito, senza rifare il login. Il ruolo non si legge mai dal corpo, dalla query o dalle intestazioni.
- **`/api/admin`.** Il router parte con `requireAuth` e poi `requireRole('admin')`, per tutte le sue route (un test controlla che una route aggiunta dopo non possa saltarli). Con un token mancante la risposta è `401`, per un `player` `403`, per un admin `200` (le route sono nella tabella sotto).
- **Non si può togliere il ruolo né sospendere l'ultimo admin.** Conta chi è admin e non è sospeso. La regola vale anche per due richieste nello stesso istante.
- **Registro delle azioni.** Ogni cambio di ruolo scrive una riga in `audit_log` (chi, quando, su chi, ruolo prima e dopo), nella stessa transazione del cambio. Un cambio rifiutato non lascia nessuna riga.

### Il ruolo nelle risposte, e la schermata

La registrazione, il login e il rinnovo rispondono con `{ accessToken, player, role }`: il ruolo sta **accanto** al giocatore e non dentro (il giocatore è ciò che il gioco mostra), ed è sempre e solo quello di chi fa la richiesta. Senza sessione il rinnovo risponde `role: null`.

Il frontend lo tiene in `state.player.role` e lo usa soltanto per decidere cosa **mostrare**: il pulsante "Amministrazione" nella hall compare solo a un admin, e la schermata (`ui.currentScreen === "admin"`) si apre solo se il ruolo è `admin`. Chi decide cosa è permesso resta il server: una richiesta rifiutata con `403` riporta il giocatore alla hall come giocatore, con un avviso. Un admin che si declassa da solo esce subito dall'area. Il ruolo cambia nel client al login o al rinnovo successivo, quindi un utente appena promosso lo vede al prossimo accesso.

### Le route di amministrazione

| Route | Cosa fa |
|---|---|
| `GET /api/admin/status` | `{ admin: true }`: serve a sapere se si è admin |
| `GET /api/admin/users?q=&role=&page=&limit=` | Utenti registrati, per nome, con totale. `q` è una parte del nome (senza badare alle maiuscole), `limit` al massimo 100. Mai l'hash della password. |
| `GET /api/admin/users/:playerId` | Un utente: nome, ruolo, crediti, data di registrazione, `inGame` |
| `PATCH /api/admin/users/:playerId` | `{ username }` **oppure** `{ role }`, uno alla volta. Il nome non può cambiare se il giocatore è in una partita non finita (`409`) né essere già in uso (`409`); il ruolo segue la regola dell'ultimo admin (`409`) |
| `POST /api/admin/users/:playerId/credits` | `{ amount, reason }`: accredito (positivo) o addebito (negativo), da 1 a 1.000.000, **con un motivo obbligatorio** (fino a 200 caratteri). Il saldo non scende mai sotto zero (`409`). Il giocatore vede il nuovo saldo subito (evento `gettoniAggiornati`) |
| `POST /api/admin/users/:playerId/suspend` | `{ reason }` (obbligatorio, fino a 200 caratteri): sospende l'utente e chiude le sue sessioni e connessioni (`404` se non esiste, `409` se sei tu o l'ultimo admin attivo). Risponde con l'utente (`suspended: true`) |
| `POST /api/admin/users/:playerId/unsuspend` | `{ reason }`: riabilita l'utente, che rientra con la sua password |
| `POST /api/admin/users/:playerId/sessions/revoke` | `{ reason }`: chiude tutte le sessioni dell'utente senza sospenderlo |
| `DELETE /api/admin/users/:playerId` | `{ reason }` (obbligatorio): elimina l'account, **senza ritorno** (vedi "Eliminazione di un account"). `404` se non esiste, `409` se sei tu, se è l'ultimo admin attivo o se sta giocando una partita in attesa o in corso. Risponde `{ playerId, credits }` (il saldo che è stato chiuso) |
| `POST /api/admin/users/:playerId/password/reset` | `{ reason }`: reimposta la password (vedi "Password provvisoria"). Risponde `{ user, temporaryPassword }` (`404` se non esiste, `409` se sei tu) |
| `GET /api/admin/games?status=&page=&limit=` | Le partite in attesa o in corso, dalla più vecchia, **solo metadati**: id, stato, quota, massimo di giocatori, crediti in palio (campo `montepremi`), data e nomi dei giocatori. Mai `mazzo`, cartelle, carte estratte né saldi. L'id di una partita privata è il suo codice: l'admin lo vede |
| `POST /api/admin/games/:gameId/cancel` | `{ reason }` (obbligatorio, fino a 200 caratteri): annulla una partita in attesa o in corso (`404` se non esiste, `409` se è già finita). Se era in corso, ogni giocatore **ancora presente** riceve la quota d'ingresso (`game_refund`); i premi già assegnati ma non ancora accreditati si perdono, perché la partita conta come mai giocata. Chi l'aveva lasciata ha già perso la quota e non è rimborsato. I giocatori ricevono `gameCancelled` `{ gameId, gettoni, refund }` |
| `GET /api/admin/settings` | I parametri di gioco (`values`), i limiti (`limits`) e i predefiniti (`defaults`), più `updatedAt` e `updatedBy` (chi li ha cambiati per ultimo) |
| `PATCH /api/admin/settings` | `{ values, reason }`: cambia uno o più dei sei parametri (`minPlayers` 2–10, `maxPlayers` 2–20, `requiredCredits` 1–10.000, `jollyHoldSeconds` 10–120, `jollyMaxDeclarations` 1–10, `drawCooldownSeconds` 3–30), con un **motivo obbligatorio** (fino a 200 caratteri). Numeri interi veri (una stringa non si converte); un valore fuori intervallo, una chiave sconosciuta o un massimo di giocatori sotto il minimo danno `400` e non cambiano nulla; `503` se il database non può scrivere. Risponde come la `GET`. Scrive una riga di audit `settings_changed`. Limite di 10 richieste al minuto |
| `GET /api/admin/notices` | L'avviso e la manutenzione, completi (anche un avviso non ancora visibile), con `updatedAt` e `updatedBy`, e, per l'avviso, `stato` (`nessuno`, `programmato`, `in_corso` o `scaduto`, calcolato dal server dal flag `active` e dalle date) e `inCorso` (`true` solo se i giocatori lo vedono adesso). Il flag `active` conservato non segue l'orologio: resta `true` dopo la fine della finestra, per questo serve `stato`. Le risposte di pubblicazione e ritiro portano lo stesso campo |
| `PUT /api/admin/announcement` | `{ message, severity, startsAt?, endsAt? }`: pubblica un avviso per tutti i giocatori e sostituisce il precedente. `message` è solo testo (1–280 caratteri, tagliato, mai interpretato come HTML), `severity` è `info` o `importante`, `endsAt` deve essere dopo `startsAt`. Aggiunge una riga nuova (l'avviso precedente resta nello storico, non più attivo) con un `id` più alto: chi ha chiuso un avviso non lo rivede finché non ne viene pubblicato un altro. Limite di richieste come le impostazioni |
| `DELETE /api/admin/announcement` | Ritira l'avviso (lo disattiva e resta nello storico). Non scrive nulla se non c'è un avviso attivo |
| `PUT /api/admin/maintenance` | `{ active, message?, endsAt? }`: accende (con il `message` obbligatorio) o spegne la manutenzione. `endsAt` è solo informativo: non spegne nulla da solo. Risponde anche `changed` (falso se lo stato era già quello) |
| `GET /api/status` | **Pubblica**, senza account: `{ maintenance, announcement }` con ciò che è visibile ora (`null` se non c'è). Nessun dato dei giocatori. `GET /api/health` ha anche `maintenance: true/false` |
| `GET /api/admin/stats` | Numeri della piattaforma, senza nomi: utenti registrati, in partita ora e admin; partite in attesa, in corso, finite e annullate; crediti in circolazione e in palio nelle partite in corso; crediti in palio distribuiti |
| `GET /api/admin/audit?targetId=&page=&limit=` | Il registro delle azioni, dalla più recente, filtrabile per utente |

La scheda «Parametri» della schermata Amministrazione usa le due route `/api/admin/settings`: un modulo con tutti e sei i parametri e un solo motivo, che manda solo i valori cambiati. Il server resta l'autorità (limiti e `maxPlayers >= minPlayers` sul risultato unito); la schermata controlla gli stessi limiti per mostrare l'errore nel campo, e mostra tradotto il messaggio del server se rifiuta.

- Chi agisce è sempre l'admin del token: un `actor` scritto nel corpo viene ignorato, come ogni campo sconosciuto.
- **Un admin può rettificare anche i propri crediti** e quelli di altri admin, sempre con motivo e traccia (nel registro attore e bersaglio coincidono). Il divieto di accreditarsi da soli non protegge nulla finché la Cassa dà crediti gratis a chiunque: da rivedere se i crediti avranno mai un valore reale.
- Sospensione, riabilitazione e chiusura delle sessioni cambiano l'account e scrivono la riga di audit (`user_suspended`, `user_unsuspended`, `sessions_revoked`, con il motivo) in un'unica transazione; se il database non risponde non cambia nulla e la risposta è `503`.
- L'annullamento di una partita rimborsa, toglie la partita e scrive la riga `game_cancelled` (con motivo e rimborsi) in un'unica transazione, dopo aver scritto ciò che la partita aveva ancora in coda; se il database non risponde, la partita e i crediti tornano come prima e la risposta è `503`.
- Una rettifica aggiorna i crediti in memoria del server e scrive in un'unica transazione il movimento (`admin_adjustment`) e la riga di audit; se il database non risponde, i crediti tornano come prima e la risposta è `503`.

### Avvisi e manutenzione

Gli stati stanno in due tabelle da una riga sola (`announcement` e `maintenance`, vedi [DATABASE.md](DATABASE.md)), si leggono all'avvio nella memoria del server e cambiano solo dopo che il database ha scritto; ogni cambio scrive la riga di audit nella stessa transazione (`announcement_published`, `announcement_withdrawn`, `maintenance_enabled`, `maintenance_disabled`, senza motivo: il messaggio è la spiegazione). A ogni cambio il server lo dice a tutti con gli eventi socket `avviso` (`{ announcement }`, l'avviso visibile ora o `null`) e `manutenzione` (`{ maintenance }`, `null` se spenta); il client li rilegge da `GET /api/status` anche a ogni connessione. Un avviso con inizio o fine futuri ha un timer sul server che lo dice di nuovo quando compare o sparisce.

**Cosa blocca la manutenzione**, a chi non è admin, con `503` e `code: "MAINTENANCE"` (e `retryAfter` se l'ora di fine è futura): la registrazione, la creazione di una partita, l'ingresso in una partita (per chi non è già dentro) e l'avvio di una partita in attesa. Una partita piena che era in attesa **non parte da sola** finché la manutenzione è accesa, e parte quando viene spenta. **Restano aperti:** l'accesso (login), le partite già iniziate, le estrazioni e il Jolly, l'uscita da una partita, la presa di crediti, l'eliminazione dell'account e lo storico. Un admin non è mai bloccato (anche l'avvio automatico è sospeso per ogni partita: un admin che vuole giocare durante la manutenzione avvia la partita a mano).

Nell'app: un banner in cima a ogni schermata per l'avviso (chiudibile; la chiusura si ricorda nel browser con l'`id` dell'avviso) e per la manutenzione agli admin e a chi è in una partita; chi non è in una partita (e non è admin) vede la schermata di manutenzione al posto della hall, e chi non ha un account vede la schermata con il collegamento «Sono un amministratore» per entrare. La scheda «Avvisi» della schermata Amministrazione pubblica e ritira l'avviso e accende e spegne la manutenzione.

### Creare il primo admin

Nessuna route crea un admin: si fa dal terminale del server, con lo script `admin:promote`, che usa il `DATABASE_URL` del `.env` del backend.

```bash
npm --prefix backend run admin:promote -- <nome utente>
npm --prefix backend run admin:promote -- --demote <nome utente>
```

1. L'utente si registra normalmente sul sito.
2. L'operatore lancia lo script sul server. Con Docker: `docker compose exec backend npm run admin:promote -- <nome utente>`.
3. Lo script risponde `<nome> is now an admin.` (oppure `is already an admin.` se lo era). Il token già in uso funziona subito, senza rifare il login.

Lo script esce con `0` se è andato a buon fine, `1` se l'utente non esiste, se manca `DATABASE_URL`, se il database non è aggiornato (`npm run db:migrate`) o se si tenta di togliere il ruolo all'ultimo admin, `2` se gli argomenti sono sbagliati. Non stampa password né hash. Il registro delle azioni lo segna come eseguito dal sistema. È anche l'uscita di emergenza: se non resta nessun admin, si promuove un utente con lo stesso comando. Richiede PostgreSQL: senza `DATABASE_URL` gli account sono in memoria e nessuno è admin.

## Configurazione

| Variabile | Default | Descrizione |
|---|---|---|
| `JWT_SECRET` | casuale fuori produzione | **Obbligatoria in produzione**, almeno 32 caratteri. Senza, il server non parte. Si genera con `openssl rand -hex 48` |
| `ACCESS_TOKEN_TTL_SECONDS` | `900` | Durata dell'access token |
| `REFRESH_TOKEN_TTL_DAYS` | `7` | Durata del refresh token |
| `REFRESH_REUSE_GRACE_SECONDS` | `10` | Tempo in cui un refresh token già sostituito viene accettato |
| `COOKIE_SECURE` | `true` in produzione | Invia il cookie solo su HTTPS |
| `COOKIE_SAMESITE` | `strict` | Usa `none`, con `COOKIE_SECURE=true`, solo se frontend e backend stanno su domini diversi |
| `TRUST_PROXY` | `0` | Numero di reverse proxy davanti al server. Serve per riconoscere l'IP reale nei limiti di tentativi: `1` dietro Nginx, `3` su Render dietro Cloudflare. Deve essere esatto (vedi `docs/DEPLOYMENT.md`) |

Fuori produzione, senza `JWT_SECRET` ne viene generato uno a ogni avvio: gli access token smettono di valere al riavvio, ma il frontend li rinnova da solo.

Cambiare `JWT_SECRET` in produzione invalida tutti gli access token. I refresh token continuano a funzionare.

**In produzione serve HTTPS.** Con `COOKIE_SECURE=true` su HTTP il browser scarta il cookie, e ricaricando la pagina bisogna rifare il login. Per provare il build di produzione in locale o in rete senza HTTPS, imposta `COOKIE_SECURE=false`.

## Giocatori già esistenti

I giocatori creati prima dell'autenticazione non hanno un account e nessuno può più accedervi. Restano nel database con i loro crediti e movimenti, senza effetti sui nuovi account. Registrandosi con lo stesso nome si crea un nuovo giocatore.

Senza `DATABASE_URL` anche gli account stanno in memoria e si perdono al riavvio.

## Limiti noti

- Chi ha dimenticato la password e **non ha un'e-mail verificata** (o ha cambiato indirizzo e non l'ha verificato) non può recuperarla da solo: dipende ancora dall'amministrazione, che gli dà una password provvisoria.
