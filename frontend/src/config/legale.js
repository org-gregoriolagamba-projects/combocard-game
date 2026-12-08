/**
 * Legal texts: the version and the values that go into the privacy notice and the terms of use
 *
 * The only place to change them. The version is the one of the terms the player accepts: the
 * server has the same value (`backend/src/config/legale.js`) and refuses an acceptance of another
 * version; the script that checks the documentation fails if the two differ. When the texts change
 * in an important way, the version changes and everybody accepts again.
 *
 * A value that is `null` is shown as "[da indicare]" in the texts. The values that depend on the
 * publication (what Cloudflare and Neon keep, the date) and the contact e-mail (`contatti.js`) must be
 * set before the site is published: `check-docs.mjs --release` stops a release that still has them.
 */

export const LEGALE = {
  versione: "2026-3",
  titolare: "Gregorio La Gamba",
  // 18 years, after the opinion of the lawyer (28 November 2026): the game has draws, a fee and prizes, even if in credits
  etaMinima: 18,
  // Where the player writes about the data (the general contact of the app is in contatti.js)
  emailPrivacy: "privacy@combocard.it",
  // Who treats the data for us. `fuoriSee`: the company is outside the European Economic Area, so the
  // notice says what the transfer rests on and links the document of the provider (`documento`).
  // Resend (the e-mails of the password recovery) is added when the app starts to use it (#44).
  fornitori: [
    {
      nome: "Render",
      societa: "Render Services, Inc.",
      paese: "Stati Uniti",
      ruolo: "hosting dell'applicazione e dei log del server",
      dove: "server a Francoforte (Germania)",
      fuoriSee: true,
      documento: "https://render.com/dpa",
    },
    {
      nome: "Neon",
      societa: "Neon, parte di Databricks, Inc.",
      paese: "Stati Uniti",
      ruolo: "database",
      dove: "server AWS a Francoforte (Germania)",
      fuoriSee: true,
      documento: "https://neon.com/platform-terms",
    },
    {
      nome: "Cloudflare",
      societa: "Cloudflare, Inc.",
      paese: "Stati Uniti",
      ruolo: "DNS, HTTPS e cache",
      dove: "rete globale",
      fuoriSee: true,
      documento: "https://www.cloudflare.com/cloudflare-customer-dpa/",
    },
    {
      nome: "Resend",
      societa: "Plus Five Five, Inc.",
      paese: "Stati Uniti",
      ruolo: "invio dei messaggi con i codici di verifica e di recupero della password, e delle segnalazioni che il giocatore sceglie di inviare",
      // Its documentation (28/11/2026): the region chosen decides where the messages are sent from, not where
      // the data are kept: account data, metadata, logs and API records stay in the United States
      dove: "i metadati, i log e i registri restano negli Stati Uniti anche con la regione UE, e Resend non dichiara per quanto tempo li conserva",
      fuoriSee: true,
      documento: "https://resend.com/legal/dpa",
    },
    {
      nome: "OVHcloud",
      // The company of the contract (Milan, Italy); the OVHcloud group is French
      societa: "OVH S.r.l.",
      paese: "Italia",
      ruolo: "dominio e casella di posta",
      // The DPA of OVH S.r.l. (17.10.2025, 6.2-6.4): companies of the group may process remotely from outside the EEA,
      // under the standard contractual clauses. Not `null`: it would mean "still to be decided" for the release check
      dove: "le società del gruppo OVHcloud possono trattare i dati anche da paesi fuori dallo Spazio economico europeo, per la sicurezza e la manutenzione del servizio, con le clausole contrattuali standard della Commissione europea",
      fuoriSee: false,
      documento: "",
    },
  ],
  // How long each provider keeps what we cannot delete ourselves
  conservazioneLog: "7 giorni",
  // What Cloudflare keeps about the traffic: we use the free plan and have switched on no log of the requests
  conservazioneCloudflare: "non conserviamo i log delle richieste: non ne abbiamo attivato nessuno nel nostro account",
  // How long Neon keeps the history of the database for the restore: the free plan keeps 6 hours of it
  // The reports that a player sends with "Segnala" stay in the mailbox of the support this long, then they are deleted by hand
  conservazioneSegnalazioni: "90 giorni",
  conservazioneBackup: "6 ore (la cronologia del piano gratuito di Neon, che poi viene eliminata)",
  // The day the texts came into force, written as the texts show it (28 November 2026, said by the owner).
  // If the site is published later, change it and the version of the texts if they changed.
  // The version 2026-3 (the reports of a problem) comes into force on the day of the release: the release writes the date here.
  // With `null` the texts say "[da indicare]" and `check-docs.mjs --release` stops a release that still has it
  vigenteDal: null,
};
