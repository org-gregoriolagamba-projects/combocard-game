import React from 'react';
import { useSelector } from 'react-redux';
import { screen, fireEvent, within } from '@testing-library/react';
import '@testing-library/jest-dom';
import { InformativaScreen, TerminiScreen } from '../../components/legal';
import { renderWithProviders } from '../test-utils';

const FORNITORI = [
  { nome: 'Render', societa: 'Render Services, Inc.', paese: 'Stati Uniti', ruolo: "hosting dell'applicazione e dei log del server", dove: 'server a Francoforte (Germania)', fuoriSee: true, documento: 'https://render.example/dpa' },
  { nome: 'Neon', societa: 'Neon, parte di Databricks, Inc.', paese: 'Stati Uniti', ruolo: 'database', dove: 'server AWS a Francoforte (Germania)', fuoriSee: true, documento: 'https://neon.example/terms' },
  { nome: 'Resend', societa: 'Plus Five Five, Inc.', paese: 'Stati Uniti', ruolo: 'invio dei messaggi con i codici di verifica', dove: 'i metadati e i log restano negli Stati Uniti anche con la regione UE', fuoriSee: true, documento: 'https://resend.example/dpa' },
  { nome: 'OVHcloud', societa: 'OVH S.r.l.', paese: 'Italia', ruolo: 'dominio e casella di posta', dove: '', fuoriSee: false, documento: '' },
];

const config = vi.hoisted(() => ({
  legale: {
    versione: '2026-2',
    titolare: 'Gregorio La Gamba',
    etaMinima: 18,
    emailPrivacy: null,
    fornitori: [],
    conservazioneLog: null,
    conservazioneCloudflare: null,
    conservazioneBackup: null,
    conservazioneSegnalazioni: null,
    vigenteDal: null,
  },
  contatti: { autore: 'Gregorio La Gamba', email: 'info@esempio.it' },
}));
vi.mock('../../config/legale', () => ({
  get LEGALE() {
    return config.legale;
  },
}));
vi.mock('../../config/contatti', async (importOriginal) => {
  const original = await importOriginal();
  return {
    ...original,
    get CONTATTI() {
      return { ...original.CONTATTI, ...config.contatti };
    },
  };
});

const ui = (currentScreen, legalReturn = 'hall') => ({
  ui: { toasts: [], currentScreen, legalReturn, modals: {}, isLoading: false, vittoriaRecente: null },
});

const setAll = () => {
  config.legale.emailPrivacy = 'privacy@esempio.it';
  config.legale.fornitori = FORNITORI;
  config.legale.conservazioneLog = '7 giorni';
  config.legale.conservazioneCloudflare = 'nessun log conservato';
  config.legale.conservazioneBackup = '1 giorno';
  config.legale.conservazioneSegnalazioni = '90 giorni';
  config.legale.vigenteDal = '1 dicembre 2026';
};

beforeEach(() => {
  config.legale.emailPrivacy = null;
  config.legale.fornitori = FORNITORI;
  config.legale.conservazioneLog = null;
  config.legale.conservazioneCloudflare = null;
  config.legale.conservazioneBackup = null;
  config.legale.conservazioneSegnalazioni = null;
  config.legale.vigenteDal = null;
});

