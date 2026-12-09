/**
 * Share a text and a link
 *
 * The phone offers its own sheet (`navigator.share`) with the text and the link; where it cannot, the text and the link are
 * copied. Closing the sheet without choosing is not an error. It never throws: what happened is the answer.
 */

import { copyText } from "./clipboard.utils";

/**
 * @param {{titolo: string, testo: string, url: string}} invito
 * @returns {Promise<"condiviso"|"annullato"|"copiato"|"non-copiato">} shared with the sheet of the phone, closed without choosing,
 *   copied (text and link), or not even copied
 */
export async function condividi({ titolo, testo, url }) {
  if (typeof navigator.share === "function") {
    try {
      await navigator.share({ title: titolo, text: testo, url });
      return "condiviso";
    } catch (error) {
      if (error?.name === "AbortError") {
        return "annullato";
      }
    }
  }
  return (await copyText(`${testo}\n${url}`)) ? "copiato" : "non-copiato";
}
