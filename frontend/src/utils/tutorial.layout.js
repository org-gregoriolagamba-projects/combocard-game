/**
 * Where the bubble of the tutorial goes
 *
 * The bubble that explains a step sits beside what the step lights up, never over it when there is a place that does not cover it:
 * under or over it on a phone, beside it (right or left) on a desktop, where the column on the right of the sheet is free. It
 * stays inside the screen with a margin, has an arrow that points to the part it is next to, and, when nothing fits without covering
 * (a part that takes the whole width), goes where it covers the least and has no arrow. It is a pure function of the sizes: the same
 * input gives the same place, so the lesson does not jump.
 */

const MARGINE = 12;
const DISTANZA = 14;
// A margin around the lit parts that the bubble must keep clear of too (the gold edge and its glow)
const ARIA = 4;
// The arrow stays this far from the corners of the bubble
const ANGOLO = 20;
// The header of the game takes the top of the screen: a part that starts under this is the one that the bubble stays beside
const FASCIA_TESTATA = 60;

const area = (a, b) => {
  const larghezza = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
  const altezza = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
  return larghezza > 0 && altezza > 0 ? larghezza * altezza : 0;
};
const espandi = (b) => ({ x: b.x - ARIA, y: b.y - ARIA, w: b.w + ARIA * 2, h: b.h + ARIA * 2 });
const fra = (valore, minimo, massimo) => Math.min(Math.max(valore, minimo), Math.max(minimo, massimo));

/**
 * @param {Object} opzioni
 * @param {Array<{x:number,y:number,w:number,h:number}>} opzioni.buchi - What the step lights up, in screen coordinates
 * @param {number} opzioni.vw - Width of the screen
 * @param {number} opzioni.vh - Height of the screen
 * @param {number} opzioni.w - Width the bubble would like
 * @param {number} opzioni.h - Height of the bubble
 * @param {boolean} opzioni.desktop - A wide screen: the sides are tried first
 * @returns {{x:number,y:number,w:number,lato:string,freccia:{lato:string,pos:number}|null}} `lato`: where it is (`sotto`, `sopra`,
 *   `destra`, `sinistra` of what is lit, or `basso` with nothing lit); `freccia.lato`: which side of the bubble has the arrow,
 *   `pos` its distance from the corner of that side
 */
export function posizionaFumetto({ buchi, vw, vh, w, h, desktop }) {
  const larghezza = Math.min(w, vw - MARGINE * 2);
  const dentro = (x, y) => ({
    x: fra(x, MARGINE, vw - larghezza - MARGINE),
    y: fra(y, MARGINE, vh - h - MARGINE),
  });

  if (buchi.length === 0) {
    return { ...dentro((vw - larghezza) / 2, vh - h - MARGINE), w: larghezza, lato: "basso", freccia: null };
  }

  // Beside, the bubble stays near the main part: the biggest one that is not in the header (a step that lights the header and the
  // sheet is about the sheet). Over and under, it clears all of them.
  const sotto = buchi.filter((b) => b.y >= FASCIA_TESTATA);
  const ancora = (sotto.length > 0 ? sotto : buchi).reduce((m, b) => (b.w * b.h > m.w * m.h ? b : m));
  const unione = {
    sinistra: ancora.x,
    destra: ancora.x + ancora.w,
    sopra: Math.min(...buchi.map((b) => b.y)),
    sotto: Math.max(...buchi.map((b) => b.y + b.h)),
  };
  // The part that the arrow points to is the one that is nearest to the side of the bubble
  const piuVicino = {
    sotto: buchi.reduce((m, b) => (b.y + b.h > m.y + m.h ? b : m)),
    sopra: buchi.reduce((m, b) => (b.y < m.y ? b : m)),
    destra: ancora,
    sinistra: ancora,
  };
  const centroX = (b) => b.x + b.w / 2;
  const centroY = (b) => b.y + b.h / 2;

  const candidato = (lato) => {
    const b = piuVicino[lato];
    const posizione = {
      sotto: dentro(centroX(b) - larghezza / 2, unione.sotto + DISTANZA),
      sopra: dentro(centroX(b) - larghezza / 2, unione.sopra - h - DISTANZA),
      destra: dentro(unione.destra + DISTANZA, centroY(b) - h / 2),
      sinistra: dentro(unione.sinistra - larghezza - DISTANZA, centroY(b) - h / 2),
    }[lato];
    const rettangolo = { ...posizione, w: larghezza, h };
    return {
      lato,
      ...posizione,
      puntaA: b,
      sovrapposizione: buchi.reduce((tot, buco) => tot + area(rettangolo, espandi(buco)), 0),
      sulPunto: area(rettangolo, espandi(b)),
    };
  };

  const ordine = desktop ? ["destra", "sinistra", "sotto", "sopra"] : ["sotto", "sopra"];
  // The first place that covers nothing; if there is none, the one that covers the least (the order breaks the ties)
  const scelto = ordine.map(candidato).reduce((migliore, c) => (c.sovrapposizione < migliore.sovrapposizione ? c : migliore));

  let freccia = null;
  if (scelto.sovrapposizione === 0 || scelto.sulPunto === 0) {
    const b = scelto.puntaA;
    freccia = {
      sotto: { lato: "sopra", pos: fra(centroX(b) - scelto.x, ANGOLO, larghezza - ANGOLO) },
      sopra: { lato: "sotto", pos: fra(centroX(b) - scelto.x, ANGOLO, larghezza - ANGOLO) },
      destra: { lato: "sinistra", pos: fra(centroY(b) - scelto.y, ANGOLO, h - ANGOLO) },
      sinistra: { lato: "destra", pos: fra(centroY(b) - scelto.y, ANGOLO, h - ANGOLO) },
    }[scelto.lato];
  }
  // A bubble that covers the part it points to has no arrow to give
  if (scelto.sulPunto > 0) {
    freccia = null;
  }

  return { x: scelto.x, y: scelto.y, w: larghezza, lato: scelto.lato, freccia };
}
