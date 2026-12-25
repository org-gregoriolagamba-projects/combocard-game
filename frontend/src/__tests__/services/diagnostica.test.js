import { vi } from 'vitest';
import {
  misuraDisegno,
  riepilogoDisegno,
  misuraRtt,
  testoDiagnostica,
  _reset,
} from '../../services/diagnostica';
import * as statusService from '../../services/statusService';
import { riepilogoArrivi, controllaRitardo, segnaEstrazione, raccogliDiagnostica, ascoltaRitardo, proposteSospese, rinviaSegnalazione, RINVIO_SEGNALAZIONE_MS } from '../../services/diagnostica';
import socketService from '../../services/socketService';

vi.mock('../../services/statusService');
// The version and the date of the build change from a test to the other
const build = vi.hoisted(() => ({ versione: '', data: '' }));
vi.mock('../../config/buildInfo', () => ({
  get APP_VERSION() {
    return build.versione;
  },
  get BUILD_DATE() {
    return build.data;
  },
}));
vi.mock('../../services/socketService', () => ({
  default: { getDiagnostica: vi.fn(() => ({ trasporto: 'websocket', stato: 'ok', tentativo: 0, riconnessioni: 0, ultimaDisconnessione: null, pausaMassimaPingMs: null })) },
}));

// The screen paints at the next two frames: here they come when the test says so
const conFrame = () => {
  const coda = [];
  vi.spyOn(window, 'requestAnimationFrame').mockImplementation((fn) => {
    coda.push(fn);
    return coda.length;
  });
  return () => {
    const ora = coda.splice(0);
    ora.forEach((fn) => fn());
  };
};

describe('diagnostica: how late a card reaches the screen of this device', () => {
  let adesso;
  let frame;

  beforeEach(() => {
    _reset();
    adesso = 1000;
    vi.spyOn(performance, 'now').mockImplementation(() => adesso);
    frame = conFrame();
    Object.defineProperty(document, 'hidden', { value: false, configurable: true });
  });
  afterEach(() => vi.restoreAllMocks());

  test('the time from the arrival of an event to the second frame after it (when the screen has been drawn) is a sample', () => {
    misuraDisegno('cardDrawn');
    adesso += 17;
    frame();
    adesso += 17;
    frame();

    expect(riepilogoDisegno()).toMatchObject({ campioni: 1, medianaMs: 34, massimoMs: 34, mentreNascosta: 0 });
  });

  test('nothing is a sample until both frames came', () => {
    misuraDisegno('cardDrawn');
    adesso += 17;
    frame();

    expect(riepilogoDisegno().campioni).toBe(0);
  });

  test('median, 95th percentile and maximum over the samples', () => {
    for (const ms of [10, 20, 30, 40, 400]) {
      misuraDisegno('cardCovered');
      adesso += ms;
      frame();
      frame();
    }

    expect(riepilogoDisegno()).toMatchObject({ campioni: 5, medianaMs: 30, massimoMs: 400, p95Ms: 400 });
  });

  test('with no sample there are no numbers, and nothing fails', () => {
    expect(riepilogoDisegno()).toEqual({ campioni: 0, medianaMs: null, p95Ms: null, massimoMs: null, mentreNascosta: 0 });
  });

  test('an event that arrives while the page is in the background is counted apart: the browser slows it, it is not the device', () => {
    Object.defineProperty(document, 'hidden', { value: true, configurable: true });

    misuraDisegno('cardDrawn');
    adesso += 5000;
    frame();
    frame();

    expect(riepilogoDisegno()).toMatchObject({ campioni: 0, mentreNascosta: 1 });
  });

  test('only the last thirty samples are kept', () => {
    for (let i = 0; i < 45; i++) {
      misuraDisegno('cardDrawn');
      adesso += i < 15 ? 1000 : 10;
      frame();
      frame();
    }

    expect(riepilogoDisegno()).toMatchObject({ campioni: 30, massimoMs: 10 });
  });
});

