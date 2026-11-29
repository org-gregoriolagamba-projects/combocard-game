/**
 * EmailBanner Component
 *
 * At the top of the hall: asks to add the e-mail, or to verify it, because without a verified address the
 * password cannot be recovered. It blocks nothing, and goes away when the address is verified.
 */

import React from "react";
import PropTypes from "prop-types";
import { useSelector } from "react-redux";

function EmailBanner({ onOpen }) {
  const email = useSelector((state) => state.player.email);

  if (email?.verified) {
    return null;
  }
  const hasAddress = Boolean(email);

  return (
    <div role="status" className="superficie flex flex-wrap items-center justify-between gap-3 border-2 border-oro p-3 sm:p-4">
      <p className="min-w-0 flex-1 font-bold text-testo [overflow-wrap:anywhere]">
        {hasAddress
          ? "Verifica la tua e-mail: senza, non puoi recuperare la password"
          : "Aggiungi la tua e-mail: senza, non puoi recuperare la password"}
        {hasAddress && <span className="block text-sm font-normal text-testo-2">{email.address}</span>}
      </p>
      <button
        type="button"
        onClick={() => onOpen(hasAddress ? "verify" : "change")}
        className="min-h-[44px] w-full rounded-xl bg-oro px-3 font-bold text-inchiostro-900 [overflow-wrap:anywhere] hover:bg-oro-dark sm:w-auto sm:shrink-0 sm:px-4"
      >
        {hasAddress ? "Verifica e-mail" : "Aggiungi e-mail"}
      </button>
    </div>
  );
}

EmailBanner.propTypes = {
  onOpen: PropTypes.func.isRequired,
};

export default EmailBanner;
