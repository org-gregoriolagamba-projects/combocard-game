/**
 * RecuperaPasswordDialog Component
 *
 * A player who has forgotten the password asks for a code with the e-mail (first step) and then types the
 * code and the new password (second step). Whatever the address, the answer to the first step is the same: it
 * does not say if there is an account. A code that is not valid only says that. At the end nobody is logged
 * in: the player goes back to the login with the new password.
 */

import React, { useEffect, useRef, useState } from "react";
import PropTypes from "prop-types";
import { useDispatch } from "react-redux";
import { Modal, Button, Input } from "../common";
import * as authService from "../../services/authService";
import { showSuccess } from "../../store/slices/uiSlice";

const CODE_LENGTH = 6;
const MIN_PASSWORD_LENGTH = 8;
const RESEND_SECONDS = 60;
// A first check, to save a round trip: the server does the real one
const EMAIL_FORMAT = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const GENERIC = "Qualcosa non ha funzionato: riprova tra poco";

function RecuperaPasswordDialog({ onClose, onRecovered }) {
  const dispatch = useDispatch();
  const [step, setStep] = useState(1);
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [repeat, setRepeat] = useState("");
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

  const askForCode = async (event) => {
    event?.preventDefault();
    if (inFlight.current) {
      return;
    }
    const cleaned = email.trim().toLowerCase();
    if (!EMAIL_FORMAT.test(cleaned)) {
      setProblem("Inserisci un indirizzo e-mail valido");
      return;
    }

    inFlight.current = true;
    setSending(true);
    setProblem(null);
    try {
      await authService.forgotPassword(cleaned);
      setEmail(cleaned);
      setStep(2);
      setWait(RESEND_SECONDS);
    } catch (error) {
      setProblem(error?.message ?? GENERIC);
    } finally {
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
      await authService.forgotPassword(email);
      setWait(RESEND_SECONDS);
    } catch (error) {
      setProblem(error?.message ?? GENERIC);
      if (typeof error?.retryAfter === "number") {
        setWait(error.retryAfter);
      }
    } finally {
      inFlight.current = false;
    }
  };

  const changePassword = async (event) => {
    event?.preventDefault();
    if (inFlight.current) {
      return;
    }
    if (code.length !== CODE_LENGTH) {
      setProblem(`Scrivi le ${CODE_LENGTH} cifre del codice`);
      return;
    }
    if (password.length < MIN_PASSWORD_LENGTH) {
      setProblem(`La password deve avere almeno ${MIN_PASSWORD_LENGTH} caratteri`);
      return;
    }
    if (password !== repeat) {
      setProblem("Le due password non coincidono");
      return;
    }

    inFlight.current = true;
    setSending(true);
    setProblem(null);
    try {
      await authService.resetPassword({ email, code, newPassword: password });
      dispatch(showSuccess("Password cambiata: accedi con quella nuova"));
      onRecovered();
    } catch (error) {
      setProblem(error?.message ?? GENERIC);
      inFlight.current = false;
      setSending(false);
    }
  };

  const backToAddress = () => {
    setStep(1);
    setProblem(null);
    setWait(0);
  };

  return (
    <Modal isOpen onClose={onClose} title="Recupera la password">
      {step === 1 ? (
        <form onSubmit={askForCode} noValidate className="space-y-4">
          <p className="text-testo-2 [overflow-wrap:anywhere]">
            Scrivi l&apos;e-mail del tuo account: se è registrata e verificata ti mandiamo un codice per scegliere una password nuova.
          </p>
          <Input
            label="La tua e-mail"
            type="email"
            autoComplete="email"
            maxLength={254}
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              setProblem(null);
            }}
          />
          {problem && (
            <p role="alert" className="text-sm font-bold text-coppe [overflow-wrap:anywhere]">
              {problem}
            </p>
          )}
          <div className="flex flex-col gap-2 sm:flex-row-reverse">
            <Button type="submit" disabled={sending} className="flex-1">
              {sending ? "Invio in corso…" : "Invia il codice"}
            </Button>
            <Button type="button" variant="outline" onClick={onClose} className="flex-1">
              Annulla
            </Button>
          </div>
        </form>
      ) : (
        <form onSubmit={changePassword} noValidate className="space-y-4">
          <p className="text-testo-2 [overflow-wrap:anywhere]">
            Se l&rsquo;indirizzo è registrato e verificato, ti abbiamo mandato un codice di {CODE_LENGTH} cifre a{" "}
            <strong className="text-testo">{email}</strong>. Vale 10 minuti.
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
            hint="Se non lo trovi, guarda anche nella posta indesiderata."
          />
          <Input
            label="Nuova password"
            type="password"
            autoComplete="new-password"
            maxLength={128}
            value={password}
            onChange={(e) => {
              setPassword(e.target.value);
              setProblem(null);
            }}
            hint={`Almeno ${MIN_PASSWORD_LENGTH} caratteri.`}
          />
          <Input
            label="Ripeti la nuova password"
            type="password"
            autoComplete="new-password"
            maxLength={128}
            value={repeat}
            onChange={(e) => {
              setRepeat(e.target.value);
              setProblem(null);
            }}
          />
          {problem && (
            <p role="alert" className="text-sm font-bold text-coppe [overflow-wrap:anywhere]">
              {problem}
            </p>
          )}
          <div className="flex flex-col gap-2 sm:flex-row-reverse">
            <Button type="submit" disabled={sending} className="flex-1">
              {sending ? "Salvataggio…" : "Cambia password"}
            </Button>
            <Button type="button" variant="outline" onClick={backToAddress} className="flex-1">
              Indietro
            </Button>
          </div>
          <Button type="button" variant="secondary" onClick={another} disabled={wait > 0} className="w-full [overflow-wrap:anywhere]">
            {wait > 0 ? `Puoi chiederne un altro tra ${wait} secondi` : "Invia un altro codice"}
          </Button>
        </form>
      )}
    </Modal>
  );
}

RecuperaPasswordDialog.propTypes = {
  onClose: PropTypes.func.isRequired,
  onRecovered: PropTypes.func.isRequired,
};

export default RecuperaPasswordDialog;
