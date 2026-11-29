/**
 * Contacts shown in the "Info e contatti" dialog
 *
 * The only place to change a name or a link. The email is the general contact of the app; with `null`
 * the dialog does not show it. The contact for the privacy is `emailPrivacy` in legale.js.
 */

export const CONTATTI = {
  autore: "Gregorio La Gamba",
  linkedin: "https://www.linkedin.com/in/gregoriolagamba/",
  repository: "https://github.com/org-gregoriolagamba-projects/combocard-game",
  email: "info@combocard.it",
};

/** The name of the app, shown in the footer with the sign of the trademark (™, never ®: it is not registered) */
export const MARCHIO = {
  nome: "ComboCard",
};

/** Where the deck of the cards comes from (the full credits are in public/carte/CREDITI.md) */
export const CREDITI_MAZZO = {
  descrizione: "mazzo napoletano storico stampato a Napoli nel 1875 da Luigi Pignalosa",
  fonte: "British Museum, 1875,1211.172-211",
  url: "https://www.britishmuseum.org/collection/object/P_1875-1211-172-211",
};
