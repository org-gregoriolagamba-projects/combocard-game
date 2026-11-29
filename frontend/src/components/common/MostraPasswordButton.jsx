/**
 * MostraPasswordButton
 *
 * The eye inside a password field: it shows what is written and hides it again. It is a button of its own (it
 * does not send the form), its name is always "Mostra la password" and the state is aria-pressed, it is 44 px
 * wide, and a tap on it does not move the cursor out of the field. The field is hidden again by itself when
 * the form is sent and when the screen goes away (useMostraPassword).
 */

import React, { useEffect, useState } from "react";
import PropTypes from "prop-types";
import { Eye, EyeOff } from "lucide-react";

/**
 * The state of an eye: whether the password is shown, and the way to flip it. A form that is sent hides it again.
 * @returns {[boolean, Function]} Shown or not, and the function that flips it
 */
export function useMostraPassword() {
  const [mostra, setMostra] = useState(false);

  useEffect(() => {
    if (!mostra) {
      return undefined;
    }
    const nascondi = () => setMostra(false);
    document.addEventListener("submit", nascondi, true);
    return () => document.removeEventListener("submit", nascondi, true);
  }, [mostra]);

  return [mostra, () => setMostra((corrente) => !corrente)];
}

function MostraPasswordButton({ mostra, onToggle, controls }) {
  const Icona = mostra ? EyeOff : Eye;

  return (
    <button
      type="button"
      onClick={onToggle}
      // The press is cancelled: the cursor stays in the field (the keyboard of the phone stays open)
      onMouseDown={(event) => event.preventDefault()}
      aria-pressed={mostra}
      aria-controls={controls}
      className="absolute right-1 top-1/2 flex min-h-[44px] min-w-[44px] -translate-y-1/2 items-center justify-center rounded-lg text-testo-2 hover:text-testo focus-visible:outline focus-visible:outline-2 focus-visible:outline-oro"
    >
      <Icona size={20} aria-hidden="true" />
      <span className="sr-only">Mostra la password</span>
    </button>
  );
}

MostraPasswordButton.propTypes = {
  mostra: PropTypes.bool.isRequired,
  onToggle: PropTypes.func.isRequired,
  controls: PropTypes.string,
};

export default MostraPasswordButton;
