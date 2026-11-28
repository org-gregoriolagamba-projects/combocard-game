# E-mail sull'account e verifica con codice

Issue #168, prima parte della #44. Branch `feature/email-sull-account`.

## Obiettivo

Ogni account ha un'e-mail, verificata con un codice di 6 cifre mandato per posta. È la base del recupero password (seconda parte, #44): senza un'e-mail verificata il recupero non può partire. **Nuovi account:** l'e-mail è obbligatoria alla registrazione. **Account già esistenti** (di prova, l'app non è pubblicata): restano senza e-mail finché non la aggiungono. **Chi ha l'e-mail non ancora verificata gioca lo stesso**: in hall vede una barra che lo invita a verificarla.

**Fuori da questa attività:** il recupero della password (`forgot`, `reset`), l'accesso con l'e-mail, l'autenticazione a due fattori, messaggi di marketing, qualsiasi altra e-mail oltre al codice di verifica.

## Decisioni già prese

- L'e-mail è obbligatoria per i nuovi account; un codice di recupero parte solo verso e-mail verificate (#44, 22/11/2026).
- Le due attività sono in sequenza: questa prima, il recupero poi (28/11/2026).
- Chi non ha verificato può giocare, con un avviso (28/11/2026).
- Il fornitore è **Resend**, dietro un'interfaccia sostituibile. L'app gira su Render (piano gratuito), che blocca le porte SMTP: l'invio è una chiamata HTTPS.
- I crediti non c'entrano: nessuna e-mail parla di denaro (`docs/CREDITI_DI_GIOCO.md`).

## Dati

**Migrazione `backend/db/migrations/015_account_email.sql`:**

| Dove | Cosa |
|---|---|
| `user_accounts` | `email TEXT` (salvata in minuscolo, tagliata, al massimo 254 caratteri), `email_verified_at TIMESTAMPTZ`. Vincoli: `email IS NULL OR email = lower(email)`; `email_verified_at IS NULL OR email IS NOT NULL` |
| Indice | `UNIQUE (email) WHERE email_verified_at IS NOT NULL`: l'unicità vale **solo tra le e-mail verificate**. Chi si registra con l'indirizzo di un altro non lo occupa: lo ottiene chi lo verifica per primo |
| `email_codes` | `player_id TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE`, `purpose TEXT NOT NULL CHECK (purpose IN ('verify_email','password_reset'))`, `email TEXT NOT NULL` (l'indirizzo a cui è stato mandato), `code_hash TEXT NOT NULL`, `attempts INTEGER NOT NULL DEFAULT 0`, `expires_at TIMESTAMPTZ NOT NULL`, `created_at TIMESTAMPTZ NOT NULL DEFAULT now()`, `PRIMARY KEY (player_id, purpose)` |

`password_reset` serve alla seconda attività: la tabella nasce già pronta. Un account ha **al massimo un codice per scopo**: uno nuovo sostituisce il vecchio. Un codice usato si cancella; uno scaduto o con i tentativi finiti resta fino al prossimo invio per quell'account o fino alla pulizia (sotto).

**Configurazione** (`backend/src/config/mail.js`, valori in `backend/.env.example`; i file `.env` non si toccano):

| Variabile | Predefinito | Significato |
|---|---|---|
| `MAIL_PROVIDER` | `console` fuori dalla produzione | `resend`, `console` o `memory` |
| `RESEND_API_KEY` | – | chiave API di Resend |
| `MAIL_FROM` | – | mittente, ad esempio `ComboCard <no-reply@combocard.it>` |
| `EMAIL_CODE_TTL_MINUTES` | 10 | durata del codice |
| `EMAIL_CODE_MAX_ATTEMPTS` | 5 | tentativi per codice |
| `EMAIL_CODE_RESEND_SECONDS` | 60 | attesa tra due invii allo stesso account |

**In produzione** il server non parte se `MAIL_PROVIDER` non è `resend` con `RESEND_API_KEY` e `MAIL_FROM` valorizzati, come per `JWT_SECRET`. `console` in produzione è ammesso solo con `MAIL_ALLOW_CONSOLE=true` (prove su un server vero) e `memory` solo con `MAIL_ALLOW_MEMORY=true` (le prove end-to-end della CI girano con `NODE_ENV=production`); con `memory` il server stampa un avviso forte, e non va mai impostato su un server vero perché espone i codici.

## Servizi

**`backend/src/services/mail.service.js`:** `sendMail({ to, subject, text })`. Tre trasporti scelti da `MAIL_PROVIDER`:
- `resend`: `fetch` verso l'API HTTPS di Resend, timeout 5 secondi, senza dipendenze nuove. Un errore o un timeout lancia `MailError` (senza l'indirizzo nel messaggio).
- `console`: scrive in console il destinatario e il testo. Mai in produzione senza scelta esplicita.
- `memory`: tiene i messaggi in un elenco in memoria, per le prove (vedi «Prove»).