describe('diagnostica: how long the server takes to answer', () => {
  let adesso;
  beforeEach(() => {
    _reset();
    adesso = 0;
    vi.spyOn(performance, 'now').mockImplementation(() => adesso);
  });
  afterEach(() => vi.restoreAllMocks());

  test('asks the public status a few times and gives minimum, median and maximum', async () => {
    const tempi = [120, 80, 200];
    statusService.getStatus.mockImplementation(async () => {
      adesso += tempi.shift();
      return {};
    });

    const rtt = await misuraRtt(3);

    expect(statusService.getStatus).toHaveBeenCalledTimes(3);
    expect(rtt).toEqual({ minimoMs: 80, medianaMs: 120, massimoMs: 200, errori: 0 });
  });

  test('a request that fails is counted and does not stop the others', async () => {
    statusService.getStatus.mockRejectedValueOnce(new Error('offline')).mockImplementation(async () => {
      adesso += 50;
      return {};
    });

    const rtt = await misuraRtt(3);

    expect(rtt).toEqual({ minimoMs: 50, medianaMs: 50, massimoMs: 50, errori: 1 });
  });

  test('when all fail there are no times, only the errors', async () => {
    statusService.getStatus.mockRejectedValue(new Error('offline'));

    expect(await misuraRtt(2)).toEqual({ minimoMs: null, medianaMs: null, massimoMs: null, errori: 2 });
  });
});

describe('diagnostica: the text the player sends', () => {
  beforeEach(() => _reset());

  test('says the version, the device, the connection and the numbers, in plain words', () => {
    const testo = testoDiagnostica({ rtt: { minimoMs: 80, medianaMs: 120, massimoMs: 200, errori: 0 } });

    expect(testo).toMatch(/^Diagnostica ComboCard/);
    expect(testo).toMatch(/Versione:/);
    expect(testo).toMatch(/Browser: /);
    expect(testo).toMatch(/Schermo: /);
    expect(testo).toMatch(/Collegamento del gioco: websocket/);
    expect(testo).toMatch(/Risposta del server: .*120 ms/);
    expect(testo).toMatch(/Disegno della cartella: nessuna misura ancora/);
  });

  test('with samples it says the median, the worst and how many were in the background', () => {
    vi.spyOn(performance, 'now').mockReturnValue(0);
    const frame = conFrame();
    misuraDisegno('cardDrawn');
    frame();
    frame();

    expect(testoDiagnostica({ rtt: null })).toMatch(/Disegno della cartella: 1 misura/);
    vi.restoreAllMocks();
  });

  test('where the connection is not known (no socket) or the browser says nothing, it does not fail and says "non disponibile"', () => {
    socketService.getDiagnostica.mockReturnValueOnce(null);

    const testo = testoDiagnostica({ rtt: null });

    expect(testo).toMatch(/Collegamento del gioco: non disponibile/);
    expect(testo).toMatch(/Risposta del server: non misurata/);
  });

  test('nothing of the player is in it: no name, no id, no address', () => {
    const testo = testoDiagnostica({ rtt: null });

    expect(testo).not.toMatch(/@|https?:\/\/|token/i);
  });
});

