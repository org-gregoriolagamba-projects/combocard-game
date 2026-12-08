# Database

ComboCard salva giocatori, partite e movimenti di crediti in PostgreSQL.

## Perché PostgreSQL

Crediti e premi devono restare corretti anche in caso di errore: ogni movimento aggiorna saldo e registro nella stessa transazione. PostgreSQL offre transazioni e vincoli tra tabelle in modo diretto. La colonna `JSONB` tiene comunque lo stato flessibile della partita (mazzo, cartelle, collezioni), che è il motivo principale per cui si sarebbe scelto MongoDB.

Il client è `pg`, senza ORM: le query sono poche e stanno tutte in `backend/src/db/store.js`.

## Configurazione

| Variabile | Default | Descrizione |
|---|---|---|
| `DATABASE_URL` | nessuno | Stringa di connessione. Senza, i dati restano in memoria e si perdono al riavvio. |
| `DATABASE_POOL_MAX` | `10` | Numero massimo di connessioni nel pool. |
| `TEST_DATABASE_URL` | nessuno | Abilita i test di integrazione. **Cancellano le tabelle**: usa un database dedicato. |

Avvio in locale:

```bash
docker compose up -d
# in backend/.env
# DATABASE_URL=postgresql://combocard:combocard@localhost:5432/combocard
npm run dev
```

Se `DATABASE_URL` è impostata e il database non è raggiungibile all'avvio, il server si ferma con un errore invece di partire senza dati.

## Schema

