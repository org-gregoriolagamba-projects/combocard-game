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
| **Segnalazioni di un problema** | nome utente, partita in cui si è, data e ora, dati tecnici del dispositivo (programma di navigazione, schermo, memoria, rete, tempi di arrivo degli eventi del gioco); il messaggio passa da Resend e arriva a `support@combocard.it` (`SUPPORT_EMAIL`), un **alias che inoltra a info@combocard.it** (posta OVH): il messaggio resta quindi nella casella di info@ | Interesse legittimo a far funzionare il servizio (art. 6.1.f), su azione esplicita del giocatore («Segnala»). Confermato dal titolare l'8/12/2026 | Resend e posta OVH (casella di info@) | **90 giorni** dall'invio, poi si cancellano a mano (ogni mese, vedi «Criteri adottati»). Non c'è un archivio nel database |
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
| **Neon** (Neon, LLC, parte di Databricks, Inc., USA) | Database PostgreSQL | AWS Francoforte | https://neon.com/platform-terms (il DPA è incorporato) | Data Privacy Framework: attivo per Databricks, Inc. con Neon, LLC tra le entità coperte, scadenza 10/8/2027 (UE-USA, Regno Unito, Svizzera) | Termini Neon (14/10/2026) letti l'8/12/2026: **nessuna clausola sul gioco d'azzardo** nelle pagine lette; l'MCSA di Databricks vieta di violare la sua **Acceptable Use Policy** e le leggi, e la AUP **non è stata letta** (vedi «Condizioni di Neon») |
| **Cloudflare** (Cloudflare, Inc., USA) | DNS, HTTPS e cache | Rete globale | https://www.cloudflare.com/cloudflare-customer-dpa/ (versione 6.4 del 3/4/2026), incorporato nel contratto self-serve | Data Privacy Framework: attivo per UE-USA, Regno Unito e Svizzera, scadenza 15/9/2027; ripiego: clausole standard | Contratto self-serve (12/9/2025): nessuna clausola sul gioco; vieta le attività illegali e può sospendere il servizio a sua discrezione. **Non letti** i termini specifici del CDN e i limiti del piano gratuito |
| **Resend** (Plus Five Five, Inc., USA) | Invio dei messaggi con i codici di verifica e di recupero della password, e delle segnalazioni che il giocatore sceglie di inviare | Invio dalla regione UE; metadati, log e registri restano negli Stati Uniti | https://resend.com/legal/dpa, già firmato da Resend (si trova in Settings > Documents) | Data Privacy Framework: UE-USA e Regno Unito «Active - Re-certification under Review», scadenza 3/3/2027; **non è sull'elenco per la Svizzera**; ripiego: clausole standard | Politica d'uso (13/10/2026): tra i contenuti vietati nelle e-mail c'è «Gambling services or products». Solo e-mail transazionali, mai promozioni |
| **OVHcloud** (OVH S.r.l., Italia, gruppo OVHcloud) | Dominio e casella di posta (Zimbra) | Non dichiarato dal DPA; le società del gruppo possono trattare i dati da fuori dallo SEE con le clausole standard | Contratto per il trattamento dei dati OVH (versione del 17/10/2025) e condizioni particolari della posta (20/1/2025) | Clausole contrattuali standard tra le società del gruppo; nessun Data Privacy Framework (società italiana) | Non applicabile |

Da controllare tu, una volta all'anno e quando cambia un fornitore (non lo posso vedere da qui): che l'accordo sui dati sia **attivo** e salvato in copia per ciascun fornitore, e che in ogni pannello (Render, Neon, Cloudflare, Resend, OVH) i dati siano nella regione che dice questo registro.

## Condizioni di Neon (lette l'8/12/2026)

Lette, da Claude, le pagine https://neon.com/platform-terms (aggiornata il 14/10/2026), il Master Cloud Services Agreement di Databricks (20/2/2026; solo la prima parte per intero, il resto dal riassunto automatico), la lista dei sub-responsabili di Databricks (9/6/2026) e i piani di Neon (8/12/2026). **È un riassunto, non un parere: quello che segue va letto dal titolare sui testi.**

