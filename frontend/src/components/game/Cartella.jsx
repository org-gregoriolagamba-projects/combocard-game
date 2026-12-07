/**
 * Cartella Component
 *
 * The player's sheet laid out like a tombola sheet: values down the rows from
 * Asso to Re, the four suits across the columns. The 25 cards of the player are
 * printed in their place, the other 15 places stay empty, so the shape of every
 * collection can be seen: a tris is a row, a sequenza is neighbouring rows, a
 * scopa is a column, a combocard reale is neighbouring rows in one column.
 *
 * The cards are the light of the table: ivory tiles on a dark ground. Every tile
 * shows the card itself, a small print of the real card of the 1875 deck with its
 * number (the same number as the row), so no tile has to be read through the row
 * label. Every card is a button named by its value and suit; it can be activated
 * only while choosing the card for the jolly. A drawn card is sealed with a badge
 * in the ink of its suit. A tap opens the card big (a long press while choosing the jolly). A card drawn that is not in the sheet leaves its empty place with a solid
 * border and a ringed dot, and is named for screen readers: it is not told by colour alone.
 */

import React, { useRef, useState } from "react";
import PropTypes from "prop-types";
import { Check, Sparkles } from "lucide-react";
import Seme from "./Seme";
import ZoomCarta from "./ZoomCarta";
import { INCHIOSTRO_SEME, SEMI_IN_ORDINE, calcolaProgresso, giroSigillo, mappaCartella } from "../../utils";

// How long a press lasts to open the card big while the jolly is being chosen (a tap chooses it)
const PRESSIONE_LUNGA_MS = 500;

// The figures that cross rows and columns: their progress is shown in the corner of the sheet
const FIGURE_TRASVERSALI = [
  { tipo: "sequenza", sigla: "SEQ", nome: "Sequenza" },
  { tipo: "napola", sigla: "NAPOLA", nome: "Napola" },
  { tipo: "combocard_reale", sigla: "REALE", nome: "Combocard reale" },
];

const nomeCarta = (carta, coperta, serve) =>
  `${carta.valore} di ${carta.seme}${coperta ? ", coperta" : ""}${serve ? `, ti serve per ${elenco(serve)}` : ""}`;

// "Tris", "Tris e Scopa", "Tris, Scopa e Napola"
const elenco = (voci) => (voci.length > 1 ? `${voci.slice(0, -1).join(", ")} e ${voci[voci.length - 1]}` : voci[0]);

// The card itself, small: the print of the deck (files of 54 px made from the cards) and its number
function FaccioCarta({ carta, numero, coperta }) {
  const [mancante, setMancante] = useState(false);

  return (
    <span aria-hidden="true" className="flex h-full w-full items-center gap-1 px-[3px]">
      {!mancante && (
        <img
          src={`/carte-mini/${carta.seme.toLowerCase()}-${carta.valore.toLowerCase()}.webp`}
          alt=""
          width={54}
          height={98}
          decoding="async"
          draggable={false}
          onError={() => setMancante(true)}
          className="h-10 w-auto shrink-0 select-none rounded-[2px] border border-inchiostro-900/30"
        />
      )}
      {!coperta && (
        <span className="titolo min-w-0 flex-1 text-center text-[17px] leading-none text-inchiostro-900">
          {numero}
        </span>
      )}
    </span>
  );
}

FaccioCarta.propTypes = {
  carta: PropTypes.shape({ valore: PropTypes.string, seme: PropTypes.string }).isRequired,
  numero: PropTypes.number.isRequired,
  coperta: PropTypes.bool,
};

// The seal that closes a drawn card: a badge in the ink of the suit, with a ring that spreads once
function Sigillo({ seme, nuovo, giro = 0 }) {
  return (
    <span aria-hidden="true" className="pointer-events-none absolute inset-0 rounded-lg bg-notte-950/50">
      <span className="absolute right-1 top-1/2 -mt-3 flex h-6 w-6 items-center justify-center">
        {nuovo && (
          <span className={`absolute inset-0 rounded-full ${INCHIOSTRO_SEME[seme].bg} animate-onda`} />
        )}
        <span
          data-fagiolo
          className={`relative flex h-6 w-6 items-center justify-center rounded-full text-inchiostro-900 shadow-[0_3px_4px_rgba(0,0,0,0.65),inset_0_1px_0_rgba(255,255,255,0.5)] ${
            nuovo ? "animate-sigillo" : ""
          }`}
          // The `rotate` property, not `transform`: the animation of the new seal moves `transform` and would straighten it
          style={{ background: FAGIOLO[seme], rotate: `${giro}deg` }}
        >
          <Check size={15} strokeWidth={3.5} />
        </span>
      </span>
    </span>
  );
}