| Tabella | Contenuto |
|---|---|
| `players` | Identità e saldo di ogni giocatore, quando ha confermato di aver letto le regole (`rules_accepted_at`, vuoto finché non lo fa), quando ha visto il mini tutorial (`tutorial_seen_at`, vuoto finché non lo vede: i giocatori già registrati partono da vuoto e lo vedono al prossimo accesso in Hall; si salva solo la prima volta), quando ha accettato i termini d'uso e con quale versione dei testi (`terms_accepted_at` e `terms_version`, vuoti finché non lo fa; restano anche dopo l'eliminazione dell'account) e quando l'account è stato eliminato (`deleted_at`: la riga resta anonimizzata, con nome «Utente eliminato», e non si ricarica nel gioco). |
| `games` | Stato completo della partita in `state`, più le colonne per filtrare (`status`, `is_private`). |
| `credit_transactions` | Un movimento per ogni variazione di crediti, con il saldo risultante. Il tipo è `initial`, `account_closed` (saldo azzerato quando un account viene eliminato), `credits_taken` (Prendi crediti), `game_entry`, `game_payout`, `admin_adjustment` (rettifica di un admin, con il motivo in `audit_log`) o `game_refund` (quota restituita quando un admin annulla una partita). |
| `user_accounts` | Nome utente, hash della password e ruolo di ogni account, `suspended_at` (nullo = attivo) e `session_version` (sale quando un admin sospende l'account o ne chiude le sessioni, o quando la password cambia: i token firmati prima non valgono più) e `must_change_password` (vero dopo una reimpostazione da parte di un admin, finché l'utente non sceglie la sua password), `email` (in minuscolo, nulla per gli account di prima) ed `email_verified_at` (nulla finché non torna il codice; un indice univoco vale **solo** tra gli indirizzi verificati). Vedi [AUTH.md](AUTH.md). |
| `email_codes` | I codici mandati per e-mail, **uno per account e scopo** (`verify_email`, e `password_reset` per il recupero): `email` a cui è stato mandato, `code_hash` (solo l'hash, mai il codice), `attempts`, `expires_at` e `created_at` (serve all'attesa tra due invii). Si cancella quando il codice si usa, con l'account o, se scaduto da più di un giorno, a ogni invio e all'avvio del server. Un codice nuovo sostituisce il vecchio. Vedi «E-mail dell'account» in [AUTH.md](AUTH.md). |
| `refresh_tokens` | Hash dei refresh token attivi. Vedi [AUTH.md](AUTH.md). |
| `audit_log` | Registro delle azioni degli admin e del sistema: chi (`actor_type` `system` o `player`, `actor_id`), che cosa (`action`), su chi (`target_id`) e i dettagli (`details`). Si scrive nella stessa transazione della modifica che descrive e sopravvive ai giocatori (nessuna chiave esterna). Oggi registra i cambi di ruolo (`role_changed`), di nome utente (`username_changed`) le rettifiche dei crediti (`credits_adjusted`, con importo e motivo) le partite annullate (`game_cancelled`: `target_id` è la partita, con motivo e rimborsi), le sospensioni e riabilitazioni (`user_suspended`, `user_unsuspended`) le sessioni chiuse (`sessions_revoked`) e le password reimpostate (`password_reset`), tutte con il motivo, i cambi di password (`password_changed`, senza dettagli) le e-mail verificate (`email_verified`, senza dettagli) le password recuperate con il codice (`password_recovered`, senza dettagli) e cambiate (`email_changed`: solo se c'era un indirizzo e se era verificato, mai l'indirizzo) gli account eliminati (`user_deleted`: id, ruolo, motivo e `self`, mai il nome utente) i cambi dei parametri di gioco (`settings_changed`: `target_id` vuoto, per ogni chiave cambiata `{ from, to }` nel campo `changes`, più il motivo) e gli avvisi e la manutenzione (`announcement_published` con versione, testo, gravità e finestra; `announcement_withdrawn` con la versione; `maintenance_enabled` con messaggio e ora di fine; `maintenance_disabled`; `target_id` vuoto, senza motivo). Nel registro non compaiono mai password né hash. |
| `game_settings` | I parametri di gioco che l'admin può cambiare, in **una sola riga** (`id = 1`, lo garantisce un `CHECK`): giocatori minimi e massimi, quota d'ingresso predefinita, pausa e dichiarazioni del Jolly, attesa tra le estrazioni, più `updated_at` e `updated_by`. Gli intervalli sono nei `CHECK` (migrazione 011) e coincidono con quelli di `backend/src/config/gameSettings.js`: un valore fuori intervallo è rifiutato anche da chi scrive nel database senza passare dal server. Vedi «Parametri di gioco» in [GAME_DESIGN.md](GAME_DESIGN.md). |
| `announcement` | Gli avvisi a tutti i giocatori, **una riga per ogni avviso pubblicato**, con lo storico di tutti: `id` (cresce a ogni pubblicazione; il browser ricorda con l'`id` l'avviso chiuso), `active` (al massimo **uno** alla volta, lo garantisce l'indice parziale `announcement_one_active_idx`; pubblicarne uno nuovo disattiva il precedente senza cancellarlo, ritirarlo lo disattiva), `message` (non vuoto), `severity` (`info` o `importante`, lo garantisce un `CHECK`), `starts_at` e `ends_at` facoltativi (con `ends_at` dopo `starts_at`), `created_at` e `created_by` (la pubblicazione), `updated_at` e `updated_by` (l'ultima modifica: la disattivazione). `active` non segue l'orologio: il server calcola se la finestra è aperta (`inCorso`). Prima della migrazione 016 la tabella aveva una riga sola con un numero di versione: la riga che c'era resta, con l'`id` uguale alla sua versione. |
| `maintenance` | La modalità manutenzione, in **una sola riga** (`id = 1`): `active`, `message`, `ends_at` (solo informativo), `updated_at` e `updated_by`. |
| `schema_migrations` | Migrazioni già applicate. |

`game_settings` si legge all'avvio nella memoria del server (`gameState.settings`) e si cambia solo con `PATCH /api/admin/settings`: la riga si blocca con `FOR UPDATE` e la riga di audit si scrive nella stessa transazione, quindi due modifiche insieme si sommano e una modifica rifiutata non lascia tracce. Ogni partita porta con sé una copia dei valori (`game.settings`, salvata nel suo stato): una modifica vale solo per le partite create dopo.

