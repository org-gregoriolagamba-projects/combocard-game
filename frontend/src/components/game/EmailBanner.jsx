/**
 * EmailBanner Component
 *
 * At the top of the hall: asks to add the e-mail, or to verify it, because without a verified address the
 * password cannot be recovered. It blocks nothing, goes away when the address is verified, and can be closed for the
 * session (a reminder every time the app opens, not a welcome).
 */

import React, { useState } from "react";
import PropTypes from "prop-types";
import { X } from "lucide-react";
import { useSelector } from "react-redux";
import { bannerEmailChiuso, chiudiBannerEmail } from "../../utils/bannerEmail";

function EmailBanner({ onOpen }) {
  const email = useSelector((state) => state.player.email);
  const playerId = useSelector((state) => state.player.id);
  const [chiuso, setChiuso] = useState(() => bannerEmailChiuso(playerId));

  if (email?.verified || chiuso) {
    return null;
  }
  const hasAddress = Boolean(email);

  return (
    <div role="status" className="superficie flex flex-wrap items-center justify-between gap-3 border-2 border-linea-forte p-3 sm:p-4">
      <p className="min-w-0 flex-1 font-bold text-testo [overflow-wrap:anywhere]">
        {hasAddress
          ? "Verifica la tua e-mail: senza, non puoi recuperare la password"
          : "Aggiungi la tua e-mail: senza, non puoi recuperare la password"}
        {hasAddress && <span className="block text-sm font-normal text-testo-2">{email.address}</span>}
      </p>
      <div className="flex w-full items-center gap-2 sm:w-auto sm:shrink-0">
        {/* Not gold: the one gold of the Hall is "Crea Nuova Partita" */}
        <button
          type="button"
          onClick={() => onOpen(hasAddress ? "verify" : "change")}
          className="min-h-[44px] flex-1 rounded-xl border-2 border-linea-forte bg-notte-700 px-3 font-bold text-testo [overflow-wrap:anywhere] hover:bg-notte-600 sm:flex-none sm:px-4"
        >
          {hasAddress ? "Verifica e-mail" : "Aggiungi e-mail"}
        </button>
        <button
          type="button"
          aria-label="Chiudi l'avviso sull'e-mail"
          onClick={() => {
            chiudiBannerEmail(playerId);
            setChiuso(true);
          }}
          className="flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-lg text-testo-2 hover:text-testo"
        >
          <X size={20} aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}

EmailBanner.propTypes = {
  onOpen: PropTypes.func.isRequired,
};

export default EmailBanner;
