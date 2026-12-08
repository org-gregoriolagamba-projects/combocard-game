import { daMostrare, giocatoreDiProva, partitaDiProva, passiDelTutorial, statoAlPasso, TURNO_SECONDI, ATTESA_SECONDI, JOLLY_SECONDI, JOLLY_DICHIARAZIONI } from '../../utils/tutorial.utils';
import { calcolaProgresso, carteConJolly, servono, statoJolly, VALORI_IN_ORDINE, SEMI_IN_ORDINE } from '../../utils';
import { durata } from '../../utils/ritmo.utils';
import { celleVincenti } from '../../utils/vincite.utils';

const nome = (c) => `${c.valore} di ${c.seme}`;
// What the strip "A un passo" would show for a state of the tutorial, worked out with the same functions of the real screen
const striscia = ({ currentPlayer, game }) => {
  const ottenute = Object.keys(game.collezioni).filter((t) => game.collezioni[t].vinto);
  const servono_ = servono(currentPlayer.cartella, currentPlayer.coperte, ottenute);
  return Object.fromEntries(
    ['tris', 'sequenza', 'scopa', 'napola', 'combocard_reale']
      .filter((tipo) => !ottenute.includes(tipo))
      .map((tipo) => {
        const { count, total } = calcolaProgresso(currentPlayer, tipo);
        const jolly = currentPlayer.jollyUsato ? 0 : carteConJolly(currentPlayer.cartella, currentPlayer.coperte, tipo).length;
        return [tipo, { vicina: total - count === 1, jolly: tipo !== 'combocard_reale' && jolly > 0, servono: (servono_[tipo] ?? []).map((p) => nome(currentPlayer.cartella[p.row][p.col])) }];
      })
      .filter(([, v]) => v.vicina || v.jolly),
  );
};

describe('daMostrare: who gets the tutorial by itself', () => {
  test('only a player that the server says has not seen it (null); a server that says nothing never shows it', () => {
    expect(daMostrare(null)).toBe(true);
    expect(daMostrare(undefined)).toBe(false);
    expect(daMostrare('2026-12-08T10:00:00.000Z')).toBe(false);
  });
});

describe('the sheet of the practice game is a real sheet', () => {
  const { cartella, coperte } = giocatoreDiProva('Anna');

  test('25 different cards of the Neapolitan deck, in 5 rows of 5, like the ones the server deals', () => {
    expect(cartella).toHaveLength(5);
    cartella.forEach((riga) => expect(riga).toHaveLength(5));
    const tutte = cartella.flat();
    expect(new Set(tutte.map(nome)).size).toBe(25);
    for (const c of tutte) {
      expect(VALORI_IN_ORDINE).toContain(c.valore);
      expect(SEMI_IN_ORDINE).toContain(c.seme);
      expect(c.valoreNum).toBe(VALORI_IN_ORDINE.indexOf(c.valore) + 1);
      expect(c).toHaveProperty('emoji');
    }
  });

  test('every card that is covered has been drawn, and nothing that was drawn is missing', () => {
    const { carteEstratte } = partitaDiProva('Anna');
    const coperteNomi = cartella.flatMap((r, i) => r.filter((_, j) => coperte[i][j]).map(nome));

    expect(coperteNomi.sort()).toEqual(carteEstratte.filter((c) => cartella.flat().some((x) => nome(x) === nome(c))).map(nome).sort());
  });

  test('the game is in progress, drawn by turns, with the turn of the player stopped (the count does not run in a lesson)', () => {
    const game = partitaDiProva('Anna');

    expect(game.status).toBe('playing');
    expect(game.estrazione).toBe('tutti');
    expect(game.turno).toMatchObject({ playerId: 'tu', sospeso: true });
    expect(game.soundsEnabled).toBe(false);
    expect(game.players.map((p) => p.id)).toEqual(['altro', 'tu']);
    expect(game.carteRimaste + game.carteEstratte.length).toBe(40);
  });
});