describe('diagnostica: what the browser says about the device', () => {
  const conProprieta = (oggetto, nome, valore) => {
    const prima = Object.getOwnPropertyDescriptor(oggetto, nome);
    Object.defineProperty(oggetto, nome, { value: valore, configurable: true });
    return () => (prima ? Object.defineProperty(oggetto, nome, prima) : delete oggetto[nome]);
  };

  test('the network, the memory and the processor are written when the browser says them', () => {
    const ripristina = [
      conProprieta(navigator, 'connection', { effectiveType: '3g', downlink: 1.5, saveData: true }),
      conProprieta(navigator, 'deviceMemory', 2),
      conProprieta(navigator, 'hardwareConcurrency', 4),
      conProprieta(navigator, 'onLine', false),
    ];

    const testo = testoDiagnostica({ rtt: null });

    expect(testo).toMatch(/Rete del browser: 3g, 1.5 Mbit\/s, risparmio dati attivo/);
    expect(testo).toMatch(/Memoria e processore: 2 GB, 4 core/);
    expect(testo).toMatch(/In linea: no/);
    ripristina.forEach((r) => r());
  });

  test('a connection with nothing in it is "non disponibile"', () => {
    const ripristina = conProprieta(navigator, 'connection', {});

    expect(testoDiagnostica({ rtt: null })).toMatch(/Rete del browser: non disponibile/);
    ripristina();
  });

  test('the server answers with errors and with no answer at all: it is said in words', () => {
    expect(testoDiagnostica({ rtt: { minimoMs: 80, medianaMs: 80, massimoMs: 80, errori: 2 } })).toMatch(/massima 80 ms, 2 errori/);
    expect(testoDiagnostica({ rtt: { minimoMs: 80, medianaMs: 80, massimoMs: 80, errori: 1 } })).toMatch(/massima 80 ms, 1 errore$/m);
    expect(testoDiagnostica({ rtt: { minimoMs: null, medianaMs: null, massimoMs: null, errori: 3 } })).toMatch(/nessuna risposta \(3 errori\)/);
    expect(testoDiagnostica({ rtt: { minimoMs: null, medianaMs: null, massimoMs: null, errori: 1 } })).toMatch(/nessuna risposta \(1 errore\)/);
  });

  test('the socket: the last reason of closing, the version of the build, and the events seen in the background', () => {
    socketService.getDiagnostica.mockReturnValueOnce({ trasporto: null, stato: 'riprovo', tentativo: 2, riconnessioni: 1, ultimaDisconnessione: 'ping timeout' });
    Object.defineProperty(document, 'hidden', { value: true, configurable: true });
    _reset();
    misuraDisegno('cardDrawn');
    misuraDisegno('cardDrawn');
    Object.defineProperty(document, 'hidden', { value: false, configurable: true });

    const testo = testoDiagnostica({ rtt: null });

    expect(testo).toMatch(/non ancora noto, stato riprovo, 1 tentativo di riconnessione, ultima chiusura: ping timeout/);
    expect(testo).toMatch(/2 eventi arrivati con la pagina in secondo piano, non contati/);
  });

  test('one event in the background is "un evento arrivato"', () => {
    Object.defineProperty(document, 'hidden', { value: true, configurable: true });
    _reset();
    misuraDisegno('cardDrawn');
    Object.defineProperty(document, 'hidden', { value: false, configurable: true });

    expect(testoDiagnostica({ rtt: null })).toMatch(/1 evento arrivato con la pagina in secondo piano/);
  });
});

describe('diagnostica: the draws arrive in a burst when the connection stalls and then lets go', () => {
  let adesso;
  beforeEach(() => {
    _reset();
    adesso = 0;
    vi.spyOn(performance, 'now').mockImplementation(() => adesso);
    conFrame();
    Object.defineProperty(document, 'hidden', { value: false, configurable: true });
  });
  afterEach(() => vi.restoreAllMocks());

  test('the cards drawn that arrive less than two seconds after the previous one are counted, and the longest wait', () => {
    // 8 s apart as usual, then 30 s of nothing, then three at once
    for (const t of [0, 8_000, 16_000, 46_000, 46_300, 46_700]) {
      adesso = t;
      misuraDisegno('cardDrawn');
    }

    expect(riepilogoArrivi()).toEqual({ estrazioni: 6, quasiInsieme: 2, attesaMassimaMs: 30_000 });
  });

  test('the other events are not draws: only the cards drawn count', () => {
    misuraDisegno('cardCovered');
    misuraDisegno('collezioneVinta');

    expect(riepilogoArrivi()).toEqual({ estrazioni: 0, quasiInsieme: 0, attesaMassimaMs: null });
  });

  test('the text says it in words', () => {
    for (const t of [0, 8_000, 38_000, 38_400]) {
      adesso = t;
      misuraDisegno('cardDrawn');
    }

    expect(testoDiagnostica({ rtt: null })).toMatch(/Estrazioni arrivate: 4, di cui 1 a meno di 2 s dalla precedente; attesa più lunga 30 s/);
  });

  test('with no draw seen it says so; with one it says there is none close together', () => {
    expect(testoDiagnostica({ rtt: null })).toMatch(/Estrazioni arrivate: nessuna ancora/);
    misuraDisegno('cardDrawn');

    expect(testoDiagnostica({ rtt: null })).toMatch(/Estrazioni arrivate: 1, nessuna ravvicinata/);
  });

  test('the wait between pings of the server is in the text, when the socket says it', () => {
    socketService.getDiagnostica.mockReturnValueOnce({ trasporto: 'websocket', stato: 'ok', tentativo: 0, riconnessioni: 0, ultimaDisconnessione: null, pausaMassimaPingMs: 31_000 });

    expect(testoDiagnostica({ rtt: null })).toMatch(/pausa più lunga tra i controlli del server 31 s \(normale: 10 s\)/);
  });
});

