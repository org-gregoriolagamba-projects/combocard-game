/**
 * Progress Calculation Utilities
 *
 * How far a player is from each collection. The count is the best, among the combinations that are
 * completely ON THE SHEET (covered or not), of the cards already covered: a combination that needs a card
 * the sheet does not have can never be completed, so it does not count. The jolly does not enter the count
 * (it is offered apart, by jolly.utils). "ne manca 1" is `total - count === 1`.
 */

const TOTALI = {
  tris: 3,
  sequenza: 4,
  scopa: 5,
  napola: 5,
  combocard_reale: 4,
};

const LUNGHEZZA = 4;
const VALORE_MASSIMO = 10;

const raggruppa = (carte, chiave) => {
  const gruppi = {};
  carte.forEach((x) => (gruppi[chiave(x)] ??= []).push(x));
  return Object.values(gruppi);
};
const coperteDi = (gruppo) => gruppo.filter((x) => x.coperta).length;

// Windows of four consecutive values: [1..4], [2..5], ... [7..10]
const finestre = () =>
  Array.from({ length: VALORE_MASSIMO - LUNGHEZZA + 1 }, (_, i) =>
    Array.from({ length: LUNGHEZZA }, (__, j) => i + 1 + j)
  );

// Of a window: how many of its values have a covered card, or null if one value has no card at all on the sheet
function copertiDellaFinestra(finestra, perValore) {
  let coperti = 0;
  for (const valore of finestra) {
    const carte = perValore[valore];
    if (!carte?.length) return null;
    if (carte.some((x) => x.coperta)) coperti++;
  }
  return coperti;
}

function migliorSequenza(carte) {
  const perValore = {};
  carte.forEach((x) => (perValore[x.numero] ??= []).push(x));
  return Math.max(0, ...finestre().map((f) => copertiDellaFinestra(f, perValore) ?? 0));
}

function migliorCombocardReale(carte) {
  return Math.max(0, ...raggruppa(carte, (x) => x.carta.seme).map((delSeme) => migliorSequenza(delSeme)));
}

function migliorNapola(carte) {
  const gruppi = raggruppa(carte, (x) => x.carta.valore);
  let migliore = 0;
  gruppi.forEach((tris, i) => {
    if (tris.length < 3) return;
    gruppi.forEach((coppia, j) => {
      if (i === j || coppia.length < 2) return;
      migliore = Math.max(migliore, Math.min(coperteDi(tris), 3) + Math.min(coperteDi(coppia), 2));
    });
  });
  return migliore;
}

export function calcolaProgresso(currentPlayer, tipo) {
  if (!currentPlayer) return { count: 0, total: 0, status: "far" };

  const total = TOTALI[tipo] || 0;

  // Every card of the sheet, with the place of the numbers it counts by
  const carte = [];
  currentPlayer.cartella.forEach((riga, r) =>
    riga.forEach((carta, c) => {
      carte.push({ carta, coperta: Boolean(currentPlayer.coperte[r]?.[c]), numero: carta.valoreNum });
    })
  );

  let count = 0;

  if (tipo === "tris") {
    // Three of one value: it needs three of them on the sheet
    count = Math.max(
      0,
      ...raggruppa(carte, (x) => x.carta.valore)
        .filter((g) => g.length >= 3)
        .map((g) => Math.min(coperteDi(g), 3))
    );
  } else if (tipo === "sequenza") {
    count = migliorSequenza(carte);
  } else if (tipo === "scopa") {
    // Five of one suit: it needs five of them on the sheet
    count = Math.max(
      0,
      ...raggruppa(carte, (x) => x.carta.seme)
        .filter((g) => g.length >= 5)
        .map((g) => Math.min(coperteDi(g), 5))
    );
  } else if (tipo === "napola") {
    count = migliorNapola(carte);
  } else if (tipo === "combocard_reale") {
    count = migliorCombocardReale(carte);
  }

  count = Math.min(count, total);
  const missing = total - count;
  let status = "far";
  if (missing <= 2 && missing > 0) status = "near";
  else if (count >= Math.ceil(total / 2)) status = "mid";

  return { count, total, status };
}

export default {
  calcolaProgresso,
};
