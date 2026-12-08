# Richieste degli utenti e delle autorità

Come si risponde a chi chiede qualcosa sui propri dati (artt. 12 e 15-22 del GDPR) e a un'autorità che chiede dati. Il parere del 28 novembre 2026 dà i paletti: **un mese** per rispondere, **proroga fino a tre mesi** solo se serve e solo dicendolo entro il primo mese, **verifica dell'identità senza chiedere dati in più**, e **traccia** di quello che si è fatto.

Le richieste arrivano a **privacy@combocard.it** (la casella è su OVH). Chi sa fare queste cose è il titolare; l'amministrazione del sito (scheda «Utenti») serve per sospendere, modificare ed eliminare un account.

## Il registro delle richieste

Si tiene **fuori dal repository** (un foglio privato del titolare): contiene dati personali. Una riga per richiesta, con queste colonne:

| Colonna | Cosa si scrive |
|---|---|
| Ricevuta il | Data in cui è arrivata (parte il mese) |
| Da chi | Indirizzo da cui è arrivata e nome utente indicato |
| Che cosa chiede | Accesso, copia, correzione, cancellazione, limitazione, opposizione, altro |
| Verifica | Come si è controllato che sia l'interessato (vedi sotto) e l'esito |
| Azioni | Cosa si è fatto, con la data |
| Risposta | Data e testo (o riferimento al messaggio) |
| Proroga | Se è stata chiesta: la data e il motivo comunicato |

Si conserva **3 anni dalla risposta**, per poter dimostrare di aver risposto (da scrivere nell'informativa alla prossima modifica dei testi).

## Prima di tutto: è davvero lui?

1. **Il messaggio arriva dall'e-mail dell'account.** Si trova l'account (query sotto) e si confronta l'indirizzo del mittente con `email`, controllando che `email_verified_at` non sia vuoto. Se coincide, basta.
2. **Altrimenti** (nessuna e-mail verificata, o scrive da un altro indirizzo) si fanno **due o tre domande a cui risponde solo lui**: la data approssimativa della registrazione, il saldo di crediti, l'ultima partita giocata. Non si chiedono documenti d'identità né foto: sarebbe sproporzionato per un gioco gratuito (art. 5.1.c).
3. Se non si riesce a verificare, si risponde dicendo che senza una verifica non si possono dare i dati dell'account (per non darli a un estraneo), e si propone la strada più semplice: scrivere dall'indirizzo dell'account, o fare da soli quello che si può fare dall'app.
4. Mai dare a uno, in risposta, i dati di un altro giocatore (nomi nelle partite, per esempio): si tolgono dalla copia.

## Cosa fare per ogni richiesta

**Trovare l'account** (con `psql "$DATABASE_URL"`; il nome utente si scrive in minuscolo):

```sql
SELECT player_id, username, role, created_at, email, email_verified_at
FROM user_accounts WHERE username_key = lower('NomeUtente');
```

### Accesso e copia dei dati (artt. 15 e 20)
Si salva la query seguente in un file `export.sql` e si lancia con l'identificativo dell'account. Dà un file JSON leggibile con tutto ciò che ComboCard sa di lui: il giocatore, l'account (**mai l'impronta della password**), i movimenti di crediti, le partite (solo i dati della partita, non i nomi degli altri) e le righe del registro delle operazioni che lo riguardano.

```bash
psql "$DATABASE_URL" -v id='IDENTIFICATIVO' -At -f export.sql > copia-dati.json
```

```sql
SELECT json_build_object(
  'giocatore', (SELECT row_to_json(p) FROM (
    SELECT id, name, credits, created_at, rules_accepted_at, terms_accepted_at, terms_version, deleted_at
    FROM players WHERE id = :'id') p),
  'account', (SELECT row_to_json(a) FROM (
    SELECT username, role, created_at, suspended_at, email, email_verified_at
    FROM user_accounts WHERE player_id = :'id') a),
  'movimenti', (SELECT coalesce(json_agg(m ORDER BY m.created_at), '[]') FROM (
    SELECT type, amount, balance_after, game_id, created_at
    FROM credit_transactions WHERE player_id = :'id') m),
  'partite', (SELECT coalesce(json_agg(g ORDER BY g.created_at), '[]') FROM (
    SELECT id, status, required_credits, created_at
    FROM games WHERE state->'players' @> jsonb_build_array(jsonb_build_object('id', :'id'))) g),
  'registro', (SELECT coalesce(json_agg(r ORDER BY r.created_at), '[]') FROM (
    SELECT action, actor_type, actor_id, target_id, created_at, details
    FROM audit_log WHERE target_id = :'id' OR actor_id = :'id') r)
);
```

**Le segnalazioni.** Chi ha premuto «Segnala» ha mandato per e-mail il suo nome utente, la partita e i dati del dispositivo (oggetto «ComboCard: segnalazione di un problema di collegamento»): stanno nella **casella di info@combocard.it** (`support@` è un alias che vi inoltra), per 90 giorni. Per ogni richiesta di accesso si cerca lì il nome utente e si aggiunge alla copia ciò che si trova (il testo dei messaggi, senza altro); se non c'è niente, lo si scrive.