// A bean: the ink of the suit, lit from the top left, darker at the edge
const FAGIOLO = {
  Denari: "radial-gradient(circle at 32% 28%, #ffe8a3, #ffcf4a 55%, #b88a0f)",
  Coppe: "radial-gradient(circle at 32% 28%, #ffb3a8, #ff6a55 55%, #b8402f)",
  Spade: "radial-gradient(circle at 32% 28%, #c3d4ff, #6f97ff 55%, #3f62c4)",
  Bastoni: "radial-gradient(circle at 32% 28%, #a8f0cf, #3ddc97 55%, #1f9a66)",
};

Sigillo.propTypes = { seme: PropTypes.string.isRequired, nuovo: PropTypes.bool, giro: PropTypes.number };

function Cartella({
  cartella,
  coperte,
  estratte = [],
  jollyPos = null,
  jollyMode = null,
  jollyUsato = false,
  selected = null,
  possibili = null,
  destinazione = null,
  evidenziate = [],
  // The cards that would complete a collection: [{ row, col, nomi }]. They get a ring and their name says which collection
  servono = [],
  ottenute = [],
  onCardClick = () => {},
}) {
  const choosing = Boolean(jollyMode) && !jollyUsato;
  // The card shown big: outside the jolly a tap opens it, while choosing the jolly a long press does
  const [ingrandita, setIngrandita] = useState(null);
  const timerPressione = useRef(null);
  const pressioneLunga = useRef(false);
  const fermaPressione = () => {
    clearTimeout(timerPressione.current);
    timerPressione.current = null;
  };
  const iniziaPressione = (row, col) => {
    pressioneLunga.current = false;
    fermaPressione();
    timerPressione.current = setTimeout(() => {
      pressioneLunga.current = true;
      setIngrandita({ row, col });
    }, PRESSIONE_LUNGA_MS);
  };
  const righe = mappaCartella(cartella, coperte, estratte);
  // How near each row (a tris) and each column (a scopa) is: shown on the sheet itself
  // The count stops at the goal and goes away once the figure is won (by anyone): a tris is a row of
  // three and a scopa a column of five, so 6/5 or 4/3 would say nothing and a won figure has no "near"
  const perRiga = righe.map((riga) =>
    ottenute.includes("tris") ? 0 : Math.min(riga.filter((p) => p.coperta).length, 3)
  );
  const perColonna = SEMI_IN_ORDINE.map((_, c) =>
    ottenute.includes("scopa") ? 0 : Math.min(righe.filter((riga) => riga[c].coperta).length, 5)
  );
  // The same count as the collections panel; a figure appears when at most two cards are missing
  const vicine = FIGURE_TRASVERSALI.filter(({ tipo }) => !ottenute.includes(tipo))
    .map((figura) => ({ ...figura, ...calcolaProgresso({ cartella, coperte }, figura.tipo) }))
    .filter(({ count, total }) => count > 0 && total - count <= 2);
  const luci = new Set(evidenziate.map((p) => `${p.row}-${p.col}`));
  const serve = new Map(servono.map((p) => [`${p.row}-${p.col}`, p.nomi]));
  // With the list, only the cards the jolly can turn are active; without it, every uncovered card is
  const attive = possibili ? new Set(possibili.map((p) => `${p.row}-${p.col}`)) : null;

  // The seals already on the sheet when it appears do not play their entrance again
  const [giaCoperte] = useState(
    () => new Set(righe.flat().filter((p) => p.coperta).map((p) => `${p.seme}|${p.valore}`))
  );

  // What the big card says about the card in that place of the sheet
  const statoCarta = (row, col) => {
    const carta = cartella[row][col];
    const coperta = Boolean(coperte[row]?.[col]);
    const isJolly = Boolean(jollyPos) && jollyPos.row === row && jollyPos.col === col;
    const stati = [coperta ? "Coperta" : "Non ancora uscita"];
    if (isJolly) stati.push(carta.wasJolly ? "Jolly usato" : "Jolly");
    return stati.join(" · ");
  };

  return (
    <>
      <table className="w-full table-fixed border-separate [border-spacing:3px] max-[359px]:[border-spacing:2px] max-[319px]:min-w-[18.25rem]">
        <caption className="sr-only">
          La tua cartella: i valori in riga da Asso a Re, i semi in colonna
        </caption>
        <thead>
          <tr>
            <td className="w-[5.6rem] p-0 align-middle max-[359px]:w-[5.4rem]">
              {vicine.length > 0 && (
                <ul className="flex flex-col items-start gap-px pl-0.5">
                  {vicine.map(({ tipo, sigla, nome, count, total }) => (
                    <li key={tipo}>
                      <span
                        aria-hidden="true"
                        className={`block whitespace-nowrap rounded-sm px-0.5 text-xs font-bold leading-4 tracking-tighter ${
                          total - count <= 1 ? "bg-oro text-inchiostro-900" : "bg-notte-600 text-testo"
                        }`}
                      >
                        {`${sigla} ${count}/${total}`}
                      </span>
                      <span className="sr-only">{`${nome}: ${count} carte su ${total}`}</span>
                    </li>
                  ))}
                </ul>
              )}
            </td>
            {SEMI_IN_ORDINE.map((seme, indiceSeme) => (
              <th
                key={seme}
                scope="col"
                className={`relative rounded-lg border border-linea-forte px-0.5 py-0.5 text-center max-[379px]:px-0 ${INCHIOSTRO_SEME[seme].soft}`}
              >
                <Seme seme={seme} className="mx-auto h-5 w-5" />
                <span className={`block text-xs font-bold leading-tight tracking-tight max-[359px]:text-[11px] ${INCHIOSTRO_SEME[seme].text}`}>
                  {seme}
                </span>
                {perColonna[indiceSeme] >= 3 && (
                  <span
                    aria-hidden="true"
                    className={`absolute right-0.5 top-0.5 rounded-sm px-1 text-xs font-bold leading-4 ${
                      perColonna[indiceSeme] >= 5 ? "bg-oro text-inchiostro-900" : "bg-notte-600 text-testo"
                    }`}
                  >
                    {perColonna[indiceSeme]}/5
                  </span>
                )}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {righe.map((riga, indiceRiga) => (
            <tr key={riga[0].valore}>
              <th scope="row" className="p-0 text-left font-normal">
                <span className="flex h-11 items-center gap-1 pl-0.5">
                  <span className="titolo flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-linea-forte bg-notte-700 text-[12px] leading-none text-testo">
                    {indiceRiga + 1}
                  </span>
                  <span className="flex min-w-0 flex-col items-start">
                    <span className="text-[13px] font-bold leading-tight text-testo">{riga[0].valore}</span>
                    {perRiga[indiceRiga] >= 2 && (
                      <span
                        aria-hidden="true"
                        className={`rounded-sm px-1 text-xs font-bold leading-4 ${
                          perRiga[indiceRiga] >= 3 ? "bg-oro text-inchiostro-900" : "bg-notte-600 text-testo"
                        }`}
                      >
                        {perRiga[indiceRiga]}/3
                      </span>
                    )}
                  </span>
                </span>
              </th>
              {riga.map((posto) => {
                if (!posto.carta) {
                  const arrivo =
                    destinazione && destinazione.valore === posto.valore && destinazione.seme === posto.seme;
                  return (
                    <td key={posto.seme} className="p-0">
                      <span
                        aria-hidden="true"
                        className={`flex h-11 items-center justify-center rounded-lg border ${
                          arrivo
                            ? "border-dashed border-oro bg-oro/20"
                            : posto.estratta
                            ? "border-solid border-testo-3 bg-notte-800"
                            : "border-dashed border-linea-forte"
                        }`}
                      >
                        {arrivo ? (
                          <Sparkles size={20} className="text-oro" />
                        ) : (
                          posto.estratta && (
                            <span
                              data-testid="uscita-senza-te"
                              className="h-3 w-3 rounded-full bg-testo-2 ring-2 ring-testo-3/60"
                            />
                          )
                        )}
                      </span>
                      {posto.estratta && !arrivo && (
                        <span className="sr-only">{`${posto.valore} di ${posto.seme}: uscita, non è nella tua cartella`}</span>
                      )}
                    </td>
                  );
                }

                const { carta, row, col, coperta } = posto;
                const isJolly = Boolean(jollyPos) && jollyPos.row === row && jollyPos.col === col;
                const isClickable = choosing && !coperta && (!attive || attive.has(`${row}-${col}`));
                const isSelected = Boolean(selected) && selected.row === row && selected.col === col;
                const nuovo = coperta && !giaCoperte.has(`${posto.seme}|${posto.valore}`);
                // While the card for the jolly is chosen the gold is for the cards that can be chosen, not for these
                const nomiServe = !choosing && !coperta ? serve.get(`${row}-${col}`) : undefined;

                return (
                  <td key={posto.seme} className="p-0">
                    <button
                      type="button"
                      onClick={() => {
                        if (!choosing) {
                          setIngrandita({ row, col });
                        } else if (pressioneLunga.current) {
                          // The press that opened the card big must not also choose it
                          pressioneLunga.current = false;
                        } else if (isClickable) {
                          onCardClick(row, col);
                        }
                      }}
                      onPointerDown={choosing && isClickable ? () => iniziaPressione(row, col) : undefined}
                      onPointerUp={choosing ? fermaPressione : undefined}
                      onPointerLeave={choosing ? fermaPressione : undefined}
                      onPointerCancel={choosing ? fermaPressione : undefined}
                      onContextMenu={choosing ? (event) => event.preventDefault() : undefined}
                      disabled={choosing && !isClickable}
                      aria-label={nomeCarta(carta, coperta, nomiServe)}
                      aria-pressed={choosing ? isSelected : undefined}
                      className={`relative flex h-11 w-full items-center justify-center overflow-hidden rounded-lg bg-carta shadow-carta transition motion-reduce:transition-none disabled:cursor-default ${
                        luci.has(`${row}-${col}`)
                          ? "z-10 scale-105 ring-4 ring-oro shadow-[0_0_24px_rgba(255,207,74,0.8)]"
                          : isSelected
                          ? "z-10 scale-110 ring-4 ring-white"
                          : isClickable
                          ? "cursor-pointer ring-2 ring-oro hover:scale-105"
                          : nomiServe
                          ? "ring-2 ring-oro shadow-[0_0_14px_rgba(255,207,74,0.5)]"
                          : choosing && !coperta
                          ? "opacity-35"
                          : ""
                      }`}
                    >
                      <FaccioCarta carta={carta} numero={indiceRiga + 1} coperta={coperta} />

                      {isJolly && (
                        <span className="absolute left-0 top-0 rounded-br-md bg-oro px-1 text-xs font-bold leading-4 text-inchiostro-900">
                          {carta.wasJolly ? "USATO" : "JOLLY"}
                        </span>
                      )}

                      {coperta && <Sigillo seme={carta.seme} nuovo={nuovo} giro={giroSigillo(row, col)} />}
                    </button>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      {ingrandita && (
        <ZoomCarta
          carta={cartella[ingrandita.row][ingrandita.col]}
          stato={statoCarta(ingrandita.row, ingrandita.col)}
          onClose={() => setIngrandita(null)}
        />
      )}
    </>
  );
}

Cartella.propTypes = {
  cartella: PropTypes.arrayOf(
    PropTypes.arrayOf(
      PropTypes.shape({
        valore: PropTypes.string,
        seme: PropTypes.string,
        emoji: PropTypes.string,
        wasJolly: PropTypes.bool,
      })
    )
  ).isRequired,
  coperte: PropTypes.arrayOf(PropTypes.arrayOf(PropTypes.bool)).isRequired,
  estratte: PropTypes.arrayOf(
    PropTypes.shape({ valore: PropTypes.string, seme: PropTypes.string })
  ),
  jollyPos: PropTypes.shape({
    row: PropTypes.number,
    col: PropTypes.number,
  }),
  jollyMode: PropTypes.string,
  jollyUsato: PropTypes.bool,
  selected: PropTypes.shape({
    row: PropTypes.number,
    col: PropTypes.number,
  }),
  possibili: PropTypes.arrayOf(PropTypes.shape({ row: PropTypes.number, col: PropTypes.number })),
  destinazione: PropTypes.shape({ valore: PropTypes.string, seme: PropTypes.string }),
  servono: PropTypes.arrayOf(PropTypes.shape({ row: PropTypes.number, col: PropTypes.number, nomi: PropTypes.arrayOf(PropTypes.string) })),
  evidenziate: PropTypes.arrayOf(PropTypes.shape({ row: PropTypes.number, col: PropTypes.number })),
  ottenute: PropTypes.arrayOf(PropTypes.string),
  onCardClick: PropTypes.func,
};

export default Cartella;
