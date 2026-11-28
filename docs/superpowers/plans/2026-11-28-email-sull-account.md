# E-mail sull'account: piano di lavoro

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ogni account ha un'e-mail (obbligatoria alla registrazione), verificata con un codice di 6 cifre mandato con Resend.

**Architecture:** Un servizio di invio con tre trasporti (`resend`, `console`, `memory`); un servizio dei codici (generazione, hash HMAC, confronto); metodi nuovi negli store (memoria e PostgreSQL) che tengono insieme account, codici e registro in una transazione; quattro route sotto `/api/auth`; nel frontend una barra, due finestre e un campo nella registrazione.

**Tech Stack:** Node 20, Express 5, Joi, PostgreSQL (`pg`), `fetch` nativo, React 19, Redux Toolkit, Tailwind, Jest, Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-11-28-email-sull-account-design.md` (issue #168, parte della #44).

## Global Constraints

- Nessuna dipendenza nuova: Resend si chiama con `fetch`, timeout 5 secondi.
- I file `.env` non si toccano: le variabili stanno in `backend/.env.example`.
- **Persistenza:** ogni modifica ad account, e-mail e codici passa da `req.store`, in memoria e su PostgreSQL, con il registro di audit nella stessa transazione.
- **Autenticazione:** nelle route con token il giocatore è `req.auth.playerId`, mai il corpo.
- **Visibilità:** l'e-mail non compare nelle partite né negli eventi in tempo reale; nessuna risposta copia l'account intero.
- **Validazione:** ogni route con un corpo ha uno schema in `backend/src/validation/schemas.js`.
- Mai il codice né l'indirizzo in chiaro in log, registro, risposte o messaggi di errore (tranne il campo `email` della risposta al proprietario).
- La regola dei crediti resta: `backend/__tests__/rules/credits-rule.test.js` deve restare verde (nessuna parola di denaro nell'interfaccia).
- Codice e test in inglese, testi dell'interfaccia in italiano. Branch `feature/email-sull-account`; commit che finiscono con `Part of #168` e la riga `Co-Authored-By`.
- Migrazione `015`; versione dei termini `2026-2`.
- Comandi: backend `npm --prefix backend test -- <file>`; PostgreSQL solo con `TEST_DATABASE_URL=postgresql://combocard:combocard@127.0.0.1:5432/combocard_test` (mai `combocard`); frontend `npm --prefix frontend run test:run -- <file>`; lint `npm run lint`; end-to-end con la runner in `/tmp/claude-1000/e2e-run.sh`.

## Rulings del piano

- **`memory` in produzione:** la CI end-to-end (`.github/workflows/e2e.yml`) gira con `NODE_ENV=production`, quindi `memory` non può essere vietato del tutto. Ruling: `memory` è ammesso in produzione solo con `MAIL_ALLOW_MEMORY=true`, come `console` con `MAIL_ALLOW_CONSOLE=true`; il server stampa un avviso forte all'avvio. Costo se sbagliato: chi lo imposta su un server vero espone i codici (la documentazione lo vieta). La specifica va allineata (stesso commit di questo piano).
- **`requestVerification`** sta in `emailCode.service.js` ma si scrive nel Task 5, perché usa lo store del Task 3.

## Review Focus

1. **Tentativi in parallelo:** 10 codici sbagliati insieme non superano mai i 5 tentativi, e dopo il quinto anche il codice giusto è rifiutato (Task 4).
2. **Codice di un indirizzo vecchio:** dopo `setAccountEmail` il codice emesso per l'indirizzo precedente non verifica più niente (Task 3 e 4).
3. **Due account, stesso indirizzo:** se verificano insieme, uno solo ottiene `verified`, l'altro `taken` e il suo indirizzo resta non verificato (Task 4).
4. **Registrazione con invio fallito o indirizzo preso:** invio fallito → account creato con `codeSent: false`; indirizzo già verificato da altri → `409` e nessun giocatore rimasto in `gameState.players` (Task 5).
5. **Fughe:** un errore d'invio non scrive l'indirizzo nei log; il codice non esce da nessuna risposta; la vista di una partita non ha l'e-mail di nessuno (Task 1, 5).

