/**
 * CambiaEmailDialog Component
 *
 * The player adds or changes the e-mail. The password is asked again (a stolen session is not enough). The
 * new address is not verified: when it is saved the parent opens the verification.
 */

import React, { useRef, useState } from "react";
import PropTypes from "prop-types";
import { useDispatch, useSelector } from "react-redux";
import { Modal, Button, Input } from "../common";
import { setEmail } from "../../store/slices/playerSlice";

// A first check, to save a round trip: the server does the real one
const EMAIL_FORMAT = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const GENERIC = "Qualcosa non ha funzionato: riprova tra poco";

function CambiaEmailDialog({ onClose, onChanged }) {
  const dispatch = useDispatch();
  const hasAddress = useSelector((state) => Boolean(state.player.email));
  const [address, setAddress] = useState("");
  const [password, setPassword] = useState("");
  const [addressProblem, setAddressProblem] = useState(null);
  const [passwordProblem, setPasswordProblem] = useState(null);
  const [serverError, setServerError] = useState(null);
  const [sending, setSending] = useState(false);
  const inFlight = useRef(false);

  const submit = async (event) => {
    event?.preventDefault();
    if (inFlight.current) {
      return;
    }
    const cleaned = address.trim().toLowerCase();
    if (!EMAIL_FORMAT.test(cleaned)) {
      setAddressProblem("Inserisci un indirizzo e-mail valido");
      return;
    }
    if (password === "") {
      setPasswordProblem("Scrivi la tua password");
      return;
    }

    inFlight.current = true;
    setSending(true);
    setServerError(null);
    try {
      await dispatch(setEmail({ email: cleaned, password })).unwrap();
      onChanged();
    } catch (error) {
      setServerError(error?.message ?? GENERIC);
      inFlight.current = false;
      setSending(false);
    }
  };

  return (
    <Modal isOpen onClose={onClose} title={hasAddress ? "Cambia e-mail" : "Aggiungi e-mail"}>
      <form onSubmit={submit} noValidate className="space-y-4">
        <p className="text-testo-2 [overflow-wrap:anywhere]">
          Ti mandiamo un codice per verificare l&apos;indirizzo: ti serve per recuperare la password.
        </p>

        <Input
          label="Nuovo indirizzo e-mail"
          type="email"
          autoComplete="email"
          maxLength={254}
          value={address}
          onChange={(e) => {
            setAddress(e.target.value);
            setAddressProblem(null);
            setServerError(null);
          }}
          error={addressProblem}
        />
        <Input
          label="La tua password"
          type="password"
          autoComplete="current-password"
          maxLength={128}
          value={password}
          onChange={(e) => {
            setPassword(e.target.value);
            setPasswordProblem(null);
            setServerError(null);
          }}
          error={passwordProblem}
        />

        {serverError && (
          <p role="alert" className="text-sm font-bold text-coppe [overflow-wrap:anywhere]">
            {serverError}
          </p>
        )}

        <div className="flex flex-col gap-2 sm:flex-row-reverse">
          <Button type="submit" disabled={sending} className="flex-1">
            {sending ? "Salvataggio…" : "Salva e-mail"}
          </Button>
          <Button type="button" variant="outline" onClick={onClose} className="flex-1">
            Indietro
          </Button>
        </div>
      </form>
    </Modal>
  );
}

CambiaEmailDialog.propTypes = {
  onClose: PropTypes.func.isRequired,
  onChanged: PropTypes.func.isRequired,
};

export default CambiaEmailDialog;
