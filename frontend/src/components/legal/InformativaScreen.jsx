/**
 * InformativaScreen
 *
 * The privacy notice (art. 13 GDPR), in plain words. Every sentence is about what the app really
 * does: the data are the ones of the database (`players`, `credit_transactions`, `user_accounts`,
 * `audit_log`) and of the server logs; what remains after the deletion of an account is what
 * `deleteAccount` of the store leaves. When the app changes what it keeps, change this text and
 * the version in `config/legale.js` (and `backend/src/config/legale.js`).
 */

import React from "react";
import { LEGALE } from "../../config/legale";
import Dato from "./Dato";
import LegalLayout, { Sezione, LinkTesto } from "./LegalLayout";

function InformativaScreen() {
  return (
    <LegalLayout titolo="Informativa sulla privacy">
      <p>
        Questa informativa spiega quali dati personali tratta ComboCard, perché e per quanto tempo, e
        come puoi far valere i tuoi diritti. È scritta in modo semplice: se qualcosa non è chiaro,
        scrivici.
      </p>

      <Sezione titolo="Chi è il titolare">
        <p>
          Il titolare del trattamento è {LEGALE.titolare}, persona fisica, che ha creato e gestisce ComboCard.
          Per qualsiasi domanda sui tuoi dati scrivi a <Dato valore={LEGALE.emailPrivacy} />.
        </p>
      </Sezione>

      <Sezione titolo="Quali dati trattiamo">
        <ul>
          <li>
            Il <strong>nome utente</strong> che scegli: lo vedono gli altri giocatori delle partite a cui partecipi e, per chi
            apre una partita in attesa, chiunque sia nella hall.
          </li>
          <li>
            L&apos;<strong>indirizzo e-mail</strong> che dai alla registrazione e se lo cambi: serve a verificare l&apos;account e a
            recuperare la password. Ti mandiamo un codice di verifica; una volta verificato, se dimentichi la password ti
            mandiamo un codice per sceglierne una nuova (solo a un indirizzo verificato).
            Gli altri giocatori non lo vedono mai, e per l&apos;amministrazione compare solo in forma parziale (per esempio a***@gmail.com).
          </li>
          <li>
            La <strong>password</strong>: la conserviamo solo come impronta cifrata (hash), mai in chiaro. Nessuno,
            nemmeno chi gestisce il gioco, può leggerla.
          </li>
          <li>
            Il <strong>ruolo</strong> (giocatore o amministratore), lo stato dell&apos;account (attivo o sospeso) e la data di
            creazione dell&apos;account.
          </li>
          <li>
            I <strong>crediti</strong> di gioco e i loro movimenti: il saldo, i crediti presi, le quote d&apos;ingresso, i premi e i
            rimborsi.
          </li>
          <li>Le <strong>partite</strong> e le <strong>statistiche</strong>: le partite giocate, le collezioni ottenute, gli importi.</li>
          <li>
            Il <strong>registro delle operazioni</strong>: se un amministratore interviene sul tuo account (per esempio una
            sospensione o una rettifica dei crediti), o se tu cambi la password o elimini l&apos;account, resta una riga con
            chi, che cosa, quando e, per l&apos;amministrazione, il perché. Non contiene mai la tua password.
          </li>
          <li>La <strong>data e la versione</strong> dei termini d&apos;uso che hai accettato, e la data in cui hai confermato di aver letto le regole.</li>
          <li>
            I <strong>messaggi che ci scrivi</strong> (a {LEGALE.emailPrivacy ?? "…"} o all&apos;indirizzo generale del servizio), con l&apos;indirizzo
            da cui li mandi: restano nella casella di posta, ospitata da un fornitore (vedi «A chi li comunichiamo»), per il tempo
            che serve a risponderti.
          </li>
          <li>
            Le <strong>segnalazioni</strong> che scegli di inviare: se l&apos;app ti dice che il collegamento è in ritardo e premi «Segnala», partono per
            e-mail verso l&apos;assistenza il tuo <strong>nome utente</strong>, la partita in cui sei, la data e l&apos;ora e i <strong>dati
            tecnici del dispositivo</strong> (programma di navigazione, schermo, memoria, rete e tempi di arrivo degli eventi del gioco). Non
            parte niente se non premi il pulsante.
          </li>
          <li>
            Le <strong>sessioni aperte</strong> sui tuoi dispositivi, che teniamo come identificativi cifrati, e un
            <strong> cookie di sessione</strong>, tecnico, che serve a tenerti collegato (vedi «Cookie»).
          </li>
          <li>
            I <strong>dati tecnici dei log del server</strong>: per ogni richiesta, l&apos;indirizzo IP, la data e l&apos;ora, l&apos;indirizzo
            richiesto, l&apos;esito, il programma di navigazione e la pagina di provenienza. Il server usa l&apos;indirizzo IP anche per
            limitare le richieste troppo frequenti: questo conteggio resta in memoria e non viene salvato.
          </li>
        </ul>
        <p>Non raccogliamo altri dati: niente telefono, posizione, rubrica dei contatti o dati di pagamento.</p>
        <p>
          ComboCard è per chi ha almeno {LEGALE.etaMinima} anni e non raccogliamo dati di minori di proposito. Se pensi che un minore
          si sia registrato, scrivi a <Dato valore={LEGALE.emailPrivacy} />: cancelliamo l&apos;account.
        </p>
      </Sezione>

      <Sezione titolo="Perché e su quale base">
        <ul>
          <li>
            <strong>Per darti il servizio</strong> (creare l&apos;account, farti giocare, tenere i crediti, verificare l&apos;e-mail e recuperare la password): è necessario per
            eseguire i termini d&apos;uso che accetti (art. 6.1.b GDPR). Senza questi dati non possiamo offrirti il gioco.
          </li>
          <li>
            <strong>Per capire e risolvere un problema che segnali</strong> (le segnalazioni che invii con «Segnala»): è un interesse legittimo del
            titolare (art. 6.1.f GDPR), quello di far funzionare il servizio, e parte solo da una tua scelta.
          </li>
          <li>
            <strong>Per la sicurezza</strong> (registro dell&apos;amministrazione, log, limite delle richieste): è un interesse
            legittimo del titolare (art. 6.1.f GDPR), quello di proteggere il servizio e gli altri giocatori dagli abusi.
          </li>
        </ul>
        <p>Non usiamo i dati per pubblicità né per profilarti, e non prendiamo decisioni con processi automatici su di te.</p>
      </Sezione>

      <Sezione titolo="Per quanto tempo li conserviamo">
        <ul>
          <li>L&apos;<strong>account</strong>, finché non lo elimini tu (dall&apos;app) o lo elimina l&apos;amministrazione.</li>
          <li>L&apos;<strong>indirizzo e-mail</strong>, finché c&apos;è l&apos;account: se lo elimini, se ne va con lui.</li>
          <li>
            I <strong>codici di verifica e di recupero della password</strong> mandati per e-mail: li teniamo solo come impronta cifrata, valgono 10 minuti, si
            cancellano quando li usi e, se scadono, alla successiva operazione che li riguarda o quando elimini l&apos;account. Il
            messaggio con il codice passa da Resend (vedi «A chi li comunichiamo»), che può tenerlo nei suoi registri per un tempo che non dichiara.
          </li>
          <li>
            Le <strong>segnalazioni</strong>: il messaggio passa da Resend (vedi «A chi li comunichiamo») e resta nella casella di posta del servizio:
            lo teniamo <Dato valore={LEGALE.conservazioneSegnalazioni} />, poi lo cancelliamo. Se chiedi di cancellare i tuoi dati, cerchiamo anche lì il tuo
            nome utente.
          </li>
          <li>
            Quando un account viene eliminato cancelliamo il nome utente, la password e le sessioni, e il tuo nome diventa
            «Utente eliminato». Il saldo si azzera, senza rimborso. Restano, <strong>senza il tuo nome</strong>, i movimenti
            dei crediti, le partite concluse, il registro delle operazioni, la data di creazione dell&apos;account e le date e la versione
            delle accettazioni: servono a tenere corretti i conti e le partite degli altri giocatori, alla sicurezza del
            servizio e a tutelarci in caso di contestazioni. Non c&apos;è un giorno fisso di cancellazione: una volta all&apos;anno li
            rivediamo e cancelliamo o rendiamo anonimo ciò che non serve più a questi scopi. I motivi scritti a mano
            dall&apos;amministrazione nel registro restano com&apos;erano.
          </li>
          <li>
            I <strong>log del server</strong> (indirizzo IP, data e ora, indirizzo richiesto e esito di ogni richiesta), sul fornitore di
            hosting: <Dato valore={LEGALE.conservazioneLog} />.
          </li>
          <li>
            Il <strong>traffico che passa dalla rete</strong> (DNS, HTTPS, cache): <Dato valore={LEGALE.conservazioneCloudflare} />.
          </li>
          <li>
            Le <strong>copie e la cronologia del database</strong>, per ripristinarlo in caso di errore: <Dato valore={LEGALE.conservazioneBackup} />.
          </li>
          <li>
            I <strong>messaggi nella casella di posta</strong>: li teniamo per il tempo che serve a risponderti. Il fornitore della
            posta analizza in automatico i messaggi, in entrata e in uscita, per fermare lo spam e i programmi malevoli; conserva
            12 mesi quelli in uscita che blocca, e i messaggi che segnaliamo come indesiderati possono essere analizzati e passati ai
            partner che lo aiutano contro lo spam. Se il servizio finisce, i contenuti restano 15 giorni prima di essere eliminati.
          </li>
          <li>
            Il <strong>registro delle operazioni</strong>, che teniamo per la sicurezza e per tutelarci in caso di contestazioni, e che una volta
            all&apos;anno rivediamo cancellando ciò che non serve più: non contiene mai né password né nomi utente degli account eliminati.
          </li>
          <li>
            Il <strong>cookie di sessione</strong>: dura 7 giorni dall&apos;ultimo utilizzo (a ogni uso si rinnova) o fino a quando
            esci.
          </li>
        </ul>
      </Sezione>

      <Sezione titolo="A chi li comunichiamo">
        <p>Per far funzionare il servizio ci appoggiamo a fornitori che trattano i dati per nostro conto:</p>
        <ul>
          {LEGALE.fornitori.map((f) => (
            <li key={f.nome}>
              <strong>{f.nome}</strong> ({f.societa}, {f.paese}): {f.ruolo}
              {f.dove ? `; ${f.dove}` : ""}.
            </li>
          ))}
        </ul>
        <p>
          <strong>Fuori dallo Spazio economico europeo.</strong> Alcuni di questi fornitori sono società degli Stati Uniti: anche
          quando i dati stanno su server in Germania, la società che li gestisce è statunitense, e il suo personale può accedervi per
          far funzionare il servizio e dare assistenza (Render scrive nel suo contratto che la sua attività principale di trattamento
          si svolge negli Stati Uniti). Per questi trasferimenti i loro contratti prevedono come garanzia la certificazione
          all&apos;EU-U.S. Data Privacy Framework (che la Commissione europea riconosce come adeguato) e, se non si applica, le clausole
          contrattuali standard della Commissione europea. Cloudflare tratta il traffico, compreso l&apos;indirizzo IP, nella sua rete in
          tutto il mondo.
          Come ciascuno li descrive:{" "}
          {LEGALE.fornitori
            .filter((f) => f.fuoriSee && f.documento)
            .map((f, i, tutti) => (
              <React.Fragment key={f.nome}>
                <a href={f.documento} className="font-bold text-testo underline decoration-2 underline-offset-4">
                  {f.nome}
                </a>
                {i < tutti.length - 1 ? ", " : "."}
              </React.Fragment>
            ))}
        </p>
        <p>
          Non vendiamo i dati e non li diamo ad altri, salvo obblighi di legge. Il tuo nome utente è visibile agli altri giocatori
          delle tue partite.
        </p>
      </Sezione>

      <Sezione titolo="I tuoi diritti">
        <p>
          Puoi chiederci di accedere ai tuoi dati, correggerli, cancellarli, limitarne l&apos;uso, riceverli in un formato
          leggibile (portabilità) e opporti al trattamento (artt. 15-22 GDPR). Scrivi a <Dato valore={LEGALE.emailPrivacy} />: ti
          rispondiamo entro un mese. Puoi anche eliminare l&apos;account da solo, dalla hall, con «Elimina il mio account» (o
          dalla schermata «Prima di continuare»). Non è possibile mentre sei in una partita in attesa o in corso: prima la
          lasci o aspetti che finisca. Puoi anche chiederci una copia delle garanzie che applichiamo ai trasferimenti fuori dallo Spazio
          economico europeo (le clausole contrattuali standard della Commissione europea e le certificazioni dei fornitori): scrivi
          allo stesso indirizzo.
        </p>
        <p>
          Se ritieni che i tuoi dati non siano trattati correttamente puoi fare reclamo al Garante per la protezione dei dati
          personali (www.garanteprivacy.it).
        </p>
      </Sezione>

      <Sezione titolo="Cookie">
        <p>
          ComboCard usa <strong>un solo cookie</strong>, tecnico e necessario: tiene aperta la tua sessione, ti permette di
          riprendere dopo aver ricaricato la pagina e non può essere letto dagli script della pagina. Il browser conserva anche
          <strong> due preferenze tecniche</strong> sul tuo dispositivo (se hai già letto la guida della prima partita e se hai
          disattivato i suoni), che non vengono mai inviate a noi. Non usiamo cookie di profilazione né di statistica, quindi
          non serve alcun avviso da accettare.
        </p>
      </Sezione>

      <p>
        Leggi anche i <LinkTesto a="termini">Termini d&apos;uso</LinkTesto>.
      </p>
    </LegalLayout>
  );
}

export default InformativaScreen;
