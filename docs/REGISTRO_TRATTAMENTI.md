# Registro dei trattamenti

Il registro dice quali dati personali tratta ComboCard, perché, su quale base, dove stanno, per quanto tempo e con quali fornitori. L'art. 30 del GDPR non lo impone a un servizio così piccolo, ma il parere del 28 novembre 2026 lo raccomanda: dimostra che si sa cosa si tratta e aiuta a tenere allineati l'informativa, i fornitori e il codice.

**Titolare:** Gregorio La Gamba, persona fisica. **Contatto per la privacy:** privacy@combocard.it. Nessun responsabile della protezione dei dati (non è obbligatorio).
**Ultima revisione:** 29 novembre 2026. **Prossima:** entro il 28 novembre 2027 (ogni anno, vedi «Revisione annuale»).

Il testo che leggono i giocatori è l'informativa (`frontend/src/components/legal/InformativaScreen.jsx`, valori in `frontend/src/config/legale.js`). Se cambia uno, cambia l'altro: `check-docs.mjs` fallisce se un fornitore dell'informativa non compare qui.

## I trattamenti

Nessun dato di categorie particolari (art. 9). Il servizio è per maggiorenni (almeno 18 anni, dichiarazione alla registrazione): non si trattano dati di minori di proposito.

| Trattamento | Dati | Base giuridica | Dove | Conservazione |
|---|---|---|---|---|
| **Account e accesso** | nome utente, impronta della password (argon2id), ruolo, stato (sospeso o no), data di creazione, versione delle sessioni | Esecuzione del servizio (art. 6.1.b) | Database (Neon) | Finché c'è l'account. All'eliminazione: nome utente, password e sessioni si cancellano |
| **E-mail dell'account** | indirizzo e se è verificato | Esecuzione del servizio (art. 6.1.b) | Database (Neon) | Finché c'è l'account: se ne va con l'eliminazione |
| **Codici di verifica e di recupero della password** | impronta del codice (HMAC), scopo, indirizzo a cui è stato mandato, tentativi, scadenza; il messaggio passa da Resend | Esecuzione del servizio (art. 6.1.b) | Database (Neon) e invio con Resend | Valgono 10 minuti; si cancellano quando si usano o con l'account; quelli scaduti da più di un giorno a ogni invio e all'avvio del server |
| **Segnalazioni di un problema** | nome utente, partita in cui si è, data e ora, dati tecnici del dispositivo (programma di navigazione, schermo, memoria, rete, tempi di arrivo degli eventi del gioco); il messaggio passa da Resend e arriva alla casella dell'indirizzo di assistenza (`SUPPORT_EMAIL`) | Interesse legittimo a far funzionare il servizio (art. 6.1.f), su azione esplicita del giocatore («Segnala»). **Da confermare dal titolare** | Resend e casella di posta dell'assistenza (la posta del dominio: da confermare quale) | **Da decidere**: oggi per il tempo che serve a capire il problema, poi si cancella a mano. Non c'è un archivio nel database |
| **Sessioni** | impronta dei refresh token, cookie di sessione tecnico | Esecuzione del servizio (art. 6.1.b) | Database (Neon) e browser | 7 giorni dall'ultimo uso (si rinnovano); si cancellano con l'account; quelli scaduti si cancellano al prossimo accesso di quel giocatore |
| **Gioco** | crediti e movimenti, partite (giocatori, estrazioni, collezioni), statistiche | Esecuzione del servizio (art. 6.1.b) | Database (Neon) | Dopo l'eliminazione dell'account restano senza nome: servono a tenere corretti i conti e le partite degli altri giocatori (vedi «Revisione annuale») |
| **Accettazioni** | data e versione dei termini d'uso, data di conferma delle regole | Esecuzione del servizio e prova dell'accettazione (art. 6.1.b) | Database (Neon) | Come l'account; dopo l'eliminazione restano senza nome |
| **Registro delle operazioni** | chi, che cosa, su chi, quando; motivo scritto dall'admin; mai password, mai codici, mai e-mail, mai il nome utente di un account eliminato | Sicurezza e difesa (art. 6.1.f) | Database (Neon) | Resta dopo l'eliminazione, senza nome (vedi «Revisione annuale») |
| **Log del server** | indirizzo IP, data e ora, indirizzo richiesto, esito, programma di navigazione, pagina di provenienza | Sicurezza (art. 6.1.f) | Render | 7 giorni |
| **Limite delle richieste** | indirizzo IP | Sicurezza (art. 6.1.f) | Memoria del server | Non si salva: si perde al riavvio |
| **Rete (DNS, HTTPS, cache)** | traffico che passa da Cloudflare, compreso l'IP | Sicurezza e funzionamento (art. 6.1.f) | Rete di Cloudflare | Nessun log delle richieste attivato (piano gratuito) |
| **Messaggi ai nostri indirizzi** | mittente e contenuto di quello che ci scrive (info@ e privacy@) | Rispondere a chi scrive (art. 6.1.f) | Casella di posta (OVH) | Per il tempo che serve a rispondere; la posta analizza i messaggi contro lo spam |
| **Richieste degli utenti** | la richiesta, i controlli fatti, la risposta (vedi [RICHIESTE_UTENTI.md](RICHIESTE_UTENTI.md)) | Obbligo di legge e dimostrare di aver risposto (art. 6.1.c, 6.1.f) | Registro privato del titolare, fuori dal repository | 3 anni dalla risposta (da dire nell'informativa alla prossima modifica dei testi) |
| **Preferenze nel browser** | guida letta, suoni, avviso chiuso (localStorage) | Funzionamento | Solo sul dispositivo | Non si inviano a noi |

## I fornitori

Tutti trattano i dati per conto del titolare. Verificato il 28-29 novembre 2026 sull'**elenco ufficiale del Data Privacy Framework** (dataprivacyframework.gov) e sulle condizioni dei fornitori.

| Fornitore | Che cosa fa | Dove | Accordo sui dati (DPA) | Trasferimento fuori dallo SEE | Condizioni d'uso sul gioco d'azzardo |
|---|---|---|---|---|---|
| **Render** (Render Services, Inc., USA) | Ospita l'applicazione e i log del server | Server a Francoforte | https://render.com/dpa (ultima modifica 19/12/2024), fa parte dei termini; elenco dei sub-responsabili su render.com/trust | Data Privacy Framework: attivo per UE-USA, Regno Unito e Svizzera dal 6/1/2025, scadenza 19/11/2027; ripiego: clausole contrattuali standard (DPA 6.2) | Termini (10/7/2026) e politica d'uso (22/8/2025): nessuna clausola sul gioco; vietano le attività illegali e l'uso sotto i 16 anni |
| **Neon** (Neon, LLC, parte di Databricks, Inc., USA) | Database PostgreSQL | AWS Francoforte | https://neon.com/platform-terms (il DPA è incorporato) | Data Privacy Framework: attivo per Databricks, Inc. con Neon, LLC tra le entità coperte, scadenza 10/8/2027 (UE-USA, Regno Unito, Svizzera) | **Non lette** (da leggere alla prossima revisione) |
| **Cloudflare** (Cloudflare, Inc., USA) | DNS, HTTPS e cache | Rete globale | https://www.cloudflare.com/cloudflare-customer-dpa/ (versione 6.4 del 3/4/2026), incorporato nel contratto self-serve | Data Privacy Framework: attivo per UE-USA, Regno Unito e Svizzera, scadenza 15/9/2027; ripiego: clausole standard | Contratto self-serve (12/9/2025): nessuna clausola sul gioco; vieta le attività illegali e può sospendere il servizio a sua discrezione. **Non letti** i termini specifici del CDN e i limiti del piano gratuito |
| **Resend** (Plus Five Five, Inc., USA) | Invio dei messaggi con i codici di verifica e di recupero della password, e delle segnalazioni che il giocatore sceglie di inviare | Invio dalla regione UE; metadati, log e registri restano negli Stati Uniti | https://resend.com/legal/dpa, già firmato da Resend (si trova in Settings > Documents) | Data Privacy Framework: UE-USA e Regno Unito «Active - Re-certification under Review», scadenza 3/3/2027; **non è sull'elenco per la Svizzera**; ripiego: clausole standard | Politica d'uso (13/10/2026): tra i contenuti vietati nelle e-mail c'è «Gambling services or products». Solo e-mail transazionali, mai promozioni |
| **OVHcloud** (OVH S.r.l., Italia, gruppo OVHcloud) | Dominio e casella di posta (Zimbra) | Non dichiarato dal DPA; le società del gruppo possono trattare i dati da fuori dallo SEE con le clausole standard | Contratto per il trattamento dei dati OVH (versione del 17/10/2025) e condizioni particolari della posta (20/1/2025) | Clausole contrattuali standard tra le società del gruppo; nessun Data Privacy Framework (società italiana) | Non applicabile |

Da controllare tu, una volta all'anno e quando cambia un fornitore (non lo posso vedere da qui): che l'accordo sui dati sia **attivo** e salvato in copia per ciascun fornitore, e che in ogni pannello (Render, Neon, Cloudflare, Resend, OVH) i dati siano nella regione che dice questo registro.

## Misure di sicurezza

- **Trasmissione:** HTTPS su tutto il sito (Cloudflare, modalità Full strict).
- **Password:** solo come impronta argon2id; mai in chiaro, mai nel registro.
- **Sessioni:** access token di 15 minuti in memoria; refresh token solo come impronta, cookie `HttpOnly`, `Secure`, `SameSite=Strict`, con rotazione e revoca.
- **Codici di verifica:** HMAC con una chiave derivata dal segreto del server, durata 10 minuti, 5 tentativi, un codice per account.
- **Visibilità:** un giocatore riceve solo ciò che può vedere; l'e-mail non esce mai dalla sua risposta e l'admin la vede mascherata.
- **Accessi:** area di amministrazione solo per il ruolo admin; ogni azione sull'account di un altro finisce nel registro delle operazioni.
- **Abusi:** limiti di richieste per indirizzo e per giocatore.
- **Segreti:** nelle variabili d'ambiente (mai nel repository); il `.env` non si pubblica.

## Revisione annuale

L'informativa promette che **una volta all'anno** si rivedono i dati che restano dopo l'eliminazione di un account e il registro delle operazioni, cancellando o rendendo anonimo ciò che non serve più. Questa è la procedura. Si fa entro il 28 novembre di ogni anno, e si scrive l'esito nello storico qui sotto.

**Criteri adottati** (da confermare quando si approva la prima stesura):

| Dato | Si tiene | Perché | Come si controlla |
|---|---|---|---|
| Registro delle operazioni (`audit_log`) | 24 mesi dall'evento, salvo una contestazione o un incidente aperto | Sicurezza e difesa da contestazioni | Conteggio sotto; poi cancellazione di quelli oltre i 24 mesi |
| Partite concluse e movimenti di crediti (`games`, `credit_transactions`) | Finché servono a tenere corretti i conti e le partite degli altri giocatori; le partite concluse da più di 24 mesi si possono cancellare se nessuno ne ha bisogno | Integrità dei conti e degli storici | Conteggio sotto |
| Sessioni scadute (`refresh_tokens`) | Non servono più oltre la scadenza | Sicurezza | Si cancellano quelle scadute da più di 30 giorni |
| Codici scaduti (`email_codes`) | Non servono più | Sicurezza | Si cancellano da soli, ma si controlla |
| Account che non entrano da molto tempo | **Da decidere**: oggi restano finché non si eliminano | Limitazione della conservazione (art. 5.1.e) | Valutare un criterio (per esempio 24 mesi di inattività) e, se si adotta, scriverlo nell'informativa |

**Conteggi** (sola lettura; con `psql "$DATABASE_URL"`). Prima di cancellare qualcosa fai una copia: la cronologia del piano gratuito di Neon dura solo 6 ore.

```sql
SELECT count(*) AS operazioni_oltre_24_mesi FROM audit_log WHERE created_at < now() - interval '24 months';
SELECT count(*) AS partite_concluse_oltre_24_mesi FROM games WHERE status = 'finished' AND updated_at < now() - interval '24 months';
SELECT count(*) AS sessioni_scadute_da_30_giorni FROM refresh_tokens WHERE expires_at < now() - interval '30 days';
SELECT count(*) AS codici_scaduti_da_un_giorno FROM email_codes WHERE expires_at < now() - interval '1 day';
SELECT count(*) AS account_eliminati FROM players WHERE deleted_at IS NOT NULL;
```

**Controlli di ogni anno**
1. Rileggere questo registro e l'informativa contro quello che il sito fa davvero (nuovi dati, nuovi fornitori, nuove e-mail).
2. Rifare i conteggi, decidere cosa cancellare e cancellarlo.
3. Per ogni fornitore: stato sull'elenco del Data Privacy Framework (nome, stato, scadenza), accordo sui dati attivo, condizioni d'uso rilette (in particolare Neon, ancora da leggere, e i termini specifici del CDN di Cloudflare).
4. Confermare i 7 giorni dei log su Render, che Cloudflare non registra le richieste e il piano di Neon.
5. Controllare che la regola dei crediti sia intatta (`docs/CREDITI_DI_GIOCO.md`).
6. Scrivere la riga nello storico.

## Storico delle revisioni

| Data | Chi | Esito |
|---|---|---|
| 29/11/2026 | Titolare e Claude | Prima stesura. Fornitori verificati sull'elenco ufficiale del Data Privacy Framework; condizioni di Render, Cloudflare e Resend lette; **da fare:** leggere le condizioni di Neon, confermare i criteri della revisione annuale, accordi sui dati da controllare |
| 08/12/2026 | Claude (da rileggere dal titolare) | Aggiunto il trattamento «Segnalazioni di un problema» (il pulsante «Segnala» manda per e-mail nome utente, partita, data e dati tecnici del dispositivo a `SUPPORT_EMAIL`) e il nuovo uso di Resend. **Da decidere:** base giuridica confermata (6.1.f), conservazione, casella che riceve, se alzare la versione e la data di entrata in vigore dell'informativa. |