describe('diagnostica: the version of the build and what the browser says of memory and processor', () => {
  afterEach(() => {
    build.versione = '';
    build.data = '';
  });
  const conProprieta = (nome, valore) => {
    const prima = Object.getOwnPropertyDescriptor(navigator, nome);
    Object.defineProperty(navigator, nome, { value: valore, configurable: true });
    return () => (prima ? Object.defineProperty(navigator, nome, prima) : delete navigator[nome]);
  };

  test('the version and the date when the build has them, "non disponibile" when it has not', () => {
    build.versione = '3.9.1';
    build.data = '2026-12-09';
    expect(testoDiagnostica({ rtt: null })).toMatch(/Versione: 3.9.1 \(2026-12-09\)/);

    build.versione = '';
    build.data = '';
    expect(testoDiagnostica({ rtt: null })).toMatch(/Versione: non disponibile$/m);
  });

  test('memory alone, processor alone, or neither', () => {
    let r = [conProprieta('deviceMemory', 4), conProprieta('hardwareConcurrency', 0)];
    expect(testoDiagnostica({ rtt: null })).toMatch(/Memoria e processore: 4 GB$/m);
    r.forEach((x) => x());

    r = [conProprieta('deviceMemory', 0), conProprieta('hardwareConcurrency', 8)];
    expect(testoDiagnostica({ rtt: null })).toMatch(/Memoria e processore: 8 core$/m);
    r.forEach((x) => x());

    r = [conProprieta('deviceMemory', 0), conProprieta('hardwareConcurrency', 0)];
    expect(testoDiagnostica({ rtt: null })).toMatch(/Memoria e processore: non disponibile/);
    r.forEach((x) => x());
  });

  test('"1 misura" in the singular, "2 misure" in the plural', () => {
    _reset();
    vi.spyOn(performance, 'now').mockReturnValue(0);
    const frame = conFrame();
    misuraDisegno('cardCovered');
    frame();
    frame();
    expect(testoDiagnostica({ rtt: null })).toMatch(/Disegno della cartella: 1 misura:/);
    misuraDisegno('cardCovered');
    frame();
    frame();
    expect(testoDiagnostica({ rtt: null })).toMatch(/Disegno della cartella: 2 misure:/);
    vi.restoreAllMocks();
  });
});

