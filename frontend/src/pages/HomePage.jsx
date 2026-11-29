/**
 * HomePage
 *
 * Entry point - Login and registration screen.
 */

import React, { useRef, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { clearError, login, registerAccount } from "../store/slices/playerSlice";
import { enterGameOrHall } from "../store/sessionThunks";
import { showLegal } from "../store/slices/uiSlice";
import { clearDraft, readDraft, saveDraft } from "../utils/formDraft";
import Seme from "../components/game/Seme";
import RecuperaPasswordDialog from "../components/game/RecuperaPasswordDialog";
import { Footer } from "../components/common";
import { INCHIOSTRO_SEME } from "../utils";
import { LEGALE } from "../config/legale";

const MIN_USERNAME_LENGTH = 3;
const MIN_PASSWORD_LENGTH = 8;
// A first check, to save a round trip: the server does the real one
const EMAIL_FORMAT = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function HomePage() {
  const dispatch = useDispatch();
  const { isLoading, error } = useSelector((state) => state.player);

  // What was typed before the player opened a text from this form (an empty form otherwise)
  const [draft] = useState(readDraft);
  const [isRegistering, setIsRegistering] = useState(draft.isRegistering);
  const [formError, setFormError] = useState(null);
  const [username, setUsername] = useState(draft.username);
  const [password, setPassword] = useState(draft.password);
  const [email, setEmail] = useState(draft.email);
  // The registration carries the acceptance of the terms of use and the privacy notice
  const [accepted, setAccepted] = useState(draft.accepted);
  const [termsError, setTermsError] = useState(false);
  const termsBox = useRef(null);
  // The registration also carries the declaration that the player is an adult
  const [adult, setAdult] = useState(draft.adult);
  const [adultError, setAdultError] = useState(false);
  const adultBox = useRef(null);
  // The dialog to recover a forgotten password
  const [showRecovery, setShowRecovery] = useState(false);

  // The message is shown in the form, once: server errors arrive already in Italian
  const message = formError ?? error;

  const clearMessage = () => {
    setFormError(null);
    dispatch(clearError());
  };

  // Opening a text leaves the page: keep what was typed for when the player comes back
  const openLegal = (screen) => {
    saveDraft({ isRegistering, username, password, email, accepted, adult });
    dispatch(showLegal(screen));
  };

  const handleToggleMode = () => {
    setIsRegistering((value) => !value);
    setTermsError(false);
    setAdultError(false);
    clearMessage();
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (username.trim().length === 0 || password.length === 0) {
      setFormError("Inserisci nome utente e password");
      return;
    }

    if (isRegistering && username.trim().length < MIN_USERNAME_LENGTH) {
      setFormError(`Il nome utente deve avere almeno ${MIN_USERNAME_LENGTH} caratteri`);
      return;
    }

    if (isRegistering && password.length < MIN_PASSWORD_LENGTH) {
      setFormError(`La password deve avere almeno ${MIN_PASSWORD_LENGTH} caratteri`);
      return;
    }

    if (isRegistering && !EMAIL_FORMAT.test(email.trim())) {
      setFormError("Inserisci un indirizzo e-mail valido");
      return;
    }

    if (isRegistering && !accepted) {
      setFormError(null);
      setTermsError(true);
      termsBox.current?.focus();
      return;
    }

    if (isRegistering && !adult) {
      setFormError(null);
      setAdultError(true);
      adultBox.current?.focus();
      return;
    }

    setFormError(null);

    try {
      const action = isRegistering ? registerAccount : login;
      const { player, mustChangePassword } = await dispatch(action({ username, password, email: email.trim().toLowerCase() })).unwrap();
      clearDraft();
      // With a temporary password the server refuses the game: the app asks for a new password first
      if (!mustChangePassword) {
        await dispatch(enterGameOrHall(player));
      }
    } catch {
      // The reason is in the state of the player and is shown in the form
    }
  };

  const campo =
    "w-full rounded-xl border-2 border-linea-forte bg-notte-700 px-4 py-3 text-testo placeholder:text-testo-3 focus:outline-none focus:ring-2 focus:ring-oro";

  return (
    <div className="flex min-h-[100dvh] items-center justify-center tavolo p-4">
      <div className="superficie w-full max-w-md p-5 sm:p-8">
        <div className="mb-6 text-center">
          <div className="mb-4 grid grid-cols-4 gap-2" aria-hidden="true">
            {["Denari", "Coppe", "Spade", "Bastoni"].map((seme) => (
              <span
                key={seme}
                className={`flex h-14 items-center justify-center rounded-md border-2 border-linea-forte ${INCHIOSTRO_SEME[seme].soft}`}
              >
                <Seme seme={seme} className="h-10 w-10" />
              </span>
            ))}
          </div>
          <h1 className="titolo break-words text-4xl text-testo sm:text-5xl">COMBOCARD</h1>
          <p className="mt-2 font-medium text-testo-2">Colleziona, combina, conquista!</p>
        </div>

        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          <div>
            <label htmlFor="username" className="mb-2 block text-sm font-bold text-testo">
              Nome utente
            </label>
            <input
              id="username"
              type="text"
              value={username}
              onChange={(e) => {
                setUsername(e.target.value);
                clearMessage();
              }}
              aria-invalid={message ? true : undefined}
              aria-describedby={message ? "auth-error" : undefined}
              className={campo}
              placeholder="Inserisci il tuo nome utente"
              autoComplete="username"
              maxLength={30}
              autoFocus
              disabled={isLoading}
            />
          </div>

          <div>
            <label htmlFor="password" className="mb-2 block text-sm font-bold text-testo">
              Password
            </label>
            <input
              id="password"
              type="password"
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                clearMessage();
              }}
              aria-invalid={message ? true : undefined}
              aria-describedby={message ? "auth-error" : "password-hint"}
              className={campo}
              placeholder={isRegistering ? `Almeno ${MIN_PASSWORD_LENGTH} caratteri` : "Inserisci la password"}
              autoComplete={isRegistering ? "new-password" : "current-password"}
              maxLength={128}
              disabled={isLoading}
            />
            {isRegistering && (
              <p id="password-hint" className="mt-1 text-xs text-testo-2">
                Almeno {MIN_PASSWORD_LENGTH} caratteri.
              </p>
            )}
          </div>

          {isRegistering && (
            <div>
              <label htmlFor="email" className="mb-2 block text-sm font-bold text-testo">
                E-mail
              </label>
              <input
                id="email"
                type="email"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  clearMessage();
                }}
                aria-invalid={message ? true : undefined}
                aria-describedby={message ? "auth-error" : "email-hint"}
                className={campo}
                placeholder="nome@esempio.it"
                autoComplete="email"
                maxLength={254}
                disabled={isLoading}
              />
              <p id="email-hint" className="mt-1 text-xs text-testo-2">
                Ti serve per recuperare la password: ti mandiamo un codice per verificarla.
              </p>
            </div>
          )}

          {isRegistering && (
            <div>
              <label className="flex min-h-[44px] cursor-pointer items-start gap-3 text-testo">
                <input
                  ref={termsBox}
                  type="checkbox"
                  checked={accepted}
                  onChange={(e) => {
                    setAccepted(e.target.checked);
                    setTermsError(false);
                  }}
                  aria-invalid={termsError ? true : undefined}
                  aria-describedby={termsError ? "terms-error" : undefined}
                  className="mt-1 h-5 w-5 shrink-0"
                  disabled={isLoading}
                />
                <span className="min-w-0 [overflow-wrap:anywhere] text-sm font-bold">
                  Ho letto l&apos;informativa sulla privacy e accetto i termini d&apos;uso
                </span>
              </label>
              <p className="flex flex-wrap items-center gap-x-4 text-sm text-testo-2">
                <button
                  type="button"
                  onClick={() => openLegal("informativa")}
                  className="min-h-[44px] rounded-lg font-bold text-testo underline decoration-2 underline-offset-4"
                >
                  Informativa sulla privacy
                </button>
                <button
                  type="button"
                  onClick={() => openLegal("termini")}
                  className="min-h-[44px] rounded-lg font-bold text-testo underline decoration-2 underline-offset-4"
                >
                  Termini d&apos;uso
                </button>
              </p>
              {termsError && (
                <p id="terms-error" role="alert" className="text-sm font-bold text-coppe">
                  Per registrarti devi accettare l&apos;informativa e i termini d&apos;uso
                </p>
              )}
            </div>
          )}

          {isRegistering && (
            <div>
              <label className="flex min-h-[44px] cursor-pointer items-start gap-3 text-testo">
                <input
                  ref={adultBox}
                  type="checkbox"
                  checked={adult}
                  onChange={(e) => {
                    setAdult(e.target.checked);
                    setAdultError(false);
                  }}
                  aria-invalid={adultError ? true : undefined}
                  aria-describedby={adultError ? "adult-error" : undefined}
                  className="mt-1 h-5 w-5 shrink-0"
                  disabled={isLoading}
                />
                <span className="min-w-0 [overflow-wrap:anywhere] text-sm font-bold">
                  Dichiaro di avere almeno {LEGALE.etaMinima} anni
                </span>
              </label>
              {adultError && (
                <p id="adult-error" role="alert" className="text-sm font-bold text-coppe">
                  Per registrarti devi dichiarare di avere almeno {LEGALE.etaMinima} anni
                </p>
              )}
            </div>
          )}

          {message && (
            <p id="auth-error" role="alert" className="text-sm font-bold text-coppe">{message}</p>
          )}

          <button
            type="submit"
            disabled={isLoading}
            className="min-h-[48px] w-full rounded-xl bg-oro py-3 font-bold text-inchiostro-900 shadow-md transition hover:bg-oro-dark disabled:opacity-50"
          >
            {isLoading && "Caricamento..."}
            {!isLoading && (isRegistering ? "Registrati" : "Accedi")}
          </button>

          {!isRegistering && (
            <button
              type="button"
              onClick={() => setShowRecovery(true)}
              className="min-h-[44px] w-full rounded-lg px-2 text-sm font-bold text-testo underline decoration-2 underline-offset-4"
            >
              Password dimenticata?
            </button>
          )}
        </form>

        <button
          type="button"
          onClick={handleToggleMode}
          disabled={isLoading}
          className="mt-4 min-h-[44px] w-full text-sm font-bold text-testo underline decoration-2 underline-offset-4 hover:text-coppe"
        >
          {isRegistering ? "Hai già un account? Accedi" : "Non hai un account? Crea un account"}
        </button>

        <p className="mt-4 text-center text-xs text-testo-2 [text-wrap:balance]">
          Si gioca con crediti di gioco, senza pagamenti e senza valore reale.
        </p>

        <Footer />
      </div>

      {showRecovery && (
        <RecuperaPasswordDialog onClose={() => setShowRecovery(false)} onRecovered={() => setShowRecovery(false)} />
      )}
    </div>
  );
}

export default HomePage;
