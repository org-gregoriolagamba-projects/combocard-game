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

// The wait in words: seconds when it is short, minutes (rounded up) when it is long
const waitText = (seconds) => (seconds >= 120 ? `${Math.ceil(seconds / 60)} minuti` : `${seconds} secondi`);

function VerificaEmailDialog({ onClose, alreadySent = false }) {
  const dispatch = useDispatch();
  const address = useSelector((state) => state.player.email?.address);
  const [code, setCode] = useState("");
  const [problem, setProblem] = useState(null);
  const [sending, setSending] = useState(false);
  // What the first lines say: "sending" while the code leaves when the dialog opens, "sent", "recent" when the
  // server says that one left a moment ago, "limit" when the address has had too many codes (nothing was sent),
  // "failed" when it could not be sent
  const [intro, setIntro] = useState(alreadySent ? "sent" : "sending");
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

  // From the banner no code has been sent yet (or the one of the registration has expired): it leaves when the
  // dialog opens. The ref makes it one request even if React runs the effect twice.
  const started = useRef(false);
  useEffect(() => {
    if (alreadySent || started.current) {
      return;
    }
    started.current = true;
    dispatch(requestEmailCode())
      .unwrap()
      .then(() => {
        setIntro("sent");
        setWait(RESEND_SECONDS);
      })
      .catch((error) => {
        if (typeof error?.retryAfter === "number") {
          // Too soon: no error, only the wait for another code. Either a code left a moment ago (it may still
          // be on its way), or the address has had too many codes and nothing was sent now
          setIntro(error.reason === "recipient" ? "limit" : "recent");
          setWait(error.retryAfter);
          return;
        }
        setIntro("failed");
        setProblem(error?.message ?? GENERIC);
      });
  }, [alreadySent, dispatch]);

  // When the first code has been sent (or could not be), the cursor goes to the field: it is the next thing to
  // do. Not on opening (the dialog takes the focus itself and gives it back to the button when it closes).
  const form = useRef(null);
  useEffect(() => {
    if (started.current && intro !== "sending") {
      form.current?.querySelector("input")?.focus();
    }
  }, [intro]);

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
      // Too soon: the server says how long to wait. Any other failure leaves the button free
      if (typeof error?.retryAfter === "number") {
        setWait(error.retryAfter);
        setProblem(
          error.reason === "recipient"
            ? `Per questo indirizzo hai chiesto troppi codici: riprova tra ${waitText(error.retryAfter)}.`
            : (error?.message ?? GENERIC)
        );
      } else {
        setProblem(error?.message ?? GENERIC);
      }
    } finally {
      inFlight.current = false;
    }
  };

  return (
    <Modal isOpen onClose={onClose} title="Verifica la tua e-mail">
      <form ref={form} onSubmit={submit} noValidate className="space-y-4">
        <p className="text-testo-2 [overflow-wrap:anywhere]" aria-live="polite">
          {intro === "sending" && (
            <>Ti stiamo mandando un codice di {CODE_LENGTH} cifre a <strong className="text-testo">{address}</strong>…</>
          )}
          {intro === "sent" && (
            <>Ti abbiamo mandato un codice di {CODE_LENGTH} cifre a <strong className="text-testo">{address}</strong>. Vale 10 minuti.</>
          )}
          {intro === "recent" && (
            <>Ti abbiamo già mandato un codice poco fa a <strong className="text-testo">{address}</strong>: controlla anche la posta indesiderata. Se non arriva, potrai chiederne un altro tra poco.</>
          )}
          {intro === "limit" && (
            <>Per questo indirizzo hai chiesto troppi codici: ne potrai chiedere un altro tra {waitText(wait)}. Se ne hai già uno valido per <strong className="text-testo">{address}</strong>, scrivilo qui sotto.</>
          )}
          {intro === "failed" && (
            <>Non siamo riusciti a mandare il codice a <strong className="text-testo">{address}</strong>: usa «Invia un altro codice».</>
          )}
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
          {wait > 0 ? `Puoi chiederne un altro tra ${waitText(wait)}` : "Invia un altro codice"}
        </Button>
      </form>
    </Modal>
  );
}

VerificaEmailDialog.propTypes = {
  onClose: PropTypes.func.isRequired,
  // True when the code has just been sent (after the registration or a change of address)
  alreadySent: PropTypes.bool,
};

export default VerificaEmailDialog;