**`backend/src/services/emailCode.service.js`:**
- `generateCode()`: 6 cifre da `crypto.randomInt(0, 1_000_000)`, con zeri iniziali.
- `hashCode(playerId, purpose, code)`: HMAC-SHA256 con la chiave derivata da `JWT_SECRET` e il contesto `email-code`; il confronto usa `crypto.timingSafeEqual`. Cambiare `JWT_SECRET` invalida i codici in attesa.
- `requestVerification(store, account, { email })`: emette un codice con lo store, manda il messaggio e restituisce `{ sent: true }` o `{ sent: false, reason: "cooldown" | "mail" }`. Il testo è in italiano, breve: il codice, la durata in minuti e «se non sei stato tu, ignora questo messaggio». Non contiene altro: né il nome utente né collegamenti.

## Store

Metodi nuovi sia nello store in memoria sia in quello PostgreSQL. Quelli che cambiano un account scrivono la riga di audit **nella stessa transazione**.
- `createAccount(player, { username, usernameKey, passwordHash, email })`: ora salva anche l'e-mail (non verificata).
- `findAccountById` e `findAccountByUsernameKey` restituiscono anche `email` e `emailVerified` (stessa riga, nessuna lettura in più). Nessuna risposta copia l'account intero: ogni risposta costruisce il suo campo `email`.
- `setAccountEmail(playerId, email, { actor })`: imposta l'indirizzo come non verificato, cancella il codice di verifica in sospeso dell'account, scrive `email_changed` (dettagli: `hadEmail`, `wasVerified`; **mai l'indirizzo**). Restituisce `{ email, changed }`.
- `issueEmailCode(playerId, purpose, { email, codeHash, ttlSeconds, cooldownSeconds })`: blocca la riga dell'account, rifiuta con `{ issued: false, retryAfter }` se l'ultimo codice è più recente di `cooldownSeconds`, altrimenti sostituisce il codice. Cancella anche, per tutti, i codici scaduti da più di un giorno.
- `verifyEmailCode(playerId, purpose, { codeHash, maxAttempts, actor })`: in una transazione blocca la riga del codice; senza codice, scaduto o con i tentativi finiti risponde `{ status: "invalid" }`; altrimenti **aumenta i tentativi** (anche se sbagliato: la modifica resta) e confronta a tempo costante. Se coincide segna l'e-mail come verificata (`UPDATE … WHERE email = code.email`), cancella il codice e scrive `email_verified`: `{ status: "verified" }`. Se un altro account ha già verificato lo stesso indirizzo (violazione dell'indice) risponde `{ status: "taken" }`.
- `deleteAccount` (esistente) cancella anche i codici dell'account, nella stessa transazione. L'e-mail se ne va con la riga di `user_accounts`.
- `listAccounts` restituisce anche `email` e `emailVerified`: **solo il servizio di amministrazione li legge, e maschera l'indirizzo** prima di rispondere.

Se lo store non riesce a scrivere: `503` «Storage temporarily unavailable» e lo stato in memoria non cambia.

## Route

Tutte con uno schema Joi in `schemas.js`, applicato da `validate`. Le route con token usano `requireAuth`: il giocatore è `req.auth.playerId`, mai il corpo. Nessuna risposta mette l'e-mail di un altro giocatore.