---

### Task 1: Configurazione e servizio di invio

**Files:**
- Create: `backend/src/config/mail.js`, `backend/src/services/mail.service.js`
- Modify: `backend/src/server.js` (chiama `assertMailConfig()` accanto a `assertAuthConfig()`), `backend/.env.example`
- Test: `backend/__tests__/config/mail.config.test.js`, `backend/__tests__/services/mail.service.test.js`

**Interfaces:**
- Produces: `loadMailConfig(env, nodeEnv)` → `{ provider, resendApiKey, from, allowConsole, allowMemory, codeTtlMinutes, codeMaxAttempts, codeResendSeconds }`; `default mailConfig` (da `process.env`); `assertMailConfig(cfg = mailConfig, nodeEnv = config.nodeEnv)` (lancia); `sendMail({ to, subject, text }): Promise<void>` (lancia `MailError`); `getOutbox(to): Array<{ to, subject, text }>`; `clearOutbox()`.

- [ ] **Step 1: test della configurazione** (`mail.config.test.js`): predefiniti fuori dalla produzione (`provider: "console"`, 10, 5, 60); in produzione senza `MAIL_PROVIDER` `assertMailConfig` lancia; `resend` senza `RESEND_API_KEY` o senza `MAIL_FROM` lancia; `console` in produzione lancia senza `MAIL_ALLOW_CONSOLE=true` e passa con; `memory` lo stesso con `MAIL_ALLOW_MEMORY`; un valore sconosciuto di `MAIL_PROVIDER` lancia.
- [ ] **Step 2: test del servizio** (`mail.service.test.js`, `jest.spyOn(globalThis, "fetch")`): `resend` fa `POST https://api.resend.com/emails` con `Authorization: Bearer <chiave>` e corpo `{ from, to: [to], subject, text }`; una risposta non 2xx lancia `MailError` il cui messaggio **non contiene l'indirizzo**; un `fetch` che rifiuta con `AbortError` (timeout) lancia `MailError`; `memory` conserva i messaggi e `getOutbox("a@x.it")` restituisce solo quelli per quell'indirizzo; `console` scrive in console e non lancia; un errore d'invio non scrive l'indirizzo in `console.error`.
- [ ] **Step 3:** esegui `npm --prefix backend test -- __tests__/config/mail.config.test.js __tests__/services/mail.service.test.js`. Atteso: FAIL (moduli mancanti).
- [ ] **Step 4:** implementa i due moduli con le firme sopra; `fetch` con `AbortSignal.timeout(5000)`; `MailError extends Error` senza dati personali nel messaggio; aggiungi le variabili di `mailConfig` a `.env.example` (tutte commentate con il significato, `MAIL_PROVIDER` e `MAIL_ALLOW_*` incluse); in `server.js` chiama `assertMailConfig()` e, se `provider === "memory"`, stampa un avviso forte.
- [ ] **Step 5:** stessi test, atteso PASS; poi `npm --prefix backend test`.
- [ ] **Step 6: commit** `Add the mail configuration and the mail service`.

### Task 2: Aiuti per i codici

**Files:**
- Create: `backend/src/services/emailCode.service.js`
- Test: `backend/__tests__/services/emailCode.service.test.js`

**Interfaces:**
- Produces: `generateCode(): string` (6 cifre, zeri iniziali); `hashCode(playerId, purpose, code, secret = config.jwtSecret): string` (HMAC-SHA256 esadecimale, contesto `email-code`); `codesEqual(a, b): boolean` (a tempo costante, `false` se le lunghezze differiscono); `buildVerificationMessage({ code, ttlMinutes }): { subject, text }`.