- **DPA.** I termini di Neon rimandano al Master Cloud Services Agreement di Databricks, che dice che il DPA è «incorporated by reference». Il testo del DPA **non è stato letto** (il PDF non si è lasciato leggere) e non si sa quale DPA valga per il piano gratuito: la pagina dice che si può scaricare e firmare. Il ruolo di Neon come responsabile, i trasferimenti fuori dallo SEE (SCC o altro meccanismo), i tempi di notifica di una violazione e la cancellazione alla fine del rapporto sono nel DPA e **non verificati**.
- **Dove sono i dati.** Le pagine lette non dicono «Francoforte»: dicono che i servizi «designati» sono trattati «on a Geo basis consistent with the customer's selected region». La regione scelta (AWS Francoforte) va **controllata nel pannello di Neon**.
- **Sub-responsabili.** I termini dicono che Neon usa **Grafana Labs** (Stati Uniti) per l'infrastruttura «in addition to all other listed subprocessors»; **Grafana Labs non compare** nella lista di Databricks che è stata letta. La lista offre una notifica per iscrizione («Subscribe to be notified when we add new Subprocessors»), senza preavviso né diritto di opposizione dichiarati.
- **Gioco d'azzardo.** **Non dichiarato** nei termini di Neon né nella parte letta dell'MCSA; l'MCSA richiama la Acceptable Use Policy (https://www.databricks.com/legal/aup), che **non è stata letta**. Neon vieta di salvare dati di carte di pagamento (PCI-DSS): ComboCard non ne ha.
- **Cancellazione e copie.** Alla fine del rapporto: non dichiarato nelle pagine lette. Sul piano gratuito: ripristino per 6 ore (cronologia di 6 ore e 1 GB di modifiche), 1 solo snapshot manuale, **nessun backup programmato**; i limiti del piano non cancellano i dati (si sospende il calcolo, e i comandi che aumentano i dati falliscono).
- **Responsabilità e garanzie.** Nessuna garanzia di uso ininterrotto; il tetto della responsabilità è legato a quanto pagato (nel piano gratuito potrebbe essere zero: è un'inferenza di chi ha letto) e il piano gratuito non ha SLA. La notifica di una violazione è «in accordance with the terms of the Agreement», senza tempi.
- **Il titolare, da fare:** (1) scaricare e **firmare il DPA** di Databricks (dal link della pagina del DPA) e tenerne una copia; (2) leggere la **Acceptable Use Policy**; (3) controllare nel pannello di Neon la **regione** del progetto; (4) iscriversi agli avvisi sui sub-responsabili e chiedere/verificare **Grafana Labs**.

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

**Criteri adottati** (confermati dal titolare l'8/12/2026):

| Dato | Si tiene | Perché | Come si controlla |
|---|---|---|---|
| Registro delle operazioni (`audit_log`) | 24 mesi dall'evento, salvo una contestazione o un incidente aperto | Sicurezza e difesa da contestazioni | Conteggio sotto; poi cancellazione di quelli oltre i 24 mesi |
| Partite concluse e movimenti di crediti (`games`, `credit_transactions`) | Finché servono a tenere corretti i conti e le partite degli altri giocatori; le partite concluse da più di 24 mesi si possono cancellare se nessuno ne ha bisogno | Integrità dei conti e degli storici | Conteggio sotto |
| Sessioni scadute (`refresh_tokens`) | Non servono più oltre la scadenza | Sicurezza | Si cancellano quelle scadute da più di 30 giorni |
| Codici scaduti (`email_codes`) | Non servono più | Sicurezza | Si cancellano da soli, ma si controlla |
| Segnalazioni di un problema (nella casella di info@, vedi «Segnalazioni di un problema») | 90 giorni dall'invio | Servono a capire e correggere il problema | Ogni mese si cercano nella casella i messaggi con oggetto «ComboCard: segnalazione di un problema di collegamento» più vecchi di 90 giorni e si cancellano |
| Account che non entrano da molto tempo | **Nessuna cancellazione automatica** (decisione del titolare dell'8/12/2026): restano finché non si eliminano. Ragione: i crediti sono di gioco, senza valore reale, e i dati di un account sono pochi (nome utente, e-mail, impronta della password, partite). Si riesamina ogni anno | Limitazione della conservazione (art. 5.1.e) | Alla revisione annuale: contare gli account fermi da più di 24 mesi e riconfermare o cambiare la scelta (se si cancella, serve un avviso al giocatore e l'informativa) |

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
| 08/12/2026 | Titolare e Claude | Decisioni del titolare: aggiunto il trattamento «Segnalazioni di un problema» (nome utente, partita, data e dati tecnici del dispositivo, per e-mail a `support@combocard.it`, alias di info@): base **6.1.f**, conservazione **90 giorni**, nome utente incluso; criteri di conservazione della prima stesura **confermati**; account inattivi: **nessuna cancellazione automatica**, riesame annuale; indirizzo del titolare: solo nome ed e-mail; versione dei termini e dell'informativa alzata a **2026-3** (tutti riaccettano), data di entrata in vigore da scrivere nella release. Letti i termini di Neon (vedi «Condizioni di Neon»): restano da fare DPA, AUP, regione e Grafana Labs, a cura del titolare. **Da fare:** ricerca del marchio «ComboCard» (non ancora fatta). |