`players.credits` non scende mai sotto zero: lo garantisce il vincolo `players_credits_non_negative` (`CHECK (credits >= 0)`, migrazione 005) e ogni movimento di crediti è un `UPDATE … WHERE credits + importo >= 0`, quindi un addebito senza fondi non cambia nulla e fallisce con codice `INSUFFICIENT_CREDITS`. Se al momento della migrazione esistevano già saldi negativi, il vincolo non viene convalidato sulle righe vecchie (`NOT VALID`, perché la migrazione non deve impedire l'avvio): per cercarle `SELECT id, name, credits FROM players WHERE credits < 0;`, e dopo averle sistemate `ALTER TABLE players VALIDATE CONSTRAINT players_credits_non_negative;`. Una riga già negativa non si può aggiornare finché resta negativa.

`players.credits` è sempre la somma dei movimenti del giocatore. Questa query deve restituire zero righe:

```sql
SELECT p.id
FROM players p
LEFT JOIN credit_transactions t ON t.player_id = p.id
GROUP BY p.id, p.credits
HAVING p.credits <> COALESCE(SUM(t.amount), 0);
```

## Storico e statistiche del giocatore

Ogni giocatore legge i propri dati da `GET /api/me/movements` (movimenti, dal più recente, con `page`, `limit`, `type`, `from`, `to`) e `GET /api/me/stats`. Il giocatore è sempre quello del token: nel percorso non c'è un id e un id nella richiesta viene ignorato.

- **Movimenti.** Vengono da `credit_transactions`: tipo, importo, saldo dopo, data e partita (id e nome di chi l'ha creata, da `games.state`). Il motivo di una rettifica dell'admin non viene mai restituito: resta in `audit_log`.
- **Statistiche.** Si calcolano con query sul database, senza contatori da tenere allineati: partite giocate (quote d'ingresso pagate), partite con almeno una collezione e Combocard Reale vinte e collezioni per tipo (da `games.state`: i giocatori della partita, `players`, **e chi è uscito mentre era in corso**, `usciti`; ogni partita conta una volta), crediti spesi e vinti, bilancio e incasso più alto in una partita. Una partita annullata da un admin e rimborsata (`game_refund`) non conta come giocata e la sua quota non conta come spesa; i crediti presi e le rettifiche non sono né spese né vincite.
- **Senza database** i movimenti non si conservano: le due risposte sono `{ disponibile: false }` e la schermata lo dice, invece di mostrare una lista che sembra completa e non lo è.

## Migrazioni

I file in `backend/db/migrations` vengono applicati in ordine di nome all'avvio del server, oppure con `npm --prefix backend run db:migrate`. Per cambiare lo schema aggiungi un nuovo file numerato: non modificare quelli già applicati.

## Come funziona

La logica di gioco continua a lavorare su `gameState` in memoria. All'avvio il server carica giocatori e partite attive; ogni modifica viene poi scritta anche sul database.

- **Partite terminate**: restano nel database e non vengono ricaricate in memoria. `GET /api/games/:gameId` le legge da lì.
- **Registrazioni e crediti presi**: se la scrittura fallisce, la modifica viene annullata e l'API risponde `503`.
- **Partite in corso**: se la scrittura fallisce, il gioco continua. La modifica resta in attesa e viene ritentata ogni 5 secondi e alla chiusura del server.

`GET /api/health/detailed` riporta lo stato nel campo `database`. `pendingWrites` maggiore di zero indica scritture ancora in attesa.

### Limiti noti

- Il server deve essere uno solo: lo stato attivo vive nella memoria del processo.
- Se il processo si interrompe di colpo mentre il database è irraggiungibile, le scritture in attesa vanno perse.

## Verifica manuale

1. Avvia il server con `DATABASE_URL` impostata.
2. Registra due account con `POST /api/auth/register`, prendi crediti, crea una partita con `maxPlayers: 2` e fai entrare entrambi.
3. Estrai qualche carta con `POST /api/games/:gameId/draw`.
4. Ferma il server con `kill -9`, poi riavvialo.
5. Controlla che `GET /api/players/:playerId` e `GET /api/games/:gameId` restituiscano gli stessi dati, compreso il numero di carte estratte.
6. Estrai un'altra carta: la partita deve proseguire.
7. Esegui la query di controllo qui sopra: deve restituire zero righe.
