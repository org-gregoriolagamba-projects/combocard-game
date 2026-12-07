/**
 * PilaCrediti Component
 *
 * The credits as a pile of lentils, as high as the amount (one to four). Like the old single symbol it replaced, it is play money, drawn as a lentil and
 * never as a coin. It is only to look at: the amount is written next to it.
 */

import React from "react";
import PropTypes from "prop-types";
import { livelliPila } from "../../utils/pezzi.utils";

const ALTEZZA_LENTICCHIA = 3.6;

function PilaCrediti({ crediti = 0, className = "h-4 w-4" }) {
  const livelli = livelliPila(crediti);
  const vuota = livelli === 0;
  // From the bottom up; with no credits, one lentil that is faded
  const lenticchie = Array.from({ length: vuota ? 1 : livelli }, (_, i) => 16 - i * ALTEZZA_LENTICCHIA);

  return (
    <svg
      aria-hidden="true"
      data-livelli={livelli}
      viewBox="0 0 20 20"
      className={`${className}${vuota ? " opacity-40" : ""}`}
    >
      {lenticchie.map((cy) => (
        <g key={cy} data-lenticchia>
          <ellipse cx="10" cy={cy} rx="8.4" ry="3.5" fill="#f2b632" stroke="#2a1a0f" strokeWidth="1.3" />
          <path d={`M5.2 ${cy + 0.6} Q10 ${cy - 1.6} 14.8 ${cy + 0.2}`} fill="none" stroke="#2a1a0f" strokeWidth="1" strokeLinecap="round" />
        </g>
      ))}
    </svg>
  );
}

PilaCrediti.propTypes = { crediti: PropTypes.number, className: PropTypes.string };

export default PilaCrediti;
