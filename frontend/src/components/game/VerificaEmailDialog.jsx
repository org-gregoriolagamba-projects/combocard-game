/**
 * VerificaEmailDialog Component
 *
 * The player types the 6 digits that came by e-mail. A wrong code only says "not valid" (the server does not
 * say why). Another code can be asked for, and after each one the button waits 60 seconds.
 */

import React, { useEffect, useRef, useState } from "react";
import PropTypes from "prop-types";
import { useDispatch, useSelector } from "react-redux";
import { Modal, Button, Input } from "../common";
import { requestEmailCode, verifyEmail } from "../../store/slices/playerSlice";
import { showSuccess } from "../../store/slices/uiSlice";

const CODE_LENGTH = 6;
const RESEND_SECONDS = 60;
const GENERIC = "Qualcosa non ha funzionato: riprova tra poco";

function VerificaEmailDialog({ onClose }) {
  const dispatch = useDispatch();
  const address = useSelector((state) => state.player.email?.address);
  const [code, setCode] = useState("");
  const [problem, setProblem] = useState(null);
  const [sending, setSending] = useState(false);
  // Seconds until another code can be asked for
  const [wait, setWait] = useState(0);
  // A double tap must not send it twice: the ref answers at once, the state would not
  const inFlight = useRef(false);

  // One timer for the whole wait: it counts down every second and stops by itself at zero
  const waiting = wait > 0;
  useEffect(() => {
    if (!waiting) {
      return undefined;
    }
    const timer = setInterval(() => setWait((seconds) => Math.max(0, seconds - 1)), 1000);
    return () => clearInterval(timer);
  }, [waiting]);

  const submit = async (event) => {
    event?.preventDefault();
    if (inFlight.current) {
      return;
    }
    if (code.length !== CODE_LENGTH) {
      setProblem(`Scrivi le ${CODE_LENGTH} cifre del codice`);
      return;
    }

    inFlight.current = true;
    setSending(true);
    try {
      await dispatch(verifyEmail(code)).unwrap();
      dispatch(showSuccess("E-mail verificata"));
      onClose();
    } catch (error) {
      setProblem(error?.message ?? GENERIC);
      inFlight.current = false;
      setSending(false);
    }
  };

  const another = async () => {
    if (wait > 0 || inFlight.current) {
      return;
    }
    inFlight.current = true;
    setProblem(null);
    try {
      await dispatch(requestEmailCode()).unwrap();
      dispatch(showSuccess("Ti abbiamo mandato un altro codice"));
      setWait(RESEND_SECONDS);
    } catch (error) {
      setProblem(error?.message ?? GENERIC);
      // Too soon: the server says how long to wait. Any other failure leaves the button free
      if (typeof error?.retryAfter === "number") {
        setWait(error.retryAfter);
      }
    } finally {
      inFlight.current = false;
    }
  };

  return (
    <Modal isOpen onClose={onClose} title="Verifica la tua e-mail">
      <form onSubmit={submit} noValidate className="space-y-4">
        <p className="text-testo-2 [overflow-wrap:anywhere]">
          Ti abbiamo mandato un codice di {CODE_LENGTH} cifre a <strong className="text-testo">{address}</strong>. Vale 10 minuti.
        </p>

        <Input
          label="Il codice che ti abbiamo mandato"
          type="text"
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={CODE_LENGTH}
          value={code}
          onChange={(e) => {
            setCode(e.target.value.replace(/\D/g, "").slice(0, CODE_LENGTH));
            setProblem(null);
          }}
          error={problem}
          hint="Se non lo trovi, guarda anche nella posta indesiderata."
        />

        <div className="flex flex-col gap-2 sm:flex-row-reverse">
          <Button type="submit" disabled={sending} className="flex-1">
            {sending ? "Verifica in corso…" : "Verifica"}
          </Button>
          <Button type="button" variant="outline" onClick={onClose} className="flex-1">
            Indietro
          </Button>
        </div>

        <Button type="button" variant="secondary" onClick={another} disabled={wait > 0} className="w-full [overflow-wrap:anywhere]">
          {wait > 0 ? `Puoi chiederne un altro tra ${wait} secondi` : "Invia un altro codice"}
        </Button>
      </form>
    </Modal>
  );
}

VerificaEmailDialog.propTypes = {
  onClose: PropTypes.func.isRequired,
};

export default VerificaEmailDialog;