- [ ] **Step 1: test:** `generateCode` con `crypto.randomInt` simulato a 42 dà `"000042"` e in 1000 chiamate è sempre `/^\d{6}$/`; `hashCode` è uguale per gli stessi dati e diverso se cambia giocatore, scopo, codice o segreto; `codesEqual` vero per hash uguali, falso per diversi e per lunghezze diverse; il messaggio contiene il codice, «10 minuti» (con `ttlMinutes: 10`) e «se non sei stato tu, ignora questo messaggio», non contiene `http`, né «euro», né il nome utente.
- [ ] **Step 2:** esegui il file. Atteso: FAIL.
- [ ] **Step 3:** implementa le quattro funzioni (`timingSafeEqual` su buffer della stessa lunghezza).
- [ ] **Step 4:** esegui il file. Atteso: PASS.
- [ ] **Step 5: commit** `Add the helpers of the e-mail codes`.

### Task 3: Store in memoria

**Files:**
- Modify: `backend/src/db/store.js` (`createMemoryStore`)
- Test: `backend/__tests__/db/store.email.test.js`

**Interfaces** (contratto di entrambi gli store, il Task 4 lo ripete su PostgreSQL):
- `createAccount(player, { username, usernameKey, passwordHash, email = null })`: l'e-mail si salva non verificata, già normalizzata dal chiamante.
- `findAccountById`, `findAccountByUsernameKey`, `getAccount` e gli elementi di `listAccounts` aggiungono `email: string | null` e `emailVerified: boolean`.
- `emailTaken(email, { exceptPlayerId = null }): Promise<boolean>`: vero solo se un **altro** account l'ha verificata.
- `setAccountEmail(playerId, email, { actor }): Promise<{ email, changed } | null>`: non verificata, cancella il codice `verify_email` in sospeso, audit `email_changed` con `{ hadEmail, wasVerified }`; `changed: false` se è lo stesso indirizzo; `null` se l'account non c'è.
- `issueEmailCode(playerId, purpose, { email, codeHash, ttlSeconds, cooldownSeconds }): Promise<{ issued: true, expiresAt } | { issued: false, retryAfter }>`.
- `verifyEmailCode(playerId, purpose, { codeHash, maxAttempts, actor }): Promise<{ status: "verified" | "invalid" | "taken" }>`: audit `email_verified` (senza indirizzo né codice).
- `deleteExpiredEmailCodes({ olderThanSeconds = 86400 } = {}): Promise<number>`.
- `deleteAccount` cancella anche i codici.