describe('InformativaScreen', () => {
  test('has its title, the version, and the sections of the notice', () => {
    renderWithProviders(<InformativaScreen />, { preloadedState: ui('informativa') });

    expect(screen.getByRole('heading', { level: 1, name: 'Informativa sulla privacy' })).toBeInTheDocument();
    expect(screen.getByText(/Versione 2026-2/)).toBeInTheDocument();
    for (const titolo of [
      'Chi è il titolare',
      'Quali dati trattiamo',
      'Perché e su quale base',
      'Per quanto tempo li conserviamo',
      'A chi li comunichiamo',
      'I tuoi diritti',
      'Cookie',
    ]) {
      expect(screen.getByRole('heading', { name: titolo })).toBeInTheDocument();
    }
  });

  test('says what the report of a problem carries, on what basis, for how long, and that nothing leaves without the player pressing', () => {
    setAll();
    renderWithProviders(<InformativaScreen />, { preloadedState: ui('informativa') });

    const testo = document.body.textContent;
    expect(testo).toMatch(/segnalazioni/i);
    expect(testo).toMatch(/«Segnala»/);
    expect(testo).toMatch(/nome utente, la partita in cui sei, la data e l.ora e i dati\s*tecnici del dispositivo/);
    expect(testo).toMatch(/Non\s*parte niente se non premi il pulsante/);
    expect(testo).toMatch(/art\. 6\.1\.f GDPR/);
    expect(testo).toMatch(/lo teniamo 90 giorni, poi lo cancelliamo/);
  });

  test('names the owner, a person', () => {
    renderWithProviders(<InformativaScreen />, { preloadedState: ui('informativa') });

    expect(screen.getAllByText(/Gregorio La Gamba/).length).toBeGreaterThan(0);
  });

  test('says what is kept after the deletion of an account', () => {
    renderWithProviders(<InformativaScreen />, { preloadedState: ui('informativa') });

    const section = screen.getByRole('heading', { name: 'Per quanto tempo li conserviamo' }).closest('section');
    expect(within(section).getByText(/Utente eliminato/)).toBeInTheDocument();
  });

  test('says that the server logs carry the IP address', () => {
    renderWithProviders(<InformativaScreen />, { preloadedState: ui('informativa') });

    const section = screen.getByRole('heading', { name: 'Quali dati trattiamo' }).closest('section');
    expect(within(section).getByText(/indirizzo IP/)).toBeInTheDocument();
  });

  test('says who can see the username: the players of the games, and everybody in the hall for the first player of a waiting game', () => {
    renderWithProviders(<InformativaScreen />, { preloadedState: ui('informativa') });

    const section = screen.getByRole('heading', { name: 'Quali dati trattiamo' }).closest('section');
    expect(within(section).getByText(/chiunque sia nella hall/)).toBeInTheDocument();
  });

  test('the register covers also what the player does on the account, and says that the reasons written by hand stay', () => {
    renderWithProviders(<InformativaScreen />, { preloadedState: ui('informativa') });

    expect(screen.getByText(/cambi la password/)).toBeInTheDocument();
    const section = screen.getByRole('heading', { name: 'Per quanto tempo li conserviamo' }).closest('section');
    expect(within(section).getByText(/motivi scritti a mano/)).toBeInTheDocument();
  });

  test('lists the dates and the sessions that are kept, and says there is no fixed day of deletion', () => {
    renderWithProviders(<InformativaScreen />, { preloadedState: ui('informativa') });

    const dati = screen.getByRole('heading', { name: 'Quali dati trattiamo' }).closest('section');
    expect(within(dati).getByText(/data di creazione dell'account/)).toBeInTheDocument();
    expect(within(dati).getByText(/sessioni aperte/)).toBeInTheDocument();
    const tempi = screen.getByRole('heading', { name: 'Per quanto tempo li conserviamo' }).closest('section');
    expect(within(tempi).getByText(/Non c'è un giorno fisso di cancellazione/)).toBeInTheDocument();
  });

  test('the cookie lasts 7 days from the last use, and the two preferences of the browser are named', () => {
    renderWithProviders(<InformativaScreen />, { preloadedState: ui('informativa') });

    expect(screen.getByText(/dall'ultimo utilizzo/)).toBeInTheDocument();
    const cookie = screen.getByRole('heading', { name: 'Cookie' }).closest('section');
    expect(within(cookie).getByText(/due preferenze tecniche/)).toBeInTheDocument();
  });

  test('the deletion of the account is not possible while the player is in a game, in both texts', () => {
    const { unmount } = renderWithProviders(<InformativaScreen />, { preloadedState: ui('informativa') });
    expect(screen.getByText(/mentre sei in una partita/)).toBeInTheDocument();
    unmount();

    renderWithProviders(<TerminiScreen />, { preloadedState: ui('termini') });
    expect(screen.getByText(/mentre sei in una partita/)).toBeInTheDocument();
  });

  test('a value that is not set shows [da indicare], and none when everything is set', () => {
    const { unmount } = renderWithProviders(<InformativaScreen />, { preloadedState: ui('informativa') });
    expect(screen.getAllByTestId('da-indicare').length).toBeGreaterThanOrEqual(3);
    unmount();

    setAll();
    renderWithProviders(<InformativaScreen />, { preloadedState: ui('informativa') });
    expect(screen.queryByTestId('da-indicare')).not.toBeInTheDocument();
    expect(screen.getAllByText(/privacy@esempio.it/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Render Services, Inc./).length).toBeGreaterThan(0);
  });

  test('the contact of the notice is the privacy address, not the general one of the app', () => {
    setAll();
    renderWithProviders(<InformativaScreen />, { preloadedState: ui('informativa') });

    expect(screen.getAllByText(/privacy@esempio.it/).length).toBeGreaterThanOrEqual(2);
    expect(screen.queryByText(/info@esempio.it/)).not.toBeInTheDocument();
  });

  describe('the providers', () => {
    test('are listed with who they are, where they are, what they do and where the data is', () => {
      renderWithProviders(<InformativaScreen />, { preloadedState: ui('informativa') });

      const section = screen.getByRole('heading', { name: 'A chi li comunichiamo' }).closest('section');
      // The name is in the list and in the link to the document
      expect(within(section).getAllByText('Render').length).toBeGreaterThanOrEqual(1);
      expect(within(section).getByText(/Render Services, Inc\./)).toBeInTheDocument();
      expect(within(section).getByText(/server a Francoforte \(Germania\)/)).toBeInTheDocument();
      expect(within(section).getByText(/server AWS a Francoforte/)).toBeInTheDocument();
      expect(within(section).getByText(/hosting dell'applicazione e dei log del server/)).toBeInTheDocument();
      expect(within(section).getByText('OVHcloud')).toBeInTheDocument();
      expect(within(section).getByText(/OVH S\.r\.l\., Italia/)).toBeInTheDocument();
    });

    test('say, for the ones outside the European Economic Area, what the transfer rests on, with the link to their document', () => {
      renderWithProviders(<InformativaScreen />, { preloadedState: ui('informativa') });

      const section = screen.getByRole('heading', { name: 'A chi li comunichiamo' }).closest('section');
      expect(within(section).getByText(/Fuori dallo Spazio economico europeo/)).toBeInTheDocument();
      expect(within(section).getByText(/clausole contrattuali standard/)).toBeInTheDocument();
      expect(within(section).getByText(/Data Privacy Framework/)).toBeInTheDocument();
      // The framework first, the clauses when it does not apply: as the contracts of the providers say
      expect(within(section).getByText(/se non si applica, le clausole contrattuali standard/)).toBeInTheDocument();
      expect(within(section).getByText(/attività principale di trattamento si svolge negli Stati Uniti/)).toBeInTheDocument();
      expect(within(section).getByRole('link', { name: /Render/ })).toHaveAttribute('href', 'https://render.example/dpa');
      expect(within(section).getByRole('link', { name: /Neon/ })).toHaveAttribute('href', 'https://neon.example/terms');
      // The one in France is inside the Area: no document, no link
      expect(within(section).queryByRole('link', { name: /OVHcloud/ })).not.toBeInTheDocument();
    });

    test('nothing is sold and nothing goes to anybody else, apart from what the law requires', () => {
      renderWithProviders(<InformativaScreen />, { preloadedState: ui('informativa') });

      const section = screen.getByRole('heading', { name: 'A chi li comunichiamo' }).closest('section');
      expect(within(section).getByText(/Non vendiamo i dati/)).toBeInTheDocument();
    });
  });

  describe('how long it all is kept', () => {
    const tempi = () => screen.getByRole('heading', { name: 'Per quanto tempo li conserviamo' }).closest('section');

    test('the server logs, the traffic of the network, the backups of the database, each with its own value', () => {
      setAll();
      renderWithProviders(<InformativaScreen />, { preloadedState: ui('informativa') });

      expect(within(tempi()).getByText(/sul fornitore di\s+hosting: 7 giorni/)).toBeInTheDocument();
      expect(within(tempi()).getByText(/nessun log conservato/)).toBeInTheDocument();
      expect(within(tempi()).getByText(/1 giorno/)).toBeInTheDocument();
    });

    test('what is not decided yet shows [da indicare], one for each value', () => {
      renderWithProviders(<InformativaScreen />, { preloadedState: ui('informativa') });

      expect(within(tempi()).getAllByTestId('da-indicare').length).toBeGreaterThanOrEqual(3);
    });

    test('the register of the operations is kept for the security and the defence, and holds no password nor name of a deleted account', () => {
      renderWithProviders(<InformativaScreen />, { preloadedState: ui('informativa') });

      // The text of the list item without the bold words in it
      expect(within(tempi()).getByText(/che teniamo per la sicurezza e per tutelarci in caso di contestazioni/)).toBeInTheDocument();
      expect(within(tempi()).getByText(/né password né nomi utente degli account eliminati/)).toBeInTheDocument();
    });
  });

  describe('after the opinion of the lawyer', () => {
    const open = () => renderWithProviders(<InformativaScreen />, { preloadedState: ui('informativa') });
    const section = (name) => screen.getByRole('heading', { name }).closest('section');

    test('says that the service is for adults, and what happens if a minor registered', () => {
      open();

      const dati = section('Quali dati trattiamo');
      expect(dati).toHaveTextContent(/almeno 18 anni/);
      expect(dati).toHaveTextContent(/non raccogliamo dati di minori di proposito/);
      expect(dati).toHaveTextContent(/cancelliamo l'account/);
    });

    test('says why the data that stay after the deletion stay, and that they are looked at every year', () => {
      open();

      const tempi = section('Per quanto tempo li conserviamo');
      expect(tempi).toHaveTextContent(/sicurezza/);
      expect(tempi).toHaveTextContent(/tutelarci in caso di contestazioni/);
      expect(tempi).toHaveTextContent(/una volta all'anno/);
      expect(tempi).not.toHaveTextContent(/non c'è una scadenza prestabilita/);
    });

    test('the register of the operations has the same reasons and the same yearly look', () => {
      open();

      const registro = within(section('Per quanto tempo li conserviamo')).getByText('registro delle operazioni', { selector: 'strong' }).closest('li');
      expect(registro).toHaveTextContent(/sicurezza/);
      expect(registro).toHaveTextContent(/una volta all'anno/);
      expect(registro).toHaveTextContent(/né password né nomi utente/);
    });

    test('says how to have a copy of the safeguards of the transfers outside the European Economic Area', () => {
      open();

      const diritti = section('I tuoi diritti');
      expect(diritti).toHaveTextContent(/garanzie/);
      expect(diritti).toHaveTextContent(/fuori dallo Spazio economico europeo/);
      expect(diritti).toHaveTextContent(/clausole contrattuali standard/);
    });
  });

  describe('the e-mail of the account', () => {
    const open = () => renderWithProviders(<InformativaScreen />, { preloadedState: ui('informativa') });
    const section = (name) => screen.getByRole('heading', { name }).closest('section');

    test('is among the data, with what it is for', () => {
      open();

      const item = within(section('Quali dati trattiamo')).getByText(/indirizzo e-mail/).closest('li');
      expect(item).toHaveTextContent(/verificare l'account/);
      // The recovery of the password exists: the notice says how it works, without promising it for later
      expect(item).not.toHaveTextContent(/quando sarà disponibile/);
      expect(item).toHaveTextContent(/recuperare la password/);
      expect(item).toHaveTextContent(/codice per sceglierne una nuova/);
      expect(item).toHaveTextContent(/codice di verifica/);
    });

    test('is among the things done to give the service', () => {
      open();

      expect(within(section('Perché e su quale base')).getByText(/verificare l'e-mail e recuperare la password/)).toBeInTheDocument();
    });

    test('is kept while the account exists, and the codes live 10 minutes and are kept only as a hash', () => {
      open();

      const tempi = section('Per quanto tempo li conserviamo');
      expect(within(tempi).getByText('indirizzo e-mail', { selector: 'strong' }).closest('li')).toHaveTextContent(/finché c'è l'account/);
      const codes = within(tempi).getByText(/codici di verifica/).closest('li');
      expect(codes).toHaveTextContent(/e di recupero della password/);
      expect(codes).toHaveTextContent(/10 minuti/);
      expect(codes).toHaveTextContent(/impronta cifrata/);
    });

    test('says that the message with the code passes through Resend, which keeps it for a time it does not declare', () => {
      open();

      const codes = within(section('Per quanto tempo li conserviamo')).getByText(/codici di verifica/).closest('li');
      expect(codes).toHaveTextContent(/messaggio con il codice/);
      expect(codes).toHaveTextContent(/Resend/);
      expect(codes).toHaveTextContent(/non dichiara/);
    });

    test('the provider that sends it is listed outside the Area, with its document', () => {
      open();

      const section_ = section('A chi li comunichiamo');
      expect(within(section_).getByText(/Resend/, { selector: 'strong' })).toBeInTheDocument();
      expect(within(section_).getByRole('link', { name: /Resend/ })).toHaveAttribute('href', 'https://resend.example/dpa');
    });

    test('the sentence on what is not collected no longer leaves the e-mail in doubt', () => {
      open();

      expect(screen.getByText(/Non raccogliamo altri dati: niente telefono, posizione, rubrica dei contatti o dati di pagamento/)).toBeInTheDocument();
    });
  });

  test('says that what the player writes to the addresses of the service is kept in the mailbox', () => {
    renderWithProviders(<InformativaScreen />, { preloadedState: ui('informativa') });

    const dati = screen.getByRole('heading', { name: 'Quali dati trattiamo' }).closest('section');
    expect(within(dati).getByText(/messaggi che ci scrivi/)).toBeInTheDocument();
  });

  test('says what the mailbox provider does with the messages: the analysis against the spam, the 12 months, the 15 days', () => {
    renderWithProviders(<InformativaScreen />, { preloadedState: ui('informativa') });

    const tempi = screen.getByRole('heading', { name: 'Per quanto tempo li conserviamo' }).closest('section');
    const voce = within(tempi).getByText(/messaggi nella casella di posta/).closest('li');
    expect(voce).toHaveTextContent(/analizza in automatico/);
    expect(voce).toHaveTextContent(/12 mesi/);
    expect(voce).toHaveTextContent(/15 giorni/);
    expect(voce).toHaveTextContent(/partner/);
  });

  test('"Indietro" goes back to the screen the player came from, from the top and from the bottom of the text', () => {
    for (const quale of [0, 1]) {
      const { store, unmount } = renderWithProviders(<InformativaScreen />, { preloadedState: ui('informativa', 'hall') });

      fireEvent.click(screen.getAllByRole('button', { name: /indietro/i })[quale]);

      expect(store.getState().ui.currentScreen).toBe('hall');
      unmount();
    }
  });

  test('a link takes to the terms', () => {
    const { store } = renderWithProviders(<InformativaScreen />, { preloadedState: ui('informativa', 'hall') });

    fireEvent.click(screen.getByRole('button', { name: /termini d'uso/i }));

    expect(store.getState().ui.currentScreen).toBe('termini');
    expect(store.getState().ui.legalReturn).toBe('hall');
  });
});

describe('TerminiScreen', () => {
  test('has its title and the sections of the terms', () => {
    renderWithProviders(<TerminiScreen />, { preloadedState: ui('termini') });

    expect(screen.getByRole('heading', { level: 1, name: "Termini d'uso" })).toBeInTheDocument();
    for (const titolo of [
      'Chi può giocare',
      'I crediti',
      'Sospensione ed eliminazione',
      'Il software',
      'Responsabilità',
      'Legge applicabile e foro',
      'Crediti delle illustrazioni',
    ]) {
      expect(screen.getByRole('heading', { name: titolo })).toBeInTheDocument();
    }
  });

  test('states the minimum age, 18 years', () => {
    renderWithProviders(<TerminiScreen />, { preloadedState: ui('termini') });

    expect(screen.getByText(/almeno 18 anni/)).toBeInTheDocument();
  });

  test('the licence of the software is apart from the terms of use of the players', () => {
    renderWithProviders(<TerminiScreen />, { preloadedState: ui('termini') });

    const section = screen.getByRole('heading', { name: 'Il software' }).closest('section');
    expect(section).toHaveTextContent(/licenza/);
    expect(section).toHaveTextContent(/non riguarda il tuo uso del gioco/);
    expect(within(section).getByRole('link', { name: 'repository' })).toBeInTheDocument();
  });

  test('the exclusion of liability does not leave out wilful misconduct and gross negligence', () => {
    renderWithProviders(<TerminiScreen />, { preloadedState: ui('termini') });

    const section = screen.getByRole('heading', { name: 'Responsabilità' }).closest('section');
    expect(section).toHaveTextContent(/dolo o colpa grave/);
    expect(section).toHaveTextContent(/così com'è/);
    expect(section).toHaveTextContent(/diritti che la legge ti riconosce/);
  });

  test('says which law applies and where a consumer can go to court', () => {
    renderWithProviders(<TerminiScreen />, { preloadedState: ui('termini') });

    const section = screen.getByRole('heading', { name: 'Legge applicabile e foro' }).closest('section');
    expect(section).toHaveTextContent(/legge italiana/);
    expect(section).toHaveTextContent(/consumatore/);
    expect(section).toHaveTextContent(/luogo in cui risiedi/);
  });

  test('says that the credits are play money, without real value and not refunded', () => {
    renderWithProviders(<TerminiScreen />, { preloadedState: ui('termini') });

    const section = screen.getByRole('heading', { name: 'I crediti' }).closest('section');
    expect(within(section).getByText(/senza valore reale/)).toBeInTheDocument();
    expect(within(section).getByText(/non rimborsabili/)).toBeInTheDocument();
  });

  test('credits the deck of 1875', () => {
    renderWithProviders(<TerminiScreen />, { preloadedState: ui('termini') });

    expect(screen.getByText(/1875/)).toBeInTheDocument();
    expect(screen.getByText(/British Museum/)).toBeInTheDocument();
  });

  test('"Indietro" goes back and a link takes to the privacy notice', () => {
    const { store } = renderWithProviders(<TerminiScreen />, { preloadedState: ui('termini', 'home') });

    fireEvent.click(screen.getAllByRole('button', { name: /indietro/i }).at(-1));
    expect(store.getState().ui.currentScreen).toBe('home');

    fireEvent.click(screen.getByRole('button', { name: /informativa sulla privacy/i }));
    expect(store.getState().ui.currentScreen).toBe('informativa');
    expect(store.getState().ui.legalReturn).toBe('home');
  });
});

describe('the long texts: "Indietro" at the bottom too, and always from the top', () => {
  const Ospite = () => {
    const schermo = useSelector((state) => state.ui.currentScreen);
    return schermo === 'termini' ? <TerminiScreen /> : <InformativaScreen />;
  };

  beforeEach(() => {
    window.scrollTo = vi.fn();
  });

  test.each([
    ['the privacy notice', InformativaScreen, 'informativa'],
    ['the terms', TerminiScreen, 'termini'],
  ])('%s has two identical "Indietro": one before the text and one after it', (_nome, Schermo, chiave) => {
    renderWithProviders(<Schermo />, { preloadedState: ui(chiave, 'hall') });

    const pulsanti = screen.getAllByRole('button', { name: /indietro/i });
    const articolo = document.querySelector('article');
    expect(pulsanti).toHaveLength(2);
    expect(pulsanti[0].className).toBe(pulsanti[1].className);
    expect(pulsanti[0].className).toContain('min-h-[44px]');
    // One comes before the article, one after it
    expect(pulsanti[0].compareDocumentPosition(articolo) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(pulsanti[1].compareDocumentPosition(articolo) & Node.DOCUMENT_POSITION_PRECEDING).toBeTruthy();
    // And neither is inside the text
    expect(articolo.contains(pulsanti[0])).toBe(false);
    expect(articolo.contains(pulsanti[1])).toBe(false);
  });

  test.each([
    ['the privacy notice', InformativaScreen, 'informativa'],
    ['the terms', TerminiScreen, 'termini'],
  ])('%s opens from the top of the page', (_nome, Schermo, chiave) => {
    renderWithProviders(<Schermo />, { preloadedState: ui(chiave, 'hall') });

    expect(window.scrollTo).toHaveBeenCalledWith(0, 0);
  });

  test('a text opened from the end of the other opens from the top: the page is brought back to the top at every change', () => {
    renderWithProviders(<Ospite />, { preloadedState: ui('informativa', 'hall') });
    window.scrollTo.mockClear();

    fireEvent.click(screen.getByRole('button', { name: /termini d'uso/i }));
    expect(screen.getByRole('heading', { level: 1, name: /Termini/ })).toBeInTheDocument();
    expect(window.scrollTo).toHaveBeenCalledTimes(1);
    expect(window.scrollTo).toHaveBeenCalledWith(0, 0);

    fireEvent.click(screen.getByRole('button', { name: /informativa sulla privacy/i }));
    expect(window.scrollTo).toHaveBeenCalledTimes(2);
  });
});
