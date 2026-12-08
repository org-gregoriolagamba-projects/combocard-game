import { posizionaFumetto } from '../../utils/tutorial.layout';

const telefono = { vw: 390, vh: 844, w: 354, h: 150, desktop: false };
const desktop = { vw: 1280, vh: 800, w: 330, h: 170, desktop: true };

const interseca = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
const riquadro = (p, { w, h }) => ({ x: p.x, y: p.y, w, h });

describe('posizionaFumetto: where the bubble of the lesson goes', () => {
  test('on a phone it goes under what is lit when there is room under it, with the arrow up', () => {
    const buco = { x: 302, y: 261, w: 74, h: 56 };

    const p = posizionaFumetto({ ...telefono, buchi: [buco] });

    expect(p.lato).toBe('sotto');
    expect(p.y).toBeGreaterThan(buco.y + buco.h);
    expect(p.freccia).toEqual({ lato: 'sopra', pos: expect.any(Number) });
  });

  test('on a phone it goes over what is lit when what is lit is low on the screen', () => {
    const buco = { x: 0, y: 761, w: 390, h: 83 };

    const p = posizionaFumetto({ ...telefono, buchi: [buco] });

    expect(p.lato).toBe('sopra');
    expect(p.y + telefono.h).toBeLessThan(buco.y);
    expect(p.freccia.lato).toBe('sotto');
  });

  test('on a desktop it goes beside what is lit (the free column on the right of the sheet), with the arrow toward it', () => {
    const buco = { x: 348, y: 297, w: 84, h: 56 };

    const p = posizionaFumetto({ ...desktop, buchi: [buco] });

    expect(p.lato).toBe('destra');
    expect(p.x - (buco.x + buco.w)).toBeLessThanOrEqual(24);
    expect(p.freccia.lato).toBe('sinistra');
  });

  test('on a desktop, what is lit at the right edge has the bubble on its left', () => {
    const buco = { x: 1100, y: 300, w: 120, h: 40 };

    const p = posizionaFumetto({ ...desktop, buchi: [buco] });

    expect(p.lato).toBe('sinistra');
    expect(p.x + desktop.w).toBeLessThan(buco.x);
  });

  test('on a desktop a step that lights the header and the sheet has the bubble beside the sheet, not beside the header', () => {
    const testata = { x: 0, y: 0, w: 1280, h: 56 };
    const cartella = { x: 35, y: 206, w: 394, h: 520 };

    const p = posizionaFumetto({ ...desktop, buchi: [testata, cartella] });

    expect(p.lato).toBe('destra');
    expect(p.x).toBeLessThan(cartella.x + cartella.w + 30);
    expect(p.y).toBeGreaterThan(testata.h);
  });

  test('when only the header is lit the bubble stays beside it; with several parts the arrow goes to the main one whatever their order', () => {
    const solaTestata = posizionaFumetto({ ...desktop, buchi: [{ x: 1000, y: 0, w: 200, h: 56 }] });
    expect(solaTestata.lato).toBe('sinistra');

    const piccola = { x: 100, y: 300, w: 40, h: 40 };
    const grande = { x: 100, y: 100, w: 200, h: 400 };
    const a = posizionaFumetto({ ...desktop, buchi: [piccola, grande] });
    const b = posizionaFumetto({ ...desktop, buchi: [grande, piccola] });
    expect(a).toEqual(b);
    expect(a.x).toBeGreaterThan(grande.x + grande.w);
  });

  test('never covers what is lit when there is a place that does not', () => {
    const buchi = [
      { x: 169, y: 61, w: 102, h: 44 },
      { x: 308, y: 267, w: 62, h: 44 },
    ];

    const p = posizionaFumetto({ ...telefono, buchi });

    for (const b of buchi) expect(interseca(riquadro(p, telefono), b)).toBe(false);
  });

  test('stays inside the screen with a margin, whatever the position of what is lit', () => {
    for (const buco of [{ x: 0, y: 0, w: 60, h: 40 }, { x: 330, y: 0, w: 60, h: 40 }, { x: 0, y: 800, w: 60, h: 44 }, { x: 330, y: 800, w: 60, h: 44 }]) {
      const p = posizionaFumetto({ ...telefono, buchi: [buco] });

      expect(p.x).toBeGreaterThanOrEqual(12);
      expect(p.y).toBeGreaterThanOrEqual(12);
      expect(p.x + telefono.w).toBeLessThanOrEqual(telefono.vw - 12);
      expect(p.y + telefono.h).toBeLessThanOrEqual(telefono.vh - 12);
    }
  });

  test('a bubble wider than the screen is narrowed to it', () => {
    const p = posizionaFumetto({ ...telefono, vw: 320, w: 400, buchi: [{ x: 100, y: 100, w: 80, h: 40 }] });

    expect(p.w).toBe(320 - 24);
  });

  test('where what is lit takes the whole width there is no room beside it: the bubble sits where it covers the least, with no arrow', () => {
    const tabella = { x: 17, y: 100, w: 356, h: 600 };

    const p = posizionaFumetto({ ...telefono, buchi: [tabella] });

    expect(p.freccia).toBeNull();
    // It does not cover more than it has to: it is at the top or at the bottom of the screen
    expect(p.y === 12 || p.y + telefono.h === telefono.vh - 12).toBe(true);
  });

  test('with nothing lit it is at the bottom of the screen, in the middle', () => {
    const p = posizionaFumetto({ ...telefono, buchi: [] });

    expect(p.lato).toBe('basso');
    expect(p.freccia).toBeNull();
    expect(p.x).toBe((telefono.vw - telefono.w) / 2);
    expect(p.y + telefono.h).toBe(telefono.vh - 12);
  });

  test('the arrow points to the middle of what is lit (inside the bubble, away from its corners)', () => {
    const buco = { x: 302, y: 261, w: 74, h: 56 };

    const p = posizionaFumetto({ ...telefono, buchi: [buco] });

    const centro = buco.x + buco.w / 2;
    expect(p.freccia.pos + p.x).toBeCloseTo(Math.min(Math.max(centro, p.x + 20), p.x + p.w - 20), 0);
  });

  test('the same input gives the same place (the lesson does not jump)', () => {
    const buchi = [{ x: 10, y: 400, w: 100, h: 50 }];

    expect(posizionaFumetto({ ...telefono, buchi })).toEqual(posizionaFumetto({ ...telefono, buchi }));
  });
});