- [ ] **Step 1: test** (`jest.useFakeTimers()` per l'orologio; nomi): `stores the address given, not verified`; `findAccountById returns the e-mail and whether it is verified`; `setAccountEmail makes the address not verified, drops the pending code and writes email_changed without the address`; `setAccountEmail on the same address changes nothing`; `issueEmailCode replaces the code, and inside the cooldown it refuses with retryAfter`; `the right code verifies, deletes the code and writes email_verified`; `a wrong code counts a try, and after the maximum even the right code is invalid`; `an expired code is invalid`; `a code issued for the old address is invalid after setAccountEmail`; `the same address verified by another account gives taken and stays not verified`; `emailTaken is true only for an address verified by another account`; `deleteAccount removes the codes`; `deleteExpiredEmailCodes removes only the codes expired for more than a day`; `no audit event of these operations contains the address or the code`.
- [ ] **Step 2:** esegui `npm --prefix backend test -- __tests__/db/store.email.test.js`. Atteso: FAIL.
- [ ] **Step 3:** implementa nello store in memoria (una `Map` dei codici per `playerId:purpose`; l'indirizzo si confronta così com'è, in minuscolo); `verifyEmailCode` aumenta i tentativi prima del confronto.
- [ ] **Step 4:** stesso file, atteso PASS; poi `npm --prefix backend test`.
- [ ] **Step 5: commit** `Keep the e-mail and its codes in the memory store`.

### Task 4: Migrazione 015 e store PostgreSQL

**Files:**
- Create: `backend/db/migrations/015_account_email.sql`
- Modify: `backend/src/db/store.js` (`createPostgresStore`)
- Test: `backend/__tests__/db/postgres.integration.test.js` (nuovo `describe("e-mail on the account")`)

**Interfaces:** gli stessi del Task 3. Migrazione come nella specifica («Dati»); i nomi dell'indice e dei vincoli sono `user_accounts_verified_email_idx`, `user_accounts_email_check`, `user_accounts_email_verified_check`.

- [ ] **Step 1: test** (con `TEST_DATABASE_URL` di `combocard_test`): tutti i casi del Task 3; più: `the migration leaves the accounts that exist without an e-mail`; `two accounts can hold the same address not verified, only one can verify it`; `ten wrong codes at the same time count at most the maximum, and then the right code is refused`; `two accounts verifying the same address at the same time: one verified, one taken`; `the code is deleted with the account and no row keeps the address`; `a failed verification keeps the try that was counted`.
- [ ] **Step 2:** `TEST_DATABASE_URL=… npm --prefix backend test -- __tests__/db/postgres.integration.test.js -t "e-mail on the account"`. Atteso: FAIL.
- [ ] **Step 3:** scrivi `015_account_email.sql` (nome del file, vincoli e indice come sopra, `email_codes` con `PRIMARY KEY (player_id, purpose)`); implementa i metodi: `issueEmailCode` serializza per account con `SELECT … FROM user_accounts WHERE player_id = $1 FOR UPDATE` e confronta `now() - created_at` in SQL, poi `INSERT … ON CONFLICT (player_id, purpose) DO UPDATE`; `verifyEmailCode` blocca la riga del codice con `FOR UPDATE`, aumenta `attempts` **e conferma anche se il codice è sbagliato**, usa un `SAVEPOINT` attorno all'`UPDATE user_accounts` per intercettare `23505` dell'indice e rispondere `taken` senza perdere il tentativo; `deleteAccount` aggiunge `DELETE FROM email_codes WHERE player_id = $1`; `createAccount`, `findAccount*`, `getAccount` e `listAccounts` leggono le due colonne; l'audit di `setAccountEmail` e `verifyEmailCode` è nella stessa transazione.
- [ ] **Step 4:** stesso comando, atteso PASS; poi l'intera suite con il database: `TEST_DATABASE_URL=… npm --prefix backend test`.
- [ ] **Step 5: commit** `Add the migration 015 and the e-mail in the PostgreSQL store`.

### Task 5: Registrazione con e-mail e route (backend)

**Files:**
- Modify: `backend/src/validation/schemas.js`, `backend/src/middleware/rateLimiter.middleware.js`, `backend/src/controllers/auth.controller.js`, `backend/src/routes/auth.routes.js`, `backend/src/services/emailCode.service.js` (il `429` con `retryAfter` si costruisce con `Object.assign(new AppError(…, 429), { retryAfter })`, come fa già il gestore degli errori)
- Modify (aggiornare per l'e-mail obbligatoria): `e2e/tests/helpers/auth.js` (nuova `uniqueEmail(base)`, usata da `registerPlayer`), i 6 file e2e che chiamano `/api/auth/register` direttamente (`terms`, `notices`, `admin-delete` e gli altri trovati con `grep -rln "auth/register" e2e/tests`), `backend/__tests__/controllers/auth.controller.test.js` (`CREDENTIALS` con `email`), `backend/__tests__/validation/schemas.test.js`
- Test: `backend/__tests__/controllers/auth.controller.test.js`, `backend/__tests__/controllers/auth.email.test.js`, `backend/__tests__/validation/schemas.test.js`, `backend/__tests__/middleware/rateLimiter.email.test.js`, `backend/__tests__/routes/auth.routes.test.js`, `backend/__tests__/controllers/game.visibility.test.js`

**Interfaces:**
- Consumes: Task 1 (`sendMail`, `mailConfig`), Task 2, Task 3/4.
- Produces: `requestVerification(store, { playerId, email }, { now }): Promise<{ sent: true } | { sent: false, reason: "cooldown", retryAfter } | { sent: false, reason: "mail" }>` in `emailCode.service.js`; `registerSchema` con `email`; `setEmailSchema = { email, password }`; `verifyEmailSchema = { code }` (esattamente `^\d{6}$`); `emailLimiter` e `emailVerifyLimiter` (chiave `req.auth.playerId`, altrimenti l'IP; saltati in test come gli altri); controller `setEmail`, `requestEmailCode`, `verifyEmail`; le route `PUT /email`, `POST /email/code`, `POST /email/verify` con `requireAuth`. Ogni sessione risponde con `email: { address, verified, codeSent? } | null` accanto a `role`.

- [ ] **Step 1: test degli schemi:** `register` richiede `email`; lo taglia e lo porta in minuscolo; rifiuta formato non valido e più di 254 caratteri; `verifyEmailSchema` accetta solo 6 cifre (rifiuta 5, 7, lettere, spazi); `setEmailSchema` richiede la password.
- [ ] **Step 2: test dei controller** (store in memoria, trasporto `memory`): registrazione crea l'account con e-mail non verificata e manda il messaggio a quell'indirizzo; risposta `email: { address, verified: false, codeSent: true }`; con `sendMail` che fallisce la registrazione riesce con `codeSent: false` e l'account esiste; con l'indirizzo già verificato da un altro risponde `409` «Email already in use» e **non resta nessun giocatore** in `gameState.players` né nessun account; login e rinnovo rispondono con `email`; `setEmail` con password sbagliata `400`, con lo stesso indirizzo `400`, con uno già verificato da altri `409`, altrimenti lo imposta non verificato e manda il codice; `requestEmailCode`: `409` senza indirizzo o se già verificato, `429` con `retryAfter` dentro i 60 secondi, `503` se l'invio fallisce; `verifyEmail`: codice sbagliato, scaduto, mai emesso e oltre i tentativi danno lo **stesso** `400` «Invalid or expired code»; quello giusto verifica; `taken` dà `409`; nessuna risposta contiene il codice; le risposte con indirizzo o codice hanno `Cache-Control: no-store`; un invio fallito non scrive l'indirizzo in `console.error`.
- [ ] **Step 3: altri test:** `emailLimiter` usa `playerId` come chiave e l'IP senza token; il router ha le tre route dietro `requireAuth` e `validate`; una vista di partita (`gameViewFor`) non contiene l'e-mail di nessun giocatore, anche con account che ne hanno una.
- [ ] **Step 4:** esegui i file. Atteso: FAIL.
- [ ] **Step 5:** implementa. `register` controlla `store.emailTaken` **prima** di creare il giocatore; `requestVerification` genera il codice, lo emette con lo store (`ttlSeconds` e `cooldownSeconds` da `mailConfig`), lo manda con `sendMail` e converte gli errori in `reason`; il normalizzatore dell'indirizzo (taglia, minuscolo) è uno solo, usato dallo schema; tutte le risposte con codice o indirizzo mettono `Cache-Control: no-store`; `startSession`/`refresh` aggiungono `email` dal conto.
- [ ] **Step 6:** aggiorna l'helper e2e e i 6 file, poi `npm --prefix backend test` (con e senza `TEST_DATABASE_URL`) e `npm run lint`. Atteso: tutto verde.
- [ ] **Step 7: commit** `Register with an e-mail and verify it with a code`.

### Task 6: Collegamento nel server e cassetta di prova

**Files:**
- Create: `backend/src/routes/test.routes.js`
- Modify: `backend/src/routes/index.js`, `backend/src/server.js`, `.github/workflows/e2e.yml`, `TEST_SUITE.md` (comando dei test e2e)
- Test: `backend/__tests__/routes/test.routes.test.js`

**Interfaces:** `GET /api/test/outbox?to=<indirizzo>` → `{ messages: [{ subject, text }] }` (solo per quel destinatario); montata solo se `mailConfig.provider === "memory"`.

- [ ] **Step 1: test:** il router risponde con i messaggi del solo destinatario e `400` senza `to`; un test sul wiring (funzione `mountTestRoutes(app, provider)`) verifica che con `console` o `resend` la route **non** viene montata (`404`).
- [ ] **Step 2:** esegui il file. Atteso: FAIL.
- [ ] **Step 3:** implementa; in `server.js` all'avvio, dopo la persistenza, `store.deleteExpiredEmailCodes()` (errori loggati senza dati personali); in `e2e.yml` aggiungi `MAIL_PROVIDER: memory` e `MAIL_ALLOW_MEMORY: 'true'` al server; la runner locale usa le stesse due variabili.
- [ ] **Step 4:** PASS; `npm --prefix backend test`.
- [ ] **Step 5: commit** `Mount the test outbox when the mail provider is memory`.

### Task 7: Amministrazione e registro

**Files:**
- Modify: `backend/src/services/admin.service.js` (`userView`), `frontend/src/components/admin/AuditPanel.jsx` (`frase`), `frontend/src/components/admin/UsersPanel.jsx`
- Test: `backend/__tests__/services/admin.service.test.js`, `frontend/src/__tests__/components/admin/AuditPanel.test.jsx`, `frontend/src/__tests__/components/admin/UsersPanel.test.jsx`

**Interfaces:** `maskEmail(address): string` in `backend/src/utils/email.utils.js` (prima lettera, `***`, `@dominio`; `null` per `null`); `userView` aggiunge `email` (**mascherata**) ed `emailVerified`.

- [ ] **Step 1: test:** `maskEmail("anna.rossi@gmail.com")` → `"a***@gmail.com"`; `listUsers` restituisce l'indirizzo mascherato e `emailVerified`, mai l'indirizzo intero (cerca la stringa intera nell'intera risposta serializzata); utenti senza e-mail → `email: null`; `frase` per `email_verified` («ha verificato l'e-mail») e `email_changed` («ha cambiato l'e-mail»); la scheda Utenti mostra «E-mail verificata», «E-mail non verificata» o «Nessuna e-mail» con l'indirizzo mascherato.
- [ ] **Step 2:** esegui i tre file. Atteso: FAIL.
- [ ] **Step 3:** implementa.
- [ ] **Step 4:** PASS; `npm --prefix backend test` e `npm --prefix frontend run test:run`.
- [ ] **Step 5: commit** `Show the state of the e-mail to the admin, masked`.

### Task 8: Sessione e registrazione nel frontend

**Files:**
- Modify: `frontend/src/services/authService.js`, `frontend/src/store/slices/playerSlice.js`, `frontend/src/pages/HomePage.jsx`, `frontend/src/utils/errors.utils.js`, `e2e/tests/ui/narrow-screens.spec.js`
- Test: `frontend/src/__tests__/services/authService.test.js`, `frontend/src/__tests__/store/playerSlice.test.js`, `frontend/src/__tests__/pages/HomePage.test.jsx`, `frontend/src/__tests__/utils/errors.utils.test.js`

**Interfaces:** `authService.register(username, password, email)`; nuove `setEmail(email, password)`, `requestEmailCode()`, `verifyEmail(code)` (ognuna restituisce `{ email }` e, con il server, `Retry-After` come `retryAfter`); stato `player.email: { address, verified } | null` (parte da `null`, si riempie da registrazione, accesso, rinnovo e dalle tre chiamate); thunk `setEmail`, `requestEmailCode`, `verifyEmail`; traduzioni: «Email already in use» → «Questo indirizzo è già in uso», «Invalid or expired code» → «Codice non valido o scaduto».

- [ ] **Step 1: test:** `register` manda `email`; lo stato prende `email` da registrazione e accesso e lo azzera al logout; il modulo di registrazione ha il campo «E-mail» (tipo `email`, `autocomplete="email"`), obbligatorio solo in registrazione (non all'accesso), con errore «Inserisci un indirizzo e-mail valido»; la traduzione dei due errori.
- [ ] **Step 2:** esegui. Atteso: FAIL.
- [ ] **Step 3:** implementa; il campo e-mail entra anche nella bozza del modulo (`readDraft`/`saveDraft`) senza salvare la password; aggiorna il test e2e `narrow-screens.spec.js` per compilare il campo.
- [ ] **Step 4:** PASS; `npm --prefix frontend run test:run`; `npm run lint`.
- [ ] **Step 5: commit** `Ask for the e-mail when registering and keep it in the session`.

### Task 9: Barra, verifica e cambio dell'e-mail in hall

**Files:**
- Create: `frontend/src/components/game/EmailBanner.jsx`, `frontend/src/components/game/VerificaEmailDialog.jsx`, `frontend/src/components/game/CambiaEmailDialog.jsx`
- Modify: `frontend/src/components/game/HallScreen.jsx`, `frontend/src/components/game/index.js`
- Test: `frontend/src/__tests__/components/EmailBanner.test.jsx`, `VerificaEmailDialog.test.jsx`, `CambiaEmailDialog.test.jsx`, `HallScreen.test.jsx`

**Interfaces:** `EmailBanner` (nessuna prop, legge `state.player.email`; `null` → «Aggiungi la tua e-mail: senza, non puoi recuperare la password», non verificata → «Verifica la tua e-mail: senza, non puoi recuperare la password», verificata → non si mostra); `VerificaEmailDialog({ onClose })`; `CambiaEmailDialog({ onClose, onChanged })`.

- [ ] **Step 1: test:** la barra non si mostra con e-mail verificata; il pulsante apre la finestra giusta (verifica se c'è un indirizzo, aggiunta se manca); la finestra del codice ha un campo `inputmode="numeric"` con `autocomplete="one-time-code"`, accetta solo 6 cifre, «Invia un altro codice» spento con il conto alla rovescia di 60 secondi (tempo finto) e si riaccende; un codice sbagliato mostra «Codice non valido o scaduto» senza dire altro; alla verifica la barra sparisce; «Cambia e-mail» in hall (accanto a «Elimina il mio account») apre la finestra con indirizzo e password, e dopo il successo passa alla verifica; i pulsanti sono da almeno 44 px (classe `min-h-[44px]`).
- [ ] **Step 2:** esegui. Atteso: FAIL.
- [ ] **Step 3:** implementa con i componenti comuni (`Modal`, `Input`, `Button`) e lo stile delle altre finestre (`DeleteAccountDialog`); la barra sta in cima alla hall e non blocca nulla; niente parole di denaro.
- [ ] **Step 4:** PASS; suite frontend e lint.
- [ ] **Step 5: commit** `Add the notice and the dialogs to verify and change the e-mail`.

### Task 10: Testi legali

**Files:**
- Modify: `frontend/src/config/legale.js` (`versione: "2026-2"`, Resend in `fornitori`), `backend/src/config/legale.js` (`TERMS_VERSION = "2026-2"`), `frontend/src/components/legal/InformativaScreen.jsx`
- Test: `frontend/src/__tests__/config/legale.test.js`, `frontend/src/__tests__/components/Legal.test.jsx`, `backend/__tests__/config/legale.test.js` se esiste

**Interfaces:** voce di `fornitori`: `{ nome: "Resend", societa: "Plus Five Five, Inc.", paese: "Stati Uniti", ruolo: "invio dei messaggi con i codici di verifica", dove: "i metadati, i log e i registri restano negli Stati Uniti anche con la regione UE", fuoriSee: true, documento: "https://resend.com/legal/dpa" }`.

- [ ] **Step 1: test:** le versioni di frontend e backend sono uguali a `2026-2` (esiste già il test che le allinea: aggiornalo); Resend è nei fornitori con `fuoriSee: true` e il DPA; l'informativa nomina l'e-mail tra i dati, dice a cosa serve (verificare l'account e, poi, recuperare la password), che la teniamo finché c'è l'account, che i codici sono salvati come hash e valgono 10 minuti, e **non** dice più che non raccogliamo e-mail; il paragrafo dei trasferimenti elenca anche il collegamento a Resend.
- [ ] **Step 2:** esegui. Atteso: FAIL.
- [ ] **Step 3:** implementa; aggiorna il paragrafo «Non raccogliamo altri dati» togliendo l'e-mail dall'elenco di ciò che non raccogliamo; le frasi sulla conservazione dei codici e sull'e-mail seguono la specifica («Testi legali»).
- [ ] **Step 4:** PASS; `node .claude/skills/controllo-documentazione-release/scripts/check-docs.mjs --release` segnala **solo** `vigenteDal`.
- [ ] **Step 5: commit** `Tell about the e-mail and Resend in the privacy notice and bump the terms`.

### Task 11: Prove end-to-end

**Files:**
- Create: `e2e/tests/api/email.spec.js`, `e2e/tests/ui/email.spec.js`
- Modify: `e2e/tests/helpers/auth.js` (funzione `latestCode(request, apiUrl, address)` che legge `GET /api/test/outbox?to=` e ne estrae le 6 cifre)

- [ ] **Step 1: scrivi le prove** (API): registrazione con e-mail riceve il codice nella cassetta, la verifica giusta rende `verified: true`; codice sbagliato `400` uguale a quello scaduto; sesto tentativo rifiutato anche con il codice giusto; un altro codice prima di 60 secondi `429`; cambio e-mail rende l'indirizzo non verificato e il vecchio codice non vale; indirizzo già verificato da un altro `409`; l'e-mail di un giocatore non compare nella vista della partita di un altro; l'eliminazione dell'account libera l'indirizzo (un nuovo account lo verifica). (UI): registrazione con e-mail, barra visibile, verifica con il codice dalla cassetta, la barra sparisce; da telefono (`mobile-chrome`) i pulsanti restano raggiungibili.
- [ ] **Step 2:** esegui `/tmp/claude-1000/e2e-run.sh tests/api/email.spec.js tests/ui/email.spec.js --project=chromium`. Atteso: PASS.
- [ ] **Step 3:** esegui l'intera suite end-to-end con la runner; i soli fallimenti ammessi sono quelli dei browser non installati (Firefox, WebKit).
- [ ] **Step 4: commit** `Add the end-to-end tests of the e-mail on the account`.

### Task 12: Documenti e controllo finale

**Files:**
- Modify: `docs/AUTH.md`, `docs/DATABASE.md`, `docs/DEPLOYMENT.md`, `README.md` (CRLF: usa `/tmp/claude-1000/crlf/crlf.py`), `TEST_SUITE.md`, `backend/README.md`, `docs/superpowers/specs/2026-11-28-email-sull-account-design.md` (la riga sul trasporto `memory`)

- [ ] **Step 1:** `docs/AUTH.md`: le quattro route nella tabella, il flusso di verifica, la riga dei limiti noti («manca il recupero della password (#44)»), la nota sul `409` che rivela un indirizzo; `docs/DATABASE.md`: colonne, tabella `email_codes`, azioni di audit, pulizia dei codici; `docs/DEPLOYMENT.md`: Resend (dominio, chiave, `MAIL_FROM`), i record che indica Resend nella sua pagina del dominio (da copiare così come sono: di solito `DKIM` e un `SPF` su un sottodominio; se chiede un `SPF` sul dominio principale va **unito** a quello di OVH, che deve restare uno solo) e `DMARC`, tutti su Cloudflare e senza toccare i record `MX` di OVH, variabili, e il divieto di `MAIL_ALLOW_MEMORY` su un server vero; `README.md`: le route; `TEST_SUITE.md`: la cassetta di prova e il comando.
- [ ] **Step 2:** esegui `node .claude/skills/controllo-documentazione-release/scripts/check-docs.mjs`. Atteso: 0 errori.
- [ ] **Step 3:** esegui l'intera suite: `TEST_DATABASE_URL=… npm --prefix backend test`, `npm --prefix frontend run test:run`, `npm run lint`, e2e completa. Atteso: tutto verde (salvo i browser non installati).
- [ ] **Step 4: commit** `Document the e-mail on the account`; poi revisione finale della diramazione con un revisore indipendente.