Si rilegge il file prima di mandarlo (nei motivi scritti dall'admin potrebbe esserci qualcosa su altre persone: si toglie) e si manda **all'e-mail dell'account**, insieme a: per quali scopi si trattano i dati, per quanto, a chi li comunichiamo (i fornitori del [registro](REGISTRO_TRATTAMENTI.md)) e i suoi diritti (è quello che dice già l'informativa). Chi chiede solo «quali dati avete» si può rimandare all'informativa, se basta.

### Correzione (art. 16)
Il **nome utente** lo cambia l'admin (scheda «Utenti» → «Modifica»). L'**e-mail** la cambia l'utente dalla hall («Il tuo account» → «Cambia e-mail»), con la password. Altri dati da correggere non ce ne sono.

### Cancellazione (art. 17)
Può farlo da solo: hall → «Il tuo account» → «Elimina il mio account» (con la password). Se non riesce, o non ricorda la password, lo fa l'admin (scheda «Utenti» → «Accesso» → «Elimina l'account», con il motivo «richiesta dell'utente»). Non si può eliminare chi è in una partita in attesa o in corso: prima la lascia, o l'admin la annulla (con rimborso dei crediti). Nella risposta si dice **cosa resta, senza il suo nome**, come scrive l'informativa: i movimenti di crediti, le partite concluse, il registro delle operazioni, la data di creazione e le accettazioni dei termini. Si scrive anche che i crediti si azzerano senza rimborso, perché non hanno valore reale. **Si cercano anche le segnalazioni** del giocatore nella casella di info@ (per nome utente, oggetto «ComboCard: segnalazione di un problema di collegamento») e si cancellano; nella risposta si dice se ce n'erano.

### Limitazione e opposizione (artt. 18 e 21)
Per la **limitazione** si sospende l'account (scheda «Utenti» → «Accesso» → «Sospendi l'accesso», con il motivo): chiude le sessioni e non fa più entrare. Per l'**opposizione** si valuta (l'unico trattamento a legittimo interesse è la sicurezza: log, limiti, registro); se non ci sono motivi più forti si cancella l'account.

### Reclamo (art. 77)
In ogni risposta si ricorda che si può fare reclamo al Garante per la protezione dei dati personali (www.garanteprivacy.it).

## Se non si può rispondere in un mese
Entro il primo mese si scrive all'interessato che la risposta slitta (fino a due mesi in più), e perché: per esempio più richieste insieme o una richiesta complessa. Si segna nel registro delle richieste.

## Richiesta di un'autorità (polizia giudiziaria, autorità amministrativa, Garante)
1. **Si controlla** che sia un atto formale (decreto, ordine, richiesta firmata) e di chi è: si risponde solo a un'autorità competente e per iscritto. Nel dubbio si chiede conferma al recapito ufficiale dell'ufficio, non a quello scritto nel messaggio.
2. **Si dà il minimo**: solo i dati richiesti e pertinenti, per l'account indicato, in un file esportato come sopra. Mai l'impronta della password, mai i dati di altri giocatori che non siano richiesti.
3. **Si rispetta il termine** dell'atto (subito se è urgente). Se il messaggio dice di **non avvisare l'interessato**, non lo si avvisa.
4. **Si scrive nel registro delle richieste**: chi ha chiesto, l'atto (data, numero), cosa si è dato e quando.
5. Se i dati sono su un fornitore (per esempio i log di Render, che durano 7 giorni), si dice all'autorità quanto è disponibile e si chiede subito se serve altro.

## Modelli di risposta

**Richiesta ricevuta (per l'accesso o la cancellazione):**
> Buongiorno, abbiamo ricevuto la tua richiesta il [data]. Per sicurezza la verifichiamo: puoi confermarci [la data approssimativa della registrazione / il saldo di crediti / l'ultima partita giocata]? Ti rispondiamo entro un mese dalla richiesta. — ComboCard

**Copia dei dati:**
> Buongiorno, in allegato i dati che ComboCard ha su di te (file JSON). Li trattiamo per darti il servizio e per la sicurezza; li comunichiamo ai fornitori elencati nell'informativa sulla privacy; i tempi di conservazione sono indicati nell'informativa. Puoi chiederci di correggerli, cancellarli, limitarne l'uso o opporti, e fare reclamo al Garante per la protezione dei dati personali (www.garanteprivacy.it). — ComboCard

**Account eliminato:**
> Buongiorno, abbiamo eliminato il tuo account. Il tuo nome utente, la password e le sessioni sono stati cancellati e il nome è diventato «Utente eliminato». Restano, senza il tuo nome, i movimenti di crediti, le partite concluse, il registro delle operazioni, la data di creazione dell'account e le accettazioni dei termini: servono a tenere corretti i conti degli altri giocatori, alla sicurezza e a tutelarci in caso di contestazioni, come spiega l'informativa. I crediti si sono azzerati senza rimborso. Puoi fare reclamo al Garante per la protezione dei dati personali. — ComboCard
