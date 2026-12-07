/**
 * Mazzo Component
 *
 * The pile of the deck in the header: one layer for every ten cards left, so it gets thinner as the game goes on, with the number
 * of the cards left printed on the top one (the words "carte rimaste" are next to it, for who reads the screen). With no cards left
 * it is an empty place.
 */

import React from "react";
import PropTypes from "prop-types";
import { livelliMazzo } from "../../utils/pezzi.utils";

function Mazzo({ rimaste = 0 }) {
  const livelli = livelliMazzo(rimaste);

  if (livelli === 0) {
    return (
      <span
        aria-hidden="true"
        data-livelli="0"
        className="h-11 w-[22px] shrink-0 rounded-[3px] border-2 border-dashed border-linea"
      />
    );
  }

  return (
    <span
      aria-hidden="true"
      data-livelli={livelli}
      className="relative h-11 shrink-0"
      style={{ width: `${22 + (livelli - 1) * 1.5}px` }}
    >
      {Array.from({ length: livelli }, (_, i) => (
        <span
          key={i}
          data-strato
          className="absolute h-11 w-[22px] rounded-[3px] border border-linea-forte bg-notte-700 shadow-[0_2px_3px_rgba(0,0,0,0.5)]"
          style={{ left: `${i * 1.5}px` }}
        >
          <span className="absolute inset-[3px] rounded-[2px] border border-linea bg-notte-600" />
          {i === livelli - 1 && (
            <span className="titolo absolute inset-0 flex items-center justify-center text-[13px] leading-none tabular-nums text-testo">
              {rimaste}
            </span>
          )}
        </span>
      ))}
    </span>
  );
}

Mazzo.propTypes = { rimaste: PropTypes.number };

export default Mazzo;