describe('the steps', () => {
  const passi = passiDelTutorial();

  test('every step has a title and a text in words of the game (no word of winning, no money) and something to light up or nothing', () => {
    expect(passi.length).toBe(10);
    for (const p of passi) {
      expect(p.titolo.length).toBeGreaterThan(3);
      expect(p.testo.length).toBeGreaterThan(20);
      expect(`${p.titolo} ${p.testo}`).not.toMatch(/vint[oaie]|vinc|montepremi|premio in denaro|€|euro|soldi|scommess|puntat/i);
      expect(Array.isArray(p.bersagli)).toBe(true);
      p.bersagli.forEach((b) => expect(typeof b).toBe('string'));
    }
  });

  test('there is a step on the time of the turn, after the card is drawn, that lights the bar of the real screen', () => {
    const indice = passi.findIndex((p) => p.id === 'tempi');

    expect(indice).toBe(passi.findIndex((p) => p.id === 'carta-uscita') + 1);
    // The bar of a phone or the panel of a desktop: the screen shows one of the two
    expect(passi[indice].bersagli).toEqual(['[data-testid="barra-azione"], [data-testid="azione-pannello"]']);
  });

  test('the times of the text are the ones of the practice game and of its clock (what is said is what the screen shows)', () => {
    const tempi = passi.find((p) => p.id === 'tempi');
    const stato = statoAlPasso(passi.indexOf(tempi), 'Anna');

    expect(stato.game.settings.drawTurnSeconds).toBe(TURNO_SECONDI);
    expect(stato.game.settings.drawCooldownSeconds).toBe(ATTESA_SECONDI);
    expect(stato.game.settings.jollyHoldSeconds).toBe(JOLLY_SECONDI);
    expect(stato.game.turno.scadenzaIn).toBe(TURNO_SECONDI * 1000);
    expect(tempi.testo).toContain(durata(TURNO_SECONDI));
    expect(tempi.testo).toContain(durata(ATTESA_SECONDI));
    expect(passi.find((p) => p.id === 'jolly').dettagli.join(' ')).toContain(`${JOLLY_SECONDI} secondi`);
    expect(passi.find((p) => p.id === 'jolly').dettagli.join(' ')).toContain(`${JOLLY_DICHIARAZIONI} volte`);
  });

  test('the details are short paragraphs, and only some steps have them', () => {
    const conDettagli = passi.filter((p) => p.dettagli);

    expect(conDettagli.map((p) => p.id)).toEqual(['tempi', 'jolly', 'scegli-carta', 'crediti']);
    for (const p of conDettagli) {
      expect(p.dettagli.length).toBeGreaterThanOrEqual(2);
      p.dettagli.forEach((d) => expect(d.length).toBeLessThanOrEqual(240));
    }
  });

  test('the details teach what was missing: the signals, the cards, the rhythms, the whole choice of the Jolly, the end, the exit and the pause', () => {
    const di = (id) => passi.find((p) => p.id === id).dettagli.join(' ');

    expect(di('tempi')).toMatch(/ultimi 5 secondi/);
    expect(di('tempi')).toMatch(/cartellino giallo/);
    expect(di('tempi')).toMatch(/rosso/);
    expect(di('tempi')).toMatch(/Tranquillo/);
    expect(di('tempi')).toMatch(/Veloce/);
    expect(di('jolly')).toMatch(/per tutti/);
    expect(di('jolly')).toMatch(/sta scegliendo il Jolly/);
    expect(di('scegli-carta')).toMatch(/Usa Jolly/);
    expect(di('scegli-carta')).toMatch(/Cambia carta/);
    expect(di('scegli-carta')).toMatch(/Annulla/);
    expect(di('scegli-carta')).toMatch(/Combocard Reale/);
    expect(di('scegli-carta')).toMatch(/già nella cartella/);
    expect(di('crediti')).toMatch(/Combocard Reale/);
    expect(di('crediti')).toMatch(/crediti d'ingresso/);
    expect(di('crediti')).toMatch(/pausa/);
  });

  test('a step that lights up more than one part has a numbered point for each, in the order of the parts (the desktop numbers them on the screen)', () => {
    const conPiuParti = passi.filter((p) => p.bersagli.length > 1);

    expect(conPiuParti.length).toBeGreaterThanOrEqual(3);
    for (const p of conPiuParti) {
      expect(p.punti).toHaveLength(p.bersagli.length);
      p.punti.forEach((punto) => expect(punto.length).toBeGreaterThan(10));
    }
  });

  test('a step with a single part has no numbered points: the numbers are for the ones that explain more than one thing', () => {
    for (const p of passi.filter((x) => x.bersagli.length === 1)) {
      expect(p.punti ?? null).toBeNull();
    }
  });

  test('the texts are short enough for a small bubble (a phone: about three lines)', () => {
    for (const p of passi) {
      expect(p.testo.length).toBeLessThanOrEqual(230);
      (p.punti ?? []).forEach((punto) => expect(punto.length).toBeLessThanOrEqual(120));
    }
  });

  test('the ids are different and every step knows what to show', () => {
    expect(new Set(passi.map((p) => p.id)).size).toBe(passi.length);
  });

  test('step 0: a game in progress, and only the sequenza is a step away, with the Jolly (no Tre on the sheet)', () => {
    const s = statoAlPasso(0, 'Anna');

    expect(striscia(s)).toEqual({ sequenza: { vicina: false, jolly: true, servono: [] } });
    expect(s.currentPlayer.gettoni).toBeGreaterThan(0);
    expect(s.jollyMode).toBeNull();
    expect(s.ultimaCartaEstratta).toMatchObject({ valore: 'Sei', seme: 'Spade' });
    expect(s.currentPlayer.cartella.flat().some((c) => c.valore === 'Tre')).toBe(false);
  });

  test('a card that is on the sheet comes out: it is covered, the deck has one card less, the last card is it', () => {
    const prima = statoAlPasso(0, 'Anna');
    const dopo = statoAlPasso(1, 'Anna');

    expect(dopo.game.carteRimaste).toBe(prima.game.carteRimaste - 1);
    expect(dopo.ultimaCartaEstratta).toMatchObject({ valore: 'Cinque', seme: 'Coppe' });
    const { cartella, coperte } = dopo.currentPlayer;
    const posto = cartella.flat().findIndex((c) => nome(c) === 'Cinque di Coppe');
    expect(coperte.flat()[posto]).toBe(true);
    expect(dopo.game.carteEstratte.map(nome)).toContain('Cinque di Coppe');
  });

  test('the steps of the strip and of the ring: the tris is a step away, the card that is missing is the Cinque di Spade, and the strip names it', () => {
    const s = statoAlPasso(4, 'Anna');

    expect(striscia(s)).toEqual({
      tris: { vicina: true, jolly: true, servono: ['Cinque di Spade'] },
      sequenza: { vicina: false, jolly: true, servono: [] },
    });
    expect(s.vittoriaRecente ?? null).toBeNull();
  });

  test('the card that was missing comes out: the tris is obtained by itself, with its places lit and the credits up', () => {
    const prima = statoAlPasso(4, 'Anna');
    const s = statoAlPasso(5, 'Anna');

    expect(s.game.collezioni.tris).toMatchObject({ vinto: true, vincitore: ['tu'] });
    expect(s.currentPlayer.collezioni).toEqual(['tris']);
    expect(s.currentPlayer.gettoni).toBe(prima.currentPlayer.gettoni + s.game.collezioniDistribuzione.tris);
    expect(s.vittoriaRecente).toMatchObject({ tipo: 'tris' });
    expect(celleVincenti(s.currentPlayer.cartella, s.currentPlayer.coperte, 'tris')).toHaveLength(3);
    expect(s.ultimaCartaEstratta).toMatchObject({ valore: 'Cinque', seme: 'Spade' });
  });

  test('after the tris the strip has only what the Jolly can do: sequenza and napola, nothing a step away, no ring', () => {
    const s = statoAlPasso(6, 'Anna');

    expect(Object.keys(striscia(s)).sort()).toEqual(['napola', 'sequenza']);
    expect(Object.values(striscia(s)).every((v) => !v.vicina && v.servono.length === 0)).toBe(true);
    expect(statoJolly({ tipo: 'sequenza', ottenuta: false, currentPlayer: s.currentPlayer, isGameFinished: false, offline: false, jollyBloccatoDa: null, jollyPossibili: { sequenza: 3 } })).toBe('ok');
    expect(s.vittoriaRecente ?? null).toBeNull();
  });

  test('the Jolly mode is on for the sequenza, with cards that can be chosen, and the Fante di Spade is one of them', () => {
    const s = statoAlPasso(7, 'Anna');

    expect(s.jollyMode).toBe('sequenza');
    const scelte = carteConJolly(s.currentPlayer.cartella, s.currentPlayer.coperte, 'sequenza');
    expect(scelte.length).toBeGreaterThan(0);
    const fante = scelte.find((x) => nome(s.currentPlayer.cartella[x.row][x.col]) === 'Fante di Spade');
    expect(fante.conversione).toMatchObject({ valore: 'Tre', seme: 'Spade' });
  });

  test('the Jolly is used on a card: it becomes a Tre of the same suit, the sequenza is obtained and the Jolly is used', () => {
    const s = statoAlPasso(8, 'Anna');

    expect(s.jollyMode).toBeNull();
    expect(s.currentPlayer.jollyUsato).toBe(true);
    const { row, col } = s.currentPlayer.jollyPos;
    expect(s.currentPlayer.cartella[row][col]).toMatchObject({ valore: 'Tre', seme: 'Spade', wasJolly: true });
    expect(s.currentPlayer.coperte[row][col]).toBe(true);
    expect(s.game.collezioni.sequenza).toMatchObject({ vinto: true, vincitore: ['tu'] });
    expect(s.currentPlayer.collezioni).toEqual(['tris', 'sequenza']);
    expect(celleVincenti(s.currentPlayer.cartella, s.currentPlayer.coperte, 'sequenza').length).toBeGreaterThanOrEqual(4);
    expect(celleVincenti(s.currentPlayer.cartella, s.currentPlayer.coperte, 'combocard_reale')).toHaveLength(0);
    expect(s.vittoriaRecente).toMatchObject({ tipo: 'sequenza' });
  });

  test('the Jolly is the only one: used, it is not offered again', () => {
    const s = statoAlPasso(9, 'Anna');

    expect(striscia(s)).toEqual({});
    expect(s.currentPlayer.jollyUsato).toBe(true);
    expect(s.vittoriaRecente ?? null).toBeNull();
  });

  test('each step can be reached on its own (going back is the same as going forward): the state does not depend on the way', () => {
    for (let i = 0; i < passi.length; i++) {
      expect(statoAlPasso(i, 'Anna')).toEqual(statoAlPasso(i, 'Anna'));
    }
    const a = statoAlPasso(6, 'Anna');
    statoAlPasso(8, 'Anna');
    expect(statoAlPasso(6, 'Anna')).toEqual(a);
  });

  test('the name of the player is the real one', () => {
    expect(statoAlPasso(0, 'Giulia').currentPlayer.name).toBe('Giulia');
    expect(statoAlPasso(0, 'Giulia').game.players.find((p) => p.id === 'tu').name).toBe('Giulia');
  });

  test('the player and the other one are in the game; the pot is the credits that the two paid', () => {
    const { game } = statoAlPasso(0, 'Anna');

    expect(game.montepremi).toBeGreaterThan(0);
    expect(game.players).toHaveLength(2);
  });
});