describe('diagnostica: the app notices by itself that the events are late', () => {
  let adesso;
  beforeEach(() => {
    vi.useFakeTimers();
    _reset();
    adesso = 0;
    vi.spyOn(performance, 'now').mockImplementation(() => adesso);
    conFrame();
    Object.defineProperty(document, 'hidden', { value: false, configurable: true });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  const attendi = async (ms) => {
    adesso += ms;
    await vi.advanceTimersByTimeAsync(ms);
  };
  const asso = { valore: 'Asso', seme: 'Coppe' };
  const due = { valore: 'Due', seme: 'Spade' };
  const tre = { valore: 'Tre', seme: 'Denari' };

  test('the server has a card that no event announced in two and a half seconds: the event is late, and it is said', async () => {
    const esito = controllaRitardo({ gameId: 'g1', nuove: [asso, due] });
    await attendi(2600);

    await expect(esito).resolves.toBe(true);
    expect(testoDiagnostica({ rtt: null })).toMatch(/Ritardi rilevati dall'app: 1, l'ultimo con 2 carte mancanti/);
  });

  test('an event that comes within the wait was only on its way: nothing is late', async () => {
    const esito = controllaRitardo({ gameId: 'g1', nuove: [asso] });
    await attendi(500);
    segnaEstrazione('g1', asso);
    await attendi(2100);

    await expect(esito).resolves.toBe(false);
    expect(testoDiagnostica({ rtt: null })).toMatch(/Ritardi rilevati dall'app: nessuno/);
  });

  test('an event that came BEFORE the check began (while the game was being read again) is not a delay: the card is known by its event, whenever it came', async () => {
    // The draw happens while the request of the re-read is on its way: the event arrives, then the answer with the new card
    segnaEstrazione('g1', asso);
    await attendi(100);

    const esito = controllaRitardo({ gameId: 'g1', nuove: [asso] });
    await attendi(2600);

    await expect(esito).resolves.toBe(false);
    expect(testoDiagnostica({ rtt: null })).toMatch(/Ritardi rilevati dall'app: nessuno/);
  });

  test('of two cards the server has, one was announced and one was not: one card is missing, not two', async () => {
    segnaEstrazione('g1', asso);

    const esito = controllaRitardo({ gameId: 'g1', nuove: [asso, due] });
    await attendi(2600);

    await expect(esito).resolves.toBe(true);
    expect(testoDiagnostica({ rtt: null })).toMatch(/Ritardi rilevati dall'app: 1, l'ultimo con 1 carta mancante/);
  });

  test('a card announced in another game does not count: the same card comes out again in the next game', async () => {
    segnaEstrazione('g0', asso);

    const esito = controllaRitardo({ gameId: 'g1', nuove: [asso] });
    await attendi(2600);

    await expect(esito).resolves.toBe(true);
  });

  test('another card announced does not cover a card that was not: only the same card does', async () => {
    segnaEstrazione('g1', tre);

    const esito = controllaRitardo({ gameId: 'g1', nuove: [asso] });
    await attendi(2600);

    await expect(esito).resolves.toBe(true);
  });

  test('the server has no card that the screen did not know: nothing to check, and nothing is waited for', async () => {
    expect(await controllaRitardo({ gameId: 'g1', nuove: [] })).toBe(false);
  });

  test('who listens is told when a delay is found: the cards the screen did not know and how many delays so far', async () => {
    const sentiti = vi.fn();
    ascoltaRitardo(sentiti);

    const esito = controllaRitardo({ gameId: 'g1', nuove: [asso, due] });
    await attendi(2600);
    await esito;

    expect(sentiti).toHaveBeenCalledWith({ mancanti: 2, numero: 1 });
  });

  test('who listens hears nothing when the event was only on its way, and nothing after it has stopped', async () => {
    const sentiti = vi.fn();
    const smetti = ascoltaRitardo(sentiti);

    const inTransito = controllaRitardo({ gameId: 'g1', nuove: [asso] });
    await attendi(500);
    segnaEstrazione('g1', asso);
    await attendi(2100);
    await inTransito;
    smetti();
    const dopo = controllaRitardo({ gameId: 'g1', nuove: [due] });
    await attendi(2600);
    await dopo;

    expect(sentiti).not.toHaveBeenCalled();
  });

  test('the notice is offered, and not again for half an hour once the player has seen it', () => {
    expect(proposteSospese()).toBe(false);
    rinviaSegnalazione();
    expect(proposteSospese()).toBe(true);

    vi.setSystemTime(Date.now() + RINVIO_SEGNALAZIONE_MS - 1000);
    expect(proposteSospese()).toBe(true);
    vi.setSystemTime(Date.now() + 2000);
    expect(proposteSospese()).toBe(false);
  });

  test('the delays found are counted, and the text says how many and with how many cards missing the last time', async () => {
    for (const nuove of [[asso], [asso, due, tre]]) {
      const esito = controllaRitardo({ gameId: `g${nuove.length}`, nuove });
      await attendi(2600);
      await esito;
    }

    expect(testoDiagnostica({ rtt: null })).toMatch(/Ritardi rilevati dall'app: 2, l'ultimo con 3 carte mancanti/);
  });

  test('one delay with one card missing is in the singular; none is "nessuno"', async () => {
    expect(testoDiagnostica({ rtt: null })).toMatch(/Ritardi rilevati dall'app: nessuno/);
    const esito = controllaRitardo({ gameId: 'g1', nuove: [asso] });
    await attendi(2600);
    await esito;

    expect(testoDiagnostica({ rtt: null })).toMatch(/Ritardi rilevati dall'app: 1, l'ultimo con 1 carta mancante/);
  });

  test('raccogliDiagnostica measures the server and gives the text', async () => {
    statusService.getStatus.mockResolvedValue({});

    const testo = await raccogliDiagnostica();

    expect(statusService.getStatus).toHaveBeenCalled();
    expect(testo).toMatch(/^Diagnostica ComboCard/);
    expect(testo).toMatch(/Risposta del server: minima/);
  });
});
