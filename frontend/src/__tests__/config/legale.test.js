import { LEGALE } from '../../config/legale';

describe('LEGALE', () => {
  test('the version of the texts and the minimum age', () => {
    expect(LEGALE.versione).toBe('2026-3');
    expect(LEGALE.etaMinima).toBe(18);
  });

  test('the owner of the processing is a person', () => {
    expect(LEGALE.titolare).toBe('Gregorio La Gamba');
  });

  test('the contact for the privacy is a dedicated address of the domain', () => {
    expect(LEGALE.emailPrivacy).toBe('privacy@combocard.it');
  });

  test('the providers: who they are, where, what they do, where the data is', () => {
    expect(LEGALE.fornitori.map((f) => f.nome)).toEqual(['Render', 'Neon', 'Cloudflare', 'Resend', 'OVHcloud']);
    const byName = Object.fromEntries(LEGALE.fornitori.map((f) => [f.nome, f]));
    expect(byName.Render).toMatchObject({ societa: 'Render Services, Inc.', paese: 'Stati Uniti', fuoriSee: true });
    expect(byName.Render.dove).toMatch(/Francoforte/);
    expect(byName.Neon).toMatchObject({ societa: 'Neon, parte di Databricks, Inc.', paese: 'Stati Uniti', fuoriSee: true });
    expect(byName.Neon.dove).toMatch(/AWS.*Francoforte/);
    expect(byName.Cloudflare).toMatchObject({ paese: 'Stati Uniti', fuoriSee: true });
    // Resend is in the United States even with the EU region: its account data, metadata and logs stay there
    expect(byName.Resend).toMatchObject({
      societa: 'Plus Five Five, Inc.',
      paese: 'Stati Uniti',
      fuoriSee: true,
      documento: 'https://resend.com/legal/dpa',
    });
    expect(byName.Resend.ruolo).toMatch(/codici di verifica e di recupero della password/);
    expect(byName.Resend.dove).toMatch(/restano negli Stati Uniti anche con la regione UE/);
    expect(byName.Resend.dove).toMatch(/non dichiara/);
    expect(byName.OVHcloud).toMatchObject({ societa: 'OVH S.r.l.', paese: 'Italia', fuoriSee: false });
    // Its DPA (17.10.2025, 6.2-6.4): group companies may process from outside the EEA, under the standard clauses
    expect(byName.OVHcloud.dove).toMatch(/fuori dallo Spazio economico europeo/);
    expect(byName.OVHcloud.dove).toMatch(/clausole contrattuali standard/);
  });

  test('every provider outside the Area has the link to the document that describes the transfers', () => {
    for (const f of LEGALE.fornitori.filter((p) => p.fuoriSee)) {
      expect(f.documento).toMatch(/^https:\/\//);
    }
  });

  test('the server logs are kept 7 days (Render)', () => {
    expect(LEGALE.conservazioneLog).toBe('7 giorni');
  });

  test('Cloudflare keeps no log of the requests for us (none is switched on, free plan)', () => {
    expect(LEGALE.conservazioneCloudflare).toMatch(/non conserviamo i log delle richieste/);
  });

  test('the minimum age is 18, after the opinion of the lawyer', () => {
    expect(LEGALE.etaMinima).toBe(18);
  });

  test('the history of the database is 6 hours: the free plan of Neon', () => {
    expect(LEGALE.conservazioneBackup).toMatch(/^6 ore/);
    expect(LEGALE.conservazioneBackup).toMatch(/piano gratuito di Neon/);
  });

  test('the reports of a problem are kept 90 days in the mailbox of the support', () => {
    expect(LEGALE.conservazioneSegnalazioni).toBe('90 giorni');
  });

  test('the date of the version 2026-3 is written by the release: until then it is null (the release check stops a release without it); when written it is a date in words', () => {
    expect(LEGALE.vigenteDal === null || /^\d{1,2} [a-z]+ \d{4}$/.test(LEGALE.vigenteDal)).toBe(true);
  });

  test('nothing else is left to be set: no other value of the texts is null', () => {
    expect(Object.entries(LEGALE).filter(([chiave, value]) => value === null && chiave !== 'vigenteDal')).toEqual([]);
  });
});