| Route | Accesso | Corpo e comportamento |
|---|---|---|
| `POST /api/auth/register` | Pubblico | Aggiunge `email` (obbligatoria, formato valido, minuscola, 254 caratteri al massimo). Crea l'account e manda il codice. **Se l'invio fallisce l'account si crea lo stesso**: la risposta ha `email.codeSent: false`. `409` «Email already in use» se un altro account ha già **verificato** quell'indirizzo |
| `PUT /api/auth/email` | Token | `{ email, password }`: ricontrolla la password (`400` se sbagliata), imposta l'indirizzo come non verificato e manda il codice. `409` se è già verificato da un altro account; `400` se è lo stesso indirizzo già impostato |
| `POST /api/auth/email/code` | Token | Manda un altro codice. `409` se non c'è un indirizzo o è già verificato; `429` con `retryAfter` (secondi) se l'ultimo invio è più recente di 60 secondi; `503` se l'invio fallisce |
| `POST /api/auth/email/verify` | Token | `{ code }` (esattamente 6 cifre). Codice sbagliato, scaduto, già usato, oltre i 5 tentativi o mai emesso: lo **stesso** `400` «Invalid or expired code». `409` se l'indirizzo è stato verificato da un altro account |

- **Risposta dell'e-mail:** nelle risposte di registrazione, accesso, rinnovo della sessione e delle quattro route sopra c'è `email: { address, verified, codeSent? } | null`, accanto a `role` (non dentro `player`: il giocatore è ciò che mostra il gioco). È l'indirizzo **del giocatore che chiede**.
- **Intestazioni:** le risposte che portano un indirizzo o riguardano un codice hanno `Cache-Control: no-store`.
- **Limiti di richieste:** la registrazione ha `strictLimiter`. Le tre route con il token hanno un limite nuovo, `emailLimiter`, per giocatore (per IP se manca il token): 10 richieste all'ora per invio e 10 al minuto per la verifica. Oltre, `429`. Più l'attesa di 60 secondi e i 5 tentativi per codice.
- **Maiuscole e minuscole:** l'indirizzo si taglia e si porta in minuscolo prima di tutto (confronto, salvataggio, schema).
- **Manutenzione e termini:** queste route non sono bloccate dalla manutenzione (la registrazione sì, come oggi) né dal blocco dei termini.

## Sicurezza

- Il codice non compare mai in chiaro nei log, nel registro, nelle risposte né nelle e-mail del registro. Nemmeno l'indirizzo: log e registro hanno solo l'identificativo del giocatore.
- Un codice sbagliato non dice se l'indirizzo esiste o se il codice è scaduto.
- **Limite noto:** la registrazione con un indirizzo già verificato da un altro account risponde `409`, quindi rivela che quell'indirizzo ha un account. È un compromesso accettato; lo limita `strictLimiter`. Il recupero (seconda parte) risponderà invece in modo identico.
- **Pulizia:** i codici scaduti da più di un giorno si cancellano a ogni invio di un codice e all'avvio del server.

## Frontend

