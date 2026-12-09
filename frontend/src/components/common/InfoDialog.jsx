/**
 * InfoDialog
 *
 * "Info e contatti": the version and the date of the build, a few words about the game, the invitation to
 * install the app (where it can be installed), and the contacts in two groups: the author (the name goes to the
 * personal blog, and LinkedIn) and the game (the repository on GitHub and the e-mail). It opens from the login screen and from
 * the hall.
 */

import React from "react";
import PropTypes from "prop-types";
import Modal from "./Modal";
import InstallaApp from "./InstallaApp";
import { APP_VERSION, BUILD_DATE, formatBuildDate } from "../../config/buildInfo";
import { CONTATTI, CREDITI_MAZZO } from "../../config/contatti";

const linkClass =
  "inline-flex min-h-[44px] items-center font-bold text-oro underline decoration-2 underline-offset-4 [overflow-wrap:anywhere] hover:text-oro-dark";

// A link inside a sentence keeps the line height of the text, a link in a list is a 44 px target
const inlineLinkClass = "font-bold text-oro underline decoration-2 underline-offset-4 hover:text-oro-dark";

function ExternalLink({ href, children, inline = false }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className={inline ? inlineLinkClass : linkClass}>
      {children}
      <span className="sr-only"> (si apre in una nuova scheda)</span>
    </a>
  );
}

ExternalLink.propTypes = {
  href: PropTypes.string.isRequired,
  children: PropTypes.node.isRequired,
  inline: PropTypes.bool,
};

function InfoDialog({ onClose }) {
  // Compact on purpose: on a phone it must fit the screen with no scroll (the padding is smaller, the parts that are short sit in two columns)
  return (
    <Modal isOpen onClose={onClose} title="Info e contatti" className="!p-4 min-[400px]:!p-6">
      <p className="text-sm text-testo-2 [overflow-wrap:anywhere] [text-wrap:pretty]">
        ComboCard è un gioco di carte napoletane per più giocatori, in tempo reale: si estraggono le carte,
        si completano le combinazioni e si ottengono i crediti in palio. Si gioca con crediti di gioco,
        senza valore reale.
      </p>

      <dl className="mt-3 grid grid-cols-1 gap-x-3 gap-y-2 border-t border-linea pt-3 text-sm min-[260px]:grid-cols-2">
        <div className="min-w-0">
          <dt className="font-bold text-testo-2">Versione</dt>
          <dd className="text-testo [overflow-wrap:anywhere]">{APP_VERSION || "non disponibile"}</dd>
        </div>
        <div className="min-w-0">
          <dt className="font-bold text-testo-2">Ultimo aggiornamento</dt>
          <dd className="text-testo [overflow-wrap:anywhere]">
            <time dateTime={BUILD_DATE || undefined}>{formatBuildDate(BUILD_DATE)}</time>
          </dd>
        </div>
      </dl>

      <InstallaApp />

      <div className="mt-3 border-t border-linea pt-3">
        <h3 className="titolo inline text-base text-testo">Le carte. </h3>
        <p className="inline text-sm text-testo-2 [overflow-wrap:anywhere] [text-wrap:pretty]">
          Le illustrazioni derivano da un {CREDITI_MAZZO.descrizione}. Fonte:{" "}
          <ExternalLink href={CREDITI_MAZZO.url} inline>{CREDITI_MAZZO.fonte}</ExternalLink>, nelle fotografie di
          Wikimedia Commons.
        </p>
      </div>

      <div className="mt-3 grid grid-cols-1 gap-x-3 gap-y-2 border-t border-linea pt-3 min-[260px]:grid-cols-2">
        <div className="min-w-0">
          <h3 className="titolo text-base text-testo">L&apos;autore</h3>
          <ul className="mt-1 text-sm">
            <li><ExternalLink href={CONTATTI.blog}>{CONTATTI.autore}</ExternalLink></li>
            <li><ExternalLink href={CONTATTI.linkedin}>LinkedIn</ExternalLink></li>
          </ul>
        </div>
        <div className="min-w-0">
          <h3 className="titolo text-base text-testo">Il gioco</h3>
          <ul className="mt-1 text-sm">
            <li><ExternalLink href={CONTATTI.repository}>Repository su GitHub</ExternalLink></li>
            {CONTATTI.email && (
              <li>
                <a href={`mailto:${CONTATTI.email}`} className={linkClass}>{CONTATTI.email}</a>
              </li>
            )}
          </ul>
        </div>
      </div>
    </Modal>
  );
}

InfoDialog.propTypes = {
  onClose: PropTypes.func.isRequired,
};

export default InfoDialog;
