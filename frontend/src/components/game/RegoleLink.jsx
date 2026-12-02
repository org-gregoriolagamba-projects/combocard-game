/**
 * RegoleLink Component
 *
 * The button "Le regole" with the dialog that opens: the same rules that are read before the first game
 * (RegoleGioco), to read them again from the hall or the lobby. It only reads: nothing is asked to accept.
 */

import React, { useState } from "react";
import PropTypes from "prop-types";
import { BookOpen } from "lucide-react";
import { Button, Modal } from "../common";
import RegoleGioco from "./RegoleGioco";

const BUTTON =
  "flex min-h-[44px] max-w-full items-center gap-2 rounded-lg px-3 text-sm font-bold text-testo underline decoration-2 underline-offset-4 hover:text-oro";

function RegoleLink({ className = "" }) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={`${BUTTON} ${className}`}>
        <BookOpen size={18} aria-hidden="true" />
        Le regole
      </button>
      <Modal isOpen={open} onClose={() => setOpen(false)} title="Le regole del gioco" className="max-w-2xl">
        <RegoleGioco />
        <Button type="button" variant="outline" onClick={() => setOpen(false)} className="w-full">
          Chiudi le regole
        </Button>
      </Modal>
    </>
  );
}

RegoleLink.propTypes = {
  className: PropTypes.string,
};

export default RegoleLink;