- **Stato:** il thunk e la slice dell'accesso conservano `email` (`{ address, verified }`) accanto al ruolo. L'e-mail non entra in `players`, nelle partite né negli eventi in tempo reale.
- **Registrazione:** campo «E-mail» (tipo `email`, `autocomplete="email"`), obbligatorio; l'errore `409` dice «Questo indirizzo è già in uso».
- **`EmailBanner`** in hall: se manca l'e-mail («Aggiungi la tua e-mail: senza, non puoi recuperare la password») o non è verificata («Verifica la tua e-mail: senza, non puoi recuperare la password»), con il pulsante che apre la finestra. Non blocca nulla. Appare a tutti, anche agli admin: anche per loro il recupero richiede un'e-mail verificata.
- **Finestra di verifica** (`VerificaEmailDialog`): campo da 6 cifre (`inputmode="numeric"`, `autocomplete="one-time-code"`), «Invia un altro codice» spento con il conto alla rovescia dei 60 secondi (da `retryAfter` o dall'ultimo invio), messaggi generici. Alla verifica la barra sparisce.
- **Cambio e-mail:** nell'area dell'account, dove c'è «Elimina il mio account», un pulsante «Cambia e-mail» apre una finestra con il nuovo indirizzo e la password; poi si passa alla verifica.
- Layout da smartphone, pulsanti da almeno 44 px, testi in italiano. Il campo e il codice non compaiono nei messaggi di errore.

## Amministrazione e registro

- **Registro:** `email_verified` e `email_changed`, con le frasi nell'`AuditPanel` («ha verificato l'e-mail», «ha cambiato l'e-mail»). I dettagli non contengono l'indirizzo.
- **Scheda Utenti:** per ogni utente «E-mail verificata» o «E-mail non verificata» o «Nessuna e-mail», e l'indirizzo **mascherato** (prima lettera, asterischi, dominio: `a***@gmail.com`). L'admin non vede mai l'indirizzo intero.

## Eliminazione dell'account

`deleteAccount`, in memoria e in PostgreSQL, cancella e-mail e codici nella stessa transazione. Una prova controlla che dopo l'eliminazione non resti nessuna riga con quell'indirizzo né in `user_accounts` né in `email_codes`.

## Testi legali

- **Informativa:** nuovo dato (l'e-mail), a cosa serve (verificare l'account e, con la seconda attività, recuperare la password), base (esecuzione del servizio, art. 6.1.b), quanto la teniamo (finché c'è l'account) e come (codici salvati come hash, validi 10 minuti, cancellati quando si usano o alla successiva operazione). Dove oggi dice che non raccogliamo e-mail, dice ora il contrario.
- **Fornitori:** Resend (Plus Five Five, Inc., Stati Uniti; invio dei messaggi) in `frontend/src/config/legale.js` con `fuoriSee: true` e il DPA `https://resend.com/legal/dpa`; nota che **metadati, log e registri API restano negli Stati Uniti anche con la regione UE** (documentazione di Resend, 28/11/2026) e che i tempi di conservazione di Resend non sono dichiarati.
- **Termini:** nuova versione `2026-2` (`TERMS_VERSION` in `backend/src/config/legale.js` e `versione` in `frontend/src/config/legale.js`): chi è già iscritto li riaccetta.
- **Controllo di rilascio:** `check-docs --release` deve continuare a segnalare solo `vigenteDal`.

## Errori

Corpo non valido `400`; codice non valido `400` generico; e-mail già verificata da altri `409`; attesa non finita `429` con `retryAfter`; invio non riuscito `503` per le richieste di codice (la registrazione invece riesce, con `codeSent: false`); database non scrivibile `503` e nessuna modifica in memoria. Nessun errore contiene un indirizzo o un codice.

## Prove

- **Backend:** schemi (formato, maiuscole, 6 cifre); `mail.service` (trasporti, timeout, errore senza indirizzo); `emailCode.service` (generazione, hash, confronto); store in memoria e PostgreSQL (migrazione, unicità solo tra le verificate, sostituzione del codice, attesa, tentativi che restano anche se sbagliati, verifica, `taken`, audit nella stessa transazione, eliminazione dei codici); controller e route (registrazione che riesce anche con invio fallito, `409`, `429`, `no-store`, e-mail mai nelle viste delle partite né negli eventi); configurazione di produzione (rifiuta `memory` e `console` senza scelta).
- **Frontend:** campo e-mail nella registrazione, barra, finestra del codice con conto alla rovescia, cambio e-mail, scheda Utenti con indirizzo mascherato, registro.
- **End-to-end (Playwright):** registrazione con e-mail, il codice letto dalla cassetta di prova, verifica giusta e sbagliata, cambio e-mail, e-mail non visibile agli altri, eliminazione. **Cassetta di prova:** con `MAIL_PROVIDER=memory` esiste `GET /api/test/outbox?to=<indirizzo>`, che risponde con i messaggi inviati a quell'indirizzo e non esiste altrimenti (`404`). La CI e la runner locale avviano il server con `MAIL_PROVIDER=memory` e `MAIL_ALLOW_MEMORY=true`.

## Documenti da aggiornare

`docs/AUTH.md` (route, flusso, limiti noti: la riga sul recupero password e sull'e-mail diventa «manca il recupero (#44)»), `docs/DATABASE.md` (colonne, tabella, azioni di audit), `docs/DEPLOYMENT.md` (Resend: dominio, chiave, `MAIL_FROM`, i record che indica Resend per il dominio, copiati così come sono (se chiede un `SPF` sul dominio principale va unito a quello di OVH: uno solo), `DMARC`, tutti su Cloudflare senza toccare i record `MX`; variabili), `backend/.env.example`, `README.md` (route), `TEST_SUITE.md` se cambia la struttura, `docs/CREDITI_DI_GIOCO.md` non cambia.

## Deciso nel piano

- Il testo dell'e-mail: il codice, la durata in minuti e «se non sei stato tu, ignora questo messaggio»; senza collegamenti né nome utente (Task 2 del piano).
- «Cambia e-mail» sta in hall, accanto a «Elimina il mio account» (Task 9).
